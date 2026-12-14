"use client";

import type { FunnelEventName } from "@/lib/funnel-analytics";
import { getStoredUtm } from "@/lib/utm";

export const VISITOR_ID_STORAGE_KEY = "dalto_vid_v1";
export const SESSION_ID_STORAGE_KEY = "dalto_sid_v1";

const RECENT_FUNNEL_DEDUPE = new Map<string, number>();
const FUNNEL_DEDUPE_WINDOW_MS = 4_000;

export function createClientAnonId(prefix: string): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
    }
  } catch {
    // fallback below
  }
  const rand = Math.random().toString(36).slice(2, 12);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}${rand}`.slice(0, 32);
}

export function getOrCreateClientAnonId(
  storage: Storage | undefined,
  key: string,
  prefix: string
): string {
  if (!storage) return createClientAnonId(prefix);
  try {
    const existing = storage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const fresh = createClientAnonId(prefix);
    storage.setItem(key, fresh);
    return fresh;
  } catch {
    return createClientAnonId(prefix);
  }
}

/**
 * 경량 1st-party 전환 퍼널 비콘 전송 (개인정보 미수집)
 * - preview_view: 정밀 사주 30% 미리보기(잠금 상태) 도달
 * - charge_modal_open: 당근 충전소 모달 오픈 (detail = 초기 선택 패키지)
 * - charge_consent_check: 충전 모달 필수 약관 전체 동의 완료 (detail = 선택 패키지)
 */
export function trackFunnelEvent(
  event: FunnelEventName,
  eventDetail?: string
): void {
  if (typeof window === "undefined") return;
  const currentPath = window.location.pathname || "/";
  if (currentPath.startsWith("/admin")) return;

  const cleanDetail = (eventDetail || "").trim().toLowerCase().slice(0, 40);
  const dedupeKey = `${event}:${cleanDetail}`;
  const now = Date.now();
  const prevAt = RECENT_FUNNEL_DEDUPE.get(dedupeKey) ?? 0;
  if (now - prevAt < FUNNEL_DEDUPE_WINDOW_MS) return;
  RECENT_FUNNEL_DEDUPE.set(dedupeKey, now);

  const visitorId = getOrCreateClientAnonId(
    window.localStorage,
    VISITOR_ID_STORAGE_KEY,
    "v"
  );
  const sessionId = getOrCreateClientAnonId(
    window.sessionStorage,
    SESSION_ID_STORAGE_KEY,
    "s"
  );
  const utm = getStoredUtm();

  const payload = JSON.stringify({
    visitorId,
    sessionId,
    pathname: currentPath,
    event,
    eventDetail: cleanDetail || undefined,
    utm,
  });

  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function"
    ) {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/analytics/visit", blob)) {
        return;
      }
    }
  } catch {
    // fallback to fetch below
  }

  void fetch("/api/analytics/visit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}
