"use client";

import { useEffect } from "react";
import { captureUtmFromCurrentUrl } from "@/lib/utm";

/**
 * 전역 7일 보존 UTM 트래커
 * - 사용자가 어떤 랜딩 페이지(/, /result/..., /charge/complete 등)로 유입되든
 *   최초 마운트 시 URL의 utm_* 파라미터(없으면 Instagram/Threads 등 Referrer·인앱브라우저 자동 감지)를
 *   localStorage + Cookie(dalto_utm)에 7일간 보존합니다.
 */
export function UtmTracker() {
  useEffect(() => {
    captureUtmFromCurrentUrl();
  }, []);

  return null;
}
