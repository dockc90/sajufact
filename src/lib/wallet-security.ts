import crypto from "crypto";
import type { NextRequest } from "next/server";
import { isAdminSession, normalizePhoneDigits } from "@/lib/order-security";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";

export const WALLET_TOKEN_HEADER = "x-wallet-token";
const WALLET_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30일
export const GUEST_PENDING_WALLET_ID = "guest_pending";

export function buildPhoneWalletId(phoneDigits: string): string {
  const clean = normalizePhoneDigits(phoneDigits);
  return `wp_${clean}`;
}

export function isPhoneWalletId(walletId?: string | null): boolean {
  return Boolean(walletId && /^wp_\d{10,11}$/.test(walletId));
}

export function isGuestPendingWalletId(walletId?: string | null): boolean {
  return Boolean(
    walletId &&
      (walletId === GUEST_PENDING_WALLET_ID || walletId.startsWith("guest_"))
  );
}

function getWalletTokenSecret(): string {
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
 * 지갑 서명 키: 서버 시크릿 + 지갑 pin_hash 결합
 * → PIN 재설정 시 기존 기기의 X-Wallet-Token 자동 무효화
 */
function deriveWalletSigningKey(pinHash: string): string {
  const secret = getWalletTokenSecret();
  if (!secret) return "";
  return `${secret}::WALLET::${pinHash}`;
}

export function createWalletAccessToken(
  walletId: string,
  pinHash: string,
  ttlMs: number = WALLET_TOKEN_TTL_MS
): string {
  const signingKey = deriveWalletSigningKey(pinHash);
  if (!signingKey) {
    throw new Error("Wallet token signing secret is not configured.");
  }
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      sub: walletId,
      scope: "wallet",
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

export function parseWalletTokenSubject(token?: string | null): string | null {
  if (!token || !token.includes(".")) return null;
  const dotIdx = token.indexOf(".");
  const payload = token.slice(0, dotIdx);
  if (!payload) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { sub?: string; scope?: string; exp?: number };
    if (
      parsed.scope !== "wallet" ||
      !parsed.sub ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed.sub;
  } catch {
    return null;
  }
}

export function verifyWalletAccessToken(
  token: string | null | undefined,
  walletId: string,
  pinHash: string | null | undefined
): boolean {
  if (!token || !pinHash || !token.includes(".")) return false;
  const signingKey = deriveWalletSigningKey(pinHash);
  if (!signingKey) return false;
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
    ) as { sub?: string; scope?: string; exp?: number };

    return Boolean(
      parsed.scope === "wallet" &&
        parsed.sub === walletId &&
        typeof parsed.exp === "number" &&
        Date.now() <= parsed.exp
    );
  } catch {
    return false;
  }
}

export function authorizeWalletAccess(
  req: NextRequest,
  wallet: {
    wallet_id: string;
    pin_hash?: string | null;
    phone_digits?: string | null;
  }
): { authorized: boolean; via?: "admin" | "phone_session" | "token" } {
  if (isAdminSession(req)) {
    return { authorized: true, via: "admin" };
  }
  const phoneSession = getPhoneSessionFromRequest(req);
  if (
    phoneSession &&
    (phoneSession.walletId === wallet.wallet_id ||
      (wallet.phone_digits &&
        phoneSession.phoneDigits === normalizePhoneDigits(wallet.phone_digits)))
  ) {
    return { authorized: true, via: "phone_session" };
  }
  const token = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
  if (verifyWalletAccessToken(token, wallet.wallet_id, wallet.pin_hash)) {
    return { authorized: true, via: "token" };
  }
  return { authorized: false };
}

export function generateChargeRefCode(): string {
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
  return `chg_${yy}${mm}${dd}_${suffix}`;
}
