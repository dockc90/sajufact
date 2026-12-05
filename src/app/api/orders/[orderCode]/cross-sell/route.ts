import { NextRequest, NextResponse } from "next/server";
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

function getMenuCarrotCost(menu: MenuCategory): number {
  return menu === "daeun" ? 2 : 1;
}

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
  const parentCodeParam = decodeURIComponent(rawParentCode || "").trim();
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
          "추가 테마를 열려면 당근 지갑 연동(휴대폰 6자리 문자 인증)이 필요합니다.",
      },
      { status: 401 }
    );
  }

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
    const childReport: SajuReport = {
      ...generated,
      id: childOrderCode,
      createdAt: new Date().toISOString(),
    };

    // 서버 원장에서 당근 선차감 + unlocked_themes 동기화
    const nextUnlocked = Array.from(
      new Set([
        ...(Array.isArray(walletRow.unlocked_themes)
          ? walletRow.unlocked_themes
          : []),
        generated.id,
        childOrderCode,
      ])
    );
    const updatedWallet = await updateWalletFields(walletRow.wallet_id, {
      coins: currentCoins - requiredCoins,
      unlocked_themes: nextUnlocked,
    });
    if (!updatedWallet) {
      return NextResponse.json(
        { ok: false, error: "당근 차감 처리에 실패했습니다. 다시 시도해 주세요." },
        { status: 500 }
      );
    }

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
      // 결과지 저장 실패 시 차감한 당근 자동 환불
      await updateWalletFields(walletRow.wallet_id, {
        coins: currentCoins,
      }).catch(() => {});
      return NextResponse.json(
        { ok: false, error: "추가 주문 생성에 실패해 당근을 자동 복구했습니다." },
        { status: 500 }
      );
    }

    const insertedRows = (await insertRes.json()) as OrderDbRow[];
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
    return NextResponse.json(
      { ok: false, error: "추가 주문 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
