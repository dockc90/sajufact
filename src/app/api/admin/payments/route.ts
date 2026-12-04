import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";

export async function PATCH(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminCookieToken(token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });
  }

  try {
    const body = (await req.json()) as { id?: string; status?: string };
    const id = body.id?.trim();
    const status = body.status === "refunded" ? "refunded" : "paid";

    if (!id) {
      return NextResponse.json({ error: "Missing payment id" }, { status: 400 });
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
        body: JSON.stringify({ status }),
      }
    );

    if (!res.ok) {
      return NextResponse.json({ error: "Failed to update payment" }, { status: 502 });
    }

    return NextResponse.json({ ok: true, id, status });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
