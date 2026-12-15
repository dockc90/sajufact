import { NextRequest, NextResponse } from "next/server";
import { getMenuCarrotCost } from "@/lib/paywall-policy";
import { enhanceSajuReportWithAi } from "@/lib/saju-ai-report";
import { generateSajuReport } from "@/lib/saju-engine";
import type {
  MenuCategory,
  PaymentPlan,
  SajuInput,
  SajuReport,
} from "@/lib/saju-types";
import {
  authorizeOrderAccess,
  createOrderAccessToken,
  formatPhoneNumber,
  generateOrderCode,
  maskCustomerName,
  normalizePhoneDigits,
} from "@/lib/order-security";
import {
  findOrderByCode,
  getSupabaseConfig,
  sanitizeOrderRow,
  type OrderDbRow,
} from "@/lib/order-db";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";
import {
  computeCoinRollbackPatch,
  computeCoinSpendWithPromoFirst,
  findWalletById,
  findWalletByPhoneDigits,
  mutateWalletWithOptimisticLock,
  sanitizeWalletRow,
  type WalletDbRow,
} from "@/lib/wallet-db";
import {
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";
import { safeDecodeURIComponent } from "@/lib/utils";

export const maxDuration = 90;

/**
 * 추가 주문(교차판매) 전용 엔드포인트:
 * - 기존 주문 접근 인가 + 휴대폰 당근 지갑 인증(180일 OTP 쿠키 또는 X-Wallet-Token) 필수
 * - 실제 보유 당근(대운 2개, 그 외 1개)을 서버에서 검증·차감한 뒤에만 새 결과지 발급
 * - 매출 이중 집계를 막기 위해 saju_payments에 가짜 현금 결제 행을 추가하지 않는다
 */
export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[orderCode]/cross-sell">
) {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const { orderCode: rawParentCode } = await ctx.params;
  const parentCodeParam = safeDecodeURIComponent(rawParentCode);
  if (!parentCodeParam) {
    return NextResponse.json(
      { ok: false, error: "기준 주문번호가 필요합니다." },
      { status: 400 }
    );
  }

  const { row: parentRow } = await findOrderByCode(parentCodeParam);
  if (!parentRow) {
    return NextResponse.json(
      { ok: false, error: "기준 주문을 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const auth = authorizeOrderAccess(req, parentRow);
  const parentOrderCode = parentRow.order_code || parentRow.id;
  if (!auth.authorized) {
    return NextResponse.json(
      {
        ok: false,
        error: "추가 주문을 진행하려면 기존 주문 인증이 필요합니다.",
        requiresPin: true,
        orderCode: parentOrderCode,
        customerNameMasked: maskCustomerName(parentRow.user_name),
      },
      { status: 401 }
    );
  }

  // 휴대폰 당근 지갑 인증 확인 (실제 잔액 차감용)
  let walletRow: WalletDbRow | null = null;
  const phoneSession = getPhoneSessionFromRequest(req);
  if (phoneSession) {
    walletRow = await findWalletByPhoneDigits(phoneSession.phoneDigits);
  }
  if (!walletRow) {
    const headerToken = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
    if (headerToken) {
      const subjectWalletId = parseWalletTokenSubject(headerToken);
      if (subjectWalletId) {
        const existing = await findWalletById(subjectWalletId);
        if (
          existing &&
          existing.pin_hash &&
          verifyWalletAccessToken(
            headerToken,
            existing.wallet_id,
            existing.pin_hash
          )
        ) {
          walletRow = existing;
        }
      }
    }
  }

  if (!walletRow) {
    return NextResponse.json(
      {
        ok: false,
        requiresWalletAuth: true,
        error:
          "추가 테마를 열려면 바로 당근을 충전하거나 기존 지갑을 불러와 주세요.",
      },
      { status: 401 }
    );
  }

  let pendingRollback: {
    walletId: string;
    requiredCoins: number;
    spentPromoCoins: number;
    unlockKeys: string[];
  } | null = null;

  try {
    const body = (await req.json()) as {
      menu?: MenuCategory;
      paidPlan?: PaymentPlan;
      partnerName?: string;
      partnerBirthDate?: string;
      partnerBirthHour?: string;
      partnerGender?: "female" | "male";
      partnerRelation?: string;
    };

    const menu: MenuCategory = body.menu || "newyear2027";
    const paidPlan: PaymentPlan =
      body.paidPlan === "single" ? "single" : "allinone";
    const requiredCoins = getMenuCarrotCost(menu);
    const currentCoins = Math.max(0, Number(walletRow.coins ?? 0));

    if (currentCoins < requiredCoins) {
      return NextResponse.json(
        {
          ok: false,
          insufficientCoins: true,
          requiredCoins,
          coins: currentCoins,
          error: `보유 당근이 부족해요 (필요: 🥕 ${requiredCoins}개 · 보유: 🥕 ${currentCoins}개). 당근 충전 후 바로 열 수 있어요.`,
        },
        { status: 402 }
      );
    }

    const childInput: SajuInput = {
      name: parentRow.user_name,
      gender: parentRow.gender,
      birthDate: parentRow.birth_date,
      calendarType: parentRow.calendar_type,
      birthHour: parentRow.birth_hour,
      birthRegion: parentRow.report_json?.input?.birthRegion || "서울",
      worry: (parentRow.worry as SajuInput["worry"]) || "wealth",
      menu,
      partnerName: body.partnerName?.slice(0, 20),
      partnerBirthDate: body.partnerBirthDate,
      partnerBirthHour: body.partnerBirthHour || "unknown",
      partnerGender: body.partnerGender,
      partnerRelation: body.partnerRelation?.slice(0, 20),
    };

    const childOrderCode = generateOrderCode();
    const generated = generateSajuReport(childInput);
    const enhancedChild =
      menu === "today" || menu === "compatibility"
        ? generated
        : (
            await enhanceSajuReportWithAi(childInput, generated, {
              operation: "analyze",
              orderCode: childOrderCode,
            })
          ).report;
    const childReport: SajuReport = {
      ...enhancedChild,
      id: childOrderCode,
      createdAt: new Date().toISOString(),
    };

    // 서버 원장에서 낙관적 락으로 당근 선차감 + unlocked_themes 동기화
    const spendRes = await mutateWalletWithOptimisticLock<{
      coins?: number;
      spentPromoCoins?: number;
    }>(
      walletRow.wallet_id,
      (latest) => {
        const latestCoins = Math.max(0, Math.trunc(Number(latest.coins ?? 0)));
        if (latestCoins < requiredCoins) {
          return {
            proceed: false,
            reason: "insufficient_coins",
            meta: { coins: latestCoins },
          };
        }
        const spentCalc = computeCoinSpendWithPromoFirst(latest, requiredCoins);
        const nextUnlocked = Array.from(
          new Set([
            ...(Array.isArray(latest.unlocked_themes)
              ? latest.unlocked_themes
              : []),
            generated.id,
            childOrderCode,
          ])
        );
        return {
          proceed: true,
          patch: {
            coins: spentCalc.nextCoins,
            promo_coins: spentCalc.nextPromoCoins,
            unlocked_themes: nextUnlocked,
          },
          meta: { spentPromoCoins: spentCalc.spentPromoCoins },
        };
      }
    );

    if (!spendRes.ok && spendRes.reason === "insufficient_coins") {
      const latestCoins = spendRes.meta?.coins ?? currentCoins;
      return NextResponse.json(
        {
          ok: false,
          insufficientCoins: true,
          requiredCoins,
          coins: latestCoins,
          error: `보유 당근이 부족해요 (필요: 🥕 ${requiredCoins}개 · 보유: 🥕 ${latestCoins}개). 당근 충전 후 바로 열 수 있어요.`,
        },
        { status: 402 }
      );
    }

    if (!spendRes.ok) {
      return NextResponse.json(
        { ok: false, error: "당근 차감 처리에 실패했습니다. 다시 시도해 주세요." },
        { status: spendRes.reason === "conflict" ? 409 : 500 }
      );
    }
    const updatedWallet = spendRes.wallet;
    pendingRollback = {
      walletId: walletRow.wallet_id,
      requiredCoins,
      spentPromoCoins: spendRes.meta?.spentPromoCoins ?? 0,
      unlockKeys: [generated.id, childOrderCode],
    };

    const inheritedDigits = normalizePhoneDigits(
      walletRow.phone_digits ||
        parentRow.phone_digits ||
        parentRow.keeper_phone
    );
    const inheritedPhone = inheritedDigits
      ? formatPhoneNumber(inheritedDigits)
      : parentRow.keeper_phone || null;
    const inheritedPinHash = parentRow.pin_hash ?? null;

    const nowIso = new Date().toISOString();
    const insertPayload = {
      id: childOrderCode,
      order_code: childOrderCode,
      user_name: childInput.name,
      gender: childInput.gender,
      birth_date: childInput.birthDate,
      calendar_type: childInput.calendarType,
      birth_hour: childInput.birthHour,
      worry: childInput.worry,
      menu: childInput.menu,
      dominant_element: childReport.dominantElement,
      report_json: childReport,
      paid_plan: paidPlan,
      keeper_phone: inheritedPhone,
      phone_digits: inheritedDigits || null,
      pin_hash: inheritedPinHash,
      parent_order_code: parentOrderCode,
      order_status: "paid",
      amount: requiredCoins * 990,
      pay_method: "carrot",
      created_at: nowIso,
      updated_at: nowIso,
    };

    const insertRes = await fetch(`${supabaseUrl}/rest/v1/saju_reports`, {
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

    if (!insertRes.ok) {
      if (pendingRollback) {
        const rb = pendingRollback;
        pendingRollback = null;
        await mutateWalletWithOptimisticLock(rb.walletId, (cur) => ({
          proceed: true,
          patch: {
            ...computeCoinRollbackPatch(cur, rb.requiredCoins, rb.spentPromoCoins),
            unlocked_themes: (Array.isArray(cur.unlocked_themes)
              ? cur.unlocked_themes
              : []
            ).filter((k) => !rb.unlockKeys.includes(k)),
          },
        })).catch(() => {});
      }
      return NextResponse.json(
        { ok: false, error: "추가 주문 생성에 실패해 당근을 자동 복구했습니다." },
        { status: 500 }
      );
    }

    const insertedRows = (await insertRes.json()) as OrderDbRow[];
    pendingRollback = null;
    const savedRow =
      insertedRows[0] ?? (insertPayload as unknown as OrderDbRow);

    const accessToken = createOrderAccessToken(childOrderCode, inheritedPinHash);
    return NextResponse.json(
      {
        ok: true,
        orderCode: childOrderCode,
        parentOrderCode,
        accessToken,
        spentCoins: requiredCoins,
        wallet: sanitizeWalletRow(updatedWallet),
        order: sanitizeOrderRow(savedRow),
      },
      { status: 201 }
    );
  } catch {
    if (pendingRollback) {
      const rb = pendingRollback;
      pendingRollback = null;
      await mutateWalletWithOptimisticLock(rb.walletId, (cur) => ({
        proceed: true,
        patch: {
          ...computeCoinRollbackPatch(cur, rb.requiredCoins, rb.spentPromoCoins),
          unlocked_themes: (Array.isArray(cur.unlocked_themes)
            ? cur.unlocked_themes
            : []
          ).filter((k) => !rb.unlockKeys.includes(k)),
        },
      })).catch(() => {});
      return NextResponse.json(
        { ok: false, error: "추가 주문 처리 중 오류가 발생해 당근을 자동 복구했습니다." },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { ok: false, error: "추가 주문 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
