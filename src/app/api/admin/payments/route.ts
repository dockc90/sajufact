import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";

export async function PATCH(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminCookieToken(token)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 401 }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as { id?: string; status?: string };
    const id = body.id?.trim();
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "결제 ID가 필요합니다." },
        { status: 400 }
      );
    }

    if (body.status !== "refunded" && body.status !== "paid") {
      return NextResponse.json(
        { ok: false, error: "유효하지 않은 결제 상태입니다." },
        { status: 400 }
      );
    }

    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_payments?id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ status: body.status }),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "결제 상태 업데이트에 실패했습니다." },
        { status: 502 }
      );
    }

    scheduleAdminAuditLog(req, {
      action: "payments.update_status",
      targetType: "saju_payments",
      targetId: id,
      detail: { status: body.status },
    });

    return NextResponse.json({ ok: true, id, status: body.status });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
