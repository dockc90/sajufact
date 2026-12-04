import crypto from "crypto";

export const ADMIN_COOKIE_NAME = "sajufact_admin_token";

export function getAdminCredentials(): { id: string; password: string } {
  return {
    id: (process.env.ADMIN_ID || "daltoadmin").trim(),
    password: (process.env.ADMIN_PASSWORD || "dalto!2026").trim(),
  };
}

export function verifyAdminCredentials(id: string, password: string): boolean {
  const creds = getAdminCredentials();
  return id.trim() === creds.id && password === creds.password;
}

function getSigningSecret(): string {
  return (
    process.env.ADMIN_TOKEN_SECRET?.trim() ||
    process.env.ORDER_TOKEN_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "sajufact-admin-fallback-secret"
  );
}

export function createAdminCookieToken(adminId: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30;
  const payload = Buffer.from(JSON.stringify({ id: adminId, exp })).toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminCookieToken(token?: string | null): boolean {
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".");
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
    ) as { id?: string; exp?: number };
    const { id } = getAdminCredentials();
    return Boolean(parsed.id === id && parsed.exp && Date.now() <= parsed.exp);
  } catch {
    return false;
  }
}
