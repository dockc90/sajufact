import { NextRequest, NextResponse } from "next/server";
import type { PaymentPlan, SajuReport } from "@/lib/saju-types";
import {
  authorizeOrderAccess,
  formatPhoneNumber,
  isAdminSession,
  maskCustomerName,
  normalizePhoneDigits,
} from "@/lib/order-security";
import {
  findOrderByCode,
  getSupabaseConfig,
  refreshReportDaily,
} from "@/lib/order-db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id")?.trim();
  const userQuery = searchParams.get("user");

  // 보안 규칙: 무인증 GET 검색 차단 -> POST /api/orders/lookup (JSON 본문) 강제
  if (userQuery !== null) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "개인정보 보호를 위해 GET 검색은 차단되었습니다. POST /api/orders/lookup (휴대폰 번호/주문번호 + 4자리 PIN)을 이용해 주세요.",
      },
      { status: 405 }
    );
  }

  if (!id) {
    return NextResponse.json(
      { ok: false, error: "조회할 주문번호(id)를 입력해 주세요." },
      { status: 400 }
    );
  }

  const { row, schemaError } = await findOrderByCode(id);
  if (schemaError) {
    return NextResponse.json(
      { ok: false, error: schemaError },
      { status: 503 }
    );
  }

  if (!row || !row.report_json) {
    return NextResponse.json(
      { ok: false, error: "저장된 리포트를 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const auth = authorizeOrderAccess(req, row);
  const resolvedCode = row.order_code || row.id;
  if (!auth.authorized) {
    return NextResponse.json(
      {
        ok: false,
        error: "이 결과지를 열람하려면 4자리 열람 비밀번호(PIN)가 필요합니다.",
        requiresPin: true,
        orderCode: resolvedCode,
        customerNameMasked: maskCustomerName(row.user_name),
      },
      { status: 401 }
    );
  }

  return NextResponse.json({
    ok: true,
    orderCode: resolvedCode,
    hasPin: Boolean(row.pin_hash),
    isLegacy: !row.pin_hash,
    report: refreshReportDaily({ ...row.report_json, id: resolvedCode }),
    paidPlan: row.paid_plan ?? null,
    keeperPhone: row.keeper_phone ?? "",
    createdAt: row.created_at,
    accessVia: auth.via,
  });
}

export async function PATCH(req: NextRequest) {
  // 보안 강화: 레거시 PATCH /api/reports는 관리자 세션 전용으로 제한해
  // 무결제 paidPlan 변경 및 가짜 saju_payments 삽입을 원천 차단합니다.
  if (!isAdminSession(req)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "결제·리포트 직접 수정은 허용되지 않습니다. 정상 결제 및 당근 사용 흐름을 이용해 주세요.",
      },
      { status: 403 }
    );
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json({ ok: false, skipped: true }, { status: 503 });
  }

  try {
    const body = (await req.json()) as {
      id?: string;
      paidPlan?: PaymentPlan | null;
      keeperPhone?: string;
      report?: SajuReport;
      payment?: {
        plan: PaymentPlan;
        amount: number;
        payMethod: "kakao" | "toss" | "naver" | "card";
        merchantUid: string;
      };
    };

    const targetId = body.id?.trim();
    if (!targetId) {
      return NextResponse.json(
        { ok: false, error: "Missing report id" },
        { status: 400 }
      );
    }

    const { row } = await findOrderByCode(targetId);
    if (!row) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "존재하지 않는 주문입니다. 신규 주문 생성은 POST /api/orders (휴대폰 번호 + 4자리 PIN 필수)를 이용해 주세요.",
        },
        { status: 404 }
      );
    }

    const auth = authorizeOrderAccess(req, row);
    const resolvedCode = row.order_code || row.id;
    if (!auth.authorized) {
      return NextResponse.json(
        {
          ok: false,
          error: "주문을 수정하려면 4자리 PIN 열람 토큰 인증이 필요합니다.",
          requiresPin: true,
          orderCode: resolvedCode,
          customerNameMasked: maskCustomerName(row.user_name),
        },
        { status: 401 }
      );
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.paidPlan !== undefined) updatePayload.paid_plan = body.paidPlan;
    if (body.keeperPhone !== undefined) {
      const digits = normalizePhoneDigits(body.keeperPhone);
      updatePayload.keeper_phone = digits
        ? formatPhoneNumber(digits)
        : body.keeperPhone;
      if (digits) updatePayload.phone_digits = digits;
    }
    if (body.report !== undefined) {
      updatePayload.report_json = { ...body.report, id: resolvedCode };
    }

    const patchRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_reports?id=eq.${encodeURIComponent(row.id)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: "return=representation",
        },
        body: JSON.stringify(updatePayload),
        cache: "no-store",
      }
    );

    const dbUpdated = patchRes.ok;

    let paymentLogged = false;
    if (body.payment) {
      const payRes = await fetch(`${supabaseUrl}/rest/v1/saju_payments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          report_id: row.id,
          merchant_uid: body.payment.merchantUid,
          plan: body.payment.plan,
          amount: body.payment.amount,
          pay_method: body.payment.payMethod,
          status: "paid",
        }),
        cache: "no-store",
      });
      paymentLogged = payRes.ok;
    }

    return NextResponse.json({
      ok: true,
      orderCode: resolvedCode,
      hasPin: Boolean(row.pin_hash),
      dbUpdated,
      paymentLogged,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "리포트 업데이트 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
