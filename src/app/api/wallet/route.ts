import { NextRequest, NextResponse } from "next/server";
import { getKst23ResetCycleKey } from "@/lib/saju-engine";
import { getSupabaseConfig } from "@/lib/order-db";
import { isPhoneWalletId } from "@/lib/wallet-security";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const walletId = searchParams.get("walletId")?.trim();

  if (!walletId) {
    return NextResponse.json(
      { ok: false, error: "walletId is required" },
      { status: 400 }
    );
  }

  // 휴대폰+PIN 기반 유료 지갑(wp_*)은 반드시 X-Wallet-Token 인증이 필요한 /api/wallet/me로만 조회
  if (isPhoneWalletId(walletId)) {
    return NextResponse.json(
      {
        ok: false,
        requiresPin: true,
        error: "인증된 지갑은 /api/wallet/me (X-Wallet-Token)를 이용해 주세요.",
      },
      { status: 401 }
    );
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json({ ok: true, wallet: null });
  }

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_wallets?wallet_id=eq.${encodeURIComponent(walletId)}&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return NextResponse.json({ ok: true, wallet: null });
    }

    const rows = (await res.json()) as Array<{
      wallet_id: string;
      user_name: string;
      birth_date: string;
      gender: "female" | "male";
      calendar_type: "solar" | "lunar";
      birth_hour: string;
      coins: number;
      free_chat_tickets: number;
      last_free_reset_key: string;
      unlocked_themes: string[];
      pin_hash?: string | null;
    }>;

    if (!rows.length) {
      return NextResponse.json({ ok: true, wallet: null });
    }

    const row = rows[0];
    if (row.pin_hash) {
      return NextResponse.json(
        { ok: false, requiresPin: true, error: "PIN 보호 지갑입니다." },
        { status: 401 }
      );
    }

    const currentCycle = getKst23ResetCycleKey();
    const needsReset = row.last_free_reset_key !== currentCycle;

    return NextResponse.json({
      ok: true,
      wallet: {
        walletId: row.wallet_id,
        profile: {
          name: row.user_name,
          birthDate: row.birth_date,
          gender: row.gender,
          calendarType: row.calendar_type,
          birthHour: row.birth_hour,
        },
        coins: row.coins,
        freeChatTickets: needsReset
          ? Math.max(1, row.free_chat_tickets)
          : row.free_chat_tickets,
        lastFreeResetKey: currentCycle,
        unlockedReportIds: row.unlocked_themes || [],
      },
    });
  } catch {
    return NextResponse.json({ ok: true, wallet: null });
  }
}

export async function POST(req: NextRequest) {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json({ ok: true, synced: false });
  }

  try {
    const body = (await req.json()) as {
      walletId?: string;
      profile?: {
        name?: string;
        birthDate?: string;
        gender?: "female" | "male";
        calendarType?: "solar" | "lunar";
        birthHour?: string;
      };
      freeChatTickets?: number;
      lastFreeResetKey?: string;
    };

    if (!body.walletId || !body.profile?.birthDate) {
      return NextResponse.json(
        { ok: false, error: "Invalid wallet payload" },
        { status: 400 }
      );
    }

    // 보안 원칙: 휴대폰+PIN 지갑(wp_*)의 당근 잔액은 오직 그로블 웹훅(/api/webhooks/groble)과
    // 인증된 차감 API(/api/wallet/spend)에서만 변경할 수 있습니다.
    if (isPhoneWalletId(body.walletId) || body.walletId.startsWith("wp_")) {
      return NextResponse.json(
        {
          ok: false,
          error: "유료 당근 지갑의 잔액은 클라이언트에서 직접 수정할 수 없습니다.",
        },
        { status: 403 }
      );
    }

    const res = await fetch(`${supabaseUrl}/rest/v1/saju_wallets`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "resolution=ignore-duplicates,return=minimal",
      },
      body: JSON.stringify({
        wallet_id: body.walletId,
        user_name: (body.profile.name || "익명").slice(0, 20),
        birth_date: body.profile.birthDate,
        gender: body.profile.gender === "male" ? "male" : "female",
        calendar_type:
          body.profile.calendarType === "lunar" ? "lunar" : "solar",
        birth_hour: body.profile.birthHour || "10",
        // 비인증 요청으로는 유료 당근 증액 차단 (무료 수다권/프로필 정보만 기록)
        coins: 0,
        free_chat_tickets: Math.min(1, Math.max(0, Number(body.freeChatTickets ?? 1))),
        last_free_reset_key: body.lastFreeResetKey || getKst23ResetCycleKey(),
        updated_at: new Date().toISOString(),
      }),
    });

    return NextResponse.json({ ok: true, synced: res.ok });
  } catch {
    return NextResponse.json({ ok: true, synced: false });
  }
}
