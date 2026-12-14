import crypto from "crypto";
import type { NextRequest, NextResponse } from "next/server";
import { getAdAccountCredentials } from "@/lib/ad-account";
import { maskPhoneNumber, normalizePhoneDigits } from "@/lib/order-security";
import { buildPhoneWalletId } from "@/lib/wallet-security";

export const PHONE_SESSION_COOKIE_NAME = "sajufact_phone_session";
export const PHONE_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 180; // 180일 장기 유지
const PHONE_SESSION_REFRESH_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 150; // 잔여 150일 미만 시 자동 연장

export const CHARGE_CLAIM_COOKIE_NAME = "sajufact_charge_claim";
export const CHARGE_CLAIM_MAX_AGE_SECONDS = 60 * 60 * 2; // 결제 진행·복귀 검증용 2시간 유지

export interface ChargeClaimPayload {
  refCode: string;
  claimNonce: string;
  iat: number;
  exp: number;
  v: number;
}

export interface PhoneSessionPayload {
  phoneDigits: string;
  walletId: string;
  phoneMasked: string;
  isAdAccount?: boolean;
  iat: number;
  exp: number;
  v: number;
}

function getPhoneSessionSecret(): string {
  const configured =
    process.env.ORDER_TOKEN_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "";
  if (configured) return configured;
  return process.env.NODE_ENV === "production"
    ? ""
    : "sajufact-phone-session-dev-secret";
}

export function createPhoneSessionCookieToken(
  phoneDigits: string,
  ttlSeconds: number = PHONE_SESSION_MAX_AGE_SECONDS,
  opts?: { isAdAccount?: boolean }
): string {
  const secret = getPhoneSessionSecret();
  if (!secret) {
    throw new Error("Phone session signing secret is not configured.");
  }
  const clean = normalizePhoneDigits(phoneDigits);
  const now = Date.now();
  const payloadObj: PhoneSessionPayload = {
    phoneDigits: clean,
    walletId: buildPhoneWalletId(clean),
    phoneMasked: maskPhoneNumber(clean),
    ...(opts?.isAdAccount ? { isAdAccount: true } : {}),
    iat: now,
    exp: now + ttlSeconds * 1000,
    v: 2,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", `${secret}::PHONE_SESSION_V2`)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyPhoneSessionCookieToken(
  token?: string | null
): PhoneSessionPayload | null {
  const secret = getPhoneSessionSecret();
  if (!secret || !token || !token.includes(".")) return null;
  const dotIdx = token.indexOf(".");
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig || sig.includes(".")) return null;

  const expectedSig = crypto
    .createHmac("sha256", `${secret}::PHONE_SESSION_V2`)
    .update(payload)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as Partial<PhoneSessionPayload>;

    if (
      !parsed.phoneDigits ||
      !parsed.walletId ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }

    if (parsed.isAdAccount && !getAdAccountCredentials()) {
      return null;
    }

    return {
      phoneDigits: normalizePhoneDigits(parsed.phoneDigits),
      walletId: parsed.walletId,
      phoneMasked: parsed.phoneMasked || maskPhoneNumber(parsed.phoneDigits),
      isAdAccount: Boolean(parsed.isAdAccount),
      iat: Number(parsed.iat ?? 0),
      exp: parsed.exp,
      v: Number(parsed.v ?? 2),
    };
  } catch {
    return null;
  }
}

export function getPhoneSessionFromRequest(
  req: NextRequest
): PhoneSessionPayload | null {
  const raw = req.cookies.get(PHONE_SESSION_COOKIE_NAME)?.value;
  return verifyPhoneSessionCookieToken(raw);
}

export function shouldRefreshPhoneSession(session: PhoneSessionPayload): boolean {
  return session.exp - Date.now() < PHONE_SESSION_REFRESH_THRESHOLD_MS;
}

export function setPhoneSessionCookie(
  res: NextResponse,
  req: NextRequest,
  phoneDigits: string,
  opts?: { isAdAccount?: boolean }
): string {
  const token = createPhoneSessionCookieToken(
    phoneDigits,
    PHONE_SESSION_MAX_AGE_SECONDS,
    opts
  );
  res.cookies.set(PHONE_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      req.nextUrl.origin.startsWith("https://") ||
      process.env.NODE_ENV === "production",
    maxAge: PHONE_SESSION_MAX_AGE_SECONDS,
    path: "/",
  });
  return token;
}

