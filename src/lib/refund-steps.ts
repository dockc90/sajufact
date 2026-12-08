export type RefundStepId =
  | "verify_usage"
  | "groble_cancel"
  | "carrot_synced"
  | "customer_reply";

export interface RefundStepDefinition {
  id: RefundStepId;
  stepNo: number;
  shortLabel: string;
  title: string;
  description: string;
}

export const REFUND_STEP_PREFIX = "refund_step:";

export const REFUND_STEPS: readonly RefundStepDefinition[] = [
  {
    id: "verify_usage",
    stepNo: 1,
    shortLabel: "내역·약관 확인",
    title: "결제·사용내역·첨부파일·약관 검토",
    description: "7일 이내 여부, 리포트·상담 사용 기록, 첨부 스크린샷 및 잔여 유료 당근 확인",
  },
  {
    id: "groble_cancel",
    stepNo: 2,
    shortLabel: "그로블 취소",
    title: "그로블 판매관리 실결제 취소 (불가 시 제외 확인)",
    description: "그로블에서 전액/부분 취소 실행 (환불 불가 건은 취소 불필요 확인)",
  },
  {
    id: "carrot_synced",
    stepNo: 3,
    shortLabel: "당근 회수 확인",
    title: "당근 회수·잔액 반영 확인",
    description: "웹훅 자동 차감 여부 확인 또는 예외 건 수동 차감 (중복 차감 주의)",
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
 * 체크된 RefundStepId 배열을 selected_report_labels 저장 형식으로 인코딩
 */
export function encodeRefundStepsForLabels(
  steps: string[],
  existingLabels?: string[] | null
): string[] {
  const preserved = Array.isArray(existingLabels)
    ? existingLabels.filter(
        (v) => typeof v === "string" && !v.startsWith(REFUND_STEP_PREFIX)
      )
    : [];
  const cleanSteps: string[] = [];
  for (const s of steps) {
    if (isValidRefundStepId(s)) {
      const encoded = `${REFUND_STEP_PREFIX}${s}`;
      if (!cleanSteps.includes(encoded)) cleanSteps.push(encoded);
    }
  }
  return [...preserved, ...cleanSteps];
}

export function stripRefundStepLabels(
  labels?: string[] | null
): string[] | null {
  if (!Array.isArray(labels)) return null;
  const filtered = labels.filter(
    (v) => typeof v === "string" && !v.startsWith(REFUND_STEP_PREFIX)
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
 * 수동 체크(storedSteps) + 시스템 자동 감지(그로블 웹훅 반영 / 최종 답변 저장)를 결합해
 * 환불 건의 실시간 4단계 진행률과 미완료 여부를 산출합니다.
 */
export function computeRefundChecklistState(params: {
  status: string;
  adminReply?: string | null;
  storedSteps?: RefundStepId[] | null;
  linkedChargeStatus?: string | null;
  linkedRefundedCoins?: number | null;
  hasLinkedCharge?: boolean;
}): RefundChecklistState {
  const stored = new Set<RefundStepId>(params.storedSteps ?? []);
  const isFinalStatus =
    params.status === "환불 완료" || params.status === "환불 불가";
  const hasReply = Boolean(params.adminReply && params.adminReply.trim().length > 0);
  const webhookRefunded =
    params.linkedChargeStatus === "refunded" ||
    params.linkedChargeStatus === "partial_refunded";

  // 체크리스트 기능 도입 이전에 이미 마감된 레거시 완료 건은 미완료로 오표시하지 않음
  const isLegacyCompleted =
    stored.size === 0 &&
    isFinalStatus &&
    (params.status === "환불 불가" || !params.hasLinkedCharge || webhookRefunded);

  const autoDetectedMap: Record<RefundStepId, boolean> = {
    verify_usage: isLegacyCompleted,
    groble_cancel:
      webhookRefunded || isLegacyCompleted || params.status === "환불 불가",
    carrot_synced:
      webhookRefunded ||
      (params.linkedRefundedCoins ?? 0) > 0 ||
      isLegacyCompleted ||
      params.status === "환불 불가",
    customer_reply: isFinalStatus && hasReply,
  };

  const checkedMap: Record<RefundStepId, boolean> = {
    verify_usage: stored.has("verify_usage") || autoDetectedMap.verify_usage,
    groble_cancel: stored.has("groble_cancel") || autoDetectedMap.groble_cancel,
    carrot_synced: stored.has("carrot_synced") || autoDetectedMap.carrot_synced,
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
