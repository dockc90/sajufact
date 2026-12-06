import crypto from "crypto";
import type { NextRequest } from "next/server";
import { normalizePhoneDigits } from "@/lib/order-security";

export const AD_ACCOUNT_COOKIE_NAME = "dalto_ad_session";

function timingSafeEqualStr(provided: string, expected: string): boolean {
  if (!expected) return false;
  const a = crypto.createHash("sha256").update(provided, "utf8").digest();
  const b = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

export function getAdAccountCredentials(): {
  id: string;
  password: string;
  phoneDigits: string;
} | null {
  const id = (process.env.AD_ACCOUNT_ID || "").trim();
  const password = (process.env.AD_ACCOUNT_PW || "").trim();
  if (!id || !password) return null;
  const rawPhone = normalizePhoneDigits(process.env.AD_ACCOUNT_PHONE || "01000009998");
  const phoneDigits = /^01[016789]\d{7,8}$/.test(rawPhone) ? rawPhone : "01000009998";
  return { id, password, phoneDigits };
}

export function verifyAdAccountCredentials(id: string, password: string): {
  valid: boolean;
  id?: string;
  phoneDigits?: string;
} {
  const creds = getAdAccountCredentials();
  if (!creds) return { valid: false };
  const ok =
    timingSafeEqualStr(id.trim(), creds.id) &&
    timingSafeEqualStr(password, creds.password);
  if (!ok) return { valid: false };
  return { valid: true, id: creds.id, phoneDigits: creds.phoneDigits };
}

function getSigningSecret(): string {
  return (
    process.env.AD_ACCOUNT_SESSION_SECRET ||
    process.env.ORDER_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.ADMIN_PASSWORD ||
    process.env.AD_ACCOUNT_PW ||
    ""
  ).trim();
}

export function createAdAccountCookieToken(adId: string): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error("AD account signing secret is not configured.");
  }
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30;
  const payload = Buffer.from(
    JSON.stringify({ id: adId.trim(), role: "ad_free", exp })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`dalto-ad-v1:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdAccountCookieToken(token?: string | null): {
  valid: boolean;
  id?: string;
} {
  const creds = getAdAccountCredentials();
  const secret = getSigningSecret();
  if (!creds || !secret || !token || !token.includes(".")) {
    return { valid: false };
  }
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return { valid: false };
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`dalto-ad-v1:${payload}`)
    .digest("base64url");
  if (!timingSafeEqualStr(sig, expectedSig)) return { valid: false };

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { id?: string; role?: string; exp?: number };
    if (
      parsed.role === "ad_free" &&
      parsed.id &&
      timingSafeEqualStr(parsed.id, creds.id) &&
      typeof parsed.exp === "number" &&
      Date.now() <= parsed.exp
    ) {
      return { valid: true, id: parsed.id };
    }
  } catch {
    return { valid: false };
  }
  return { valid: false };
}

export function isAdAccountRequest(req: NextRequest): {
  valid: boolean;
  id?: string;
} {
  const cookieVal = req.cookies.get(AD_ACCOUNT_COOKIE_NAME)?.value;
  const cookieCheck = verifyAdAccountCookieToken(cookieVal);
  if (cookieCheck.valid) return cookieCheck;

  const headerId = (req.headers.get("x-ad-id") || "").trim();
  const headerPw = req.headers.get("x-ad-password") || "";
  if (headerId && headerPw) {
    const check = verifyAdAccountCredentials(headerId, headerPw);
    if (check.valid) return { valid: true, id: check.id };
  }

  return { valid: false };
}
