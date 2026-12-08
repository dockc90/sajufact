import {
  getCarrotPackageById,
  type CarrotPackId,
} from "@/lib/carrot-packages";

export const CARROT_UNIT_PRICE = 990;
export const REFUND_FULL_WINDOW_DAYS = 7;
export const REFUND_VALIDITY_DAYS = 365;
export const REFUND_STATUTE_DAYS = 365 * 5;
export const REFUND_FEE_RATE = 0.1;

export interface RefundLedgerEntry {
  eventId?: string | null;
  idempotencyKey?: string | null;
  occurredAt: string;
  partialRefund: boolean;
  refundAmount: number;
  deductedCoins: number;
  reason?: string | null;
  source: "groble_webhook" | "admin_manual";
}

export interface RefundLedgerSnapshot {
  totalRefundedAmount: number;
  totalRefundedCoins: number;
  events: RefundLedgerEntry[];
}

export interface RefundEstimateInput {
  packId?: CarrotPackId | string | null;
  paidAmount: number;
  totalCoins: number;
  basePaidCoins?: number | null;
  bonusCoins?: number | null;
  walletCoins: number;
  paidAtIso?: string | null;
  alreadyRefundedAmount?: number;
  alreadyRefundedCoins?: number;
  nowMs?: number;
}

export interface RefundEstimateResult {
  eligible: boolean;
  refundKind: "full" | "partial" | "ineligible";
  within7Days: boolean | null;
  within1Year: boolean | null;
  within5Years: boolean | null;
  paidAmount: number;
  remainingPaidAmount: number;
  totalCoins: number;
  paidCoins: number;
  bonusCoins: number;
  unitPrice: number;
  walletCoins: number;
  usedCoins: number;
  refundablePaidCoins: number;
  reclaimBonusCoins: number;
  coinsToDeduct: number;
  usageRatioPct: number;
  feeThresholdPct: number;
  feeApplied: boolean;
  feeRatePct: number;
  grossRefundAmount: number;
  feeAmount: number;
  finalRefundAmount: number;
  reasonCode:
    | "full_within_7_days"
    | "partial_no_fee_threshold_met"
    | "partial_with_10pct_fee"
    | "window_7d_expired"
    | "already_fully_refunded"
    | "no_refundable_paid_coins"
    | "statute_expired";
  summaryLines: string[];
  customerSummary: string;
}

export function isPaymentWithin7Days(
  paidAtIso?: string | null,
  nowMs: number = Date.now()
): boolean | null {
  if (!paidAtIso) return null;
  const ts = new Date(paidAtIso).getTime();
  if (Number.isNaN(ts)) return null;
  const diffDays = (nowMs - ts) / (24 * 60 * 60 * 1000);
  return diffDays >= -1 && diffDays <= REFUND_FULL_WINDOW_DAYS;
}

