import { NextRequest, NextResponse } from "next/server";
import { getAdAccountCredentials } from "@/lib/ad-account";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { normalizePhoneDigits } from "@/lib/order-security";

function getSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return { supabaseUrl, serviceKey };
}

interface RawWalletRow {
  wallet_id: string;
  phone_digits?: string | null;
  keeper_phone?: string | null;
  user_name: string | null;
  gender: string | null;
  birth_date: string | null;
  calendar_type: string | null;
  birth_hour: string | null;
  coins: number | null;
  free_chat_tickets: number | null;
  unlocked_themes: string[] | null;
  created_at: string;
  updated_at: string | null;
}

const WALLET_ADMIN_SELECT =
  "wallet_id,phone_digits,keeper_phone,user_name,gender,birth_date,calendar_type,birth_hour,coins,free_chat_tickets,unlocked_themes,created_at,updated_at";

function mapWallet(row: RawWalletRow) {
  const adPhone = getAdAccountCredentials()?.phoneDigits || "01000009998";
  const digits = normalizePhoneDigits(
    row.phone_digits ||
      row.keeper_phone ||
      (row.wallet_id.startsWith("wp_") ? row.wallet_id.slice(3) : "")
  );
  return {
    walletId: row.wallet_id,
    phoneDigits: digits,
    keeperPhone: row.keeper_phone || "",
    isAdAccount: row.wallet_id === `wp_${adPhone}` || (digits !== "" && digits === adPhone),
    userName: row.user_name || "익명",
    gender: row.gender || "female",
    birthDate: row.birth_date || "",
    calendarType: row.calendar_type || "solar",
    birthHour: row.birth_hour || "unknown",
    coins: row.coins ?? 0,
    freeChatTickets: row.free_chat_tickets ?? 0,
    unlockedCount: (row.unlocked_themes || []).filter((t) => t !== "basic").length,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
  };
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminCookieToken(token)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 401 }
    );
  }

  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || "").trim().toLowerCase();

  scheduleAdminAuditLog(req, {
    action: "wallets.list",
    targetType: "saju_wallets",
    detail: { hasQuery: Boolean(query) },
  });

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_wallets?select=${WALLET_ADMIN_SELECT}&order=updated_at.desc&limit=300`,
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
        { ok: false, error: "유저 지갑 목록을 불러오지 못했습니다." },
        { status: 502 }
      );
    }

    const rows = (await res.json()) as RawWalletRow[];
    const mapped = rows.map(mapWallet);
    const digitsQuery = query.replace(/\D/g, "");
    let filtered = query
      ? mapped.filter(
          (w) =>
            w.userName.toLowerCase().includes(query) ||
            w.walletId.toLowerCase().includes(query) ||
            w.birthDate.toLowerCase().includes(query) ||
            w.keeperPhone.toLowerCase().includes(query) ||
            (digitsQuery.length >= 3 &&
              (w.phoneDigits.includes(digitsQuery) ||
                w.walletId.replace(/\D/g, "").includes(digitsQuery)))
        )
      : mapped;

    // 최근 300건 밖에 있는 휴대폰 번호 지갑도 직접 DB 조회로 보완
    if (query && filtered.length === 0 && digitsQuery.length >= 8) {
      const directRes = await fetch(
        `${supabaseUrl}/rest/v1/saju_wallets?or=(phone_digits.ilike.*${encodeURIComponent(digitsQuery)}*,wallet_id.ilike.*${encodeURIComponent(digitsQuery)}*)&select=${WALLET_ADMIN_SELECT}&limit=20`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          cache: "no-store",
        }
      ).catch(() => null);
      if (directRes && directRes.ok) {
        const directRows = (await directRes.json()) as RawWalletRow[];
        filtered = directRows.map(mapWallet);
      }
    }

    return NextResponse.json({
      ok: true,
      total: mapped.length,
      wallets: filtered.slice(0, 100),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "네트워크 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminCookieToken(token)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 401 }
    );
  }

  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      walletId?: string;
      coinDelta?: number;
      ticketDelta?: number;
    };

    const walletId = body.walletId?.trim();
    if (!walletId) {
      return NextResponse.json(
        { ok: false, error: "지갑 ID가 필요합니다." },
        { status: 400 }
      );
    }

    const coinDelta =
      typeof body.coinDelta === "number" && Number.isFinite(body.coinDelta)
        ? Math.trunc(body.coinDelta)
        : 0;
    const ticketDelta =
      typeof body.ticketDelta === "number" && Number.isFinite(body.ticketDelta)
        ? Math.trunc(body.ticketDelta)
        : 0;

    if (coinDelta === 0 && ticketDelta === 0) {
      return NextResponse.json(
        { ok: false, error: "변경할 수량을 입력해 주세요." },
        { status: 400 }
      );
    }

    scheduleAdminAuditLog(req, {
      action: "wallets.adjust",
      targetType: "saju_wallets",
      targetId: walletId,
      detail: { coinDelta, ticketDelta },
    });

    if (Math.abs(coinDelta) > 500 || Math.abs(ticketDelta) > 50) {
      return NextResponse.json(
        { ok: false, error: "1회 조정 가능 범위(당근 ±500, 상담권 ±50)를 초과했습니다." },
        { status: 400 }
      );
    }

    // 현재 잔액 조회
    const currentRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_wallets?wallet_id=eq.${encodeURIComponent(walletId)}&select=${WALLET_ADMIN_SELECT}&limit=1`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        cache: "no-store",
      }
    );

    if (!currentRes.ok) {
      return NextResponse.json(
        { ok: false, error: "지갑 정보를 조회하지 못했습니다." },
        { status: 502 }
      );
    }

    const currentRows = (await currentRes.json()) as RawWalletRow[];
    const current = currentRows[0];
    if (!current) {
      return NextResponse.json(
        { ok: false, error: "해당 유저 지갑을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    const nextCoins = Math.max(0, (current.coins ?? 0) + coinDelta);
    const nextTickets = Math.max(
      0,
      (current.free_chat_tickets ?? 0) + ticketDelta
    );

    const patchRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_wallets?wallet_id=eq.${encodeURIComponent(walletId)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          coins: nextCoins,
          free_chat_tickets: nextTickets,
          updated_at: new Date().toISOString(),
        }),
      }
    );

    if (!patchRes.ok) {
      return NextResponse.json(
        { ok: false, error: "지갑 업데이트에 실패했습니다." },
        { status: 502 }
      );
    }

    const updatedRows = (await patchRes.json()) as RawWalletRow[];
    const updated = updatedRows[0] ? mapWallet(updatedRows[0]) : {
      ...mapWallet(current),
      coins: nextCoins,
      freeChatTickets: nextTickets,
    };

    return NextResponse.json({ ok: true, wallet: updated });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
