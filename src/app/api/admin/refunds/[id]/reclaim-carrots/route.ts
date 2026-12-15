import { NextRequest, NextResponse } from "next/server";
import { getAdAccountCredentials } from "@/lib/ad-account";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { getSupabaseConfig } from "@/lib/order-db";
import { normalizePhoneDigits } from "@/lib/order-security";
import { calculateRefundEstimate } from "@/lib/refund-policy";
import {
  encodeRefundStepsForLabels,
  extractAdminPreReclaimFromRawPayload,
  extractStoredReclaimRecordFromLabels,
  extractStoredRefundSteps,
  type RefundPreReclaimRecord,
  type RefundStepId,
} from "@/lib/refund-steps";
import {
  creditWalletCoins,
  deductWalletCoinsForRefund,
  findChargeIntentByRef,
  findWalletById,
  findWalletByPhoneDigits,
  getEffectiveIntentRefundState,
  getRefundableWalletCoins,
  listChargeIntentsByWalletId,
  updateChargeIntent,
  type ChargeIntentDbRow,
  type WalletDbRow,
} from "@/lib/wallet-db";
import { safeDecodeURIComponent } from "@/lib/utils";

function extractRefCode(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/\b(chg_[A-Za-z0-9_-]{6,64})\b/);
  return m ? m[1] : null;
}

function extractWalletId(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/\b(wp_\d{10,11})\b/);
  return m ? m[1] : null;
}

function extractPhoneDigits(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/01[016789][-\s]?\d{3,4}[-\s]?\d{4}/);
  if (!m) return null;
  const clean = normalizePhoneDigits(m[0]);
  return /^01[016789]\d{7,8}$/.test(clean) ? clean : null;
}