export function resolvePackCoins(params: {
  packId?: string | null;
  totalCoins?: number | null;
  paidAmount?: number | null;
  basePaidCoins?: number | null;
  bonusCoins?: number | null;
}): {
  paidCoins: number;
  bonusCoins: number;
  totalCoins: number;
  unitPrice: number;
} {
  const pkg = getCarrotPackageById(params.packId);
  const total = Math.max(0, Math.trunc(params.totalCoins ?? 0));
  const amount = Math.max(0, Math.trunc(params.paidAmount ?? 0));

  if (pkg) {
    // 과거 정책(예: 10+2=12, 30+8=38)으로 적립된 기존 주문은 실제 적립 수량(totalCoins)을 존중
    const effectiveTotal = total > 0 ? total : pkg.totalCoins;
    const paidCoins = Math.min(effectiveTotal, pkg.baseCoins);
    const bonusCoins = Math.max(0, effectiveTotal - paidCoins);
    return {
      paidCoins,
      bonusCoins,
      totalCoins: effectiveTotal,
      unitPrice: Math.round(pkg.price / pkg.baseCoins),
    };
  }

  if (
    typeof params.basePaidCoins === "number" &&
    params.basePaidCoins > 0
  ) {
    const paidCoins = Math.min(total || params.basePaidCoins, Math.trunc(params.basePaidCoins));
    const bonusCoins =
      typeof params.bonusCoins === "number"
        ? Math.max(0, Math.trunc(params.bonusCoins))
        : Math.max(0, total - paidCoins);
    return {
      paidCoins,
      bonusCoins,
      totalCoins: paidCoins + bonusCoins,
      unitPrice: amount > 0 ? Math.round(amount / paidCoins) : CARROT_UNIT_PRICE,
    };
  }

  if (total === 34) {
    return { paidCoins: 30, bonusCoins: 4, totalCoins: 34, unitPrice: CARROT_UNIT_PRICE };
  }
  if (total === 38) {
    return { paidCoins: 30, bonusCoins: 8, totalCoins: 38, unitPrice: CARROT_UNIT_PRICE };
  }
  if (total === 11) {
    return { paidCoins: 10, bonusCoins: 1, totalCoins: 11, unitPrice: CARROT_UNIT_PRICE };
  }
  if (total === 12) {
    return { paidCoins: 10, bonusCoins: 2, totalCoins: 12, unitPrice: CARROT_UNIT_PRICE };
  }

  if (total > 0 && amount > 0) {
    const inferredPaid = Math.min(total, Math.max(1, Math.round(amount / CARROT_UNIT_PRICE)));
    return {
      paidCoins: inferredPaid,
      bonusCoins: Math.max(0, total - inferredPaid),
      totalCoins: total,
      unitPrice: Math.round(amount / inferredPaid),
    };
  }

  const fallbackPaid = total > 0 ? total : amount > 0 ? Math.max(1, Math.round(amount / CARROT_UNIT_PRICE)) : 0;
  return {
    paidCoins: fallbackPaid,
    bonusCoins: 0,
    totalCoins: fallbackPaid,
    unitPrice: CARROT_UNIT_PRICE,
  };
}

/**
 * 달토사주 이용약관 제5조·제6조 기준 환불 예정액·회수 당근 산출
 * - 결제일로부터 7일 이내 · 전량 미사용: 전액 환불 (수수료 0%)
 * - 결제일로부터 7일 이내 · 일부 사용:
 *   · 유료 당근 우선 차감, 무상 보너스 당근은 환불액 산정 제외(+ 비례 회수)
 *   · 유료 수량의 60% 이상(결제액 1만원 이하 시 80% 이상) 사용: 잔여 유료 금액 100% 환불
 *   · 그 미만 사용: 잔여 유료 금액에서 10% 수수료 공제(90% 환불)
 * - 결제일로부터 7일 경과: 전자상거래법 제17조 제1항 단순 변심 청약철회 기간 만료로 환불 불가
 *   (단, 시스템 오류·중복 결제 등 회사 귀책사유는 담당자 예외 확인)
 */
