import { NextRequest, NextResponse } from "next/server";
import { AD_ACCOUNT_COOKIE_NAME } from "@/lib/ad-account";
import {
  createOrderAccessToken,
  isValidPhoneDigits,
  maskPhoneNumber,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { findOrdersByPhoneDigits, sanitizeOrderRow } from "@/lib/order-db";
import {
  clearChargeClaimCookie,
  clearPhoneSessionCookie,
  getChargeClaimFromRequest,
  getPhoneSessionFromRequest,
  PHONE_SESSION_MAX_AGE_SECONDS,
  setPhoneSessionCookie,
  shouldRefreshPhoneSession,
  verifyChargeClaimForIntent,
  type PhoneSessionPayload,
} from "@/lib/phone-session";
import {
  createPhoneWallet,
  findChargeIntentByRef,
  findWalletByPhoneDigits,
  sanitizeWalletRow,
} from "@/lib/wallet-db";
import { buildPhoneWalletId } from "@/lib/wallet-security";

/**
 * 현재 기기의 180일 HttpOnly 휴대폰 인증 세션 확인 및 슬라이딩 연장
 * (+ 비로그인 선결제 후 홈으로 바로 복귀한 브라우저의 클레임 쿠키 -> 180일 세션 자동 승격)
 */
export async function GET(req: NextRequest) {
  let session: PhoneSessionPayload | null = getPhoneSessionFromRequest(req);
  let promotedFromChargeClaim = false;

  if (!session) {
    const claim = getChargeClaimFromRequest(req);
    if (claim) {
      const claimedIntent = await findChargeIntentByRef(claim.refCode);
      if (
        claimedIntent &&
        claimedIntent.status === "completed" &&
        verifyChargeClaimForIntent(req, claimedIntent)
      ) {
        const claimedPhone = normalizePhoneDigits(claimedIntent.phone_digits);
        if (isValidPhoneDigits(claimedPhone)) {
          const now = Date.now();
          session = {
            phoneDigits: claimedPhone,
            walletId: buildPhoneWalletId(claimedPhone),
            phoneMasked: maskPhoneNumber(claimedPhone),
            iat: now,
            exp: now + PHONE_SESSION_MAX_AGE_SECONDS * 1000,
            v: 2,
          };
          promotedFromChargeClaim = true;
        }
      }
    }
  }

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

    if (promotedFromChargeClaim || shouldRefreshPhoneSession(session)) {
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

  // 클레임 쿠키로 방금 승격되었거나 잔여 기간이 150일 미만이면 180일로 자동 발급·연장
  if (promotedFromChargeClaim || shouldRefreshPhoneSession(session)) {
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
  clearChargeClaimCookie(res, req);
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
