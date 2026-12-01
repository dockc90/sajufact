import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";

function getSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || serviceKey;
  return { supabaseUrl, serviceKey, anonKey };
}

async function getAuthUser(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const { supabaseUrl, anonKey } = getSupabaseConfig();
  if (!supabaseUrl || !anonKey) return null;

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: string; email?: string | null };
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

function isAdminRequest(req: NextRequest): boolean {
  const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminCookieToken(cookieToken);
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
  const isAdminQuery = searchParams.get("admin") === "1";

  if (isAdminQuery) {
    if (!isAdminRequest(req)) {
      return NextResponse.json(
        { ok: false, error: "관리자 로그인이 필요합니다." },
        { status: 403 }
      );
    }

    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?select=*&order=created_at.desc&limit=200`,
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
        { ok: false, error: "문의 내역 조회에 실패했습니다." },
        { status: 500 }
      );
    }

    const rows = await res.json();
    return NextResponse.json({ ok: true, inquiries: rows });
  }

  const authUser = await getAuthUser(req);
  const accountKey = searchParams.get("accountKey")?.trim();

  let filterQuery = "";
  if (authUser?.id) {
    filterQuery = `user_id=eq.${encodeURIComponent(authUser.id)}`;
  } else if (accountKey) {
    filterQuery = `or=(contact.eq.${encodeURIComponent(accountKey)},contact.ilike.*${encodeURIComponent(accountKey)}*)`;
  } else {
    return NextResponse.json({ ok: true, inquiries: [] });
  }

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_inquiries?${filterQuery}&select=*&order=created_at.desc&limit=40`,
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
      { ok: false, error: "내 문의 내역 조회에 실패했습니다." },
      { status: 500 }
    );
  }

  const rows = await res.json();
  return NextResponse.json({ ok: true, inquiries: rows });
}

export async function POST(req: NextRequest) {
  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const authUser = await getAuthUser(req);

  try {
    const body = (await req.json()) as {
      type: "error" | "feedback" | "review" | "refund";
      title: string;
      content: string;
      rating?: number;
      marketingAgreed?: boolean;
      contact?: string;
      accountKey?: string;
      userLabel?: string;
      selectedReportLabels?: string[];
      images?: string[];
    };

    if (!body.type || !body.title || !body.content) {
      return NextResponse.json(
        { ok: false, error: "필수 항목이 누락되었습니다." },
        { status: 400 }
      );
    }

    const payload = {
      user_id: authUser?.id ?? null,
      user_email: authUser?.email ?? (body.userLabel ? body.userLabel.slice(0, 120) : null),
      type: body.type,
      title: body.title.slice(0, 200),
      content: body.content.slice(0, 5000),
      status:
        body.type === "feedback" || body.type === "review"
          ? "등록완료"
          : "접수 완료",
      rating: typeof body.rating === "number" ? body.rating : null,
      marketing_agreed: Boolean(body.marketingAgreed),
      contact: body.contact
        ? !authUser?.id && body.accountKey
          ? `${body.contact.slice(0, 120)} (${body.accountKey.slice(0, 70)})`
          : body.contact.slice(0, 200)
        : body.accountKey
          ? body.accountKey.slice(0, 200)
          : null,
      selected_report_labels: body.selectedReportLabels ?? null,
      images: Array.isArray(body.images) ? body.images.slice(0, 4) : null,
    };

    const res = await fetch(`${supabaseUrl}/rest/v1/saju_inquiries`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "문의 저장에 실패했습니다." },
        { status: 500 }
      );
    }

    const inserted = (await res.json()) as Array<Record<string, unknown>>;
    return NextResponse.json({ ok: true, inquiry: inserted[0] ?? null });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      id: string;
      status?: string;
      admin_reply?: string;
    };

    if (!body.id) {
      return NextResponse.json(
        { ok: false, error: "문의 ID가 필요합니다." },
        { status: 400 }
      );
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.status) updatePayload.status = body.status;
    if (typeof body.admin_reply === "string") {
      updatePayload.admin_reply = body.admin_reply;
    }

    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?id=eq.${encodeURIComponent(body.id)}`,
      {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify(updatePayload),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "문의 상태 업데이트에 실패했습니다." },
        { status: 500 }
      );
    }

    const updated = (await res.json()) as Array<Record<string, unknown>>;
    return NextResponse.json({ ok: true, inquiry: updated[0] ?? null });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
