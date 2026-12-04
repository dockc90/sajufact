import { NextRequest, NextResponse } from "next/server";
import { generateSajuReport } from "@/lib/saju-engine";
import type { MenuCategory, PaymentPlan, SajuInput, SajuReport } from "@/lib/saju-types";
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

/**
 * 추가 주문(교차판매) 전용 엔드포인트:
 * 기존 주문의 생년월일·휴대폰 번호·pin_hash를 자동 승계하고 새 주문번호 + 새 accessToken을 발급합니다.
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

  try {
    const body = (await req.json()) as {
      menu?: MenuCategory;
      paidPlan?: PaymentPlan;
      amount?: number;
      payMethod?: "kakao" | "toss" | "naver" | "card";
      partnerName?: string;
      partnerBirthDate?: string;
      partnerBirthHour?: string;
      partnerGender?: "female" | "male";
      partnerRelation?: string;
    };

    const menu: MenuCategory = body.menu || "newyear2027";
    const paidPlan: PaymentPlan =
      body.paidPlan === "single" ? "single" : "allinone";
    const payMethod: "kakao" | "toss" | "naver" | "card" =
      body.payMethod === "toss" ||
      body.payMethod === "naver" ||
      body.payMethod === "card"
        ? body.payMethod
        : "kakao";
    const amount =
      typeof body.amount === "number" && body.amount >= 0
        ? Math.round(body.amount)
        : 990;

    const childInput: SajuInput = {
      name: parentRow.user_name,
      gender: parentRow.gender,
      birthDate: parentRow.birth_date,
      calendarType: parentRow.calendar_type,
      birthHour: parentRow.birth_hour,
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

    const inheritedDigits = normalizePhoneDigits(
      parentRow.phone_digits || parentRow.keeper_phone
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
      amount,
      pay_method: payMethod,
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
      return NextResponse.json(
        { ok: false, error: "추가 주문 생성에 실패했습니다." },
        { status: 500 }
      );
    }

    const insertedRows = (await insertRes.json()) as OrderDbRow[];
    const savedRow = insertedRows[0] ?? (insertPayload as unknown as OrderDbRow);

    await fetch(`${supabaseUrl}/rest/v1/saju_payments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        report_id: childOrderCode,
        merchant_uid: `sf-cs-${childOrderCode}-${Date.now()}`,
        plan: paidPlan,
        amount,
        pay_method: payMethod,
        status: "paid",
      }),
      cache: "no-store",
    }).catch(() => {});

    const accessToken = createOrderAccessToken(childOrderCode, inheritedPinHash);
    return NextResponse.json(
      {
        ok: true,
        orderCode: childOrderCode,
        parentOrderCode,
        accessToken,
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
