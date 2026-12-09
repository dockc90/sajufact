import { NextRequest, NextResponse } from "next/server";
import { getCarrotPackageById } from "@/lib/carrot-packages";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";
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

  // ref 파라미터가 유실된 결제 복귀(/charge/complete)에서도 최근 30분 내 충전 건을 자동 추적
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
      return NextResponse.json(
        {
          ok: false,
          requiresPhoneAuth: true,
          error: "충전 내역을 확인하려면 휴대폰 6자리 인증이 필요합니다.",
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

  const wallet = await findWalletById(intent.wallet_id);
  if (!wallet) {
    return NextResponse.json(
      { ok: false, error: "연결된 당근 지갑을 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const auth = authorizeWalletAccess(req, wallet);
  if (!auth.authorized) {
    return NextResponse.json(
      {
        ok: false,
        requiresPin: true,
        requiresPhoneAuth: true,
        error: "충전 내역을 확인하려면 휴대폰 6자리 인증이 필요합니다.",
      },
      { status: 401 }
    );
  }

  return NextResponse.json({
    ok: true,
    intent: formatIntentResponse(intent),
    wallet: sanitizeWalletRow(wallet),
  });
}
