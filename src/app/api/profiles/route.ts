import { NextRequest, NextResponse } from "next/server";

function getSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return { supabaseUrl, supabaseKey };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const accountKey = searchParams.get("accountKey")?.trim();

  if (!accountKey) {
    return NextResponse.json(
      { ok: false, error: "accountKey is required" },
      { status: 400 }
    );
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json({ ok: true, profiles: [] });
  }

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_profiles?account_key=eq.${encodeURIComponent(accountKey)}&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    );

    if (res.ok) {
      const rows = (await res.json()) as Array<{
        account_key: string;
        profiles: unknown[];
      }>;
      if (rows.length > 0 && Array.isArray(rows[0].profiles)) {
        return NextResponse.json({ ok: true, profiles: rows[0].profiles });
      }
    }

    // Fallback: saju_profiles에 없으면 saju_wallets의 기본 프로필 정보라도 복원
    const walletRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_wallets?wallet_id=eq.${encodeURIComponent(accountKey)}&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    );

    if (walletRes.ok) {
      const walletRows = (await walletRes.json()) as Array<{
        wallet_id: string;
        user_name: string;
        birth_date: string;
        gender: "female" | "male";
        calendar_type: "solar" | "lunar";
        birth_hour: string;
      }>;
      if (walletRows.length > 0 && walletRows[0].user_name && walletRows[0].birth_date) {
        const w = walletRows[0];
        return NextResponse.json({
          ok: true,
          profiles: [
            {
              id: `prof-wallet-${accountKey}`,
              name: w.user_name,
              relation: "본인",
              gender: w.gender || "female",
              birthDate: w.birth_date,
              calendarType: w.calendar_type || "solar",
              birthHour: w.birth_hour || "unknown",
            },
          ],
        });
      }
    }

    return NextResponse.json({ ok: true, profiles: [] });
  } catch {
    return NextResponse.json({ ok: true, profiles: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      accountKey?: string;
      profiles?: unknown[];
    };

    const accountKey = body.accountKey?.trim();
    if (!accountKey || !Array.isArray(body.profiles)) {
      return NextResponse.json(
        { ok: false, error: "accountKey and profiles are required" },
        { status: 400 }
      );
    }

    const { supabaseUrl, supabaseKey } = getSupabaseConfig();
    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ ok: true, synced: false });
    }

    const res = await fetch(`${supabaseUrl}/rest/v1/saju_profiles`, {
      method: "POST",
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        account_key: accountKey,
        profiles: body.profiles,
        updated_at: new Date().toISOString(),
      }),
    });

    return NextResponse.json({ ok: true, synced: res.ok });
  } catch {
    return NextResponse.json({ ok: false, synced: false }, { status: 500 });
  }
}
