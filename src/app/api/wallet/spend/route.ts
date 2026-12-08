import { after, NextRequest, NextResponse } from "next/server";
import type { SajuReport } from "@/lib/saju-types";
import {
  findOrdersByPhoneDigits,
  getSupabaseConfig,
  sanitizeOrderRow,
  type OrderDbRow,
} from "@/lib/order-db";
import {
  createOrderAccessToken,
  formatPhoneNumber,
  generateOrderCode,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";
import {
  findWalletById,
  findWalletByPhoneDigits,
  sanitizeWalletRow,
  updateWalletFields,
  type WalletDbRow,
} from "@/lib/wallet-db";
import {
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";
import {
  extractUtmFromRequest,
  toUtmDbFields,
  type UtmAttribution,
} from "@/lib/utm";

type SpendAction =
  | "unlock_report"
  | "unlock_today_card"
  | "unlock_compat"
  | "redraw_card"
  | "exchange_chat"
  | "spend_chat";

interface SpendRequestBody {
  action?: SpendAction;
  cost?: number;
  unlockKey?: string;
  exchangeQty?: number;
  report?: SajuReport;
  utm?: Partial<UtmAttribution> | null;
}

export async function POST(req: NextRequest) {
  try {
    let wallet: WalletDbRow | null = null;

    // 1) 180일 HttpOnly 휴대폰 OTP 세션 쿠키 우선 확인
    const phoneSession = getPhoneSessionFromRequest(req);
    if (phoneSession) {
      wallet = await findWalletByPhoneDigits(phoneSession.phoneDigits);
    }

    // 2) 하위 호환: X-Wallet-Token 헤더 확인
    if (!wallet) {
      const token = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
      if (token) {
        const walletId = parseWalletTokenSubject(token);
        if (walletId) {
          const candidate = await findWalletById(walletId);
          if (
            candidate &&
            verifyWalletAccessToken(token, candidate.wallet_id, candidate.pin_hash)
          ) {
            wallet = candidate;
          }
        }
      }
    }

    if (!wallet) {
      return NextResponse.json(
        {
          ok: false,
          requiresPhoneAuth: true,
          error: "당근을 사용하려면 휴대폰 6자리 문자 인증이 필요합니다.",
        },
        { status: 401 }
      );
    }

    const body = (await req.json()) as SpendRequestBody;
    const action = body.action;
    if (!action) {
      return NextResponse.json(
        { ok: false, error: "차감 액션이 필요합니다." },
        { status: 400 }
      );
    }

    const currentCoins = Math.max(0, Number(wallet.coins ?? 0));
    const currentUnlocked = Array.isArray(wallet.unlocked_themes)
      ? wallet.unlocked_themes
      : [];
    const currentFollowUp = Math.max(
      0,
      Number(wallet.chat_follow_up_credits ?? 0)
    );
    const isAdFreeSession = Boolean(phoneSession?.isAdAccount);

    const buildClientWallet = (row: WalletDbRow) =>
      isAdFreeSession
        ? {
            ...sanitizeWalletRow(row),
            coins: Math.max(999, Number(row.coins ?? 0)),
          }
        : sanitizeWalletRow(row);

    const resolvedPhoneDigits = normalizePhoneDigits(
      wallet.phone_digits || wallet.keeper_phone || phoneSession?.phoneDigits
    );

    const createPersistedReportOrder = async (
      report: SajuReport,
      coinCostForOrder: number,
      unlockedThemesSnapshot: string[]
    ): Promise<{
      orderCode: string;
      accessToken: string;
      order: ReturnType<typeof sanitizeOrderRow>;
    } | null> => {
      const { supabaseUrl, supabaseKey } = getSupabaseConfig();
      if (!supabaseUrl || !supabaseKey) return null;

      const orderCode = generateOrderCode();
      const nowIso = new Date().toISOString();
      const orderReport: SajuReport = {
        ...report,
        id: orderCode,
        createdAt: report.createdAt || nowIso,
      };
      const utm = isAdFreeSession ? null : extractUtmFromRequest(req, body.utm);
      const utmFields = toUtmDbFields(utm);

      // 휴대폰 OTP 보호 센티넬("otp_protected"): 본인 휴대폰 세션/토큰/관리자만 열람 가능 (타인 열람 차단)
      const protectionMarker = wallet.pin_hash || "otp_protected";
      const baseInsertPayload = {
        id: orderCode,
        order_code: orderCode,
        user_name: (orderReport.input?.name || wallet.user_name || "고객").slice(
          0,
          20
        ),
        gender: orderReport.input?.gender === "male" ? "male" : "female",
        birth_date: orderReport.input?.birthDate || wallet.birth_date,
        calendar_type:
          orderReport.input?.calendarType === "lunar" ? "lunar" : "solar",
        birth_hour:
          orderReport.input?.birthHour || wallet.birth_hour || "unknown",
        worry: orderReport.input?.worry || "wealth",
        menu: orderReport.input?.menu || "lifetime",
        dominant_element: orderReport.dominantElement || "wood",
        report_json: orderReport,
        paid_plan: "allinone" as const,
        keeper_phone: resolvedPhoneDigits
          ? formatPhoneNumber(resolvedPhoneDigits)
          : null,
        phone_digits: resolvedPhoneDigits || null,
        pin_hash: protectionMarker,
        order_status: "paid",
        amount: isAdFreeSession ? 0 : coinCostForOrder * 990,
        pay_method: isAdFreeSession ? "ad_free" : "groble",
        created_at: nowIso,
        updated_at: nowIso,
      };

      const insertPayload = utmFields.utm_source
        ? {
            ...baseInsertPayload,
            utm_source: utmFields.utm_source,
            utm_medium: utmFields.utm_medium,
            utm_campaign: utmFields.utm_campaign,
            utm_content: utmFields.utm_content,
          }
        : baseInsertPayload;

      let insertRes = await fetch(`${supabaseUrl}/rest/v1/saju_reports`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: "return=representation",
        },
        body: JSON.stringify(insertPayload),
        cache: "no-store",
      });

      // UTM 컬럼 마이그레이션 미적용 DB 호환 폴백
      if (!insertRes.ok && utmFields.utm_source && insertRes.status === 400) {
        insertRes = await fetch(`${supabaseUrl}/rest/v1/saju_reports`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            Prefer: "return=representation",
          },
          body: JSON.stringify(baseInsertPayload),
          cache: "no-store",
        });
      }

      if (!insertRes.ok) {
        const errText = await insertRes.text().catch(() => "");
        console.error(
          "[Wallet Spend POST] saju_reports insert failed:",
          insertRes.status,
          errText
        );
        return null;
      }

      const rows = (await insertRes.json()) as OrderDbRow[];
      const savedRow = rows[0] ?? (insertPayload as unknown as OrderDbRow);
      const syncUnlockedOrder = async () => {
        await updateWalletFields(wallet.wallet_id, {
          unlocked_themes: Array.from(
            new Set([...unlockedThemesSnapshot, orderCode])
          ),
        }).catch(() => {});
      };
      try {
        after(syncUnlockedOrder);
      } catch {
        void syncUnlockedOrder();
      }

      return {
        orderCode,
        accessToken: createOrderAccessToken(orderCode, protectionMarker),
        order: sanitizeOrderRow(savedRow),
      };
    };

    const coinCost =
      action === "exchange_chat"
        ? Math.max(1, Math.min(30, Math.round(Number(body.exchangeQty ?? 1))))
        : Math.max(1, Math.min(10, Math.round(Number(body.cost ?? 1))));

    // 이미 해금된 리포트/카드/궁합은 중복 차감 방지 (단, 영구 사주 결과지 주문이 누락되어 있으면 보장 생성/반환)
    if (
      (action === "unlock_report" ||
        action === "unlock_today_card" ||
        action === "unlock_compat") &&
      body.unlockKey &&
      currentUnlocked.includes(body.unlockKey)
    ) {
      let existingOrCreatedOrder: {
        orderCode: string;
        accessToken: string;
        order: ReturnType<typeof sanitizeOrderRow>;
      } | null = null;

      if (action === "unlock_report" && body.report && resolvedPhoneDigits) {
        const existingOrders = await findOrdersByPhoneDigits(
          resolvedPhoneDigits
        ).catch(() => []);
        const targetMenu = body.report.input?.menu || "lifetime";
        const targetName = (body.report.input?.name || "").slice(0, 20);
        const targetBirth = body.report.input?.birthDate || "";
        const matchedRow = existingOrders.find(
          (row) =>
            row.menu === targetMenu &&
            row.user_name === targetName &&
            row.birth_date === targetBirth
        );
        if (matchedRow) {
          const sanitized = sanitizeOrderRow(matchedRow);
          existingOrCreatedOrder = {
            orderCode: sanitized.orderCode,
            accessToken: createOrderAccessToken(
              sanitized.orderCode,
              matchedRow.pin_hash
            ),
            order: sanitized,
          };
        } else {
          existingOrCreatedOrder = await createPersistedReportOrder(
            body.report,
            coinCost,
            currentUnlocked
          );
        }
      }

      return NextResponse.json({
        ok: true,
        alreadyUnlocked: true,
        isAdAccount: isAdFreeSession,
        wallet: buildClientWallet(wallet),
        ...(existingOrCreatedOrder ? { order: existingOrCreatedOrder } : {}),
      });
    }

    if (!isAdFreeSession && currentCoins < coinCost) {
      return NextResponse.json(
        {
          ok: false,
          insufficientCoins: true,
          coins: currentCoins,
          requiredCoins: coinCost,
          error: `당근이 부족합니다. (보유 ${currentCoins}개 / 필요 ${coinCost}개)`,
        },
        { status: 402 }
      );
    }

    const nextCoins = isAdFreeSession ? currentCoins : currentCoins - coinCost;
    const nextUnlocked =
      body.unlockKey &&
      (action === "unlock_report" ||
        action === "unlock_today_card" ||
        action === "unlock_compat")
        ? Array.from(new Set([...currentUnlocked, body.unlockKey]))
        : currentUnlocked;

    const nextFollowUp =
      action === "exchange_chat"
        ? currentFollowUp + coinCost * 9
        : currentFollowUp;

    const updated = await updateWalletFields(wallet.wallet_id, {
      coins: nextCoins,
      unlocked_themes: nextUnlocked,
      chat_follow_up_credits: nextFollowUp,
    });

    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "당근 차감 처리에 실패했습니다." },
        { status: 500 }
      );
    }

    // 정밀 사주 리포트 해금 시 휴대폰 OTP 보호 영구 주문(saju_reports) 자동 생성
    const createdOrder =
      action === "unlock_report" && body.report
        ? await createPersistedReportOrder(body.report, coinCost, nextUnlocked)
        : null;

    return NextResponse.json({
      ok: true,
      spentCoins: isAdFreeSession ? 0 : coinCost,
      isAdAccount: isAdFreeSession,
      wallet: buildClientWallet(updated),
      ...(createdOrder ? { order: createdOrder } : {}),
    });
  } catch (err) {
    console.error("[Wallet Spend POST] Unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "당근 사용 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