export function calculateRefundEstimate(
  input: RefundEstimateInput
): RefundEstimateResult {
  const nowMs = input.nowMs ?? Date.now();
  const paidAmount = Math.max(0, Math.round(input.paidAmount));
  const alreadyRefundedAmount = Math.max(
    0,
    Math.round(input.alreadyRefundedAmount ?? 0)
  );
  const alreadyRefundedCoins = Math.max(
    0,
    Math.trunc(input.alreadyRefundedCoins ?? 0)
  );
  const remainingPaidAmount = Math.max(0, paidAmount - alreadyRefundedAmount);

  const { paidCoins, bonusCoins, totalCoins, unitPrice } = resolvePackCoins({
    packId: input.packId,
    totalCoins: input.totalCoins,
    paidAmount,
    basePaidCoins: input.basePaidCoins,
    bonusCoins: input.bonusCoins,
  });

  const walletCoins = Math.max(0, Math.trunc(input.walletCoins));

  let diffDays: number | null = null;
  if (input.paidAtIso) {
    const ts = new Date(input.paidAtIso).getTime();
    if (!Number.isNaN(ts)) {
      diffDays = (nowMs - ts) / (24 * 60 * 60 * 1000);
    }
  }

  const within7Days =
    diffDays === null ? null : diffDays >= -1 && diffDays <= REFUND_FULL_WINDOW_DAYS;
  const within1Year =
    diffDays === null ? null : diffDays <= REFUND_VALIDITY_DAYS;
  const within5Years =
    diffDays === null ? null : diffDays <= REFUND_STATUTE_DAYS;

  // 결제액 1만원 이하: 80% 이상 사용 시 무수수료 / 1만원 초과: 60% 이상 사용 시 무수수료
  const feeThresholdPct = paidAmount <= 10_000 ? 80 : 60;

  if (remainingPaidAmount <= 0) {
    return {
      eligible: false,
      refundKind: "ineligible",
      within7Days,
      within1Year,
      within5Years,
      paidAmount,
      remainingPaidAmount: 0,
      totalCoins,
      paidCoins,
      bonusCoins,
      unitPrice,
      walletCoins,
      usedCoins: 0,
      refundablePaidCoins: 0,
      reclaimBonusCoins: 0,
      coinsToDeduct: 0,
      usageRatioPct: 100,
      feeThresholdPct,
      feeApplied: false,
      feeRatePct: 0,
      grossRefundAmount: 0,
      feeAmount: 0,
      finalRefundAmount: 0,
      reasonCode: "already_fully_refunded",
      summaryLines: ["이미 전액 환불 처리가 완료된 결제건입니다."],
      customerSummary: "해당 결제건은 이미 전액 환불이 완료되어 추가 환불 대상이 아닙니다.",
    };
  }

  if (within5Years === false) {
    return {
      eligible: false,
      refundKind: "ineligible",
      within7Days,
      within1Year,
      within5Years,
      paidAmount,
      remainingPaidAmount,
      totalCoins,
      paidCoins,
      bonusCoins,
      unitPrice,
      walletCoins,
      usedCoins: Math.max(0, totalCoins - alreadyRefundedCoins - walletCoins),
      refundablePaidCoins: 0,
      reclaimBonusCoins: 0,
      coinsToDeduct: 0,
      usageRatioPct: 0,
      feeThresholdPct,
      feeApplied: false,
      feeRatePct: 0,
      grossRefundAmount: 0,
      feeAmount: 0,
      finalRefundAmount: 0,
      reasonCode: "statute_expired",
      summaryLines: ["결제일로부터 5년(상사채권 소멸시효)이 경과하여 환불이 불가합니다."],
      customerSummary: "결제일로부터 5년(상사시효)이 경과하여 환불이 어렵습니다.",
    };
  }

  const remainingOrderCoins = Math.max(0, totalCoins - alreadyRefundedCoins);
  const usedCoins = Math.max(0, remainingOrderCoins - walletCoins);
  const alreadyRefundedPaidEst =
    unitPrice > 0
      ? Math.min(paidCoins, Math.round(alreadyRefundedAmount / unitPrice))
      : 0;
  const remainingPaidCoinsCap = Math.max(0, paidCoins - alreadyRefundedPaidEst);
  const refundablePaidCoins = Math.max(0, remainingPaidCoinsCap - usedCoins);

  const usageRatioPct =
    paidCoins > 0
      ? Number(((Math.min(paidCoins, usedCoins) / paidCoins) * 100).toFixed(1))
      : 100;

  // 결제일로부터 7일 경과 시 단순 변심 환불 불가 (약관 제6조 제3항)
  if (within7Days === false) {
    const elapsedDays = diffDays !== null ? Math.floor(diffDays) : null;
    const elapsedText =
      elapsedDays !== null ? `결제일로부터 ${elapsedDays}일 경과` : "결제일로부터 7일 경과";
    return {
      eligible: false,
      refundKind: "ineligible",
      within7Days,
      within1Year,
      within5Years,
      paidAmount,
      remainingPaidAmount,
      totalCoins,
      paidCoins,
      bonusCoins,
      unitPrice,
      walletCoins,
      usedCoins,
      refundablePaidCoins: 0,
      reclaimBonusCoins: 0,
      coinsToDeduct: 0,
      usageRatioPct,
      feeThresholdPct,
      feeApplied: false,
      feeRatePct: 0,
      grossRefundAmount: 0,
      feeAmount: 0,
      finalRefundAmount: 0,
      reasonCode: "window_7d_expired",
      summaryLines: [
        `[환불 유형] 환불 불가 (${elapsedText} · 청약철회 7일 기한 만료)`,
        `- 이용약관 제6조 및 전자상거래법 제17조 제1항에 따라 결제일로부터 7일이 경과한 결제건은 단순 변심 환불이 제한됩니다.`,
        `- 참고 현황: 현재 지갑 보유 ${walletCoins}개 / 이 결제건 구성 유료 ${paidCoins}개${bonusCoins > 0 ? ` + 보너스 ${bonusCoins}개` : ""} (시스템 오류·중복 결제 등 회사 귀책사유 시에만 예외 검토)`,
      ],
      customerSummary:
        "결제일로부터 7일(청약철회 기간)이 경과하여 이용약관 제6조에 따라 환불이 어렵습니다. (시스템 오류·중복 결제 등 회사 귀책사유가 있는 경우 고객센터 이메일로 문의해 주세요.)",
    };
  }

  if (walletCoins <= 0 || refundablePaidCoins <= 0) {
    const isBonusOnlyLeft = walletCoins > 0 && bonusCoins > 0 && refundablePaidCoins === 0;
    const msg = isBonusOnlyLeft
      ? `유료 당근(${paidCoins}개)을 모두 사용(${usedCoins}개 사용)하여 환불 가능한 유료 잔여 당근이 0개입니다. 무상 보너스 당근(${bonusCoins}개)은 약관상 환불 대상에서 제외됩니다.`
      : "미사용 잔여 유료 당근이 0개입니다. 당근을 사용하여 열람·생성한 디지털 콘텐츠는 전자상거래법 제17조에 따라 청약철회가 제한됩니다.";
    return {
      eligible: false,
      refundKind: "ineligible",
      within7Days,
      within1Year,
      within5Years,
      paidAmount,
      remainingPaidAmount,
      totalCoins,
      paidCoins,
      bonusCoins,
      unitPrice,
      walletCoins,
      usedCoins,
      refundablePaidCoins: 0,
      reclaimBonusCoins: 0,
      coinsToDeduct: 0,
      usageRatioPct,
      feeThresholdPct,
      feeApplied: false,
      feeRatePct: 0,
      grossRefundAmount: 0,
      feeAmount: 0,
      finalRefundAmount: 0,
      reasonCode: "no_refundable_paid_coins",
      summaryLines: [msg],
      customerSummary: msg,
    };
  }

  // Case 1: 7일 이내 + 전량 미사용 + 기존 부분 환불 없음 -> 전액 환불
  if (
    within7Days === true &&
    usedCoins === 0 &&
    alreadyRefundedAmount === 0 &&
    refundablePaidCoins >= paidCoins
  ) {
    const coinsToDeduct = Math.min(walletCoins, totalCoins);
    return {
      eligible: true,
      refundKind: "full",
      within7Days,
      within1Year,
      within5Years,
      paidAmount,
      remainingPaidAmount,
      totalCoins,
      paidCoins,
      bonusCoins,
      unitPrice,
      walletCoins,
      usedCoins: 0,
      refundablePaidCoins: paidCoins,
      reclaimBonusCoins: Math.max(0, coinsToDeduct - paidCoins),
      coinsToDeduct,
      usageRatioPct: 0,
      feeThresholdPct,
      feeApplied: false,
      feeRatePct: 0,
      grossRefundAmount: paidAmount,
      feeAmount: 0,
      finalRefundAmount: paidAmount,
      reasonCode: "full_within_7_days",
      summaryLines: [
        `[환불 유형] 전액 환불 (7일 이내 · 전량 미사용)`,
        `[그로블 입력 환불액] ${paidAmount.toLocaleString("ko-KR")}원 (수수료 0%)`,
        `- 결제 구성: 유료 ${paidCoins}개${bonusCoins > 0 ? ` + 보너스 ${bonusCoins}개(무상)` : ""} (${paidAmount.toLocaleString("ko-KR")}원)`,
        `- 회수 예정 당근: ${coinsToDeduct}개 (그로블 전액 환불 실행 시 웹훅 자동 차감)`,
      ],
      customerSummary: `결제일로부터 7일 이내 미사용 결제건으로 결제 금액 전액(${paidAmount.toLocaleString("ko-KR")}원) 환불이 가능합니다.`,
    };
  }

  // Case 2: 7일 이내 일부 사용 (또는 기부분환불 잔여분) -> 잔여 유료 당근 기준 부분 환불
  const grossRefundAmount = Math.min(
    remainingPaidAmount,
    refundablePaidCoins * unitPrice
  );

  let feeApplied = false;
  let reasonCode: RefundEstimateResult["reasonCode"] = "partial_no_fee_threshold_met";

  if (usedCoins > 0 && usageRatioPct >= feeThresholdPct) {
    // 60% / 80% 이상 사용 시 잔여 유료 전액 (수수료 면제)
    feeApplied = false;
    reasonCode = "partial_no_fee_threshold_met";
  } else {
    // 60%/80% 미만 사용: 10% 수수료 공제
    feeApplied = true;
    reasonCode = "partial_with_10pct_fee";
  }

  // 소비자 유리하게 10% 수수료는 내림(floor) 처리
  const feeAmount = feeApplied
    ? Math.floor(grossRefundAmount * REFUND_FEE_RATE)
    : 0;
  const finalRefundAmount = Math.max(0, grossRefundAmount - feeAmount);

  // 보너스 당근 비례 회수 (패키지 보너스 악용 방지)
  const reclaimBonusCoins =
    bonusCoins > 0 && paidCoins > 0
      ? Math.min(
          bonusCoins,
          Math.max(0, walletCoins - refundablePaidCoins),
          Math.ceil((refundablePaidCoins / paidCoins) * bonusCoins)
        )
      : 0;
  const coinsToDeduct = Math.min(
    walletCoins,
    remainingOrderCoins,
    refundablePaidCoins + reclaimBonusCoins
  );

  const feeNote = feeApplied
    ? `유료 사용률 ${usageRatioPct}% < ${feeThresholdPct}% 기준 미만으로 10% 환불 수수료 공제(-${feeAmount.toLocaleString("ko-KR")}원)`
    : `유료 사용률 ${usageRatioPct}% ≥ ${feeThresholdPct}% 충족으로 환불 수수료 면제(0%)`;

  return {
    eligible: finalRefundAmount > 0,
    refundKind: finalRefundAmount > 0 ? "partial" : "ineligible",
    within7Days,
    within1Year,
    within5Years,
    paidAmount,
    remainingPaidAmount,
    totalCoins,
    paidCoins,
    bonusCoins,
    unitPrice,
    walletCoins,
    usedCoins,
    refundablePaidCoins,
    reclaimBonusCoins,
    coinsToDeduct,
    usageRatioPct,
    feeThresholdPct,
    feeApplied,
    feeRatePct: feeApplied ? 10 : 0,
    grossRefundAmount,
    feeAmount,
    finalRefundAmount,
    reasonCode,
    summaryLines: [
      `[환불 유형] 부분 환불 (${feeApplied ? "10% 수수료 공제" : "수수료 없음"})`,
      `[그로블 입력 환불액] ${finalRefundAmount.toLocaleString("ko-KR")}원`,
      `- 결제 구성: 유료 ${paidCoins}개${bonusCoins > 0 ? ` + 보너스 ${bonusCoins}개(무상)` : ""} (결제액 ${paidAmount.toLocaleString("ko-KR")}원${alreadyRefundedAmount > 0 ? ` · 기환불 ${alreadyRefundedAmount.toLocaleString("ko-KR")}원` : ""})`,
      `- 사용 차감: ${usedCoins}개 (유료 우선 차감) → 환불 가능 유료 ${refundablePaidCoins}개 × ${unitPrice.toLocaleString("ko-KR")}원 = ${grossRefundAmount.toLocaleString("ko-KR")}원`,
      `- 수수료 기준: ${feeNote}`,
      `- 회수 예정 당근: ${coinsToDeduct}개 (유료 ${refundablePaidCoins}개${reclaimBonusCoins > 0 ? ` + 보너스 비례 회수 ${reclaimBonusCoins}개` : ""} · 그로블 부분 취소 시 웹훅 자동 차감)`,
    ],
    customerSummary:
      `결제하신 유료 당근 ${paidCoins}개 중 사용하신 ${usedCoins}개를 차감한 잔여 유료 당근 ${refundablePaidCoins}개 기준 ` +
      (feeApplied
        ? `약관상 10% 수수료(${feeAmount.toLocaleString("ko-KR")}원)를 공제한 ${finalRefundAmount.toLocaleString("ko-KR")}원`
        : `${finalRefundAmount.toLocaleString("ko-KR")}원`) +
      ` 부분 환불이 가능합니다.` +
      (bonusCoins > 0 ? " (무상 보너스 당근은 환불 금액 산정에서 제외)" : ""),
  };
}

