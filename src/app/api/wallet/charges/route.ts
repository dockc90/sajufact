import { NextRequest, NextResponse } from "next/server";
import { getCarrotPackageById } from "@/lib/carrot-packages";
import {
  getPhoneSessionFromRequest,
  setPhoneSessionCookie,
  shouldRefreshPhoneSession,
} from "@/lib/phone-session";
import { calculateRefundEstimate } from "@/lib/refund-policy";
import {
  findWalletById,
  findWalletByPhoneDigits,
  getEffectiveIntentRefundState,
  getRefundableWalletCoins,
  listChargeIntentsByWalletId,
  type WalletDbRow,
} from "@/lib/wallet-db";
import {
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

export interface ServerChargeHistoryItem {
  refCode: string;
  packId: string;
  packName: string;
  status: "completed" | "partial_refunded" | "refunded";
  paidAmount: number;
  creditedCoins: number;
  basePaidCoins: number;
  bonusCoins: number;
  refundedAmount: number;
  refundedCoins: number;
  remainingAmount: number;
  grobleOrderId: string | null;
  createdAt: string;
  completedAt: string | null;
  refundedAt: string | null;
  refundPreview: {
    eligible: boolean;
    refundKind: "full" | "partial" | "ineligible";
    within7Days: boolean | null;
    reasonCode: string;
    finalRefundAmount: number;
    feeApplied: boolean;
    feeRatePct: number;
    refundablePaidCoins: number;
    coinsToDeduct: number;
    customerSummary: string;
  };
}

/**
 * 인증된 휴대폰 지갑의 서버 결제·환불 내역 조회 (carrot_charge_intents)
 * - 기기 변경·캐시 삭제 후에도 고객센터 환불 요청 및 마이페이지 결제내역에서 정확한 결제건을 선택할 수 있도록 제공
 */
export async function GET(req: NextRequest) {
  let wallet: WalletDbRow | null = null;
  const phoneSession = getPhoneSessionFromRequest(req);

  if (phoneSession) {
    wallet = await findWalletByPhoneDigits(phoneSession.phoneDigits);
  }

  if (!wallet) {
    const token = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
    if (token) {
      const walletId = parseWalletTokenSubject(token);
      if (walletId) {
        const candidate = await findWalletById(walletId);
        if (
          candidate &&
          verifyWalletAccessToken(token, candidate.wallet_id, candidate.pin_hash)
        ) {
          wallet = candidate;
        }
      }
    }
  }

  if (!wallet) {
    return NextResponse.json({
      ok: true,
      authenticated: false,
      walletCoins: null,
      charges: [] as ServerChargeHistoryItem[],
    });
  }

  const intents = await listChargeIntentsByWalletId(wallet.wallet_id, 30);
  const walletCoins = Math.max(0, Number(wallet.coins ?? 0));
  const refundableWalletCoins = getRefundableWalletCoins(wallet);

  const charges: ServerChargeHistoryItem[] = intents
    .map((intent): ServerChargeHistoryItem | null => {
      const state = getEffectiveIntentRefundState(intent);
      if (
        state.effectiveStatus !== "completed" &&
        state.effectiveStatus !== "partial_refunded" &&
        state.effectiveStatus !== "refunded"
      ) {
        return null;
      }
      const pkg = getCarrotPackageById(intent.pack_id);
      const estimate = calculateRefundEstimate({
        packId: intent.pack_id,
        paidAmount: state.paidAmount,
        totalCoins: state.creditedCoins,
        walletCoins: refundableWalletCoins,
        paidAtIso: intent.completed_at || intent.created_at,
        alreadyRefundedAmount: state.refundedAmount,
        alreadyRefundedCoins: state.refundedCoins,
      });

      return {
        refCode: intent.ref_code,
        packId: intent.pack_id,
        packName: pkg?.name || intent.pack_id,
        status: state.effectiveStatus,
        paidAmount: state.paidAmount,
        creditedCoins: state.creditedCoins,
        basePaidCoins: estimate.paidCoins,
        bonusCoins: estimate.bonusCoins,
        refundedAmount: state.refundedAmount,
        refundedCoins: state.refundedCoins,
        remainingAmount: state.remainingAmount,
        grobleOrderId: intent.groble_order_id ?? null,
        createdAt: intent.created_at,
        completedAt: intent.completed_at ?? null,
        refundedAt: intent.refunded_at ?? null,
        refundPreview: {
          eligible: estimate.eligible,
          refundKind: estimate.refundKind,
          within7Days: estimate.within7Days,
          reasonCode: estimate.reasonCode,
          finalRefundAmount: estimate.finalRefundAmount,
          feeApplied: estimate.feeApplied,
          feeRatePct: estimate.feeRatePct,
          refundablePaidCoins: estimate.refundablePaidCoins,
          coinsToDeduct: estimate.coinsToDeduct,
          customerSummary: estimate.customerSummary,
        },
      };
    })
    .filter((item): item is ServerChargeHistoryItem => item !== null);

  const res = NextResponse.json({
    ok: true,
    authenticated: true,
    isAdAccount: Boolean(phoneSession?.isAdAccount),
    walletId: wallet.wallet_id,
    walletCoins: phoneSession?.isAdAccount
      ? Math.max(999, walletCoins)
      : walletCoins,
    charges,
  });

  if (phoneSession && shouldRefreshPhoneSession(phoneSession)) {
    setPhoneSessionCookie(res, req, phoneSession.phoneDigits, {
      isAdAccount: Boolean(phoneSession.isAdAccount),
    });
  }

  return res;
}
