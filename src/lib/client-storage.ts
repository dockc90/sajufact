import type { PaymentPlan, SajuReport } from "@/lib/saju-types";

export interface SavedReportRecord {
  report: SajuReport;
  paidPlan: PaymentPlan | null;
  keeperPhone?: string;
  savedAt: string;
  kept?: boolean;
}

export const WALLET_STORAGE_KEY = "sajufact_wallet_v1";
const STORAGE_KEY_PREFIX = "sajufact_reports_v1";
const LEGACY_GUEST_STORAGE_KEY = `${STORAGE_KEY_PREFIX}_guest`;

type RawArchiveEntry = {
  report: SajuReport;
  plan?: PaymentPlan | null;
  paidPlan?: PaymentPlan | null;
  keeperPhone?: string;
  savedAt?: string;
  kept?: boolean;
};

function readRawArchiveMap(key: string): Record<string, RawArchiveEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, RawArchiveEntry>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function clearDeviceArchive() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_GUEST_STORAGE_KEY);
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
    const mergedMap: Record<string, RawArchiveEntry> = {
      ...readRawArchiveMap(LEGACY_GUEST_STORAGE_KEY),
      ...readRawArchiveMap(STORAGE_KEY_PREFIX),
    };
    return Object.values(mergedMap)
      .filter((v) => v && v.report && v.report.id)
      .map((v) => ({
        report: v.report,
        paidPlan: v.paidPlan ?? v.plan ?? null,
        keeperPhone: v.keeperPhone,
        savedAt: v.savedAt || v.report.createdAt || new Date().toISOString(),
        kept: Boolean(v.kept),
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
    const map = readRawArchiveMap(key);
    const legacyMap = readRawArchiveMap(LEGACY_GUEST_STORAGE_KEY);
    const existing = map[report.id] ?? legacyMap[report.id];
    map[report.id] = {
      report,
      plan: paidPlan,
      paidPlan,
      keeperPhone,
      savedAt: new Date().toISOString(),
      kept: Boolean(existing?.kept),
    };
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function setLocalArchiveKept(id: string, kept: boolean) {
  if (typeof window === "undefined") return;
  try {
    const key = getArchiveStorageKey();
    const map = readRawArchiveMap(key);
    const legacyMap = readRawArchiveMap(LEGACY_GUEST_STORAGE_KEY);
    const existing = map[id] ?? legacyMap[id];
    if (!existing) return;
    map[id] = {
      ...existing,
      kept,
    };
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function removeFromLocalArchive(id: string) {
  if (typeof window === "undefined") return;
  try {
    const key = getArchiveStorageKey();
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const map = JSON.parse(raw) as Record<string, unknown>;
      if (id in map) {
        delete map[id];
        window.localStorage.setItem(key, JSON.stringify(map));
      }
    }
    const rawLegacy = window.localStorage.getItem(LEGACY_GUEST_STORAGE_KEY);
    if (rawLegacy) {
      const legacyMap = JSON.parse(rawLegacy) as Record<string, unknown>;
      if (id in legacyMap) {
        delete legacyMap[id];
        window.localStorage.setItem(
          LEGACY_GUEST_STORAGE_KEY,
          JSON.stringify(legacyMap)
        );
      }
    }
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
  kind: "charge" | "exchange" | "gift" | "coupon" | "redraw" | "refund" | "unlock";
  title: string;
  amountText: string;
  detail: string;
  createdAt: string;
  walletId?: string;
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

export function loadPaymentHistoryForWallet(
  walletId?: string | null
): PaymentHistoryRecord[] {
  const cleanId = walletId?.trim();
  if (!cleanId) return [];
  return loadPaymentHistory().filter((item) => item.walletId === cleanId);
}

export function clearPaymentHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PAYMENT_HISTORY_STORAGE_KEY);
  } catch {
    // ignore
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
