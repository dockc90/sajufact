import { getKst23ResetCycleKey } from "@/lib/saju-constants";
import { getSupabaseConfig } from "@/lib/order-db";
import {
  formatPhoneNumber,
  maskPhoneNumber,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { buildPhoneWalletId } from "@/lib/wallet-security";
import type { CarrotPackId } from "@/lib/carrot-packages";
import { toUtmDbFields, type UtmAttribution } from "@/lib/utm";

export interface WalletDbRow {
  wallet_id: string;
  user_name: string;
  birth_date: string;
  gender: "female" | "male";
  calendar_type: "solar" | "lunar";
  birth_hour: string;
  coins: number;
  free_chat_tickets: number;
  chat_follow_up_credits?: number | null;
  last_free_reset_key: string;
  unlocked_themes: string[] | null;
  phone_digits?: string | null;
  keeper_phone?: string | null;
  pin_hash?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SanitizedWallet {
  walletId: string;
  phoneMasked: string;
  hasPin: boolean;
  coins: number;
  freeChatTickets: number;
  chatFollowUpCredits: number;
  lastFreeResetKey: string;
  unlockedReportIds: string[];
  profile: {
    name: string;
    birthDate: string;
    gender: "female" | "male";
    calendarType: "solar" | "lunar";
    birthHour: string;
  };
  updatedAt: string;
}

export interface ChargeIntentDbRow {
  ref_code: string;
  wallet_id: string;
  phone_digits: string;
  pack_id: CarrotPackId;
  expected_amount: number;
  expected_coins: number;
  status: "pending" | "completed" | "refunded" | "failed";
  groble_order_id?: string | null;
  groble_event_id?: string | null;
  groble_buyer_name?: string | null;
  groble_buyer_phone?: string | null;
  paid_amount?: number | null;
  credited_coins: number;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  raw_payload?: Record<string, unknown> | null;
  created_at: string;
  completed_at?: string | null;
  refunded_at?: string | null;
}

const WALLET_SELECT_COLS =
  "wallet_id,user_name,birth_date,gender,calendar_type,birth_hour,coins,free_chat_tickets,chat_follow_up_credits,last_free_reset_key,unlocked_themes,phone_digits,keeper_phone,pin_hash,created_at,updated_at";

export function sanitizeWalletRow(row: WalletDbRow): SanitizedWallet {
  const currentCycle = getKst23ResetCycleKey();
  const needsReset = row.last_free_reset_key !== currentCycle;

  return {
    walletId: row.wallet_id,
    phoneMasked: maskPhoneNumber(row.phone_digits || row.keeper_phone),
    hasPin: Boolean(row.pin_hash),
    coins: Math.max(0, Number(row.coins ?? 0)),
    freeChatTickets: needsReset
      ? Math.max(1, Number(row.free_chat_tickets ?? 0))
      : Math.max(0, Number(row.free_chat_tickets ?? 0)),
    chatFollowUpCredits: Math.max(0, Number(row.chat_follow_up_credits ?? 0)),
    lastFreeResetKey: currentCycle,
    unlockedReportIds: Array.isArray(row.unlocked_themes)
      ? row.unlocked_themes
      : [],
    profile: {
      name: row.user_name || "회원",
      birthDate: row.birth_date || "1996-05-14",
      gender: row.gender === "male" ? "male" : "female",
      calendarType: row.calendar_type === "lunar" ? "lunar" : "solar",
      birthHour: row.birth_hour || "unknown",
    },
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

function authHeaders(supabaseKey: string, extra?: Record<string, string>) {
  return {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    ...(extra || {}),
  };
}

export async function findWalletByPhoneDigits(
  phoneDigits: string
): Promise<WalletDbRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return null;
  const clean = normalizePhoneDigits(phoneDigits);
  if (!clean) return null;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_wallets?phone_digits=eq.${encodeURIComponent(clean)}&select=${WALLET_SELECT_COLS}&limit=1`,
    { headers: authHeaders(supabaseKey), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as WalletDbRow[];
  return rows[0] ?? null;
}

export async function findWalletById(
  walletId: string
): Promise<WalletDbRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return null;
  const clean = walletId.trim();
  if (!clean) return null;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_wallets?wallet_id=eq.${encodeURIComponent(clean)}&select=${WALLET_SELECT_COLS}&limit=1`,
    { headers: authHeaders(supabaseKey), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as WalletDbRow[];
  return rows[0] ?? null;
}

export async function createPhoneWallet(params: {
  phoneDigits: string;
  pinHash?: string | null;
  profile?: {
    name?: string;
    birthDate?: string;
    gender?: "female" | "male";
    calendarType?: "solar" | "lunar";
    birthHour?: string;
  };
  initialCoins?: number;
  utm?: UtmAttribution | null;
}): Promise<{ row: WalletDbRow | null; error?: string }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { row: null, error: "Supabase 환경변수가 설정되지 않았습니다." };
  }

  const cleanPhone = normalizePhoneDigits(params.phoneDigits);
  const walletId = buildPhoneWalletId(cleanPhone);
  const nowIso = new Date().toISOString();
  const utmFields = toUtmDbFields(params.utm ?? null);

  const basePayload = {
    wallet_id: walletId,
    phone_digits: cleanPhone,
    keeper_phone: formatPhoneNumber(cleanPhone),
    pin_hash: params.pinHash ?? null,
    user_name: (params.profile?.name || "달토회원").trim().slice(0, 20) || "달토회원",
    birth_date: params.profile?.birthDate || "1996-05-14",
    gender: params.profile?.gender === "male" ? "male" : "female",
    calendar_type: params.profile?.calendarType === "lunar" ? "lunar" : "solar",
    birth_hour: params.profile?.birthHour || "unknown",
    coins: Math.max(0, params.initialCoins ?? 0),
    free_chat_tickets: 1,
    chat_follow_up_credits: 0,
    last_free_reset_key: getKst23ResetCycleKey(),
    unlocked_themes: [] as string[],
    created_at: nowIso,
    updated_at: nowIso,
  };

  const payload = utmFields.utm_source
    ? {
        ...basePayload,
        utm_source: utmFields.utm_source,
        utm_medium: utmFields.utm_medium,
        utm_campaign: utmFields.utm_campaign,
        utm_content: utmFields.utm_content,
      }
    : basePayload;

  let res = await fetch(`${supabaseUrl}/rest/v1/saju_wallets`, {
    method: "POST",
    headers: authHeaders(supabaseKey, {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    }),
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  // UTM 마이그레이션 미적용 DB 호환 폴백
  if (!res.ok && utmFields.utm_source && res.status === 400) {
    res = await fetch(`${supabaseUrl}/rest/v1/saju_wallets`, {
      method: "POST",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify(basePayload),
      cache: "no-store",
    });
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("[WalletDB] createPhoneWallet error:", res.status, text);
    return {
      row: null,
      error:
        "지갑 생성에 실패했습니다. DB 마이그레이션(20261205020000_groble_carrot_wallet.sql) 적용 여부를 확인해 주세요.",
    };
  }

  const rows = (await res.json()) as WalletDbRow[];
  return { row: rows[0] ?? (basePayload as unknown as WalletDbRow) };
}

export async function updateWalletFields(
  walletId: string,
  patch: Partial<{
    coins: number;
    free_chat_tickets: number;
    chat_follow_up_credits: number;
    last_free_reset_key: string;
    unlocked_themes: string[];
    pin_hash: string;
    user_name: string;
    birth_date: string;
    gender: "female" | "male";
    calendar_type: "solar" | "lunar";
    birth_hour: string;
  }>
): Promise<WalletDbRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return null;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_wallets?wallet_id=eq.${encodeURIComponent(walletId)}`,
    {
      method: "PATCH",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify({
        ...patch,
        updated_at: new Date().toISOString(),
      }),
      cache: "no-store",
    }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as WalletDbRow[];
  return rows[0] ?? null;
}

export async function creditWalletCoins(
  walletId: string,
  deltaCoins: number
): Promise<WalletDbRow | null> {
  if (deltaCoins <= 0) return findWalletById(walletId);
  const current = await findWalletById(walletId);
  if (!current) return null;
  const nextCoins = Math.max(0, Number(current.coins ?? 0) + deltaCoins);
  return updateWalletFields(walletId, { coins: nextCoins });
}

export async function deductWalletCoinsForRefund(
  walletId: string,
  refundCoins: number
): Promise<WalletDbRow | null> {
  if (refundCoins <= 0) return findWalletById(walletId);
  const current = await findWalletById(walletId);
  if (!current) return null;
  const nextCoins = Math.max(0, Number(current.coins ?? 0) - refundCoins);
  return updateWalletFields(walletId, { coins: nextCoins });
}

export async function createChargeIntent(params: {
  refCode: string;
  walletId: string;
  phoneDigits: string;
  packId: CarrotPackId;
  expectedAmount: number;
  expectedCoins: number;
  utm?: UtmAttribution | null;
  rawPayload?: Record<string, unknown> | null;
}): Promise<{ row: ChargeIntentDbRow | null; error?: string }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { row: null, error: "Supabase 환경변수가 설정되지 않았습니다." };
  }

  const utmFields = toUtmDbFields(params.utm ?? null);
  const mergedRawPayload: Record<string, unknown> | null =
    params.rawPayload || params.utm
      ? {
          ...(params.rawPayload ?? {}),
          ...(params.utm ? { utm: params.utm } : {}),
        }
      : null;

  const basePayload = {
    ref_code: params.refCode,
    wallet_id: params.walletId,
    phone_digits: params.phoneDigits,
    pack_id: params.packId,
    expected_amount: params.expectedAmount,
    expected_coins: params.expectedCoins,
    status: "pending" as const,
    credited_coins: 0,
    raw_payload: mergedRawPayload,
    created_at: new Date().toISOString(),
  };

  const payload = utmFields.utm_source
    ? {
        ...basePayload,
        utm_source: utmFields.utm_source,
        utm_medium: utmFields.utm_medium,
        utm_campaign: utmFields.utm_campaign,
        utm_content: utmFields.utm_content,
        utm_term: utmFields.utm_term,
      }
    : basePayload;

  let res = await fetch(`${supabaseUrl}/rest/v1/carrot_charge_intents`, {
    method: "POST",
    headers: authHeaders(supabaseKey, {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    }),
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  // UTM 전용 컬럼 마이그레이션 미적용 DB에서도 raw_payload.utm은 유지하며 안전 저장
  if (!res.ok && utmFields.utm_source && res.status === 400) {
    res = await fetch(`${supabaseUrl}/rest/v1/carrot_charge_intents`, {
      method: "POST",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify(basePayload),
      cache: "no-store",
    });
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("[WalletDB] createChargeIntent error:", res.status, text);
    return {
      row: null,
      error:
        "충전 주문 생성에 실패했습니다. DB 마이그레이션(carrot_charge_intents) 적용 여부를 확인해 주세요.",
    };
  }

  const rows = (await res.json()) as ChargeIntentDbRow[];
  return { row: rows[0] ?? (basePayload as unknown as ChargeIntentDbRow) };
}

export async function findChargeIntentByRef(
  refCode: string
): Promise<ChargeIntentDbRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey || !refCode.trim()) return null;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/carrot_charge_intents?ref_code=eq.${encodeURIComponent(refCode.trim())}&limit=1`,
    { headers: authHeaders(supabaseKey), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as ChargeIntentDbRow[];
  return rows[0] ?? null;
}

export async function findChargeIntentByGrobleOrderId(
  grobleOrderId: string
): Promise<ChargeIntentDbRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey || !grobleOrderId.trim()) return null;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/carrot_charge_intents?groble_order_id=eq.${encodeURIComponent(grobleOrderId.trim())}&limit=1`,
    { headers: authHeaders(supabaseKey), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as ChargeIntentDbRow[];
  return rows[0] ?? null;
}

export async function updateChargeIntent(
  refCode: string,
  patch: Partial<ChargeIntentDbRow>
): Promise<ChargeIntentDbRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return null;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/carrot_charge_intents?ref_code=eq.${encodeURIComponent(refCode)}`,
    {
      method: "PATCH",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify(patch),
      cache: "no-store",
    }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as ChargeIntentDbRow[];
  return rows[0] ?? null;
}

export async function hasProcessedGrobleEvent(
  idempotencyKey: string
): Promise<boolean> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey || !idempotencyKey.trim()) return false;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/groble_webhook_events?idempotency_key=eq.${encodeURIComponent(idempotencyKey.trim())}&select=idempotency_key&limit=1`,
    { headers: authHeaders(supabaseKey), cache: "no-store" }
  );
  if (!res.ok) return false;
  const rows = (await res.json()) as Array<{ idempotency_key: string }>;
  return rows.length > 0;
}

export async function recordGrobleWebhookEvent(params: {
  idempotencyKey: string;
  eventId?: string;
  eventType: string;
  refCode?: string;
  grobleOrderId?: string;
  payload?: Record<string, unknown>;
}): Promise<boolean> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return false;

  const res = await fetch(`${supabaseUrl}/rest/v1/groble_webhook_events`, {
    method: "POST",
    headers: authHeaders(supabaseKey, {
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    }),
    body: JSON.stringify({
      idempotency_key: params.idempotencyKey,
      event_id: params.eventId || null,
      event_type: params.eventType,
      ref_code: params.refCode || null,
      groble_order_id: params.grobleOrderId || null,
      processed_at: new Date().toISOString(),
      payload: params.payload || null,
    }),
    cache: "no-store",
  });
  return res.ok;
}

/**
 * 만료된 미결제(pending) 충전 대기 주문을 자동으로 failed 처리 (기본 30분 경과)
 * - 결제창을 열었다가 닫은 미결제 잔여 행이 쌓이지 않도록 비동기 정리
 */
export async function cleanupExpiredPendingChargeIntents(
  maxAgeMinutes = 30
): Promise<number> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return 0;

  try {
    const cutoffIso = new Date(
      Date.now() - Math.max(5, maxAgeMinutes) * 60_000
    ).toISOString();
    const res = await fetch(
      `${supabaseUrl}/rest/v1/carrot_charge_intents?status=eq.pending&created_at=lt.${encodeURIComponent(cutoffIso)}`,
      {
        method: "PATCH",
        headers: authHeaders(supabaseKey, {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        }),
        body: JSON.stringify({ status: "failed" }),
        cache: "no-store",
      }
    );
    if (!res.ok) return 0;
    const updated = (await res.json()) as Array<{ ref_code: string }>;
    return Array.isArray(updated) ? updated.length : 0;
  } catch {
    return 0;
  }
}
