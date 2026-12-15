import { after, NextRequest, NextResponse } from "next/server";
import type { SajuInput, SajuReport } from "@/lib/saju-types";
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
import {
  getCanonicalReportUnlockKey,
  getMenuCarrotCost,
} from "@/lib/paywall-policy";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";
import { enhanceSajuReportWithAi } from "@/lib/saju-ai-report";
import { generateSajuReport } from "@/lib/saju-engine";
import {
  buildSafeWalletProfilePatch,
  computeCoinRollbackPatch,
  computeCoinSpendWithPromoFirst,
  findWalletById,
  findWalletByPhoneDigits,
  getWalletPromoCoins,
  isPlaceholderWalletProfile,
  mutateWalletWithOptimisticLock,
  sanitizeWalletRow,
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

export const maxDuration = 90;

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
  input?: Partial<SajuInput>;
  report?: SajuReport;
  utm?: Partial<UtmAttribution> | null;
}

const VALID_SPEND_ACTIONS = new Set<SpendAction>([
  "unlock_report",
  "unlock_today_card",
  "unlock_compat",
  "redraw_card",
  "exchange_chat",
  "spend_chat",
]);

const VALID_TODAY_CARD_UNLOCK_KEY_RE =
  /^today_card_\d{4}-\d{2}-\d{2}_[A-Za-z0-9_-]{3,80}$/;

function normalizeSajuInputFromSpend(
  body: SpendRequestBody,
  wallet: WalletDbRow
): SajuInput | null {
  const src = body.input ?? body.report?.input;
  if (!src) return null;
  return {
    name: (src.name || wallet.user_name || "고객").trim().slice(0, 20) || "고객",
    gender: src.gender === "male" ? "male" : "female",
    birthDate: src.birthDate || wallet.birth_date || "1996-05-14",
    calendarType: src.calendarType === "lunar" ? "lunar" : "solar",
    birthHour: src.birthHour || wallet.birth_hour || "unknown",
    birthRegion: src.birthRegion || "서울",
    worry: src.worry || "wealth",
    menu: src.menu || "lifetime",
    partnerName: src.partnerName?.slice(0, 20),
    partnerBirthDate: src.partnerBirthDate,
    partnerBirthHour: src.partnerBirthHour || "unknown",
    partnerGender: src.partnerGender,
    partnerRelation: src.partnerRelation?.slice(0, 20),
  };
}

function resolveServerSpendCost(
  action: SpendAction,
  body: SpendRequestBody,
  canonicalInput: SajuInput | null
): number {
  switch (action) {
    case "exchange_chat": {
      const rawQty = Number(body.exchangeQty ?? 1);
      return Number.isFinite(rawQty)
        ? Math.max(1, Math.min(30, Math.trunc(rawQty)))
        : 1;
    }
    case "unlock_report": {
      const menu = canonicalInput?.menu ?? body.report?.input?.menu ?? "lifetime";
      return Math.max(1, getMenuCarrotCost(menu));
    }
    case "unlock_today_card":
    case "unlock_compat":
    case "redraw_card":
    case "spend_chat":
    default:
      return 1;
  }
}

