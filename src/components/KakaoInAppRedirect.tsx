"use client";

import { useEffect, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import {
  buildKakaoExternalBrowserUrl,
  isKakaoTalkInAppBrowser,
} from "@/lib/in-app-browser";

const REDIRECT_GUARD_KEY = "dalto_kakao_ext_redirect_ts";
const REDIRECT_COOLDOWN_MS = 15_000;

/**
 * 카카오톡 인앱 브라우저로 접속한 경우, 기본 외부 브라우저(삼성 인터넷·크롬·사파리)로
 * 자동 전환하여 알림톡 인증번호 확인 시 페이지가 닫히는 현상을 방지합니다.
 * 외부 브라우저 전환이 취소되거나 사용자가 인앱 브라우저로 돌아온 경우 상단 안내 배너를 표시합니다.
 */
export function KakaoInAppRedirect() {
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isKakaoTalkInAppBrowser()) return;

    const externalUrl = buildKakaoExternalBrowserUrl(window.location.href);
    if (!externalUrl) return;

    // 외부 브라우저 전환 실패·취소 또는 복귀 시 수동 전환 배너 노출
    queueMicrotask(() => {
      setShowBanner(true);
    });

    try {
      const lastAttempt = Number(
        window.sessionStorage.getItem(REDIRECT_GUARD_KEY) || "0"
      );
      const now = Date.now();
      if (now - lastAttempt < REDIRECT_COOLDOWN_MS) {
        return;
      }
      window.sessionStorage.setItem(REDIRECT_GUARD_KEY, String(now));
    } catch {
      // sessionStorage 접근 불가 환경에서도 1회 전환 시도
    }

    window.location.href = externalUrl;
  }, []);

  if (!showBanner) return null;

  const handleOpenExternal = () => {
    if (typeof window === "undefined") return;
    const externalUrl = buildKakaoExternalBrowserUrl(window.location.href);
    if (externalUrl) {
      window.location.href = externalUrl;
    }
  };

  return (
    <div
      role="region"
      aria-label="외부 브라우저 전환 안내"
      className="sticky top-0 z-40 w-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-sm"
    >
      <div className="max-w-3xl mx-auto px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] sm:text-xs">
        <p className="font-semibold leading-snug break-keep">
          카톡 화면에서는 인증번호 확인 시 페이지가 닫힐 수 있어요.
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenExternal}
            className="inline-flex items-center gap-1 rounded-full bg-white text-[#4e3a8f] px-2.5 py-1 text-[11px] font-black shadow-xs hover:bg-violet-50 transition whitespace-nowrap"
          >
            <ExternalLink className="w-3 h-3" />
            <span>브라우저로 열기</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBanner(false)}
            aria-label="안내 닫기"
            className="p-1 rounded-full hover:bg-white/15 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
