import { after, NextRequest, NextResponse } from "next/server";
import { enhanceSajuReportWithAi } from "@/lib/saju-ai-report";
import { generateSajuReport } from "@/lib/saju-engine";

export const maxDuration = 90;
import type { PaymentPlan, SajuInput, SajuReport } from "@/lib/saju-types";
import {
  authorizeOrderAccess,
  createOrderAccessToken,
  formatPhoneNumber,
  generateOrderCode,
  hashPin,
  isValidPhoneDigits,
  isValidPin,
  maskCustomerName,
  normalizePhoneDigits,
} from "@/lib/order-security";
import {
  ADMIN_COOKIE_NAME,
  verifyAdminCookieToken,
} from "@/lib/admin-auth";
import {
  findOrderByCode,
  getSupabaseConfig,
  sanitizeOrderRow,
  type OrderDbRow,
} from "@/lib/order-db";

interface CreateOrderBody {
  report?: SajuReport;
  input?: Partial<SajuInput>;
  paidPlan?: PaymentPlan;
  phone?: string;
  pin?: string;
  parentOrderCode?: string;
  amount?: number;
  payMethod?: "kakao" | "toss" | "naver" | "card";
  merchantUid?: string;
}

/**
 * 무인증 GET 주문 조회 차단 -> POST /api/orders/lookup 사용 강제
 */
export async function GET() {
  return NextResponse.json(
    {
      ok: false,
      error: "주문 조회는 POST /api/orders/lookup (JSON 본문)을 이용해 주세요.",
    },
    { status: 405 }
  );
}

