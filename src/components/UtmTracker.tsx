"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  SESSION_ID_STORAGE_KEY,
  VISITOR_ID_STORAGE_KEY,
  getOrCreateClientAnonId,
} from "@/lib/funnel-client";
import { captureUtmFromCurrentUrl } from "@/lib/utm";

function extractExternalReferrerHost(): string | null {
  if (typeof document === "undefined" || !document.referrer) return null;
  try {
    const refUrl = new URL(document.referrer);
    const normRef = refUrl.host.toLowerCase().replace(/^www\./, "");
    const normCur = window.location.host.toLowerCase().replace(/^www\./, "");
    if (normRef === normCur) return null;
    return `${refUrl.host}${refUrl.pathname}`.slice(0, 200);
  } catch {
    return null;
  }
}

/**
 * 전역 7일 보존 UTM 트래커 + 경량 1st-party 방문 기록 비콘
 * - 사용자가 어떤 페이지(/, /newyear-2027, /saju-types/... 등)로 유입되든
 *   최초 마운트 및 SPA 경로 이동 시 UTM·검색엔진·SNS 리퍼러를 보존하고
 *   /admin 대시보드에 익명 방문(PV/UV)을 기록합니다. (개인정보·IP 미수집)
 */
function UtmTrackerInner() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<{ key: string; at: number } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const currentPath = pathname || window.location.pathname || "/";
    if (currentPath.startsWith("/admin")) return;

    const utm = captureUtmFromCurrentUrl();
    const search = window.location.search || "";
    const dedupeKey = `${currentPath}${search}`;
    const now = Date.now();

    // React StrictMode 이중 마운트 및 5초 내 동일 경로 중복 발송 방지
    if (
      lastTrackedRef.current &&
      lastTrackedRef.current.key === dedupeKey &&
      now - lastTrackedRef.current.at < 5_000
    ) {
      return;
    }
    lastTrackedRef.current = { key: dedupeKey, at: now };

    const params = new URLSearchParams(search);
    const startParam = (params.get("start") || "").trim().toLowerCase().slice(0, 40) || undefined;
    const visitorId = getOrCreateClientAnonId(window.localStorage, VISITOR_ID_STORAGE_KEY, "v");
    const sessionId = getOrCreateClientAnonId(window.sessionStorage, SESSION_ID_STORAGE_KEY, "s");
    const landingPath = startParam ? `${currentPath}?start=${startParam}` : currentPath;
    const referrerHost = extractExternalReferrerHost();

    const payload = JSON.stringify({
      visitorId,
      sessionId,
      pathname: currentPath,
      landingPath,
      startParam,
      referrerHost,
      utm,
    });

    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        const queued = navigator.sendBeacon("/api/analytics/visit", blob);
        if (queued) return;
      }
    } catch {
      // fallback to fetch
    }

    void fetch("/api/analytics/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  return null;
}

export function UtmTracker() {
  return (
    <Suspense fallback={null}>
      <UtmTrackerInner />
    </Suspense>
  );
}
