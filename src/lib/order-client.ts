"use client";

import type { PaymentPlan } from "@/lib/saju-types";

const ORDER_TOKENS_KEY = "sajufact_order_tokens_v1";
const RECENT_ORDERS_KEY = "sajufact_recent_orders_v1";
const ORDER_DRAFT_KEY = "sajufact_order_draft_v1";
const MAX_RECENT_BOOKMARKS = 20;

export interface RecentOrderBookmark {
  orderCode: string;
  userName: string;
  birthDate: string;
  menu: string;
  dominantElement?: string;
  oneLineFact?: string;
  paidPlan: PaymentPlan | null;
  hasPin: boolean;
  phoneMasked?: string;
  createdAt: string;
  visitedAt: string;
}

/**
 * 초안(draft)에는 휴대폰 번호·결제 수단만 저장합니다.
 * 보안 원칙: 4자리 PIN 원문은 절대 브라우저(localStorage/sessionStorage)에 저장하지 않습니다.
 */
export interface OrderCheckoutDraft {
  phone?: string;
  plan?: PaymentPlan;
  payMethod?: "kakao" | "toss" | "naver" | "card";
}

export function formatKoreanPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

export function sanitizePinInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 4);
}

export function isValidKoreanPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  return /^\d{10,11}$/.test(digits);
}

export function saveOrderAccessToken(orderCode: string, token: string): void {
  if (typeof window === "undefined" || !orderCode || !token) return;
  try {
    const raw = window.localStorage.getItem(ORDER_TOKENS_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<string, { token: string; savedAt: string }>)
      : {};
    map[orderCode] = { token, savedAt: new Date().toISOString() };
    window.localStorage.setItem(ORDER_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getOrderAccessToken(orderCode: string): string | null {
  if (typeof window === "undefined" || !orderCode) return null;
  try {
    const raw = window.localStorage.getItem(ORDER_TOKENS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<
      string,
      { token?: string; savedAt?: string }
    >;
    return map[orderCode]?.token ?? null;
  } catch {
    return null;
  }
}

export function removeOrderAccessToken(orderCode: string): void {
  if (typeof window === "undefined" || !orderCode) return;
  try {
    const raw = window.localStorage.getItem(ORDER_TOKENS_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, unknown>;
    delete map[orderCode];
    window.localStorage.setItem(ORDER_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function buildOrderAuthHeaders(
  orderCode?: string | null,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (orderCode) {
    const token = getOrderAccessToken(orderCode);
    if (token) {
      headers["X-Order-Token"] = token;
    }
  }
  return headers;
}

export function loadRecentOrderBookmarks(): RecentOrderBookmark[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentOrderBookmark[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.orderCode === "string" && x.orderCode)
      .slice(0, MAX_RECENT_BOOKMARKS);
  } catch {
    return [];
  }
}

export function upsertRecentOrderBookmark(item: RecentOrderBookmark): void {
  if (typeof window === "undefined" || !item.orderCode) return;
  try {
    const prev = loadRecentOrderBookmarks().filter(
      (x) => x.orderCode !== item.orderCode
    );
    const next = [
      { ...item, visitedAt: item.visitedAt || new Date().toISOString() },
      ...prev,
    ].slice(0, MAX_RECENT_BOOKMARKS);
    window.localStorage.setItem(RECENT_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function removeRecentOrderBookmark(orderCode: string): void {
  if (typeof window === "undefined" || !orderCode) return;
  try {
    const next = loadRecentOrderBookmarks().filter(
      (x) => x.orderCode !== orderCode
    );
    window.localStorage.setItem(RECENT_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function loadOrderDraft(): OrderCheckoutDraft {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(ORDER_DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      phone: typeof parsed.phone === "string" ? parsed.phone : undefined,
      plan:
        parsed.plan === "single" || parsed.plan === "allinone"
          ? parsed.plan
          : undefined,
      payMethod:
        parsed.payMethod === "kakao" ||
        parsed.payMethod === "toss" ||
        parsed.payMethod === "naver" ||
        parsed.payMethod === "card"
          ? parsed.payMethod
          : undefined,
    };
  } catch {
    return {};
  }
}

export function saveOrderDraft(draft: OrderCheckoutDraft): void {
  if (typeof window === "undefined") return;
  try {
    // PIN 등 민감 키가 실수로 넘어와도 절대 저장하지 않도록 화이트리스트 직렬화
    const safeDraft: OrderCheckoutDraft = {};
    if (draft.phone) safeDraft.phone = formatKoreanPhoneInput(draft.phone);
    if (draft.plan === "single" || draft.plan === "allinone") {
      safeDraft.plan = draft.plan;
    }
    if (
      draft.payMethod === "kakao" ||
      draft.payMethod === "toss" ||
      draft.payMethod === "naver" ||
      draft.payMethod === "card"
    ) {
      safeDraft.payMethod = draft.payMethod;
    }
    window.localStorage.setItem(ORDER_DRAFT_KEY, JSON.stringify(safeDraft));
  } catch {
    // ignore
  }
}

export function clearDeviceOrderCaches(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ORDER_TOKENS_KEY);
    window.localStorage.removeItem(RECENT_ORDERS_KEY);
    window.localStorage.removeItem(ORDER_DRAFT_KEY);
  } catch {
    // ignore
  }
}
