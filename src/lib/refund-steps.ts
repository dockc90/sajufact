export type RefundStepId =
  | "verify_usage"
  | "carrot_synced"
  | "groble_cancel"
  | "customer_reply";

export interface RefundStepDefinition {
  id: RefundStepId;
  stepNo: number;
  shortLabel: string;
  title: string;
  description: string;
}

export interface RefundPreReclaimRecord {
  inquiryId?: string | null;
  reclaimedAt: string;
  requestedCoins: number;
  actualDeductedCoins: number;
  walletCoinsBefore: number;
  walletCoinsAfter: number;
  confirmedRefundAmount: number;
  refundKind: "full" | "partial" | "ineligible";
  feeApplied: boolean;
  feeAmount: number;
  reclaimedPaidCoins: number;
  reclaimedBonusCoins: number;
  grobleWebhookMatched?: boolean;
}

export const REFUND_STEP_PREFIX = "refund_step:";
export const REFUND_RECLAIM_PREFIX = "refund_reclaim:";

export const REFUND_STEPS: readonly RefundStepDefinition[] = [
  {
    id: "verify_usage",
    stepNo: 1,
    shortLabel: "내역·약관 확인",
    title: "결제·사용내역·첨부파일·약관 검토",
    description:
      "7일 이내 여부, 리포트·상담 사용 기록, 첨부 스크린샷 및 잔여 유료 당근 확인",
  },
  {
    id: "carrot_synced",
    stepNo: 2,
    shortLabel: "당근 회수",
    title: "당근 선회수 및 그로블 환불액 확정",
    description:
      "지갑에서 환불 대상 당근을 먼저 회수하고, 회수 수량 기준 최종 환불 금액을 확정 (웹훅 중복 차감 자동 방지)",
  },
  {
    id: "groble_cancel",
    stepNo: 3,
    shortLabel: "그로블 환불",
    title: "그로블 판매관리 전액/부분 환불 실행",
    description:
      "Step 2에서 확정된 환불 금액으로 그로블에서 전액 또는 부분 취소 실행 (환불 불가 건은 제외 확인)",
  },
  {
    id: "customer_reply",
    stepNo: 4,
    shortLabel: "고객 답변 마감",
    title: "환불 완료/불가 상태 확정 및 고객 메시지 저장",
    description: "최종 처리 상태와 안내 답변 저장 완료",
  },
] as const;

const VALID_STEP_IDS = new Set<string>(REFUND_STEPS.map((s) => s.id));

export function isValidRefundStepId(val: string): val is RefundStepId {
  return VALID_STEP_IDS.has(val);
}

/**
 * saju_inquiries.selected_report_labels(jsonb)에서 refund_step:* 항목 추출
 */
export function extractStoredRefundSteps(
  labels?: string[] | null
): RefundStepId[] {
  if (!Array.isArray(labels)) return [];
  const out: RefundStepId[] = [];
  for (const raw of labels) {
    if (typeof raw !== "string") continue;
    if (!raw.startsWith(REFUND_STEP_PREFIX)) continue;
    const id = raw.slice(REFUND_STEP_PREFIX.length);
    if (isValidRefundStepId(id) && !out.includes(id)) {
      out.push(id);
    }
  }
  return out;
}

/**
 * saju_inquiries.selected_report_labels에서 저장된 선회수 기록(refund_reclaim:...) 파싱
 */