export async function POST(req: NextRequest) {
  let pendingRollback: {
    walletId: string;
    coinCost: number;
    spentPromoCoins: number;
    unlockKey: string | null;
  } | null = null;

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
          error:
            "당근을 사용하려면 당근을 충전하거나 기존 지갑(휴대폰 인증)을 불러와 주세요.",
        },
        { status: 401 }
      );
    }

    let body: SpendRequestBody;
    try {
      body = (await req.json()) as SpendRequestBody;
    } catch {
      return NextResponse.json(
        { ok: false, error: "당근 사용 요청 본문(JSON)이 올바르지 않습니다." },
        { status: 400 }
      );
    }
    const action = body.action;
    if (!action || !VALID_SPEND_ACTIONS.has(action)) {
      return NextResponse.json(
        { ok: false, error: "유효한 차감 액션이 필요합니다." },
        { status: 400 }
      );
    }

    const currentCoins = Math.max(0, Number(wallet.coins ?? 0));
    const currentUnlocked = Array.isArray(wallet.unlocked_themes)
      ? wallet.unlocked_themes
      : [];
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

    // unlock_report / unlock_compat는 서버에서 입력값으로 표준 사주·궁합 리포트를 재산출해
    // AI 정밀 해설 생성 및 기존 unlockKey 재사용 우회를 안전하게 처리합니다.
    const rawCanonicalInput =
      action === "unlock_report" || action === "unlock_compat"
        ? normalizeSajuInputFromSpend(body, wallet)
        : null;
    const canonicalInput: SajuInput | null =
      rawCanonicalInput && action === "unlock_compat"
        ? { ...rawCanonicalInput, menu: "compatibility" }
        : rawCanonicalInput;

    if (action === "unlock_report" && !canonicalInput) {
      return NextResponse.json(
        { ok: false, error: "리포트 해금에 필요한 사주 입력 정보가 누락되었습니다." },
        { status: 400 }
      );
    }

    // 1당근 액션(unlock_today_card / unlock_compat)에 임의 sf-* 키를 주입해
    // 2당근 대운 리포트를 1당근으로 우회 해금하는 공격 원천 차단
    const rawUnlockKey = body.unlockKey?.trim();
    if (action === "unlock_today_card") {
      if (!rawUnlockKey || !VALID_TODAY_CARD_UNLOCK_KEY_RE.test(rawUnlockKey)) {
        return NextResponse.json(
          { ok: false, error: "유효한 오늘의 행운카드 해금 키가 필요합니다." },
          { status: 400 }
        );
      }
    }
    if (action === "unlock_compat") {
      if (rawUnlockKey && !rawUnlockKey.startsWith("compat-")) {
        return NextResponse.json(
          { ok: false, error: "유효한 인연 궁합 해금 키가 필요합니다." },
          { status: 400 }
        );
      }
    }

    const baseGeneratedReport = canonicalInput
      ? generateSajuReport(canonicalInput)
      : null;

    const effectiveUnlockKey =
      action === "unlock_report" && canonicalInput && baseGeneratedReport
        ? getCanonicalReportUnlockKey(canonicalInput, baseGeneratedReport.id)
        : action === "unlock_today_card"
          ? rawUnlockKey
          : action === "unlock_compat"
            ? rawUnlockKey ||
              (baseGeneratedReport ? `compat-${baseGeneratedReport.id}` : undefined)
            : undefined;

    const generateFinalReportForUnlock = async (): Promise<SajuReport | null> => {
      if (!canonicalInput || !baseGeneratedReport) {
        return body.report ?? null;
      }
      if (canonicalInput.menu === "today") {
        return baseGeneratedReport;
      }
      const { report } = await enhanceSajuReportWithAi(
        canonicalInput,
        baseGeneratedReport,
        { operation: "analyze" }
      );
      return report;
    };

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
      // 동시 해금 경합으로 다른 리포트 해금 키가 유실되지 않도록 낙관적 락으로 orderCode만 안전하게 병합
      const syncUnlockedOrder = async () => {
        await mutateWalletWithOptimisticLock(wallet.wallet_id, (cur) => {
          const curThemes = Array.isArray(cur.unlocked_themes)
            ? cur.unlocked_themes
            : unlockedThemesSnapshot;
          if (curThemes.includes(orderCode)) {
            return { proceed: false, reason: "already_present" };
          }
          return {
            proceed: true,
            patch: {
              unlocked_themes: Array.from(new Set([...curThemes, orderCode])),
            },
          };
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

    // 서버 고정 단가 테이블 강제 적용 (클라이언트 body.cost 무시)
    const coinCost = resolveServerSpendCost(action, body, canonicalInput);

    // 낙관적 락(WHERE wallet_id = ? AND coins = ?)으로 동시 차감(더블 스펜딩) 및 충전 경합 유실 방지
    const spendAttempt = await mutateWalletWithOptimisticLock<{
      alreadyUnlocked?: boolean;
      coins?: number;
      nextUnlocked?: string[];
      spentPromoCoins?: number;
    }>(wallet.wallet_id, (latestWallet) => {
      const latestCoins = Math.max(0, Math.trunc(Number(latestWallet.coins ?? 0)));
      const latestUnlocked = Array.isArray(latestWallet.unlocked_themes)
        ? latestWallet.unlocked_themes
        : [];
      const latestFollowUp = Math.max(
        0,
        Number(latestWallet.chat_follow_up_credits ?? 0)
      );

      if (
        (action === "unlock_report" ||
          action === "unlock_today_card" ||
          action === "unlock_compat") &&
        effectiveUnlockKey &&
        latestUnlocked.includes(effectiveUnlockKey)
      ) {
        return {
          proceed: false,
          reason: "already_unlocked",
          meta: { alreadyUnlocked: true, nextUnlocked: latestUnlocked },
        };
      }

      if (!isAdFreeSession && latestCoins < coinCost) {
        return {
          proceed: false,
          reason: "insufficient_coins",
          meta: { coins: latestCoins },
        };
      }

      const spentCalc = isAdFreeSession
        ? {
            nextCoins: latestCoins,
            nextPromoCoins: getWalletPromoCoins(latestWallet),
            spentPromoCoins: 0,
            spentPaidCoins: 0,
          }
        : computeCoinSpendWithPromoFirst(latestWallet, coinCost);
      const nextCoins = spentCalc.nextCoins;
      const nextUnlocked =
        effectiveUnlockKey &&
        (action === "unlock_report" ||
          action === "unlock_today_card" ||
          action === "unlock_compat")
          ? Array.from(new Set([...latestUnlocked, effectiveUnlockKey]))
          : latestUnlocked;

      // exchange_chat 및 레거시 spend_chat 모두 서버 원장에 당근 1개당 9회 수다 크레딧을 정확히 적립
      const nextFollowUp =
        action === "exchange_chat"
          ? latestFollowUp + coinCost * 9
          : action === "spend_chat"
            ? latestFollowUp + 9
            : latestFollowUp;

      // 지갑이 아직 임시 기본 프로필("달토회원" / 1996-05-14)인 경우 최초 리포트 해금 입력값으로 자동 보정
      // (이미 본인 실제 프로필이 저장된 지갑은 친구/가족 리포트 해금 시 덮어쓰지 않음)
      const backfillProfilePatch =
        action === "unlock_report" &&
        canonicalInput &&
        isPlaceholderWalletProfile(latestWallet)
          ? buildSafeWalletProfilePatch(canonicalInput)
          : null;

      return {
        proceed: true,
        patch: {
          coins: nextCoins,
          promo_coins: spentCalc.nextPromoCoins,
          unlocked_themes: nextUnlocked,
          chat_follow_up_credits: nextFollowUp,
          ...(backfillProfilePatch ?? {}),
        },
        meta: { nextUnlocked, spentPromoCoins: spentCalc.spentPromoCoins },
      };
    });

    if (!spendAttempt.ok && spendAttempt.reason === "already_unlocked") {
      const latestWallet = spendAttempt.wallet ?? wallet;
      const latestUnlocked = Array.isArray(latestWallet.unlocked_themes)
        ? latestWallet.unlocked_themes
        : currentUnlocked;
      let existingOrCreatedOrder: {
        orderCode: string;
        accessToken: string;
        order: ReturnType<typeof sanitizeOrderRow>;
      } | null = null;
      let resolvedReport: SajuReport | null = null;

      if (action === "unlock_report" && canonicalInput && resolvedPhoneDigits) {
        const existingOrders = await findOrdersByPhoneDigits(
          resolvedPhoneDigits
        ).catch(() => []);
        const targetMenu = canonicalInput.menu || "lifetime";
        const targetName = canonicalInput.name.slice(0, 20);
        const targetBirth = canonicalInput.birthDate || "";
        const targetPartnerName = (canonicalInput.partnerName || "").trim();
        const targetPartnerBirth = (canonicalInput.partnerBirthDate || "").trim();
        const targetPartnerRel = (canonicalInput.partnerRelation || "연인").trim();
        const matchedRow = existingOrders.find((row) => {
          if (
            row.menu !== targetMenu ||
            row.user_name !== targetName ||
            row.birth_date !== targetBirth ||
            row.gender !== canonicalInput.gender ||
            row.calendar_type !== canonicalInput.calendarType ||
            (row.birth_hour || "unknown") !==
              (canonicalInput.birthHour || "unknown")
          ) {
            return false;
          }
          if (targetMenu === "compatibility") {
            const rowInput = row.report_json?.input;
            const rowCompat = row.report_json?.compatibility;
            const rowPartnerName = (
              rowInput?.partnerName ||
              rowCompat?.partnerName ||
              ""
            ).trim();
            const rowPartnerBirth = (
              rowInput?.partnerBirthDate ||
              rowCompat?.partnerBirthDate ||
              ""
            ).trim();
            const rowPartnerRel = (
              rowInput?.partnerRelation ||
              rowCompat?.relationLabel ||
              "연인"
            ).trim();
            return (
              rowPartnerName === targetPartnerName &&
              rowPartnerBirth === targetPartnerBirth &&
              rowPartnerRel === targetPartnerRel
            );
          }
          return true;
        });
        if (matchedRow) {
          const sanitized = sanitizeOrderRow(matchedRow);
          resolvedReport = sanitized.report;
          existingOrCreatedOrder = {
            orderCode: sanitized.orderCode,
            accessToken: createOrderAccessToken(
              sanitized.orderCode,
              matchedRow.pin_hash
            ),
            order: sanitized,
          };
        } else {
          const aiReport = await generateFinalReportForUnlock();
          if (aiReport) {
            existingOrCreatedOrder = await createPersistedReportOrder(
              aiReport,
              0,
              latestUnlocked
            );
            resolvedReport = existingOrCreatedOrder?.order.report ?? aiReport;
          }
        }
      } else if (action === "unlock_compat" && canonicalInput) {
        const aiCompatReport = await generateFinalReportForUnlock();
        if (aiCompatReport) {
          resolvedReport = aiCompatReport;
        }
      }

      return NextResponse.json({
        ok: true,
        alreadyUnlocked: true,
        isAdAccount: isAdFreeSession,
        wallet: buildClientWallet(latestWallet),
        ...(resolvedReport ? { report: resolvedReport } : {}),
        ...(resolvedReport?.compatibility
          ? { compatibility: resolvedReport.compatibility }
          : {}),
        ...(existingOrCreatedOrder ? { order: existingOrCreatedOrder } : {}),
      });
    }

    if (!spendAttempt.ok && spendAttempt.reason === "insufficient_coins") {
      const latestCoins = spendAttempt.meta?.coins ?? currentCoins;
      return NextResponse.json(
        {
          ok: false,
          insufficientCoins: true,
          coins: latestCoins,
          requiredCoins: coinCost,
          error: `당근이 부족합니다. (보유 ${latestCoins}개 / 필요 ${coinCost}개)`,
        },
        { status: 402 }
      );
    }

    if (!spendAttempt.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            spendAttempt.reason === "conflict"
              ? "동시 요청이 감지되어 잠시 보류되었습니다. 다시 한 번 눌러 주세요."
              : "당근 차감 처리에 실패했습니다.",
        },
        { status: spendAttempt.reason === "conflict" ? 409 : 500 }
      );
    }

    const updated = spendAttempt.wallet;
    const nextUnlocked = spendAttempt.meta?.nextUnlocked ?? currentUnlocked;

    if (!isAdFreeSession && coinCost > 0) {
      pendingRollback = {
        walletId: wallet.wallet_id,
        coinCost,
        spentPromoCoins: spendAttempt.meta?.spentPromoCoins ?? 0,
        unlockKey: effectiveUnlockKey || null,
      };
    }

    // 정밀 사주 리포트 해금 시 서버에서 AI 정밀 해설을 생성해 영구 주문(saju_reports)에 저장
    let finalReport: SajuReport | null = null;
    let createdOrder: {
      orderCode: string;
      accessToken: string;
      order: ReturnType<typeof sanitizeOrderRow>;
    } | null = null;

    if (action === "unlock_compat" && canonicalInput) {
      finalReport = await generateFinalReportForUnlock();
    } else if (action === "unlock_report" && (canonicalInput || body.report)) {
      finalReport = await generateFinalReportForUnlock();
      if (finalReport) {
        const { supabaseUrl, supabaseKey } = getSupabaseConfig();
        if (supabaseUrl && supabaseKey) {
          createdOrder = await createPersistedReportOrder(
            finalReport,
            coinCost,
            nextUnlocked
          );
          if (!createdOrder) {
            // DB 주문 저장 실패 시 낙관적 락으로 차감 당근(+coinCost) 복구 및 해금 키 제거 (동시 충전분 보존)
            if (pendingRollback) {
              const rb = pendingRollback;
              pendingRollback = null;
              await mutateWalletWithOptimisticLock(rb.walletId, (cur) => {
                const coinRollback = computeCoinRollbackPatch(
                  cur,
                  rb.coinCost,
                  rb.spentPromoCoins
                );
                const curThemes = Array.isArray(cur.unlocked_themes)
                  ? cur.unlocked_themes
                  : [];
                return {
                  proceed: true,
                  patch: {
                    ...coinRollback,
                    unlocked_themes: rb.unlockKey
                      ? curThemes.filter((k) => k !== rb.unlockKey)
                      : curThemes,
                  },
                };
              }).catch(() => {});
            }
            return NextResponse.json(
              {
                ok: false,
                error:
                  "결과지 저장 중 오류가 발생해 차감된 당근을 자동으로 복구했습니다. 잠시 후 다시 시도해 주세요.",
              },
              { status: 500 }
            );
          }
        }
      }
    }

    pendingRollback = null;

    const responseReport = createdOrder?.order.report ?? finalReport;

    return NextResponse.json({
      ok: true,
      spentCoins: isAdFreeSession ? 0 : coinCost,
      isAdAccount: isAdFreeSession,
      wallet: buildClientWallet(updated),
      ...(responseReport ? { report: responseReport } : {}),
      ...(responseReport?.compatibility
        ? { compatibility: responseReport.compatibility }
        : {}),
      ...(createdOrder ? { order: createdOrder } : {}),
    });
  } catch (err) {
    console.error("[Wallet Spend POST] Unhandled error:", err);
    if (pendingRollback) {
      const rb = pendingRollback;
      pendingRollback = null;
      await mutateWalletWithOptimisticLock(rb.walletId, (cur) => {
        const coinRollback = computeCoinRollbackPatch(
          cur,
          rb.coinCost,
          rb.spentPromoCoins
        );
        const curThemes = Array.isArray(cur.unlocked_themes)
          ? cur.unlocked_themes
          : [];
        return {
          proceed: true,
          patch: {
            ...coinRollback,
            unlocked_themes: rb.unlockKey
              ? curThemes.filter((k) => k !== rb.unlockKey)
              : curThemes,
          },
        };
      }).catch(() => {});
      return NextResponse.json(
        {
          ok: false,
          error:
            "처리 중 예외가 발생해 차감된 당근을 자동으로 복구했습니다. 잠시 후 다시 시도해 주세요.",
        },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { ok: false, error: "당근 사용 요청 처리 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
