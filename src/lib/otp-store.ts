import crypto from "crypto";
import { BUSINESS_INFO } from "@/lib/legal";
import { getSupabaseConfig } from "@/lib/order-db";

export const OTP_TTL_SECONDS = 180; // 3분 유효
export const OTP_RESEND_COOLDOWN_SECONDS = 60; // 60초 재발송 쿨다운
export const OTP_MAX_DAILY_SENDS_PER_PHONE = 5; // 번호당 하루 최대 5회
export const OTP_MAX_HOURLY_SENDS_PER_IP = 15; // IP당 시간당 최대 15회 (SMS 폭탄 방어)
export const OTP_MAX_VERIFY_ATTEMPTS = 5; // 코드당 최대 5회 검증 시도

interface OtpRow {
  phone_digits: string;
  code_hash: string;
  expires_at: string;
  verify_attempts: number;
  send_count_today: number;
  send_day_key: string;
  last_sent_at: string;
  last_ip?: string | null;
  updated_at: string;
}

// Supabase 미적용/로컬 대비 메모리 폴백
const MEMORY_OTP_STORE = new Map<string, OtpRow>();
const MEMORY_IP_WINDOW = new Map<string, number[]>();

function getKstDayKey(nowMs: number = Date.now()): string {
  const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function getOtpPepper(): string {
  return (
    process.env.ORDER_TOKEN_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "sajufact-otp-pepper"
  );
}

export function generateSixDigitOtp(): string {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.OTP_TEST_MODE === "true" &&
    process.env.OTP_TEST_FIXED_CODE &&
    /^\d{6}$/.test(process.env.OTP_TEST_FIXED_CODE)
  ) {
    return process.env.OTP_TEST_FIXED_CODE;
  }
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtpCode(phoneDigits: string, code: string, salt: string): string {
  const digest = crypto
    .createHmac("sha256", getOtpPepper())
    .update(`${phoneDigits}:${salt}:${code}`)
    .digest("hex");
  return `${salt}$${digest}`;
}

function verifyOtpHash(phoneDigits: string, code: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const computedHex = crypto
    .createHmac("sha256", getOtpPepper())
    .update(`${phoneDigits}:${salt}:${code}`)
    .digest("hex");
  try {
    const a = Buffer.from(computedHex, "hex");
    const b = Buffer.from(expectedHex, "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function checkAndRecordIpSendLimit(ip: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const cleanIp = (ip || "unknown").trim();
  const now = Date.now();
  const hourAgo = now - 60 * 60 * 1000;
  const timestamps = (MEMORY_IP_WINDOW.get(cleanIp) || []).filter(
    (t) => t > hourAgo
  );

  if (timestamps.length >= OTP_MAX_HOURLY_SENDS_PER_IP) {
    const oldest = timestamps[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + 60 * 60 * 1000 - now) / 1000)
    );
    MEMORY_IP_WINDOW.set(cleanIp, timestamps);
    return { allowed: false, retryAfterSeconds };
  }

  timestamps.push(now);
  if (MEMORY_IP_WINDOW.size >= 5000 && !MEMORY_IP_WINDOW.has(cleanIp)) {
    for (const [k, list] of MEMORY_IP_WINDOW.entries()) {
      const alive = list.filter((t) => t > hourAgo);
      if (alive.length === 0) {
        MEMORY_IP_WINDOW.delete(k);
      } else {
        MEMORY_IP_WINDOW.set(k, alive);
      }
      if (MEMORY_IP_WINDOW.size < 4000) break;
    }
    if (MEMORY_IP_WINDOW.size >= 5000) {
      const firstKey = MEMORY_IP_WINDOW.keys().next().value;
      if (firstKey) MEMORY_IP_WINDOW.delete(firstKey);
    }
  }
  MEMORY_IP_WINDOW.set(cleanIp, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}

async function fetchOtpRow(phoneDigits: string): Promise<OtpRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return MEMORY_OTP_STORE.get(phoneDigits) ?? null;
  }

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/phone_otp_codes?phone_digits=eq.${encodeURIComponent(phoneDigits)}&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    );
    if (!res.ok) {
      return MEMORY_OTP_STORE.get(phoneDigits) ?? null;
    }
    const rows = (await res.json()) as OtpRow[];
    return rows[0] ?? MEMORY_OTP_STORE.get(phoneDigits) ?? null;
  } catch {
    return MEMORY_OTP_STORE.get(phoneDigits) ?? null;
  }
}

