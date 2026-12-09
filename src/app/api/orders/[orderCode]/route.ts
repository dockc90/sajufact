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
import { safeDecodeURIComponent } from "@/lib/utils";

export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[orderCode]">
) {
  const { orderCode: rawCode } = await ctx.params;
  const orderCode = safeDecodeURIComponent(rawCode);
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
        error: "결과지를 열람하려면 휴대폰 6자리 인증이 필요합니다.",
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
  const orderCode = safeDecodeURIComponent(rawCode);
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
        error: "결과지를 열람하려면 휴대폰 6자리 인증이 필요합니다.",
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
      compatibility?: SajuReport["compatibility"];
      payment?: {
        plan: PaymentPlan;
        amount: number;
        payMethod: "kakao" | "toss" | "naver" | "card";
        merchantUid: string;
      };
    };

    const isAdmin = auth.via === "admin";
    // 보안 강화: 일반 고객은 paidPlan 임의 업그레이드 및 saju_payments 직접 기록 원천 차단
    if (!isAdmin && (body.paidPlan !== undefined || body.payment !== undefined)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "결제 상태 및 유료 플랜은 서버 당근 차감/결제 검증을 통해서만 변경할 수 있습니다.",
        },
        { status: 403 }
      );
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (isAdmin) {
      if (body.paidPlan === "single" || body.paidPlan === "allinone") {
        updatePayload.paid_plan = body.paidPlan;
      }
      if (body.report) {
        updatePayload.report_json = { ...body.report, id: resolvedCode };
      }
    } else {
      // 일반 고객은 기존 주문 리포트에 추가 궁합(compatibility) 병합만 허용 (원본 본문 변조 차단)
      const incomingCompat = body.compatibility ?? body.report?.compatibility;
      if (
        !incomingCompat ||
        typeof incomingCompat !== "object" ||
        typeof incomingCompat.partnerName !== "string" ||
        !incomingCompat.partnerName.trim()
      ) {
        return NextResponse.json(
          { ok: false, error: "허용된 수정 항목(궁합 정보)이 없습니다." },
          { status: 400 }
        );
      }
      updatePayload.report_json = {
        ...row.report_json,
        id: resolvedCode,
        compatibility: incomingCompat,
      };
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

    if (isAdmin && body.payment) {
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
