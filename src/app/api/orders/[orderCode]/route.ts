import { NextRequest, NextResponse } from "next/server";
import type { PaymentPlan, SajuReport } from "@/lib/saju-types";
import {
  authorizeOrderAccess,
  createOrderAccessToken,
  maskCustomerName,
} from "@/lib/order-security";
import {
  fetchOrderChatMessages,
  findOrderByCode,
  getSupabaseConfig,
  sanitizeOrderRow,
  type OrderDbRow,
} from "@/lib/order-db";

export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[orderCode]">
) {
  const { orderCode: rawCode } = await ctx.params;
  const orderCode = decodeURIComponent(rawCode || "").trim();
  if (!orderCode) {
    return NextResponse.json(
      { ok: false, error: "주문번호가 필요합니다." },
      { status: 400 }
    );
  }

  const { row, schemaError } = await findOrderByCode(orderCode);
  if (schemaError) {
    return NextResponse.json(
      { ok: false, error: schemaError },
      { status: 503 }
    );
  }

  if (!row) {
    return NextResponse.json(
      { ok: false, error: "해당 주문을 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const auth = authorizeOrderAccess(req, row);
  const resolvedCode = row.order_code || row.id;

  if (!auth.authorized) {
    const hasLegacyPin = Boolean(row.pin_hash && row.pin_hash !== "otp_protected");
    return NextResponse.json(
      {
        ok: false,
        error: "결과지를 열람하려면 휴대폰 6자리 문자 인증이 필요합니다.",
        requiresPhoneAuth: true,
        requiresPin: true,
        hasLegacyPin,
        orderCode: resolvedCode,
        customerNameMasked: maskCustomerName(row.user_name),
      },
      { status: 401 }
    );
  }

  const messages = await fetchOrderChatMessages(resolvedCode);
  const sanitized = sanitizeOrderRow(row);

  return NextResponse.json({
    ok: true,
    order: sanitized,
    messages,
    accessVia: auth.via,
    ...(auth.via === "legacy"
      ? { accessToken: createOrderAccessToken(resolvedCode, null) }
      : {}),
  });
}

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[orderCode]">
) {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const { orderCode: rawCode } = await ctx.params;
  const orderCode = decodeURIComponent(rawCode || "").trim();
  if (!orderCode) {
    return NextResponse.json(
      { ok: false, error: "주문번호가 필요합니다." },
      { status: 400 }
    );
  }

  const { row } = await findOrderByCode(orderCode);
  if (!row) {
    return NextResponse.json(
      { ok: false, error: "해당 주문을 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const auth = authorizeOrderAccess(req, row);
  const resolvedCode = row.order_code || row.id;
  if (!auth.authorized) {
    const hasLegacyPin = Boolean(row.pin_hash && row.pin_hash !== "otp_protected");
    return NextResponse.json(
      {
        ok: false,
        error: "결과지를 열람하려면 휴대폰 6자리 문자 인증이 필요합니다.",
        requiresPhoneAuth: true,
        requiresPin: true,
        hasLegacyPin,
        orderCode: resolvedCode,
        customerNameMasked: maskCustomerName(row.user_name),
      },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      paidPlan?: PaymentPlan;
      report?: SajuReport;
      payment?: {
        plan: PaymentPlan;
        amount: number;
        payMethod: "kakao" | "toss" | "naver" | "card";
        merchantUid: string;
      };
    };

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.paidPlan === "single" || body.paidPlan === "allinone") {
      updatePayload.paid_plan = body.paidPlan;
    }
    if (body.report) {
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

    if (!patchRes.ok) {
      return NextResponse.json(
        { ok: false, error: "주문 업데이트에 실패했습니다." },
        { status: 500 }
      );
    }

    const updatedRows = (await patchRes.json()) as OrderDbRow[];
    const updatedRow = updatedRows[0] ?? row;

    if (body.payment) {
      await fetch(`${supabaseUrl}/rest/v1/saju_payments`, {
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
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      order: sanitizeOrderRow(updatedRow),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
