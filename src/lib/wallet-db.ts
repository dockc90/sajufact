import { getKst23ResetCycleKey } from "@/lib/saju-constants";
import { getSupabaseConfig } from "@/lib/order-db";
import {
  formatPhoneNumber,
  maskPhoneNumber,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { buildPhoneWalletId } from "@/lib/wallet-security";
import type { CarrotPackId } from "@/lib/carrot-packages";
import {
  extractRefundLedgerFromRawPayload,
  type RefundLedgerSnapshot,
} from "@/lib/refund-policy";
import { toUtmDbFields, type UtmAttribution } from "@/lib/utm";

export interface WalletDbRow {
  wallet_id: string;
  user_name: string;
  birth_date: string;
  gender: "female" | "male";
  calendar_type: "solar" | "lunar";
  birth_hour: string;
  coins: number;
  promo_coins?: number | null;
  review_reward_claimed?: boolean | null;
  review_reward_claimed_at?: string | null;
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
  promoCoins?: number;
  reviewRewardClaimed?: boolean;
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
  status: "pending" | "completed" | "partial_refunded" | "refunded" | "failed";
  groble_order_id?: string | null;
  groble_event_id?: string | null;
  groble_buyer_name?: string | null;
  groble_buyer_phone?: string | null;
  paid_amount?: number | null;
  credited_coins: number;
  refunded_amount?: number | null;
  refunded_coins?: number | null;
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

export interface EffectiveIntentRefundState {
  effectiveStatus: ChargeIntentDbRow["status"];
  paidAmount: number;
  creditedCoins: number;
  refundedAmount: number;
  refundedCoins: number;
  remainingAmount: number;
  ledger: RefundLedgerSnapshot;
}

/**
 * 부분 환불 마이그레이션(20261207180000_partial_refund_tracking.sql) 적용 전/후 모두
 * 정확한 환불 상태·누적 환불액·회수 당근 수를 반환합니다.
 */
export function getEffectiveIntentRefundState(
  intent: ChargeIntentDbRow
): EffectiveIntentRefundState {
  const paidAmount = Math.max(
    0,
    Math.round(intent.paid_amount ?? intent.expected_amount ?? 0)
  );
  const creditedCoins = Math.max(
    0,
    Math.trunc(intent.credited_coins || intent.expected_coins || 0)
  );
  const ledger = extractRefundLedgerFromRawPayload(intent.raw_payload);
  const colRefundedAmount = Math.max(0, Math.round(intent.refunded_amount ?? 0));
  const colRefundedCoins = Math.max(0, Math.trunc(intent.refunded_coins ?? 0));

  let refundedAmount = Math.max(colRefundedAmount, ledger.totalRefundedAmount);
  let refundedCoins = Math.max(colRefundedCoins, ledger.totalRefundedCoins);

  if (intent.status === "refunded" && refundedAmount === 0) {
    refundedAmount = paidAmount;
    refundedCoins = creditedCoins;
  }

  let effectiveStatus: ChargeIntentDbRow["status"] = intent.status;
  if (intent.status === "completed" && refundedAmount > 0) {
    effectiveStatus =
      paidAmount > 0 && refundedAmount >= paidAmount
        ? "refunded"
        : "partial_refunded";
  }

  return {
    effectiveStatus,
    paidAmount,
    creditedCoins,
    refundedAmount: Math.min(paidAmount, refundedAmount),
    refundedCoins: Math.min(creditedCoins, refundedCoins),
    remainingAmount: Math.max(0, paidAmount - refundedAmount),
    ledger,
  };
}

const WALLET_SELECT_COLS = "*";

export function getWalletPromoCoins(
  row?: Pick<WalletDbRow, "coins" | "promo_coins"> | null
): number {
  if (!row) return 0;
  const totalCoins = Math.max(0, Math.trunc(Number(row.coins ?? 0)));
  const promoCoins = Math.max(0, Math.trunc(Number(row.promo_coins ?? 0)));
  return Math.min(totalCoins, promoCoins);
}

export function getRefundableWalletCoins(
  row?: Pick<WalletDbRow, "coins" | "promo_coins"> | null
): number {
  if (!row) return 0;
  const totalCoins = Math.max(0, Math.trunc(Number(row.coins ?? 0)));
  return Math.max(0, totalCoins - getWalletPromoCoins(row));
}

export function computeCoinSpendWithPromoFirst(
  row: Pick<WalletDbRow, "coins" | "promo_coins">,
  cost: number
): {
  nextCoins: number;
  nextPromoCoins: number;
  spentPromoCoins: number;
  spentPaidCoins: number;
} {
  const safeCost = Math.max(0, Math.trunc(cost));
  const prevCoins = Math.max(0, Math.trunc(Number(row.coins ?? 0)));
  const prevPromo = getWalletPromoCoins(row);
  const actualCost = Math.min(prevCoins, safeCost);
  const spentPromoCoins = Math.min(prevPromo, actualCost);
  const spentPaidCoins = Math.max(0, actualCost - spentPromoCoins);
  const nextCoins = Math.max(0, prevCoins - actualCost);
  const nextPromoCoins = Math.min(nextCoins, Math.max(0, prevPromo - spentPromoCoins));

  return {
    nextCoins,
    nextPromoCoins,
    spentPromoCoins,
    spentPaidCoins,
  };
}

export function computeCoinRollbackPatch(
  row: Pick<WalletDbRow, "coins" | "promo_coins">,
  restoreCoins: number,
  restorePromoCoins = 0
): { coins: number; promo_coins: number } {
  const safeRestoreCoins = Math.max(0, Math.trunc(restoreCoins));
  const safeRestorePromo = Math.min(
    safeRestoreCoins,
    Math.max(0, Math.trunc(restorePromoCoins))
  );
  const curCoins = Math.max(0, Math.trunc(Number(row.coins ?? 0)));
  const curPromo = getWalletPromoCoins(row);
  const nextCoins = curCoins + safeRestoreCoins;
  const nextPromo = Math.min(nextCoins, curPromo + safeRestorePromo);
  return {
    coins: nextCoins,
    promo_coins: nextPromo,
  };
}

export function sanitizeWalletRow(row: WalletDbRow): SanitizedWallet {
  const currentCycle = getKst23ResetCycleKey();
  const needsReset = row.last_free_reset_key !== currentCycle;

  return {
    walletId: row.wallet_id,
    phoneMasked: maskPhoneNumber(row.phone_digits || row.keeper_phone),
    hasPin: Boolean(row.pin_hash),
    coins: Math.max(0, Number(row.coins ?? 0)),
    promoCoins: getWalletPromoCoins(row),
    reviewRewardClaimed: Boolean(row.review_reward_claimed),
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

export const DEFAULT_WALLET_PLACEHOLDER_NAME = "달토회원";
export const DEFAULT_WALLET_PLACEHOLDER_BIRTH = "1996-05-14";

const PLACEHOLDER_WALLET_NAMES = new Set([
  DEFAULT_WALLET_PLACEHOLDER_NAME,
  "회원",
  "고객",
  "익명",
  "사용자",
  "달토",
  "이름 미입력",
]);

export interface WalletProfileInput {
  name?: string;
  birthDate?: string;
  gender?: "female" | "male" | string;
  calendarType?: "solar" | "lunar" | string;
  birthHour?: string;
}

export interface WalletProfilePatch {
  user_name: string;
  birth_date: string;
  gender: "female" | "male";
  calendar_type: "solar" | "lunar";
  birth_hour: string;
}

export function isValidBirthDateStr(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const year = Number(trimmed.slice(0, 4));
  const month = Number(trimmed.slice(5, 7));
  const day = Number(trimmed.slice(8, 10));
  return year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

/**
 * 지갑 프로필이 OTP 최초 가입 시 자동 채워진 기본 임시값("달토회원" / "1996-05-14" 등)인지 판별합니다.
 */
export function isPlaceholderWalletProfile(
  row: Pick<WalletDbRow, "user_name" | "birth_date">
): boolean {
  const name = (row.user_name || "").trim();
  const birth = (row.birth_date || "").trim();
  if (!name || PLACEHOLDER_WALLET_NAMES.has(name)) return true;
  if (!isValidBirthDateStr(birth)) return true;
  return false;
}

/**
 * 클라이언트/리포트 프로필 입력을 안전하게 검증해 saju_wallets의 프로필 5개 컬럼 패치만 생성합니다.
 * (coins / unlocked_themes 등 민감 컬럼은 절대 포함하지 않습니다.)
 */
export function buildSafeWalletProfilePatch(
  profile?: WalletProfileInput | null
): WalletProfilePatch | null {
  if (!profile || typeof profile !== "object") return null;
  const rawName = typeof profile.name === "string" ? profile.name.trim().slice(0, 20) : "";
  if (!rawName || PLACEHOLDER_WALLET_NAMES.has(rawName)) return null;
  if (!isValidBirthDateStr(profile.birthDate)) return null;
  const gender: "female" | "male" | null =
    profile.gender === "male"
      ? "male"
      : profile.gender === "female"
        ? "female"
        : null;
  if (!gender) return null;

  const calendarType: "solar" | "lunar" =
    profile.calendarType === "lunar" ? "lunar" : "solar";
  const birthHour =
    typeof profile.birthHour === "string" && profile.birthHour.trim()
      ? profile.birthHour.trim().slice(0, 32)
      : "unknown";

  return {
    user_name: rawName,
    birth_date: profile.birthDate.trim(),
    gender,
    calendar_type: calendarType,
    birth_hour: birthHour,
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
    user_name:
      (params.profile?.name || DEFAULT_WALLET_PLACEHOLDER_NAME)
        .trim()
        .slice(0, 20) || DEFAULT_WALLET_PLACEHOLDER_NAME,
    birth_date: isValidBirthDateStr(params.profile?.birthDate)
      ? params.profile.birthDate.trim()
      : DEFAULT_WALLET_PLACEHOLDER_BIRTH,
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
    promo_coins: number;
    review_reward_claimed: boolean;
    review_reward_claimed_at: string | null;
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
  }>,
  options?: {
    expectedCoins?: number;
    expectedFollowUpCredits?: number;
    expectedFreeChatTickets?: number;
  }
): Promise<WalletDbRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return null;

  const casFilters: string[] = [];
  if (
    typeof options?.expectedCoins === "number" &&
    Number.isFinite(options.expectedCoins)
  ) {
    casFilters.push(`coins=eq.${Math.max(0, Math.trunc(options.expectedCoins))}`);
  }
  if (
    typeof options?.expectedFollowUpCredits === "number" &&
    Number.isFinite(options.expectedFollowUpCredits)
  ) {
    casFilters.push(
      `chat_follow_up_credits=eq.${Math.max(0, Math.trunc(options.expectedFollowUpCredits))}`
    );
  }
  if (
    typeof options?.expectedFreeChatTickets === "number" &&
    Number.isFinite(options.expectedFreeChatTickets)
  ) {
    casFilters.push(
      `free_chat_tickets=eq.${Math.max(0, Math.trunc(options.expectedFreeChatTickets))}`
    );
  }
  const casQuery = casFilters.length > 0 ? `&${casFilters.join("&")}` : "";

  const url = `${supabaseUrl}/rest/v1/saju_wallets?wallet_id=eq.${encodeURIComponent(walletId)}${casQuery}`;
  const nowIso = new Date().toISOString();

  let res = await fetch(url, {
    method: "PATCH",
    headers: authHeaders(supabaseKey, {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    }),
    body: JSON.stringify({
      ...patch,
      updated_at: nowIso,
    }),
    cache: "no-store",
  });

  // promo_coins / review_reward_claimed 마이그레이션 미적용 DB 호환 폴백
  if (
    !res.ok &&
    res.status === 400 &&
    ("promo_coins" in patch ||
      "review_reward_claimed" in patch ||
      "review_reward_claimed_at" in patch)
  ) {
    const fallbackPatch = { ...patch };
    delete fallbackPatch.promo_coins;
    delete fallbackPatch.review_reward_claimed;
    delete fallbackPatch.review_reward_claimed_at;

    res = await fetch(url, {
      method: "PATCH",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify({
        ...fallbackPatch,
        updated_at: nowIso,
      }),
      cache: "no-store",
    });
  }

  if (!res.ok) return null;
  const rows = (await res.json()) as WalletDbRow[];
  return rows[0] ?? null;
}

export type WalletOptimisticDecision<TMeta = Record<string, unknown>> =
  | {
      proceed: true;
      patch: Parameters<typeof updateWalletFields>[1];
      meta?: TMeta;
    }
  | {
      proceed: false;
      reason: string;
      meta?: TMeta;
    };

export type WalletOptimisticResult<TMeta = Record<string, unknown>> =
  | {
      ok: true;
      wallet: WalletDbRow;
      prevWallet: WalletDbRow;
      meta?: TMeta;
    }
  | {
      ok: false;
      reason: "not_found" | "conflict" | string;
      wallet: WalletDbRow | null;
      meta?: TMeta;
    };

/**
 * 코드 기반 낙관적 락(Optimistic CAS: WHERE wallet_id = ? AND coins = ?):
 * - 별도 DB RPC 마이그레이션 없이 동시 차감(더블 스펜딩)과 충전·차감 경합(당근 유실)을 방지
 * - 충돌(0행 갱신) 시 최신 잔액을 재조회해 최대 maxAttempts회 재시도
 */
export async function mutateWalletWithOptimisticLock<
  TMeta = Record<string, unknown>,
>(
  walletId: string,
  decide: (current: WalletDbRow) => WalletOptimisticDecision<TMeta>,
  maxAttempts = 5
): Promise<WalletOptimisticResult<TMeta>> {
  let latest: WalletDbRow | null = null;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const current = await findWalletById(walletId);
    if (!current) {
      return { ok: false, reason: "not_found", wallet: null };
    }
    latest = current;
    const expectedCoins = Math.max(0, Math.trunc(Number(current.coins ?? 0)));
    const expectedFollowUpCredits =
      typeof current.chat_follow_up_credits === "number"
        ? Math.max(0, Math.trunc(current.chat_follow_up_credits))
        : undefined;
    const expectedFreeChatTickets =
      typeof current.free_chat_tickets === "number"
        ? Math.max(0, Math.trunc(current.free_chat_tickets))
        : undefined;
    const decision = decide(current);
    if (!decision.proceed) {
      return {
        ok: false,
        reason: decision.reason,
        wallet: current,
        meta: decision.meta,
      };
    }

    const updated = await updateWalletFields(walletId, decision.patch, {
      expectedCoins,
      ...(typeof decision.patch.chat_follow_up_credits === "number" &&
      expectedFollowUpCredits !== undefined
        ? { expectedFollowUpCredits }
        : {}),
      ...(typeof decision.patch.free_chat_tickets === "number" &&
      expectedFreeChatTickets !== undefined
        ? { expectedFreeChatTickets }
        : {}),
    });
    if (updated) {
      return {
        ok: true,
        wallet: updated,
        prevWallet: current,
        meta: decision.meta,
      };
    }
  }
  return { ok: false, reason: "conflict", wallet: latest };
}

export async function creditWalletCoins(
  walletId: string,
  deltaCoins: number
): Promise<WalletDbRow | null> {
  const safeDelta = Math.trunc(deltaCoins);
  if (safeDelta <= 0) return findWalletById(walletId);
  const res = await mutateWalletWithOptimisticLock(walletId, (current) => {
    const prevCoins = Math.max(0, Math.trunc(Number(current.coins ?? 0)));
    return {
      proceed: true,
      patch: { coins: prevCoins + safeDelta },
    };
  });
  return res.ok ? res.wallet : null;
}

export async function creditPromoWalletCoins(
  walletId: string,
  deltaCoins: number
): Promise<WalletDbRow | null> {
  const safeDelta = Math.trunc(deltaCoins);
  if (safeDelta <= 0) return findWalletById(walletId);
  const res = await mutateWalletWithOptimisticLock(walletId, (current) => {
    const prevCoins = Math.max(0, Math.trunc(Number(current.coins ?? 0)));
    const prevPromo = getWalletPromoCoins(current);
    return {
      proceed: true,
      patch: {
        coins: prevCoins + safeDelta,
        promo_coins: prevPromo + safeDelta,
      },
    };
  });
  return res.ok ? res.wallet : null;
}

export async function deductWalletCoinsForRefund(
  walletId: string,
  refundCoins: number
): Promise<{ wallet: WalletDbRow | null; actualDeducted: number }> {
  const safeRefund = Math.trunc(refundCoins);
  if (safeRefund <= 0) {
    const current = await findWalletById(walletId);
    return { wallet: current, actualDeducted: 0 };
  }
  const res = await mutateWalletWithOptimisticLock<{ actualDeducted: number }>(
    walletId,
    (current) => {
      const prevCoins = Math.max(0, Math.trunc(Number(current.coins ?? 0)));
      const prevPromo = getWalletPromoCoins(current);
      const refundablePaidCoins = Math.max(0, prevCoins - prevPromo);
      const actualDeducted = Math.min(refundablePaidCoins, safeRefund);
      const nextCoins = Math.max(prevPromo, prevCoins - actualDeducted);
      return {
        proceed: true,
        patch: { coins: nextCoins, promo_coins: prevPromo },
        meta: { actualDeducted },
      };
    }
  );
  if (!res.ok) {
    return { wallet: res.wallet, actualDeducted: 0 };
  }
  return {
    wallet: res.wallet,
    actualDeducted: res.meta?.actualDeducted ?? 0,
  };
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

export async function findLatestRecentChargeIntentByWalletId(
  walletId: string,
  withinMinutes = 30
): Promise<ChargeIntentDbRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey || !walletId.trim()) return null;

  const sinceIso = new Date(
    Date.now() - Math.max(5, withinMinutes) * 60_000
  ).toISOString();
  const res = await fetch(
    `${supabaseUrl}/rest/v1/carrot_charge_intents?wallet_id=eq.${encodeURIComponent(walletId.trim())}&created_at=gte.${encodeURIComponent(sinceIso)}&order=created_at.desc&limit=1`,
    { headers: authHeaders(supabaseKey), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as ChargeIntentDbRow[];
  return rows[0] ?? null;
}

export async function listChargeIntentsByWalletId(
  walletId: string,
  limit = 30
): Promise<ChargeIntentDbRow[]> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey || !walletId.trim()) return [];

  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  const res = await fetch(
    `${supabaseUrl}/rest/v1/carrot_charge_intents?wallet_id=eq.${encodeURIComponent(walletId.trim())}&status=in.(completed,partial_refunded,refunded)&order=created_at.desc&limit=${safeLimit}`,
    { headers: authHeaders(supabaseKey), cache: "no-store" }
  );
  if (!res.ok) {
    // 마이그레이션 전(partial_refunded 제약 미적용) 호환 폴백
    const fallbackRes = await fetch(
      `${supabaseUrl}/rest/v1/carrot_charge_intents?wallet_id=eq.${encodeURIComponent(walletId.trim())}&status=in.(completed,refunded)&order=created_at.desc&limit=${safeLimit}`,
      { headers: authHeaders(supabaseKey), cache: "no-store" }
    );
    if (!fallbackRes.ok) return [];
    return (await fallbackRes.json()) as ChargeIntentDbRow[];
  }
  return (await res.json()) as ChargeIntentDbRow[];
}

export async function findChargeIntentsByRefCodes(
  refCodes: string[]
): Promise<ChargeIntentDbRow[]> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return [];
  const unique = Array.from(
    new Set(
      refCodes
        .map((c) => c.trim())
        .filter((c) => /^[A-Za-z0-9_-]{4,80}$/.test(c))
    )
  ).slice(0, 100);
  if (unique.length === 0) return [];

  const inList = unique.map((c) => `"${c}"`).join(",");
  const res = await fetch(
    `${supabaseUrl}/rest/v1/carrot_charge_intents?ref_code=in.(${encodeURIComponent(inList)})`,
    { headers: authHeaders(supabaseKey), cache: "no-store" }
  );
  if (!res.ok) return [];
  return (await res.json()) as ChargeIntentDbRow[];
}

export async function updateChargeIntent(
  refCode: string,
  patch: Partial<ChargeIntentDbRow>
): Promise<ChargeIntentDbRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return null;

  let res = await fetch(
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

  // 부분 환불 마이그레이션 미적용 DB 호환 폴백:
  // refunded_amount/refunded_coins 컬럼 또는 partial_refunded 상태 제약 실패 시 raw_payload(refundLedger)는 보존하고 호환 필드로 저장
  if (
    !res.ok &&
    res.status === 400 &&
    (patch.refunded_amount !== undefined ||
      patch.refunded_coins !== undefined ||
      patch.status === "partial_refunded")
  ) {
    const compatPatch: Record<string, unknown> = { ...patch };
    delete compatPatch.refunded_amount;
    delete compatPatch.refunded_coins;
    if (compatPatch.status === "partial_refunded") {
      compatPatch.status = "completed";
    }
    res = await fetch(
      `${supabaseUrl}/rest/v1/carrot_charge_intents?ref_code=eq.${encodeURIComponent(refCode)}`,
      {
        method: "PATCH",
        headers: authHeaders(supabaseKey, {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        }),
        body: JSON.stringify(compatPatch),
        cache: "no-store",
      }
    );
  }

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
  if (!res.ok) {
    throw new Error(`groble_webhook_events lookup failed (HTTP ${res.status})`);
  }
  const rows = (await res.json()) as Array<{ idempotency_key: string }>;
  return rows.length > 0;
}

const IN_FLIGHT_GROBLE_KEYS = new Set<string>();

export function releaseGrobleInFlight(idempotencyKey: string): void {
  if (idempotencyKey) {
    IN_FLIGHT_GROBLE_KEYS.delete(idempotencyKey);
  }
}

/**
 * 그로블 웹훅 멱등성 선점 가드:
 * 1) 동일 인스턴스 내 동시 진입 즉시 차단 (IN_FLIGHT_GROBLE_KEYS)
 * 2) 멀티 인스턴스 환경에서는 groble_webhook_events PK(idempotency_key) INSERT 선점으로 409 중복 차단
 */
export async function claimGrobleWebhookEvent(params: {
  idempotencyKey: string;
  eventId?: string;
  eventType: string;
  refCode?: string;
  grobleOrderId?: string;
}): Promise<"claimed" | "duplicate" | "unconfigured" | "db_error"> {
  const key = params.idempotencyKey.trim();
  if (!key) return "unconfigured";

  if (IN_FLIGHT_GROBLE_KEYS.has(key)) {
    return "duplicate";
  }
  IN_FLIGHT_GROBLE_KEYS.add(key);

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return "unconfigured";
  }

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/groble_webhook_events`, {
      method: "POST",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      }),
      body: JSON.stringify({
        idempotency_key: key,
        event_id: params.eventId || null,
        event_type: params.eventType,
        ref_code: params.refCode || null,
        groble_order_id: params.grobleOrderId || null,
        processed_at: new Date().toISOString(),
        payload: { status: "processing" },
      }),
      cache: "no-store",
    });

    if (res.status === 409) {
      IN_FLIGHT_GROBLE_KEYS.delete(key);
      return "duplicate";
    }
    if (res.ok) {
      return "claimed";
    }
    IN_FLIGHT_GROBLE_KEYS.delete(key);
    return "db_error";
  } catch {
    IN_FLIGHT_GROBLE_KEYS.delete(key);
    return "db_error";
  }
}

/**
 * 지갑 적립 등 핵심 처리가 실패(500)한 경우 선점 키를 회수해 그로블 재전송이 정상 재처리되도록 보장
 */
export async function releaseGrobleWebhookEventClaim(
  idempotencyKey: string
): Promise<void> {
  const key = idempotencyKey.trim();
  IN_FLIGHT_GROBLE_KEYS.delete(key);
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey || !key) return;

  await fetch(
    `${supabaseUrl}/rest/v1/groble_webhook_events?idempotency_key=eq.${encodeURIComponent(key)}`,
    {
      method: "DELETE",
      headers: authHeaders(supabaseKey, { Prefer: "return=minimal" }),
      cache: "no-store",
    }
  ).catch(() => {});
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
      Prefer: "resolution=merge-duplicates,return=minimal",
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
