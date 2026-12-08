import { NextRequest, NextResponse } from "next/server";
import { getCarrotPackageById } from "@/lib/carrot-packages";
import {
  findChargeIntentByRef,
  findWalletById,
  getEffectiveIntentRefundState,
  sanitizeWalletRow,
} from "@/lib/wallet-db";
import { authorizeWalletAccess } from "@/lib/wallet-security";

export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/wallet/charge-intent/[refCode]">
) {
  const { refCode } = await ctx.params;
  const cleanRef = decodeURIComponent(refCode || "").trim();
  if (!cleanRef) {
    return NextResponse.json(
      { ok: false, error: "충전 참조번호(refCode)가 필요합니다." },
      { status: 400 }
    );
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
        error: "충전 내역을 확인하려면 휴대폰 번호 + 4자리 PIN 인증이 필요합니다.",
      },
      { status: 401 }
    );
  }

  const pkg = getCarrotPackageById(intent.pack_id);
  const refundState = getEffectiveIntentRefundState(intent);

  return NextResponse.json({
    ok: true,
    intent: {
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
    },
    wallet: sanitizeWalletRow(wallet),
  });
}
