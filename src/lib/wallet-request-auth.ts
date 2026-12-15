import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { normalizePhoneDigits } from "@/lib/order-security";
import {
  getPhoneSessionFromRequest,
  setPhoneSessionCookie,
  shouldRefreshPhoneSession,
  type PhoneSessionPayload,
} from "@/lib/phone-session";
import {
  createPhoneWallet,
  findWalletById,
  findWalletByPhoneDigits,
  type SanitizedWallet,
  type WalletDbRow,
} from "@/lib/wallet-db";
import {
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

export async function resolveAuthenticatedWalletFromRequest(
  req: NextRequest
): Promise<{
  row: WalletDbRow | null;
  phoneSession: PhoneSessionPayload | null;
  phoneDigits: string;
}> {
  let row: WalletDbRow | null = null;
  const phoneSession = getPhoneSessionFromRequest(req);

  if (phoneSession) {
    row = await findWalletByPhoneDigits(phoneSession.phoneDigits);
    if (!row) {
      const created = await createPhoneWallet({
        phoneDigits: phoneSession.phoneDigits,
        pinHash: null,
        initialCoins: 0,
      });
      row = created.row;
    }
  }

  if (!row) {
    const token = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
    if (token) {
      const walletId = parseWalletTokenSubject(token);
      if (walletId) {
        const candidate = await findWalletById(walletId);
        if (
          candidate &&
          verifyWalletAccessToken(token, candidate.wallet_id, candidate.pin_hash)
        ) {
          row = candidate;
        }
      }
    }
  }

  const phoneDigits = normalizePhoneDigits(
    phoneSession?.phoneDigits || row?.phone_digits || row?.keeper_phone || ""
  );

  return { row, phoneSession, phoneDigits };
}

export function formatClientWalletForSession(
  wallet: SanitizedWallet,
  phoneSession: PhoneSessionPayload | null
): SanitizedWallet {
  if (phoneSession?.isAdAccount) {
    return {
      ...wallet,
      coins: Math.max(999, wallet.coins),
    };
  }
  return wallet;
}

export function maybeRefreshPhoneCookie(
  res: NextResponse,
  req: NextRequest,
  phoneSession: PhoneSessionPayload | null
): NextResponse {
  if (phoneSession && shouldRefreshPhoneSession(phoneSession)) {
    setPhoneSessionCookie(res, req, phoneSession.phoneDigits, {
      isAdAccount: phoneSession.isAdAccount,
    });
  }
  return res;
}

export function isAdminRequest(req: NextRequest): boolean {
  const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminCookieToken(cookieToken);
}