async function upsertOtpRow(row: OtpRow): Promise<void> {
  MEMORY_OTP_STORE.set(row.phone_digits, row);
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return;

  try {
    await fetch(`${supabaseUrl}/rest/v1/phone_otp_codes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(row),
      cache: "no-store",
    });
  } catch {
    // memory fallback already updated
  }
}

async function deleteOtpRow(phoneDigits: string): Promise<void> {
  MEMORY_OTP_STORE.delete(phoneDigits);
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return;

  try {
    await fetch(
      `${supabaseUrl}/rest/v1/phone_otp_codes?phone_digits=eq.${encodeURIComponent(phoneDigits)}`,
      {
        method: "DELETE",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: "return=minimal",
        },
        cache: "no-store",
      }
    );
  } catch {
    // ignore
  }
}

export async function prepareOtpIssue(
  phoneDigits: string,
  clientIp: string
): Promise<
  | { ok: true; code: string; expiresInSeconds: number; cooldownSeconds: number }
  | { ok: false; status: 429; retryAfterSeconds: number; error: string }
> {
  const nowMs = Date.now();
  const todayKey = getKstDayKey(nowMs);
  const existing = await fetchOtpRow(phoneDigits);

  if (existing) {
    const lastSentMs = new Date(existing.last_sent_at).getTime();
    if (!Number.isNaN(lastSentMs)) {
      const elapsedSec = Math.floor((nowMs - lastSentMs) / 1000);
      if (elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
        const waitSec = OTP_RESEND_COOLDOWN_SECONDS - elapsedSec;
        return {
          ok: false,
          status: 429,
          retryAfterSeconds: waitSec,
          error: `인증번호 재발송은 ${waitSec}초 후에 가능합니다.`,
        };
      }
    }

    const sendsToday =
      existing.send_day_key === todayKey ? Number(existing.send_count_today || 0) : 0;
    if (sendsToday >= OTP_MAX_DAILY_SENDS_PER_PHONE) {
      return {
        ok: false,
        status: 429,
        retryAfterSeconds: 3600,
        error: `오늘 인증번호 발송 한도(5회)를 초과했습니다. 내일 다시 시도하거나 고객센터 이메일(${BUSINESS_INFO.email})로 문의해 주세요.`,
      };
    }
  }

  const ipCheck = checkAndRecordIpSendLimit(clientIp);
  if (!ipCheck.allowed) {
    return {
      ok: false,
      status: 429,
      retryAfterSeconds: ipCheck.retryAfterSeconds,
      error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
    };
  }

  const code = generateSixDigitOtp();
  const salt = crypto.randomBytes(8).toString("hex");
  const prevCount =
    existing && existing.send_day_key === todayKey
      ? Number(existing.send_count_today || 0)
      : 0;

  const nextRow: OtpRow = {
    phone_digits: phoneDigits,
    code_hash: hashOtpCode(phoneDigits, code, salt),
    expires_at: new Date(nowMs + OTP_TTL_SECONDS * 1000).toISOString(),
    verify_attempts: 0,
    send_count_today: prevCount + 1,
    send_day_key: todayKey,
    last_sent_at: new Date(nowMs).toISOString(),
    last_ip: clientIp || null,
    updated_at: new Date(nowMs).toISOString(),
  };

  await upsertOtpRow(nextRow);

  return {
    ok: true,
    code,
    expiresInSeconds: OTP_TTL_SECONDS,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

export async function rollbackOtpIssue(phoneDigits: string): Promise<void> {
  // 발송 실패 시 오늘 누적 발송 횟수(send_count_today)는 보존하되
  // 발급된 코드는 만료 처리하고 재시도 쿨다운만 해제
  const existing = await fetchOtpRow(phoneDigits);
  if (!existing) return;
  const restoredCount = Math.max(0, Number(existing.send_count_today || 1) - 1);
  if (restoredCount === 0) {
    await deleteOtpRow(phoneDigits);
    return;
  }
  await upsertOtpRow({
    ...existing,
    expires_at: new Date(0).toISOString(),
    send_count_today: restoredCount,
    last_sent_at: new Date(0).toISOString(),
    updated_at: new Date().toISOString(),
  });
}

export async function verifyAndConsumeOtp(
  phoneDigits: string,
  code: string
): Promise<
  | { ok: true }
  | { ok: false; status: 401 | 429; remainingAttempts: number; error: string }
> {
  const existing = await fetchOtpRow(phoneDigits);
  if (!existing) {
    return {
      ok: false,
      status: 401,
      remainingAttempts: 0,
      error: "인증번호를 먼저 요청해 주세요.",
    };
  }

  const expiresMs = new Date(existing.expires_at).getTime();
  if (Number.isNaN(expiresMs) || Date.now() > expiresMs) {
    return {
      ok: false,
      status: 401,
      remainingAttempts: 0,
      error: "인증번호 유효시간(3분)이 만료되었습니다. 다시 받아 주세요.",
    };
  }

  const prevAttempts = Number(existing.verify_attempts || 0);
  if (prevAttempts >= OTP_MAX_VERIFY_ATTEMPTS) {
    return {
      ok: false,
      status: 429,
      remainingAttempts: 0,
      error:
        "인증번호 입력 횟수(5회)를 초과했습니다. 새 인증번호를 다시 받아 주세요.",
    };
  }

  const matched = verifyOtpHash(phoneDigits, code.trim(), existing.code_hash);
  if (!matched) {
    const nextAttempts = prevAttempts + 1;
    const remaining = Math.max(0, OTP_MAX_VERIFY_ATTEMPTS - nextAttempts);
    await upsertOtpRow({
      ...existing,
      verify_attempts: nextAttempts,
      updated_at: new Date().toISOString(),
    });
    if (remaining === 0) {
      return {
        ok: false,
        status: 429,
        remainingAttempts: 0,
        error:
          "인증번호를 5회 잘못 입력했습니다. 새 인증번호를 다시 받아 주세요.",
      };
    }
    return {
      ok: false,
      status: 401,
      remainingAttempts: remaining,
      error: `인증번호가 일치하지 않습니다. (남은 시도 ${remaining}회)`,
    };
  }

  // 성공 시 코드 해시는 즉시 무효화하되 일일 발송 횟수 기록은 보존 (무한 발송 우회 차단)
  await upsertOtpRow({
    ...existing,
    code_hash: "CONSUMED",
    expires_at: new Date(0).toISOString(),
    verify_attempts: 0,
    updated_at: new Date().toISOString(),
  });

  return { ok: true };
}
