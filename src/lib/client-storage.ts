import type { PaymentPlan, SajuReport } from "@/lib/saju-types";

export interface SavedReportRecord {
  report: SajuReport;
  paidPlan: PaymentPlan | null;
  keeperPhone?: string;
  savedAt: string;
}

export const WALLET_STORAGE_KEY = "sajufact_wallet_v1";
const STORAGE_KEY_PREFIX = "sajufact_reports_v1";

export function clearDeviceArchive() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${STORAGE_KEY_PREFIX}_guest`);
    window.localStorage.removeItem(STORAGE_KEY_PREFIX);
  } catch {
    // ignore
  }
}

export function getArchiveStorageKey(): string {
  return STORAGE_KEY_PREFIX;
}

export function loadLocalArchive(): SavedReportRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const rawPrimary = window.localStorage.getItem(STORAGE_KEY_PREFIX);
    const rawLegacyGuest = window.localStorage.getItem(
      `${STORAGE_KEY_PREFIX}_guest`
    );
    const mergedMap: Record<
      string,
      {
        report: SajuReport;
        plan?: PaymentPlan | null;
        paidPlan?: PaymentPlan | null;
        keeperPhone?: string;
        savedAt?: string;
      }
    > = {};
    if (rawLegacyGuest) {
      Object.assign(mergedMap, JSON.parse(rawLegacyGuest));
    }
    if (rawPrimary) {
      Object.assign(mergedMap, JSON.parse(rawPrimary));
    }
    return Object.values(mergedMap)
      .filter((v) => v && v.report && v.report.id)
      .map((v) => ({
        report: v.report,
        paidPlan: v.paidPlan ?? v.plan ?? null,
        keeperPhone: v.keeperPhone,
        savedAt: v.savedAt || v.report.createdAt || new Date().toISOString(),
      }))
      .sort(
        (a, b) =>
          new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
      );
  } catch {
    return [];
  }
}

export function upsertLocalArchive(
  report: SajuReport,
  paidPlan: PaymentPlan | null,
  keeperPhone?: string
) {
  if (typeof window === "undefined") return;
  try {
    const key = getArchiveStorageKey();
    const raw = window.localStorage.getItem(key);
    const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    map[report.id] = {
      report,
      plan: paidPlan,
      paidPlan,
      keeperPhone,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(getArchiveStorageKey(), JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function removeFromLocalArchive(id: string) {
  if (typeof window === "undefined") return;
  try {
    const key = getArchiveStorageKey();
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, unknown>;
    delete map[id];
    window.localStorage.setItem(getArchiveStorageKey(), JSON.stringify(map));
  } catch {
    // ignore
  }
}

let profileSeq = 0;

export function createProfileId(): string {
  profileSeq += 1;
  return `prof-${Date.now()}-${profileSeq}`;
}

export interface PaymentHistoryRecord {
  id: string;
  kind: "charge" | "exchange" | "gift" | "coupon" | "redraw" | "refund";
  title: string;
  amountText: string;
  detail: string;
  createdAt: string;
}

export const PAYMENT_HISTORY_STORAGE_KEY = "sajufact_payment_history_v1";
export const REDEEMED_COUPONS_STORAGE_KEY = "sajufact_redeemed_coupons_v1";

export function loadPaymentHistory(): PaymentHistoryRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PAYMENT_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PaymentHistoryRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendPaymentHistory(record: PaymentHistoryRecord) {
  if (typeof window === "undefined") return;
  try {
    const prev = loadPaymentHistory();
    window.localStorage.setItem(
      PAYMENT_HISTORY_STORAGE_KEY,
      JSON.stringify([record, ...prev].slice(0, 60))
    );
  } catch {
    // ignore storage quota
  }
}