/**
 * 그로블 부분 환불 웹훅(payment.refunded, partialRefund=true) 수신 시
 * 환불 금액(refundAmount)으로부터 회수할 당근 수량을 약관 계산식과 1:1 역산합니다.
 * - 수수료 0% 금액(k * unitPrice) 및 수수료 10% 공제 금액(k * unitPrice - floor(k * unitPrice * 0.1)) 정확 매칭
 * - 일반 임의 금액 부분 환불 시에는 단가(unitPrice) 반올림으로 안전하게 산출
 * - 항상 해당 주문의 미회수 잔여 당근(remainingOrderCoins) 및 지갑 잔액(walletCoins)을 상한으로 제한
 */
export function estimateCoinsToDeductForGroblePartialRefund(params: {
  packId?: string | null;
  paidAmount: number;
  creditedCoins: number;
  alreadyRefundedCoins: number;
  refundAmount: number;
  currentWalletCoins: number;
}): {
  deductedCoins: number;
  matchedPaidCoins: number;
  reclaimedBonusCoins: number;
  matchedMode: "exact_no_fee" | "exact_10pct_fee" | "pro_rata_amount";
} {
  const { paidCoins, bonusCoins, totalCoins, unitPrice } = resolvePackCoins({
    packId: params.packId,
    totalCoins: params.creditedCoins,
    paidAmount: params.paidAmount,
  });

  const remainingOrderCoins = Math.max(
    0,
    (params.creditedCoins || totalCoins) - Math.max(0, params.alreadyRefundedCoins)
  );
  const refundAmount = Math.max(0, Math.round(params.refundAmount));
  if (refundAmount <= 0 || remainingOrderCoins <= 0 || params.currentWalletCoins <= 0) {
    return {
      deductedCoins: 0,
      matchedPaidCoins: 0,
      reclaimedBonusCoins: 0,
      matchedMode: "pro_rata_amount",
    };
  }

  const feeThresholdPct = params.paidAmount <= 10_000 ? 80 : 60;
  let matchedPaidCoins: number | null = null;
  let matchedMode: "exact_no_fee" | "exact_10pct_fee" | "pro_rata_amount" =
    "pro_rata_amount";

  // 1) 약관상 정확한 (수수료 0% 또는 10% 공제) 금액과 일치하는 유료 당근 k 탐색
  const exactCandidates: Array<{
    k: number;
    mode: "exact_no_fee" | "exact_10pct_fee";
    policyConsistent: boolean;
    diff: number;
  }> = [];

  for (let k = 1; k <= paidCoins; k++) {
    const gross = k * unitPrice;
    const usedIfK = Math.max(0, paidCoins - k);
    const usagePct = paidCoins > 0 ? (usedIfK / paidCoins) * 100 : 0;

    const diffNoFee = Math.abs(refundAmount - gross);
    if (diffNoFee <= 10) {
      exactCandidates.push({
        k,
        mode: "exact_no_fee",
        policyConsistent: usedIfK > 0 && usagePct >= feeThresholdPct,
        diff: diffNoFee,
      });
    }

    const netFloor = gross - Math.floor(gross * REFUND_FEE_RATE);
    const netRound = Math.round(gross * (1 - REFUND_FEE_RATE));
    const diff10Pct = Math.min(
      Math.abs(refundAmount - netFloor),
      Math.abs(refundAmount - netRound)
    );
    if (diff10Pct <= 10) {
      exactCandidates.push({
        k,
        mode: "exact_10pct_fee",
        policyConsistent: usedIfK === 0 || usagePct < feeThresholdPct,
        diff: diff10Pct,
      });
    }
  }

  if (exactCandidates.length > 0) {
    exactCandidates.sort((a, b) => {
      if (a.policyConsistent !== b.policyConsistent) {
        return a.policyConsistent ? -1 : 1;
      }
      if (a.diff !== b.diff) return a.diff - b.diff;
      return b.k - a.k;
    });
    matchedPaidCoins = exactCandidates[0].k;
    matchedMode = exactCandidates[0].mode;
  }

  // 2) 임의 금액(예: 협의 부분 환불)일 경우 단가 기준 비례 산출
  if (matchedPaidCoins === null) {
    matchedPaidCoins = Math.max(
      1,
      Math.min(paidCoins, Math.round(refundAmount / Math.max(1, unitPrice)))
    );
    matchedMode = "pro_rata_amount";
  }

  const remainingBonusCap = Math.max(
    0,
    Math.min(bonusCoins, remainingOrderCoins - matchedPaidCoins)
  );
  const reclaimedBonusCoins =
    bonusCoins > 0 && paidCoins > 0
      ? Math.min(
          remainingBonusCap,
          Math.max(0, params.currentWalletCoins - matchedPaidCoins),
          Math.ceil((matchedPaidCoins / paidCoins) * bonusCoins)
        )
      : 0;

  const deductedCoins = Math.min(
    params.currentWalletCoins,
    remainingOrderCoins,
    matchedPaidCoins + reclaimedBonusCoins
  );

  return {
    deductedCoins,
    matchedPaidCoins,
    reclaimedBonusCoins,
    matchedMode,
  };
}

