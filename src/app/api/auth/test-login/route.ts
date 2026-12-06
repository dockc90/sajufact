import { NextRequest, NextResponse } from "next/server";
import {
  AD_ACCOUNT_COOKIE_NAME,
  createAdAccountCookieToken,
  verifyAdAccountCookieToken,
  verifyAdAccountCredentials,
} from "@/lib/ad-account";
import { findOrdersByPhoneDigits, sanitizeOrderRow } from "@/lib/order-db";
import { createOrderAccessToken, maskPhoneNumber } from "@/lib/order-security";
import {
  clearPhoneSessionCookie,
  setPhoneSessionCookie,
} from "@/lib/phone-session";
import {
  createPhoneWallet,
  findWalletByPhoneDigits,
  sanitizeWalletRow,
} from "@/lib/wallet-db";
import { createWalletAccessToken } from "@/lib/wallet-security";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(AD_ACCOUNT_COOKIE_NAME)?.value;
  const check = verifyAdAccountCookieToken(token);
  return NextResponse.json({
    ok: true,
    isAdAccount: check.valid,
    adId: check.valid ? check.id : null,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      id?: string;
      password?: string;
      profile?: {
        name?: string;
        birthDate?: string;
        gender?: "female" | "male";
        calendarType?: "solar" | "lunar";
        birthHour?: string;
      };
    };
    const id = (body.id || "").trim();
    const password = body.password || "";

    const check = verifyAdAccountCredentials(id, password);
    if (!check.valid || !check.id || !check.phoneDigits) {
      return NextResponse.json(
        { ok: false, error: "아이디 또는 비밀번호가 올바르지 않습니다." },
        { status: 401 }
      );
    }

    let walletRow = await findWalletByPhoneDigits(check.phoneDigits).catch(() => null);
    if (!walletRow) {
      const created = await createPhoneWallet({
        phoneDigits: check.phoneDigits,
        pinHash: null,
        profile: body.profile,
        initialCoins: 0,
      }).catch(() => ({ row: null }));
      walletRow = created.row;
    }

    const orderRows = await findOrdersByPhoneDigits(check.phoneDigits).catch(() => []);
    const orders = orderRows.map((row) => {
      const sanitized = sanitizeOrderRow(row);
      return {
        ...sanitized,
        accessToken: createOrderAccessToken(sanitized.orderCode, row.pin_hash),
      };
    });

    const walletToken = walletRow?.pin_hash
      ? createWalletAccessToken(walletRow.wallet_id, walletRow.pin_hash)
      : null;

    const sanitizedWallet = walletRow
      ? {
          ...sanitizeWalletRow(walletRow),
          coins: Math.max(999, Number(walletRow.coins ?? 0)),
        }
      : null;

    const res = NextResponse.json({
      ok: true,
      authenticated: true,
      isAdAccount: true,
      label: `광고 무료계정 (${check.id})`,
      accountKey: `ad_${check.id}`,
      phoneMasked: maskPhoneNumber(check.phoneDigits),
      wallet: sanitizedWallet,
      walletToken,
      orders,
    });

    setPhoneSessionCookie(res, req, check.phoneDigits, { isAdAccount: true });
    res.cookies.set(AD_ACCOUNT_COOKIE_NAME, createAdAccountCookieToken(check.id), {
      httpOnly: true,
      sameSite: "lax",
      secure:
        req.nextUrl.origin.startsWith("https://") ||
        process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });

    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "테스트 계정 로그인 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ ok: true, authenticated: false });
  res.cookies.delete(AD_ACCOUNT_COOKIE_NAME);
  clearPhoneSessionCookie(res, req);
  return res;
}
