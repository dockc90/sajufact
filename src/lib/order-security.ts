import crypto from "crypto";
import type { NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";

const PIN_KDF_ALGO = "pbkdf2_sha256";
const PIN_KDF_ITERATIONS = 120_000;
const PIN_KEY_LEN = 32;
const PIN_SALT_BYTES = 16;
const ORDER_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30일

export const ORDER_TOKEN_HEADER = "x-order-token";

export function normalizePhoneDigits(raw?: string | null): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("820") && digits.length >= 12 && digits.length <= 13) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith("821") && digits.length >= 11 && digits.length <= 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isValidPhoneDigits(digits: string): boolean {
  return /^\d{10,11}$/.test(digits);
}

export function formatPhoneNumber(raw?: string | null): string {
  const digits = normalizePhoneDigits(raw).slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

export function maskPhoneNumber(raw?: string | null): string {
  const digits = normalizePhoneDigits(raw);
  if (digits.length < 10) return "";
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-***-${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}-****-${digits.slice(7)}`;
}

export function maskCustomerName(raw?: string | null): string {
  const name = (raw || "").trim();
  if (!name) return "고객";
  if (name.length === 1) return "*";
  if (name.length === 2) return `${name[0]}*`;
  return `${name[0]}${"*".repeat(name.length - 2)}${name[name.length - 1]}`;
}

export function isValidPin(pin?: string | null): boolean {
  return typeof pin === "string" && /^\d{4}$/.test(pin);
}

/**
 * 4자리 PIN을 주문별 16바이트 랜덤 솔트 + PBKDF2-SHA256으로 해싱합니다.
 */
export function hashPin(pin: string): string {
  if (!isValidPin(pin)) {
    throw new Error("PIN must be exactly 4 numeric digits.");
  }
  const salt = crypto.randomBytes(PIN_SALT_BYTES).toString("hex");
  const derived = crypto
    .pbkdf2Sync(pin, salt, PIN_KDF_ITERATIONS, PIN_KEY_LEN, "sha256")
    .toString("hex");
  return `${PIN_KDF_ALGO}$${PIN_KDF_ITERATIONS}$${salt}$${derived}`;
}

/**
 * 저장된 PBKDF2-SHA256 PIN 해시와 상수 시간 비교(timingSafeEqual)로 검증합니다.
 */
export function verifyPin(
  pin: string | null | undefined,
  storedHash: string | null | undefined
): boolean {
  if (!pin || !isValidPin(pin) || !storedHash) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 4) return false;
  const [algo, iterStr, salt, expectedHex] = parts;
  if (algo !== PIN_KDF_ALGO || !salt || !expectedHex) return false;
  const iterations = Number(iterStr);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 2_000_000) {
    return false;
  }

  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (expectedBuf.length !== PIN_KEY_LEN) return false;
    const derivedBuf = crypto.pbkdf2Sync(pin, salt, iterations, PIN_KEY_LEN, "sha256");
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function getServerTokenSecret(): string {
  const configured =
    process.env.ORDER_TOKEN_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "";
  if (configured) return configured;
  return process.env.NODE_ENV === "production"
    ? ""
    : "sajufact-order-token-dev-secret";
}

/**
 * 서명 키에 서버 시크릿 + 해당 주문의 pin_hash를 결합합니다.
 * PIN이 재설정되면 pin_hash가 바뀌어 기존 기기의 토큰이 즉시 무효화됩니다.
 */
function deriveOrderSigningKey(pinHash: string | null | undefined): string {
  const secret = getServerTokenSecret();
  if (!secret) return "";
  return `${secret}::${pinHash || "LEGACY_NO_PIN"}`;
}

export function createOrderAccessToken(
  orderCode: string,
  pinHash: string | null | undefined,
  ttlMs: number = ORDER_TOKEN_TTL_MS
): string {
  const signingKey = deriveOrderSigningKey(pinHash);
  if (!signingKey) {
    throw new Error("Order token signing secret is not configured.");
  }
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      sub: orderCode,
      iat: now,
      exp: now + ttlMs,
      v: 1,
    })
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", signingKey)
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
}

export function verifyOrderAccessToken(
  token: string | null | undefined,
  orderCode: string,
  pinHash: string | null | undefined
): boolean {
  const signingKey = deriveOrderSigningKey(pinHash);
  if (!signingKey || !token || !token.includes(".")) return false;
  const dotIdx = token.indexOf(".");
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig || sig.includes(".")) return false;

  const expectedSig = crypto
    .createHmac("sha256", signingKey)
    .update(payload)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { sub?: string; exp?: number; v?: number };

    return Boolean(
      parsed.sub === orderCode &&
        typeof parsed.exp === "number" &&
        Date.now() <= parsed.exp
    );
  } catch {
    return false;
  }
}

export function isAdminSession(req: NextRequest): boolean {
  const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminCookieToken(cookieToken);
}

export type OrderAccessVia = "admin" | "phone_session" | "legacy" | "token";

export interface OrderAuthResult {
  authorized: boolean;
  via?: OrderAccessVia;
}

/**
 * 민감 주문/결과지/채팅/교차판매 API 접근 인가 검증:
 * 1) 관리자 인증 세션 쿠키
 * 2) 180일 HttpOnly 휴대폰 OTP 인증 세션 쿠키 (주문 휴대폰 번호 일치)
 * 3) 유효한 X-Order-Token 헤더 (기존 기기 북마크/토큰 호환)
 * 4) 레거시 무보호 주문 (pin_hash IS NULL 이면서 phone_digits IS NULL, 또는 기존 PIN 도입 전 레거시)
 */
export function authorizeOrderAccess(
  req: NextRequest,
  order: {
    order_code?: string | null;
    id: string;
    pin_hash?: string | null;
    phone_digits?: string | null;
    keeper_phone?: string | null;
  }
): OrderAuthResult {
  if (isAdminSession(req)) {
    return { authorized: true, via: "admin" };
  }

  const orderPhoneDigits = normalizePhoneDigits(
    order.phone_digits || order.keeper_phone
  );
  const phoneSession = getPhoneSessionFromRequest(req);
  if (
    phoneSession &&
    orderPhoneDigits &&
    phoneSession.phoneDigits === orderPhoneDigits
  ) {
    return { authorized: true, via: "phone_session" };
  }

  const token = req.headers.get(ORDER_TOKEN_HEADER)?.trim();
  const resolvedCode = order.order_code || order.id;

  if (
    token &&
    (verifyOrderAccessToken(token, resolvedCode, order.pin_hash) ||
      (order.id !== resolvedCode &&
        verifyOrderAccessToken(token, order.id, order.pin_hash)))
  ) {
    return { authorized: true, via: "token" };
  }

  // 기존 PIN/OTP 도입 이전 레거시 주문(pin_hash IS NULL) 하위 호환
  if (!order.pin_hash) {
    return { authorized: true, via: "legacy" };
  }

  return { authorized: false };
}

export function generateOrderCode(): string {
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const yy = String(nowKst.getUTCFullYear()).slice(-2);
  const mm = String(nowKst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(nowKst.getUTCDate()).padStart(2, "0");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `DT-${yy}${mm}${dd}-${suffix}`;
}
