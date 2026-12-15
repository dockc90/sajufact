export const ADMIN_TAB_SEEN_STORAGE_KEY = "sajufact_admin_tab_seen_v1";

export interface AdminTabSeenState {
  ordersLastSeenAt?: string;
  insightsLastSeenAt?: string;
  utmLastSeenAt?: string;
  utmSeenPaidByPeriod?: Record<string, number>;
}

/**
 * 확인하지 않은 건수가 1건 이상일 때만 `라벨 (N)` 형식으로 표시하고,
 * 0건이면 괄호와 숫자를 완전히 숨깁니다.
 */
export function formatUnseenTabLabel(label: string, count: number): string {
  const safe = Number.isFinite(count) ? Math.floor(count) : 0;
  return safe > 0 ? `${label} (${safe})` : label;
}

export function getLatestIsoTimestamp(
  values: Array<string | null | undefined>
): string | undefined {
  let maxMs = -Infinity;
  for (const raw of values) {
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (Number.isFinite(ms) && ms > maxMs) {
      maxMs = ms;
    }
  }
  return Number.isFinite(maxMs) ? new Date(maxMs).toISOString() : undefined;
}

export function computeUnseenTimestampCount(
  items: Array<{ createdAt?: string | null }>,
  lastSeenAt?: string
): number {
  if (!Array.isArray(items) || items.length === 0) return 0;
  const seenMs = lastSeenAt ? Date.parse(lastSeenAt) : NaN;
  if (!Number.isFinite(seenMs)) return items.length;

  let unseen = 0;
  for (const item of items) {
    const ms = item.createdAt ? Date.parse(item.createdAt) : NaN;
    if (Number.isFinite(ms) && ms > seenMs) {
      unseen += 1;
    }
  }
  return unseen;
}

export function computeUnseenUtmPaidCount(params: {
  paidOrders: number;
  byContent: Array<{ paidOrders: number; lastSeenAt?: string | null }>;
  periodKey: string;
  seenState: AdminTabSeenState;
}): number {
  const paidOrders = Math.max(0, Math.floor(params.paidOrders || 0));
  if (paidOrders === 0) return 0;

  const seenPaidForPeriod = params.seenState.utmSeenPaidByPeriod?.[params.periodKey];
  const seenMs = params.seenState.utmLastSeenAt
    ? Date.parse(params.seenState.utmLastSeenAt)
    : NaN;
  const paidRows = (params.byContent || []).filter((r) => (r.paidOrders || 0) > 0);
  const newerRowsCount = Number.isFinite(seenMs)
    ? paidRows.filter((r) => {
        const ms = r.lastSeenAt ? Date.parse(r.lastSeenAt) : NaN;
        return Number.isFinite(ms) && ms > seenMs;
      }).length
    : 0;

  if (typeof seenPaidForPeriod === "number") {
    if (paidOrders > seenPaidForPeriod) {
      return paidOrders - seenPaidForPeriod;
    }
    return newerRowsCount;
  }

  if (Number.isFinite(seenMs) && paidRows.length > 0) {
    return paidRows
      .filter((r) => {
        const ms = r.lastSeenAt ? Date.parse(r.lastSeenAt) : NaN;
        return Number.isFinite(ms) && ms > seenMs;
      })
      .reduce((acc, r) => acc + Math.max(0, Math.floor(r.paidOrders || 0)), 0);
  }

  return paidOrders;
}

export function computeUnconfirmedInquiryCounts(
  inquiries: Array<{ type: string; status: string }>
): {
  unresolvedError: number;
  unconfirmedFeedback: number;
  unconfirmedReview: number;
  unconfirmedSnsEvent: number;
  unresolvedAll: number;
} {
  let unresolvedError = 0;
  let unconfirmedFeedback = 0;
  let unconfirmedReview = 0;
  let unconfirmedSnsEvent = 0;

  for (const item of inquiries) {
    if (item.type === "error" && item.status !== "답변 완료") {
      unresolvedError += 1;
    } else if (
      item.type === "feedback" &&
      item.status !== "확인 완료" &&
      item.status !== "지급 완료"
    ) {
      unconfirmedFeedback += 1;
    } else if (item.type === "review" && item.status !== "확인 완료") {
      unconfirmedReview += 1;
    } else if (
      item.type === "sns_event" &&
      item.status !== "지급 완료" &&
      item.status !== "확인 완료"
    ) {
      unconfirmedSnsEvent += 1;
    }
  }

  return {
    unresolvedError,
    unconfirmedFeedback,
    unconfirmedReview,
    unconfirmedSnsEvent,
    unresolvedAll:
      unresolvedError +
      unconfirmedFeedback +
      unconfirmedReview +
      unconfirmedSnsEvent,
  };
}

export function readAdminTabSeenState(): AdminTabSeenState {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(ADMIN_TAB_SEEN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as AdminTabSeenState;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeAdminTabSeenState(state: AdminTabSeenState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      ADMIN_TAB_SEEN_STORAGE_KEY,
      JSON.stringify(state)
    );
  } catch {
    // ignore storage quota
  }
}