export function extractStoredReclaimRecordFromLabels(
  labels?: string[] | null
): RefundPreReclaimRecord | null {
  if (!Array.isArray(labels)) return null;
  for (const raw of labels) {
    if (typeof raw !== "string" || !raw.startsWith(REFUND_RECLAIM_PREFIX)) {
      continue;
    }
    try {
      const parsed = JSON.parse(
        raw.slice(REFUND_RECLAIM_PREFIX.length)
      ) as Partial<RefundPreReclaimRecord>;
      if (
        typeof parsed.actualDeductedCoins === "number" &&
        typeof parsed.confirmedRefundAmount === "number"
      ) {
        return {
          inquiryId: parsed.inquiryId ?? null,
          reclaimedAt: parsed.reclaimedAt || new Date().toISOString(),
          requestedCoins: Number(parsed.requestedCoins ?? parsed.actualDeductedCoins),
          actualDeductedCoins: Math.max(0, Math.trunc(parsed.actualDeductedCoins)),
          walletCoinsBefore: Math.max(0, Math.trunc(Number(parsed.walletCoinsBefore ?? 0))),
          walletCoinsAfter: Math.max(0, Math.trunc(Number(parsed.walletCoinsAfter ?? 0))),
          confirmedRefundAmount: Math.max(0, Math.round(parsed.confirmedRefundAmount)),
          refundKind:
            parsed.refundKind === "full" || parsed.refundKind === "partial"
              ? parsed.refundKind
              : "ineligible",
          feeApplied: Boolean(parsed.feeApplied),
          feeAmount: Math.max(0, Math.round(Number(parsed.feeAmount ?? 0))),
          reclaimedPaidCoins: Math.max(0, Math.trunc(Number(parsed.reclaimedPaidCoins ?? 0))),
          reclaimedBonusCoins: Math.max(0, Math.trunc(Number(parsed.reclaimedBonusCoins ?? 0))),
          grobleWebhookMatched: Boolean(parsed.grobleWebhookMatched),
        };
      }
    } catch {
      // ignore malformed tag
    }
  }
  return null;
}

export function extractAdminPreReclaimFromRawPayload(
  rawPayload?: Record<string, unknown> | null
): RefundPreReclaimRecord | null {
  if (!rawPayload || typeof rawPayload !== "object") return null;
  const raw = rawPayload.adminPreReclaim;
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<RefundPreReclaimRecord>;
  if (
    typeof p.actualDeductedCoins !== "number" ||
    typeof p.confirmedRefundAmount !== "number"
  ) {
    return null;
  }
  return {
    inquiryId: p.inquiryId ?? null,
    reclaimedAt: p.reclaimedAt || new Date().toISOString(),
    requestedCoins: Number(p.requestedCoins ?? p.actualDeductedCoins),
    actualDeductedCoins: Math.max(0, Math.trunc(p.actualDeductedCoins)),
    walletCoinsBefore: Math.max(0, Math.trunc(Number(p.walletCoinsBefore ?? 0))),
    walletCoinsAfter: Math.max(0, Math.trunc(Number(p.walletCoinsAfter ?? 0))),
    confirmedRefundAmount: Math.max(0, Math.round(p.confirmedRefundAmount)),
    refundKind:
      p.refundKind === "full" || p.refundKind === "partial"
        ? p.refundKind
        : "ineligible",
    feeApplied: Boolean(p.feeApplied),
    feeAmount: Math.max(0, Math.round(Number(p.feeAmount ?? 0))),
    reclaimedPaidCoins: Math.max(0, Math.trunc(Number(p.reclaimedPaidCoins ?? 0))),
    reclaimedBonusCoins: Math.max(0, Math.trunc(Number(p.reclaimedBonusCoins ?? 0))),
    grobleWebhookMatched: Boolean(p.grobleWebhookMatched),
  };
}

/**
 * 체크된 RefundStepId 배열과(선택적) 선회수 기록을 selected_report_labels 저장 형식으로 인코딩
 * - 기존 refund_reclaim:* 태그를 덮어쓰지 않고 보존합니다.
 */
