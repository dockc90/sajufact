import { NextRequest, NextResponse } from "next/server";
import { getCarrotPackageById } from "@/lib/carrot-packages";
import { findOrdersByPhoneDigits, sanitizeOrderRow } from "@/lib/order-db";
import {
  createOrderAccessToken,
  isValidPhoneDigits,
  maskPhoneNumber,
  normalizePhoneDigits,
} from "@/lib/order-security";
import {
  getChargeClaimFromRequest,
  getPhoneSessionFromRequest,
  setPhoneSessionCookie,
  verifyChargeClaimForIntent,
} from "@/lib/phone-session";
import { safeDecodeURIComponent } from "@/lib/utils";
import {
  findChargeIntentByRef,
  findLatestRecentChargeIntentByWalletId,
  findWalletById,
  findWalletByPhoneDigits,
  getEffectiveIntentRefundState,
  sanitizeWalletRow,
  type ChargeIntentDbRow,
  type WalletDbRow,
} from "@/lib/wallet-db";
import {
  authorizeWalletAccess,
  isGuestPendingWalletId,
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

function formatIntentResponse(intent: ChargeIntentDbRow) {
  const pkg = getCarrotPackageById(intent.pack_id);
  const refundState = getEffectiveIntentRefundState(intent);
  return {
    refCode: intent.ref_code,
    packId: intent.pack_id,
    packName: pkg?.name || intent.pack_id,
    status: refundState.effectiveStatus,
    expectedAmount: intent.expected_amount,
    expectedCoins: intent.expected_coins,
    paidAmount: intent.paid_amount ?? null,
    creditedCoins: intent.credited_coins,
    refundedAmount: refundState.refundedAmount,
    refundedCoins: refundState.refundedCoins,
    grobleOrderId: intent.groble_order_id ?? null,
    createdAt: intent.created_at,
    completedAt: intent.completed_at ?? null,
    refundedAt: intent.refunded_at ?? null,
  };
}

async function buildClaimedSuccessResponse(
  req: NextRequest,
  intent: ChargeIntentDbRow,
  wallet: WalletDbRow
) {
  const resolvedPhone = normalizePhoneDigits(
    wallet.phone_digits || intent.phone_digits
  );
  const canAutoLogin = isValidPhoneDigits(resolvedPhone);
  const rawOrders = canAutoLogin
    ? await findOrdersByPhoneDigits(resolvedPhone)
    : [];
  const orders = rawOrders.map((row) => {
    const sanitized = sanitizeOrderRow(row);
    return {
      ...sanitized,
      accessToken: createOrderAccessToken(sanitized.orderCode, row.pin_hash),
    };
  });

  const res = NextResponse.json({
    ok: true,
    authenticated: canAutoLogin,
    phoneMasked: canAutoLogin ? maskPhoneNumber(resolvedPhone) : "",
    intent: formatIntentResponse(intent),
    wallet: sanitizeWalletRow(wallet),
    orders,
  });

  if (canAutoLogin) {
    setPhoneSessionCookie(res, req, resolvedPhone);
  }

  return res;
}

export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/wallet/charge-intent/[refCode]">
) {
  const { refCode } = await ctx.params;
  const cleanRef = safeDecodeURIComponent(refCode);
  if (!cleanRef) {
    return NextResponse.json(
      { ok: false, error: "충전 참조번호(refCode)가 필요합니다." },
      { status: 400 }
    );
  }

  // ref 파라미터가 유실된 결제 복귀(/charge/complete)에서도 최근 충전 건 또는 브라우저 클레임 쿠키로 자동 추적
  if (cleanRef === "latest") {
    let authedWallet: WalletDbRow | null = null;
    const phoneSession = getPhoneSessionFromRequest(req);
    if (phoneSession) {
      authedWallet = await findWalletByPhoneDigits(phoneSession.phoneDigits);
    }
    if (!authedWallet) {
      const token = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
      if (token) {
        const walletId = parseWalletTokenSubject(token);
        if (walletId) {
          const candidate = await findWalletById(walletId);
          if (
            candidate &&
            verifyWalletAccessToken(
              token,
              candidate.wallet_id,
              candidate.pin_hash
            )
          ) {
            authedWallet = candidate;
          }
        }
      }
    }

    if (!authedWallet) {
      const claim = getChargeClaimFromRequest(req);
      if (claim) {
        const claimedIntent = await findChargeIntentByRef(claim.refCode);
        if (
          claimedIntent &&
          verifyChargeClaimForIntent(req, claimedIntent)
        ) {
          if (isGuestPendingWalletId(claimedIntent.wallet_id)) {
            return NextResponse.json({
              ok: true,
              intent: formatIntentResponse(claimedIntent),
              wallet: null,
            });
          }
          const isIntentFinalized =
            claimedIntent.status === "completed" ||
            claimedIntent.status === "partial_refunded" ||
            claimedIntent.status === "refunded";
          if (!isIntentFinalized) {
            return NextResponse.json({
              ok: true,
              intent: formatIntentResponse(claimedIntent),
              wallet: null,
            });
          }
          const claimedWallet = await findWalletById(claimedIntent.wallet_id);
          if (claimedWallet) {
            return buildClaimedSuccessResponse(req, claimedIntent, claimedWallet);
          }
        }
      }

      return NextResponse.json(
        {
          ok: false,
          requiresPhoneAuth: true,
          error:
            "다른 브라우저로 열렸거나 세션이 초기화되었습니다. 결제 시 인증한 휴대폰 번호로 지갑을 불러와 주세요.",
        },
        { status: 401 }
      );
    }

    const latestIntent = await findLatestRecentChargeIntentByWalletId(
      authedWallet.wallet_id,
      30
    );

    return NextResponse.json({
      ok: true,
      authenticated: Boolean(phoneSession),
      phoneMasked: phoneSession?.phoneMasked || authedWallet.keeper_phone || "",
      intent: latestIntent ? formatIntentResponse(latestIntent) : null,
      wallet: sanitizeWalletRow(authedWallet),
    });
  }

  const intent = await findChargeIntentByRef(cleanRef);
  if (!intent) {
    return NextResponse.json(
      { ok: false, error: "충전 요청 내역을 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const hasValidClaim = verifyChargeClaimForIntent(req, intent);

  // 비로그인 선결제 직후 아직 그로블 웹훅이 도착하기 전(guest_pending)인 경우:
  // 결제를 시작한 본래 브라우저(클레임 쿠키 일치)에만 pending 폴링 응답 허용
  if (isGuestPendingWalletId(intent.wallet_id)) {
    if (!hasValidClaim) {
      return NextResponse.json(
        {
          ok: false,
          requiresPin: true,
          requiresPhoneAuth: true,
          error:
            "결제를 진행한 브라우저에서 확인하거나 휴대폰 6자리 문자 인증으로 지갑을 불러와 주세요.",
        },
        { status: 401 }
      );
    }
    return NextResponse.json({
      ok: true,
      intent: formatIntentResponse(intent),
      wallet: null,
    });
  }

  const wallet = await findWalletById(intent.wallet_id);
  if (!wallet) {
    return NextResponse.json(
      { ok: false, error: "연결된 당근 지갑을 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const auth = authorizeWalletAccess(req, wallet);
  if (!auth.authorized && !hasValidClaim) {
    return NextResponse.json(
      {
        ok: false,
        requiresPin: true,
        requiresPhoneAuth: true,
        error:
          "다른 브라우저에서 열렸거나 세션이 만료되었습니다. 결제 시 인증한 휴대폰 번호로 지갑을 불러와 주세요.",
      },
      { status: 401 }
    );
  }

  const isIntentFinalized =
    intent.status === "completed" ||
    intent.status === "partial_refunded" ||
    intent.status === "refunded";
  if (
    hasValidClaim &&
    isIntentFinalized &&
    auth.via !== "phone_session" &&
    auth.via !== "admin"
  ) {
    return buildClaimedSuccessResponse(req, intent, wallet);
  }

  const resolvedPhone = normalizePhoneDigits(
    wallet.phone_digits || intent.phone_digits
  );

  return NextResponse.json({
    ok: true,
    authenticated: auth.via === "phone_session",
    phoneMasked: isValidPhoneDigits(resolvedPhone)
      ? maskPhoneNumber(resolvedPhone)
      : "",
    intent: formatIntentResponse(intent),
    wallet: sanitizeWalletRow(wallet),
  });
}