function parsePaymentFromText(content?: string | null): {
  paidAtIso: string | null;
  totalCarrots: number | null;
  paidAmount: number | null;
} {
  if (!content) return { paidAtIso: null, totalCarrots: null, paidAmount: null };
  let paidAtIso: string | null = null;
  let totalCarrots: number | null = null;
  let paidAmount: number | null = null;

  const dateMatch = content.match(
    /\[선택한 결제건\]\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(오전|오후)\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (dateMatch) {
    let hour = dateMatch[5] ? Number(dateMatch[5]) : 12;
    const min = dateMatch[6] ? Number(dateMatch[6]) : 0;
    const sec = dateMatch[7] ? Number(dateMatch[7]) : 0;
    if (dateMatch[4] === "오후" && hour < 12) hour += 12;
    if (dateMatch[4] === "오전" && hour === 12) hour = 0;
    const parsed = new Date(
      `${dateMatch[1]}-${String(Number(dateMatch[2])).padStart(2, "0")}-${String(
        Number(dateMatch[3])
      ).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(min).padStart(
        2,
        "0"
      )}:${String(sec).padStart(2, "0")}+09:00`
    );
    if (!Number.isNaN(parsed.getTime())) {
      paidAtIso = parsed.toISOString();
    }
  }

  const carrotMatch =
    content.match(/당근\s*(\d+)개\s*충전/) ||
    content.match(/\(\+?(\d+)당근\)/) ||
    content.match(/\+🥕\s*(\d+)개/);
  if (carrotMatch) totalCarrots = Number(carrotMatch[1]);

  const amountMatch = content.match(/([0-9,]+)원/);
  if (amountMatch) {
    const parsed = Number(amountMatch[1].replace(/,/g, ""));
    if (!Number.isNaN(parsed) && parsed > 0) paidAmount = parsed;
  }

  return { paidAtIso, totalCarrots, paidAmount };
}

/**
 * Step 2: 그로블 취소 실행 전에 지갑에서 환불 대상 당근을 먼저 회수하고,
 * 회수된 당근 수량 기준 최종 환불 금액을 확정 저장합니다.
 * - carrot_charge_intents.raw_payload.adminPreReclaim에도 기록하므로
 *   이후 Step 3에서 그로블 취소 웹훅(payment.refunded)이 도착해도 당근이 이중 차감되지 않습니다.
 */
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminCookieToken(token)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 401 }
    );
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const { id: rawId } = await ctx.params;
  const inquiryId = safeDecodeURIComponent(rawId);
  if (!inquiryId) {
    return NextResponse.json(
      { ok: false, error: "환불 문의 ID가 필요합니다." },
      { status: 400 }
    );
  }

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  try {
    const body = (await req.json().catch(() => ({}))) as {
      coinsToReclaim?: number;
      refCode?: string;
    };

    const inqRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?id=eq.${encodeURIComponent(inquiryId)}&select=*&limit=1`,
      { headers, cache: "no-store" }
    );
    if (!inqRes.ok) {
      return NextResponse.json(
        { ok: false, error: "환불 문의를 조회하지 못했습니다." },
        { status: 502 }
      );
    }
    const inqRows = (await inqRes.json()) as Array<Record<string, unknown>>;
    const row = inqRows[0];
    if (!row) {
      return NextResponse.json(
        { ok: false, error: "해당 환불 문의를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    const existingLabels = Array.isArray(row.selected_report_labels)
      ? (row.selected_report_labels as string[])
      : [];
    const existingLabelReclaim =
      extractStoredReclaimRecordFromLabels(existingLabels);
    if (existingLabelReclaim) {
      return NextResponse.json(
        {
          ok: false,
          alreadyReclaimed: true,
          reclaim: existingLabelReclaim,
          error: `이미 당근 ${existingLabelReclaim.actualDeductedCoins}개가 선회수 완료된 건입니다. (중복 회수 방지)`,
        },
        { status: 409 }
      );
    }

    const content = typeof row.content === "string" ? row.content : "";
    const contact = typeof row.contact === "string" ? row.contact : null;
    const userEmail =
      typeof row.user_email === "string" ? row.user_email : null;

    const refCodeHint =
      body.refCode?.trim() ||
      extractRefCode(content) ||
      extractRefCode(contact) ||
      null;
    const walletIdHint =
      extractWalletId(content) ||
      extractWalletId(userEmail) ||
      extractWalletId(contact) ||
      null;
    const phoneHint =
      extractPhoneDigits(contact) || extractPhoneDigits(content) || null;

    let targetIntent: ChargeIntentDbRow | null = refCodeHint
      ? await findChargeIntentByRef(refCodeHint)
      : null;

    let wallet: WalletDbRow | null = null;
    if (targetIntent?.wallet_id) {
      wallet = await findWalletById(targetIntent.wallet_id);
    }
    if (!wallet && walletIdHint) {
      wallet = await findWalletById(walletIdHint);
    }
    if (!wallet && phoneHint) {
      wallet = await findWalletByPhoneDigits(phoneHint);
    }
    const adPhone = getAdAccountCredentials()?.phoneDigits || "01000009998";
    if (
      !wallet &&
      ((userEmail && /무제한|testservice|광고/i.test(userEmail)) ||
        /무제한|테스트계정/i.test(content))
    ) {
      wallet = await findWalletById(`wp_${adPhone}`);
    }

    if (!wallet) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "연결된 유저 지갑을 찾지 못했습니다. '유저·당근' 탭에서 직접 검색해 조정해 주세요.",
        },
        { status: 404 }
      );
    }

    const parsedText = parsePaymentFromText(content);
    if (!targetIntent) {
      const walletIntents = await listChargeIntentsByWalletId(
        wallet.wallet_id,
        15
      );
      if (walletIntents.length > 0) {
        targetIntent =
          (parsedText.paidAmount
            ? walletIntents.find(
                (c) =>
                  (c.paid_amount ?? c.expected_amount) === parsedText.paidAmount
              )
            : undefined) || walletIntents[0];
      }
    }

    if (targetIntent) {
      const existingIntentReclaim = extractAdminPreReclaimFromRawPayload(
        targetIntent.raw_payload
      );
      if (existingIntentReclaim) {
        return NextResponse.json(
          {
            ok: false,
            alreadyReclaimed: true,
            reclaim: existingIntentReclaim,
            error: `이 결제건(${targetIntent.ref_code})은 이미 당근 ${existingIntentReclaim.actualDeductedCoins}개가 선회수되었습니다.`,
          },
          { status: 409 }
        );
      }
      const st = getEffectiveIntentRefundState(targetIntent);
      if (st.effectiveStatus === "refunded") {
        return NextResponse.json(
          {
            ok: false,
            error:
              "이미 그로블 전액 환불 웹훅으로 당근 회수가 완료된 결제건입니다.",
          },
          { status: 409 }
        );
      }
    }

    const walletCoinsBefore = Math.max(0, Number(wallet.coins ?? 0));
    const refundableCoinsBefore = getRefundableWalletCoins(wallet);

    // 1) 차감 전 시점 기준 약관 환불 예정액 산출 (무상 쿠폰·후기 보상 당근 제외)
    const computeEstimateForCoins = (effectiveWalletCoins: number) => {
      if (targetIntent) {
        const state = getEffectiveIntentRefundState(targetIntent);
        return calculateRefundEstimate({
          packId: targetIntent.pack_id,
          paidAmount: state.paidAmount,
          totalCoins: state.creditedCoins,
          walletCoins: effectiveWalletCoins,
          paidAtIso: targetIntent.completed_at || targetIntent.created_at,
          alreadyRefundedAmount: state.refundedAmount,
          alreadyRefundedCoins: state.refundedCoins,
        });
      }
      if (parsedText.paidAmount && parsedText.totalCarrots) {
        return calculateRefundEstimate({
          paidAmount: parsedText.paidAmount,
          totalCoins: parsedText.totalCarrots,
          walletCoins: effectiveWalletCoins,
          paidAtIso: parsedText.paidAtIso,
        });
      }
      return null;
    };

    const baseEstimate = computeEstimateForCoins(refundableCoinsBefore);

    const requestedCoins =
      typeof body.coinsToReclaim === "number" &&
      Number.isFinite(body.coinsToReclaim) &&
      body.coinsToReclaim > 0
        ? Math.min(refundableCoinsBefore, Math.trunc(body.coinsToReclaim))
        : Math.min(refundableCoinsBefore, baseEstimate?.coinsToDeduct ?? 0);

    if (requestedCoins <= 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            walletCoinsBefore <= 0
              ? "현재 유저 지갑에 보유 당근이 0개라 회수할 당근이 없습니다."
              : refundableCoinsBefore <= 0
                ? "현재 보유 중인 당근은 무상 쿠폰·후기 보상으로 지급된 당근이라 유료 환불 회수 대상이 아닙니다."
                : "회수할 당근 수량을 1개 이상 입력해 주세요.",
        },
        { status: 400 }
      );
    }

    // 2) 실제 지갑 당근 차감
    const { wallet: updatedWallet, actualDeducted } =
      await deductWalletCoinsForRefund(wallet.wallet_id, requestedCoins);
    if (!updatedWallet || actualDeducted <= 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "동시 사용 또는 잔액 부족으로 당근 선회수를 완료하지 못했습니다. 최신 지갑 잔액을 다시 확인해 주세요.",
        },
        { status: 409 }
      );
    }
    const walletCoinsAfter = Math.max(
      0,
      Number(updatedWallet.coins ?? walletCoinsBefore - actualDeducted)
    );

    // 3) 실제 회수된 당근 수량(actualDeducted) 기준으로 그로블 환불액 최종 확정
    const finalEstimate =
      baseEstimate && actualDeducted === baseEstimate.coinsToDeduct
        ? baseEstimate
        : computeEstimateForCoins(actualDeducted);

    const confirmedRefundAmount = finalEstimate
      ? finalEstimate.finalRefundAmount
      : actualDeducted * 990;
    const refundKind = finalEstimate ? finalEstimate.refundKind : "partial";
    const feeApplied = finalEstimate ? finalEstimate.feeApplied : false;
    const feeAmount = finalEstimate ? finalEstimate.feeAmount : 0;
    const reclaimedPaidCoins = finalEstimate
      ? finalEstimate.refundablePaidCoins
      : actualDeducted;
    const reclaimedBonusCoins = finalEstimate
      ? finalEstimate.reclaimBonusCoins
      : 0;

    const reclaimRecord: RefundPreReclaimRecord = {
      inquiryId,
      reclaimedAt: new Date().toISOString(),
      requestedCoins,
      actualDeductedCoins: actualDeducted,
      walletCoinsBefore,
      walletCoinsAfter,
      confirmedRefundAmount,
      refundKind,
      feeApplied,
      feeAmount,
      reclaimedPaidCoins,
      reclaimedBonusCoins,
      grobleWebhookMatched: false,
    };

    // 4) carrot_charge_intents.raw_payload.adminPreReclaim 저장 (그로블 웹훅 이중 차감 차단)
    if (targetIntent) {
      const existingRaw =
        targetIntent.raw_payload && typeof targetIntent.raw_payload === "object"
          ? { ...targetIntent.raw_payload }
          : {};
      const intentUpdated = await updateChargeIntent(targetIntent.ref_code, {
        raw_payload: {
          ...existingRaw,
          adminPreReclaim: reclaimRecord,
        },
      });
      if (!intentUpdated) {
        // 선회수 기록 실패 시 그로블 웹훅 이중 차감을 막기 위해 차감한 당근을 즉시 원복
        await creditWalletCoins(wallet.wallet_id, actualDeducted).catch(() => {});
        return NextResponse.json(
          {
            ok: false,
            error:
              "충전 내역에 선회수 기록을 저장하지 못해 차감한 당근을 자동 복구했습니다. 다시 시도해 주세요.",
          },
          { status: 500 }
        );
      }
    }

    // 5) saju_inquiries에 Step 2(carrot_synced) 완료 + 선회수 요약 영구 저장
    const existingSteps = extractStoredRefundSteps(existingLabels);
    const nextSteps: RefundStepId[] = Array.from(
      new Set<RefundStepId>([...existingSteps, "verify_usage", "carrot_synced"])
    );
    const nextLabels = encodeRefundStepsForLabels(
      nextSteps,
      existingLabels,
      reclaimRecord
    );

    await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?id=eq.${encodeURIComponent(inquiryId)}`,
      {
        method: "PATCH",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          selected_report_labels: nextLabels,
          updated_at: new Date().toISOString(),
        }),
        cache: "no-store",
      }
    );

    scheduleAdminAuditLog(req, {
      action: "refunds.pre_reclaim_carrots",
      targetType: "saju_wallets",
      targetId: wallet.wallet_id,
      detail: {
        inquiryId,
        refCode: targetIntent?.ref_code ?? null,
        actualDeducted,
        walletCoinsBefore,
        walletCoinsAfter,
        confirmedRefundAmount,
        refundKind,
      },
    });

    const kindLabel =
      refundKind === "full"
        ? "전액 환불"
        : refundKind === "partial"
          ? feeApplied
            ? "부분 환불 (10% 수수료 공제)"
            : "부분 환불 (수수료 0%)"
          : "환불 불가(약관 확인)";

    return NextResponse.json({
      ok: true,
      reclaim: reclaimRecord,
      walletCoins: walletCoinsAfter,
      refundSteps: nextSteps,
      guideMessage: `당근 ${actualDeducted}개 회수 완료 (${walletCoinsBefore}개 → ${walletCoinsAfter}개) · Step 3 그로블에서 ${kindLabel} ${confirmedRefundAmount.toLocaleString("ko-KR")}원을 실행하세요.`,
    });
  } catch (err) {
    console.error("[Admin Refund Pre-Reclaim POST] Error:", err);
    return NextResponse.json(
      { ok: false, error: "당근 선회수 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
