import { NextRequest, NextResponse } from "next/server";
import { AD_ACCOUNT_COOKIE_NAME } from "@/lib/ad-account";
import { createOrderAccessToken } from "@/lib/order-security";
import { findOrdersByPhoneDigits, sanitizeOrderRow } from "@/lib/order-db";
import {
  clearPhoneSessionCookie,
  getPhoneSessionFromRequest,
  setPhoneSessionCookie,
  shouldRefreshPhoneSession,
} from "@/lib/phone-session";
import {
  createPhoneWallet,
  findWalletByPhoneDigits,
  sanitizeWalletRow,
} from "@/lib/wallet-db";

/**
 * 현재 기기의 180일 HttpOnly 휴대폰 인증 세션 확인 및 슬라이딩 연장
 */
export async function GET(req: NextRequest) {
  const session = getPhoneSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({
      ok: true,
      authenticated: false,
      phoneMasked: "",
      wallet: null,
      orders: [],
    });
  }

  const checkOnly = req.nextUrl.searchParams.get("checkOnly") === "1";
  if (checkOnly) {
    const res = NextResponse.json({
      ok: true,
      authenticated: true,
      isAdAccount: Boolean(session.isAdAccount),
      phoneMasked: session.phoneMasked,
      walletId: session.walletId,
      expiresAt: new Date(session.exp).toISOString(),
      wallet: null,
      orders: [],
    });

    if (shouldRefreshPhoneSession(session)) {
      setPhoneSessionCookie(res, req, session.phoneDigits, {
        isAdAccount: Boolean(session.isAdAccount),
      });
    }

    return res;
  }

  const includeOrders = req.nextUrl.searchParams.get("includeOrders") === "1";

  const [initialWalletRow, rawOrders] = await Promise.all([
    findWalletByPhoneDigits(session.phoneDigits),
    includeOrders
      ? findOrdersByPhoneDigits(session.phoneDigits)
      : Promise.resolve([]),
  ]);
  let walletRow = initialWalletRow;

  if (!walletRow) {
    const created = await createPhoneWallet({
      phoneDigits: session.phoneDigits,
      pinHash: null,
      initialCoins: 0,
    });
    walletRow = created.row;
  }

  const orders = includeOrders
    ? rawOrders.map((row) => {
        const sanitized = sanitizeOrderRow(row);
        return {
          ...sanitized,
          accessToken: createOrderAccessToken(sanitized.orderCode, row.pin_hash),
        };
      })
    : [];

  const sanitizedWallet = walletRow
    ? session.isAdAccount
      ? {
          ...sanitizeWalletRow(walletRow),
          coins: Math.max(999, Number(walletRow.coins ?? 0)),
        }
      : sanitizeWalletRow(walletRow)
    : null;

  const res = NextResponse.json({
    ok: true,
    authenticated: true,
    isAdAccount: Boolean(session.isAdAccount),
    phoneMasked: session.phoneMasked,
    walletId: session.walletId,
    expiresAt: new Date(session.exp).toISOString(),
    wallet: sanitizedWallet,
    orders,
  });

  // 잔여 기간이 150일 미만이면 방문 시 180일로 자동 연장
  if (shouldRefreshPhoneSession(session)) {
    setPhoneSessionCookie(res, req, session.phoneDigits, {
      isAdAccount: Boolean(session.isAdAccount),
    });
  }

  return res;
}

/**
 * 이 기기에서 휴대폰 인증 세션 로그아웃 (쿠키 삭제 — 서버 데이터는 그대로 유지)
 */
export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ ok: true, authenticated: false });
  clearPhoneSessionCookie(res, req);
  res.cookies.set(AD_ACCOUNT_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure:
      req.nextUrl.origin.startsWith("https://") ||
      process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/",
  });
  return res;
}
