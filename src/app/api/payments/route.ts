import { NextRequest, NextResponse } from "next/server";

function getSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return { supabaseUrl, serviceKey };
}

export async function GET(req: NextRequest) {
  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const reportIdsParam = searchParams.get("reportIds")?.trim();
  const reportIds = reportIdsParam
    ? reportIdsParam
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
        .slice(0, 50)
    : [];

  if (reportIds.length === 0) {
    return NextResponse.json({ ok: true, payments: [] });
  }

  const inList = reportIds.map((id) => `"${id.replace(/"/g, "")}"`).join(",");
  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_payments?report_id=in.(${encodeURIComponent(inList)})&select=id,report_id,merchant_uid,plan,amount,pay_method,status,created_at&order=created_at.desc&limit=50`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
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
