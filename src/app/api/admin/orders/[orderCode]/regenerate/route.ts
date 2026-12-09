import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { findOrderByCode, getSupabaseConfig } from "@/lib/order-db";
import { generateSajuReport } from "@/lib/saju-engine";
import { enhanceSajuReportWithAi } from "@/lib/saju-ai-report";
import type { MenuCategory, SajuInput, SajuReport } from "@/lib/saju-types";
import { safeDecodeURIComponent } from "@/lib/utils";

export const maxDuration = 90;

/**
 * 관리자 전용 사주 결과지 AI 재생성 엔드포인트:
 * - LLM 장애/품질 저하 등으로 고객 CS 접수 시 원클릭으로 리포트를 재계산·AI 재작성하여 DB에 덮어씁니다.
 */
export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/admin/orders/[orderCode]/regenerate">
) {
  const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminCookieToken(cookieToken)) {
    return NextResponse.json(
      { ok: false, error: "관리자 인증이 필요합니다." },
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

  const resolvedCode = row.order_code || row.id;
  const prevInput = row.report_json?.input;
  const rebuiltInput: SajuInput = {
    name: row.user_name || prevInput?.name || "고객",
    gender: row.gender === "male" ? "male" : "female",
    birthDate: row.birth_date || prevInput?.birthDate || "1996-05-14",
    calendarType: row.calendar_type === "lunar" ? "lunar" : "solar",
    birthHour: row.birth_hour || prevInput?.birthHour || "unknown",
    birthRegion: prevInput?.birthRegion || "서울",
    worry: (row.worry as SajuInput["worry"]) || prevInput?.worry || "wealth",
    menu: (row.menu as MenuCategory) || prevInput?.menu || "lifetime",
    partnerName: prevInput?.partnerName,
    partnerBirthDate: prevInput?.partnerBirthDate,
    partnerBirthHour: prevInput?.partnerBirthHour,
    partnerGender: prevInput?.partnerGender,
    partnerRelation: prevInput?.partnerRelation,
  };

  const baseReport = generateSajuReport(rebuiltInput);
  const enhanced = await enhanceSajuReportWithAi(rebuiltInput, baseReport, {
    operation: "regenerate",
    orderCode: resolvedCode,
  });

  const nextReport: SajuReport = {
    ...enhanced.report,
    id: resolvedCode,
    createdAt: row.created_at || enhanced.report.createdAt,
  };

  const patchRes = await fetch(
    `${supabaseUrl}/rest/v1/saju_reports?id=eq.${encodeURIComponent(row.id)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        dominant_element: nextReport.dominantElement,
        report_json: nextReport,
        updated_at: new Date().toISOString(),
      }),
      cache: "no-store",
    }
  );

  if (!patchRes.ok) {
    const errText = await patchRes.text().catch(() => "");
    console.error(
      "[Admin Regenerate] Supabase patch error:",
      patchRes.status,
      errText
    );
    return NextResponse.json(
      { ok: false, error: "재생성된 결과지 저장에 실패했습니다." },
      { status: 500 }
    );
  }

  scheduleAdminAuditLog(req, {
    action: "orders.regenerate",
    targetType: "saju_reports",
    targetId: resolvedCode,
    detail: { provider: enhanced.provider, model: enhanced.model },
  });

  return NextResponse.json({
    ok: true,
    orderCode: resolvedCode,
    enhanced: enhanced.enhanced,
    provider: enhanced.provider,
    model: enhanced.model,
    attempts: enhanced.attempts,
    estimatedCostKrw: enhanced.estimatedCostKrw,
    oneLineFact: nextReport.oneLineFact,
  });
}