export function extractRefundLedgerFromRawPayload(
  rawPayload: Record<string, unknown> | null | undefined
): RefundLedgerSnapshot {
  if (!rawPayload || typeof rawPayload !== "object") {
    return { totalRefundedAmount: 0, totalRefundedCoins: 0, events: [] };
  }
  const ledger = rawPayload.refundLedger;
  if (!ledger || typeof ledger !== "object") {
    return { totalRefundedAmount: 0, totalRefundedCoins: 0, events: [] };
  }
  const l = ledger as Record<string, unknown>;
  const events = Array.isArray(l.events)
    ? (l.events as RefundLedgerEntry[])
    : [];
  const totalRefundedAmount =
    typeof l.totalRefundedAmount === "number" && Number.isFinite(l.totalRefundedAmount)
      ? Math.max(0, Math.round(l.totalRefundedAmount))
      : events.reduce((s, e) => s + Math.max(0, Number(e?.refundAmount ?? 0)), 0);
  const totalRefundedCoins =
    typeof l.totalRefundedCoins === "number" && Number.isFinite(l.totalRefundedCoins)
      ? Math.max(0, Math.trunc(l.totalRefundedCoins))
      : events.reduce((s, e) => s + Math.max(0, Number(e?.deductedCoins ?? 0)), 0);
  return { totalRefundedAmount, totalRefundedCoins, events };
}
