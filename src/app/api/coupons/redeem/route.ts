import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/rate-limit";
import { redeemCouponForWallet } from "@/lib/reviews-coupons-db";
import {
  formatClientWalletForSession,
  maybeRefreshPhoneCookie,
  resolveAuthenticatedWalletFromRequest,
} from "@/lib/wallet-request-auth";

export async function POST(req: NextRequest) {
  const ip = getClientIpFromRequest(req);
  const ipRate = checkRateLimit(`coupon_redeem_ip:${ip}`, {
    max: 15,
    windowMs: 10 * 60 * 1000,
  });
  if (!ipRate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "쿠폰 입력 시도가 너무 많습니다. 10분 뒤 다시 시도해 주세요.",
      },
      { status: 429 }
    );
  }

  const { row, phoneSession, phoneDigits } =
    await resolveAuthenticatedWalletFromRequest(req);
  if (!row) {
    return NextResponse.json(
      {
        ok: false,
        requiresPhoneAuth: true,
        error: "쿠폰 당근 적립을 위해 휴대폰 6자리 인증을 먼저 진행해 주세요.",
      },
      { status: 401 }
    );
  }

  const walletRate = checkRateLimit(`coupon_redeem_wallet:${row.wallet_id}`, {
    max: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (!walletRate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "쿠폰 입력 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.",
      },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as { code?: string };
    const outcome = await redeemCouponForWallet({
      wallet: row,
      phoneDigits,
      rawCode: body.code || "",
    });

    if (!outcome.ok) {
      const status =
        outcome.reason === "already_redeemed" ||
        outcome.reason === "exhausted" ||
        outcome.reason === "inactive" ||
        outcome.reason === "expired"
          ? 409
          : outcome.reason === "schema_not_ready"
            ? 503
            : outcome.reason === "server_error"
              ? 500
              : 400;
      return NextResponse.json(
        { ok: false, reason: outcome.reason, error: outcome.message },
        { status }
      );
    }

    const res = NextResponse.json({
      ok: true,
      couponCode: outcome.couponCode,
      creditedCoins: outcome.creditedCoins,
      wallet: formatClientWalletForSession(outcome.wallet, phoneSession),
      message: outcome.message,
    });
    return maybeRefreshPhoneCookie(res, req, phoneSession);
  } catch {
    return NextResponse.json(
      { ok: false, error: "쿠폰 코드를 읽을 수 없습니다." },
      { status: 400 }
    );
  }
}