export async function POST(req: NextRequest) {
  // 보안 강화: 일반 사용자 유료 주문 생성은 반드시 서버 당근 차감(/api/wallet/spend)을 통해서만 허용.
  // 레거시 POST /api/orders 직접 호출은 관리자 세션 쿠키가 있을 때만 허용해 무결제 주문 위조를 원천 차단한다.
  const adminToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminCookieToken(adminToken)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "결제 검증 없이 직접 주문을 생성할 수 없습니다. 당근 충전 후 결과지 열기(/api/wallet/spend)를 이용해 주세요.",
      },
      { status: 403 }
    );
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as CreateOrderBody;
    const paidPlan: PaymentPlan =
      body.paidPlan === "single" ? "single" : "allinone";
    const payMethod: "kakao" | "toss" | "naver" | "card" =
      body.payMethod === "toss" ||
      body.payMethod === "naver" ||
      body.payMethod === "card"
        ? body.payMethod
        : "kakao";
    const amount =
      typeof body.amount === "number" && Number.isFinite(body.amount) && body.amount >= 0
        ? Math.round(body.amount)
        : paidPlan === "allinone"
          ? 2900
          : 990;

    let pinHash: string | null = null;
    let phoneDigits = normalizePhoneDigits(body.phone);
    let formattedPhone = phoneDigits ? formatPhoneNumber(phoneDigits) : "";
    let parentOrderCode: string | null = null;
    let parentRow: OrderDbRow | null = null;

    // 교차판매(추가 주문): 부모 주문의 인증 확인 + pin_hash / 휴대폰 번호 자동 승계
    if (body.parentOrderCode?.trim()) {
      const parentCode = body.parentOrderCode.trim();
      const foundParent = await findOrderByCode(parentCode);
      if (!foundParent.row) {
        return NextResponse.json(
          { ok: false, error: "기준이 되는 기존 주문을 찾을 수 없습니다." },
          { status: 404 }
        );
      }

      parentRow = foundParent.row;
      const auth = authorizeOrderAccess(req, parentRow);
      if (!auth.authorized) {
        return NextResponse.json(
          {
            ok: false,
            error: "추가 주문을 진행하려면 기존 주문의 열람 인증이 필요합니다.",
            requiresPin: true,
            orderCode: parentRow.order_code || parentRow.id,
            customerNameMasked: maskCustomerName(parentRow.user_name),
          },
          { status: 401 }
        );
      }

      parentOrderCode = parentRow.order_code || parentRow.id;
      pinHash = parentRow.pin_hash ?? null;

      // 부모가 레거시(PIN 미설정)이면서 새 PIN을 함께 입력한 경우 해싱 적용
      if (!pinHash && body.pin) {
        if (!isValidPin(body.pin)) {
          return NextResponse.json(
            { ok: false, error: "열람 비밀번호는 숫자 4자리로 입력해 주세요." },
            { status: 400 }
          );
        }
        pinHash = hashPin(body.pin);
      }

      if (!phoneDigits) {
        phoneDigits = normalizePhoneDigits(
          parentRow.phone_digits || parentRow.keeper_phone
        );
        formattedPhone = phoneDigits
          ? formatPhoneNumber(phoneDigits)
          : parentRow.keeper_phone || "";
      }
    } else {
      // 신규 일반 주문: 휴대폰 번호(10~11자리) + 숫자 4자리 PIN 필수
      if (!isValidPhoneDigits(phoneDigits)) {
        return NextResponse.json(
          {
            ok: false,
            error: "휴대폰 번호(숫자 10~11자리)를 정확히 입력해 주세요.",
          },
          { status: 400 }
        );
      }
      if (!isValidPin(body.pin)) {
        return NextResponse.json(
          {
            ok: false,
            error: "열람 비밀번호(숫자 4자리 PIN)를 반드시 입력해 주세요.",
          },
          { status: 400 }
        );
      }
      pinHash = hashPin(body.pin!);
      formattedPhone = formatPhoneNumber(phoneDigits);
    }

    // 리포트 조립 (body.report가 있으면 활용, 없으면 body.input 또는 부모 주문 정보로 생성)
    let resolvedReport: SajuReport | null = body.report ?? null;
    if (!resolvedReport) {
      const baseInput: SajuInput = {
        name:
          body.input?.name?.trim().slice(0, 20) ||
          parentRow?.user_name ||
          "고객",
        gender:
          body.input?.gender === "male"
            ? "male"
            : body.input?.gender === "female"
              ? "female"
              : parentRow?.gender === "male"
                ? "male"
                : "female",
        birthDate: body.input?.birthDate || parentRow?.birth_date || "",
        calendarType:
          body.input?.calendarType === "lunar"
            ? "lunar"
            : body.input?.calendarType === "solar"
              ? "solar"
              : parentRow?.calendar_type === "lunar"
                ? "lunar"
                : "solar",
        birthHour:
          body.input?.birthHour || parentRow?.birth_hour || "unknown",
        worry: body.input?.worry || (parentRow?.worry as SajuInput["worry"]) || "wealth",
        menu: body.input?.menu || "lifetime",
        partnerName: body.input?.partnerName?.slice(0, 20),
        partnerBirthDate: body.input?.partnerBirthDate,
        partnerBirthHour: body.input?.partnerBirthHour,
        partnerGender: body.input?.partnerGender,
        partnerRelation: body.input?.partnerRelation?.slice(0, 20),
      };

      if (!/^\d{4}-\d{2}-\d{2}$/.test(baseInput.birthDate)) {
        return NextResponse.json(
          { ok: false, error: "사주 분석용 생년월일 정보가 필요합니다." },
          { status: 400 }
        );
      }

      const baseGenerated = generateSajuReport(baseInput);
      resolvedReport =
        baseInput.menu === "today"
          ? baseGenerated
          : (
              await enhanceSajuReportWithAi(baseInput, baseGenerated, {
                operation: "analyze",
              })
            ).report;
    }

    const orderCode = generateOrderCode();
    const orderReport: SajuReport = {
      ...resolvedReport,
      id: orderCode,
      createdAt: resolvedReport.createdAt || new Date().toISOString(),
    };

    const nowIso = new Date().toISOString();
    const insertPayload = {
      id: orderCode,
      order_code: orderCode,
      user_name: orderReport.input.name.slice(0, 20),
      gender: orderReport.input.gender === "male" ? "male" : "female",
      birth_date: orderReport.input.birthDate,
      calendar_type:
        orderReport.input.calendarType === "lunar" ? "lunar" : "solar",
      birth_hour: orderReport.input.birthHour || "unknown",
      worry: orderReport.input.worry || "wealth",
      menu: orderReport.input.menu || "lifetime",
      dominant_element: orderReport.dominantElement || "wood",
      report_json: orderReport,
      paid_plan: paidPlan,
      keeper_phone: formattedPhone || null,
      phone_digits: phoneDigits || null,
      pin_hash: pinHash,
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
      const errDetail = await insertRes.text().catch(() => "");
      console.error("[Orders POST] Supabase insert error:", insertRes.status, errDetail);
      return NextResponse.json(
        {
          ok: false,
          error:
            "주문 저장 중 오류가 발생했습니다. DB 마이그레이션 적용 여부를 확인해 주세요.",
        },
        { status: 500 }
      );
    }

    const insertedRows = (await insertRes.json()) as OrderDbRow[];
    const savedRow = insertedRows[0] ?? (insertPayload as unknown as OrderDbRow);

    // 결제 내역 영구 기록 (응답 차단 없이 after()로 완료 보장)
    const merchantUid =
      body.merchantUid?.trim() || `sf-${orderCode}-${Date.now()}`;
    const recordPayment = async () => {
      await fetch(`${supabaseUrl}/rest/v1/saju_payments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          report_id: orderCode,
          merchant_uid: merchantUid,
          plan: paidPlan,
          amount,
          pay_method: payMethod,
          status: "paid",
        }),
        cache: "no-store",
      }).catch(() => {});
    };
    try {
      after(recordPayment);
    } catch {
      void recordPayment();
    }

    const accessToken = createOrderAccessToken(orderCode, pinHash);
    const sanitized = sanitizeOrderRow(savedRow);

    return NextResponse.json(
      {
        ok: true,
        orderCode,
        accessToken,
        order: sanitized,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[Orders POST] Unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "주문 생성 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