export function clearPhoneSessionCookie(res: NextResponse, req: NextRequest): void {
  res.cookies.set(PHONE_SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure:
      req.nextUrl.origin.startsWith("https://") ||
      process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/",
  });
}

export function hashChargeClaimNonce(claimNonce: string): string {
  return crypto.createHash("sha256").update(claimNonce, "utf8").digest("hex");
}

export function generateChargeClaimPair(): {
  claimNonce: string;
  claimNonceHash: string;
} {
  const claimNonce = crypto.randomBytes(16).toString("hex");
  return {
    claimNonce,
    claimNonceHash: hashChargeClaimNonce(claimNonce),
  };
}

export function createChargeClaimCookieToken(
  refCode: string,
  claimNonce: string,
  ttlSeconds: number = CHARGE_CLAIM_MAX_AGE_SECONDS
): string {
  const secret = getPhoneSessionSecret();
  if (!secret) {
    throw new Error("Charge claim signing secret is not configured.");
  }
  const now = Date.now();
  const payloadObj: ChargeClaimPayload = {
    refCode: refCode.trim(),
    claimNonce: claimNonce.trim(),
    iat: now,
    exp: now + ttlSeconds * 1000,
    v: 1,
  };
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", `${secret}::CHARGE_CLAIM_V1`)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyChargeClaimCookieToken(
  token?: string | null
): ChargeClaimPayload | null {
  const secret = getPhoneSessionSecret();
  if (!secret || !token || !token.includes(".")) return null;
  const dotIdx = token.indexOf(".");
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig || sig.includes(".")) return null;

  const expectedSig = crypto
    .createHmac("sha256", `${secret}::CHARGE_CLAIM_V1`)
    .update(payload)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as Partial<ChargeClaimPayload>;

    if (
      !parsed.refCode ||
      !parsed.claimNonce ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }

    return {
      refCode: parsed.refCode.trim(),
      claimNonce: parsed.claimNonce.trim(),
      iat: Number(parsed.iat ?? 0),
      exp: parsed.exp,
      v: Number(parsed.v ?? 1),
    };
  } catch {
    return null;
  }
}

export function getChargeClaimFromRequest(
  req: NextRequest
): ChargeClaimPayload | null {
  const raw = req.cookies.get(CHARGE_CLAIM_COOKIE_NAME)?.value;
  return verifyChargeClaimCookieToken(raw);
}

export function setChargeClaimCookie(
  res: NextResponse,
  req: NextRequest,
  refCode: string,
  claimNonce: string
): string {
  const token = createChargeClaimCookieToken(
    refCode,
    claimNonce,
    CHARGE_CLAIM_MAX_AGE_SECONDS
  );
  res.cookies.set(CHARGE_CLAIM_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      req.nextUrl.origin.startsWith("https://") ||
      process.env.NODE_ENV === "production",
    maxAge: CHARGE_CLAIM_MAX_AGE_SECONDS,
    path: "/",
  });
  return token;
}

export function clearChargeClaimCookie(
  res: NextResponse,
  req: NextRequest
): void {
  res.cookies.set(CHARGE_CLAIM_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure:
      req.nextUrl.origin.startsWith("https://") ||
      process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/",
  });
}

export function verifyChargeClaimForIntent(
  req: NextRequest,
  intent: {
    ref_code: string;
    raw_payload?: Record<string, unknown> | null;
  }
): boolean {
  const claim = getChargeClaimFromRequest(req);
  if (!claim || claim.refCode !== intent.ref_code) return false;

  const raw =
    intent.raw_payload && typeof intent.raw_payload === "object"
      ? intent.raw_payload
      : null;
  const guestBlock =
    raw?.guestCheckout && typeof raw.guestCheckout === "object"
      ? (raw.guestCheckout as Record<string, unknown>)
      : null;
  const storedHash =
    (typeof guestBlock?.claimNonceHash === "string" &&
      guestBlock.claimNonceHash) ||
    (typeof raw?.claimNonceHash === "string" && raw.claimNonceHash) ||
    "";

  if (!/^[a-f0-9]{64}$/i.test(storedHash)) return false;

  const actualHash = hashChargeClaimNonce(claim.claimNonce);
  try {
    const a = Buffer.from(actualHash.toLowerCase(), "hex");
    const b = Buffer.from(storedHash.toLowerCase(), "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