export function encodeRefundStepsForLabels(
  steps: string[],
  existingLabels?: string[] | null,
  reclaimRecordOverride?: RefundPreReclaimRecord | null
): string[] {
  const preserved = Array.isArray(existingLabels)
    ? existingLabels.filter((v) => {
        if (typeof v !== "string") return false;
        if (v.startsWith(REFUND_STEP_PREFIX)) return false;
        if (reclaimRecordOverride !== undefined && v.startsWith(REFUND_RECLAIM_PREFIX)) {
          return false;
        }
        return true;
      })
    : [];
  const cleanSteps: string[] = [];
  for (const s of steps) {
    if (isValidRefundStepId(s)) {
      const encoded = `${REFUND_STEP_PREFIX}${s}`;
      if (!cleanSteps.includes(encoded)) cleanSteps.push(encoded);
    }
  }
  const reclaimTags =
    reclaimRecordOverride && reclaimRecordOverride.actualDeductedCoins >= 0
      ? [`${REFUND_RECLAIM_PREFIX}${JSON.stringify(reclaimRecordOverride)}`]
      : [];
  return [...preserved, ...cleanSteps, ...reclaimTags];
}

export function stripRefundStepLabels(
  labels?: string[] | null
): string[] | null {
  if (!Array.isArray(labels)) return null;
  const filtered = labels.filter(
    (v) =>
      typeof v === "string" &&
      !v.startsWith(REFUND_STEP_PREFIX) &&
      !v.startsWith(REFUND_RECLAIM_PREFIX)
  );
  return filtered.length > 0 ? filtered : null;
}

export interface RefundChecklistState {
  checkedMap: Record<RefundStepId, boolean>;
  autoDetectedMap: Record<RefundStepId, boolean>;
  completedCount: number;
  totalCount: number;
  isFinalStatus: boolean;
  isComplete: boolean;
}

/**
 * 수동 체크(storedSteps) + 시스템 자동 감지(당근 선회수 / 그로블 웹훅 반영 / 최종 답변 저장)를 결합해
 * 환불 건의 실시간 4단계 진행률과 미완료 여부를 산출합니다.
 */
export function computeRefundChecklistState(params: {
  status: string;
  adminReply?: string | null;
  storedSteps?: RefundStepId[] | null;
  preReclaim?: RefundPreReclaimRecord | null;
  linkedChargeStatus?: string | null;
  linkedRefundedCoins?: number | null;
  hasLinkedCharge?: boolean;
}): RefundChecklistState {
  const stored = new Set<RefundStepId>(params.storedSteps ?? []);
  const isFinalStatus =
    params.status === "환불 완료" || params.status === "환불 불가";
  const hasReply = Boolean(
    params.adminReply && params.adminReply.trim().length > 0
  );
  const webhookRefunded =
    params.linkedChargeStatus === "refunded" ||
    params.linkedChargeStatus === "partial_refunded";
  const hasPreReclaim = Boolean(params.preReclaim);

  // 체크리스트 기능 도입 이전에 이미 마감된 레거시 완료 건은 미완료로 오표시하지 않음
  const isLegacyCompleted =
    stored.size === 0 &&
    !hasPreReclaim &&
    isFinalStatus &&
    (params.status === "환불 불가" || !params.hasLinkedCharge || webhookRefunded);

  const autoDetectedMap: Record<RefundStepId, boolean> = {
    verify_usage: isLegacyCompleted,
    carrot_synced:
      hasPreReclaim ||
      webhookRefunded ||
      (params.linkedRefundedCoins ?? 0) > 0 ||
      isLegacyCompleted ||
      params.status === "환불 불가",
    groble_cancel:
      webhookRefunded || isLegacyCompleted || params.status === "환불 불가",
    customer_reply: isFinalStatus && hasReply,
  };

  const checkedMap: Record<RefundStepId, boolean> = {
    verify_usage: stored.has("verify_usage") || autoDetectedMap.verify_usage,
    carrot_synced: stored.has("carrot_synced") || autoDetectedMap.carrot_synced,
    groble_cancel: stored.has("groble_cancel") || autoDetectedMap.groble_cancel,
    customer_reply:
      stored.has("customer_reply") || autoDetectedMap.customer_reply,
  };

  const completedCount = REFUND_STEPS.filter((s) => checkedMap[s.id]).length;
  const totalCount = REFUND_STEPS.length;
  const isComplete = isFinalStatus && completedCount === totalCount;

  return {
    checkedMap,
    autoDetectedMap,
    completedCount,
    totalCount,
    isFinalStatus,
    isComplete,
  };
}
