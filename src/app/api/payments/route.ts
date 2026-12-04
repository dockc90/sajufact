import { NextRequest, NextResponse } from "next/server";
import {
  authorizeOrderAccess,
  isAdminSession,
  maskCustomerName,
} from "@/lib/order-security";
import { findOrderByCode, getSupabaseConfig } from "@/lib/order-db";

export async function GET(req: NextRequest) {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const orderCodeParam = searchParams.get("orderCode")?.trim();
  const reportIdsParam = searchParams.get("reportIds")?.trim();

  // 관리자는 다건 조회 허용
  if (isAdminSession(req)) {
    const reportIds = reportIdsParam
      ? reportIdsParam
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean)
          .slice(0, 50)
      : orderCodeParam
        ? [orderCodeParam]
        : [];

    if (reportIds.length === 0) {
      return NextResponse.json({ ok: true, payments: [] });
    }

    const inList = reportIds.map((id) => `"${id.replace(/"/g, "")}"`).join(",");
    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_payments?report_id=in.(${encodeURIComponent(inList)})&select=id,report_id,merchant_uid,plan,amount,pay_method,status,created_at&order=created_at.desc&limit=50`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "결제 내역 조회에 실패했습니다." },
        { status: 500 }
      );
    }

    const payments = await res.json();
    return NextResponse.json({ ok: true, payments });
  }

  // 일반 고객은 단건 orderCode + 유효한 X-Order-Token (또는 레거시 주문)일 때만 허용
  const targetOrderCode =
    orderCodeParam ||
    (reportIdsParam && !reportIdsParam.includes(",") ? reportIdsParam : "");

  if (!targetOrderCode) {
    return NextResponse.json(
      { ok: false, error: "결제 내역 조회 권한이 필요합니다." },
      { status: 401 }
    );
  }

  const { row } = await findOrderByCode(targetOrderCode);
  if (!row) {
    return NextResponse.json(
      { ok: false, error: "해당 주문을 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const auth = authorizeOrderAccess(req, row);
  const resolvedCode = row.order_code || row.id;
  if (!auth.authorized) {
    return NextResponse.json(
      {
        ok: false,
        error: "결제 내역을 조회하려면 4자리 PIN 인증이 필요합니다.",
        requiresPin: true,
        orderCode: resolvedCode,
        customerNameMasked: maskCustomerName(row.user_name),
      },
      { status: 401 }
    );
  }

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_payments?report_id=eq.${encodeURIComponent(row.id)}&select=id,report_id,merchant_uid,plan,amount,pay_method,status,created_at&order=created_at.desc&limit=20`,
    {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: "결제 내역 조회에 실패했습니다." },
      { status: 500 }
    );
  }

  const payments = await res.json();
  return NextResponse.json({ ok: true, payments });
}
