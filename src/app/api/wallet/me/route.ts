import { NextRequest, NextResponse } from "next/server";
import {
  getPhoneSessionFromRequest,
  setPhoneSessionCookie,
  shouldRefreshPhoneSession,
} from "@/lib/phone-session";
import {
  createPhoneWallet,
  findWalletById,
  findWalletByPhoneDigits,
  sanitizeWalletRow,
  type WalletDbRow,
} from "@/lib/wallet-db";
import {
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

export async function GET(req: NextRequest) {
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

  if (!row) {
    return NextResponse.json(
      {
        ok: false,
        requiresPhoneAuth: true,
        error: "휴대폰 6자리 문자 인증이 필요합니다.",
      },
      { status: 401 }
    );
  }

  const sanitizedWallet = phoneSession?.isAdAccount
    ? {
        ...sanitizeWalletRow(row),
        coins: Math.max(999, Number(row.coins ?? 0)),
      }
    : sanitizeWalletRow(row);

  const res = NextResponse.json({
    ok: true,
    authenticated: true,
    isAdAccount: Boolean(phoneSession?.isAdAccount),
    wallet: sanitizedWallet,
  });

  if (phoneSession && shouldRefreshPhoneSession(phoneSession)) {
    setPhoneSessionCookie(res, req, phoneSession.phoneDigits, {
      isAdAccount: Boolean(phoneSession.isAdAccount),
    });
  }

  return res;
}
