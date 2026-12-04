import crypto from "crypto";

export const ADMIN_COOKIE_NAME = "sajufact_admin_token";
export const ADMIN_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30일

export function getAdminPassword(): string {
  const configured = (process.env.ADMIN_PASSWORD || "").trim();
  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? "" : "dalto!2026";
}

/**
 * SHA-256 다이제스트 기반 상수 시간 문자열 비교 (타이밍 사이드채널 방지)
 */
export function timingSafeEqualString(provided: string, expected: string): boolean {
  if (!expected) return false;
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function verifyAdminPassword(password: string): boolean {
  const expected = getAdminPassword();
  if (!expected || !password) return false;
  return timingSafeEqualString(password.trim(), expected);
}

function getSigningSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.ADMIN_TOKEN_SECRET ||
    process.env.ORDER_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.ADMIN_PASSWORD ||
    "sajufact-admin-fallback-secret"
  ).trim();
}

export function createAdminCookieToken(): string {
  const exp = Date.now() + ADMIN_COOKIE_MAX_AGE_SECONDS * 1000;
  const nonce = crypto.randomBytes(12).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({ role: "admin", exp, nonce })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminCookieToken(token?: string | null): boolean {
  if (!token || !token.includes(".")) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { role?: string; id?: string; exp?: number };

    if (!parsed.exp || Date.now() > parsed.exp) return false;
    return parsed.role === "admin" || Boolean(parsed.id);
  } catch {
    return false;
  }
}
