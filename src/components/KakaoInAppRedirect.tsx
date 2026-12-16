"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, X } from "lucide-react";
import {
  buildExternalBrowserUrl,
  detectInAppBrowser,
  type InAppBrowserInfo,
} from "@/lib/in-app-browser";

const REDIRECT_GUARD_KEY = "dalto_inapp_ext_redirect_ts";
const BANNER_DISMISS_KEY = "dalto_inapp_banner_dismissed";
const REDIRECT_COOLDOWN_MS = 15_000;

/**
 * 카카오톡 및 SNS(인스타그램·스레드·DM·유튜브·라인·네이버·틱톡) 인앱 브라우저 감지 후
 * - 자동 전환 지원 환경(카카오톡·라인 전 기기, 인스타·스레드·DM·유튜브 등 안드로이드): 외부 브라우저로 자동 전환
 * - 전환 취소·복귀 또는 iOS SNS 인앱 브라우저: 상단 안내 배너("브라우저로 열기" 또는 "Safari 열기 안내 + 주소 복사") 표시
 */
export function KakaoInAppRedirect() {
  const [inAppInfo, setInAppInfo] = useState<InAppBrowserInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const detected = detectInAppBrowser();
    if (!detected) return;

    let alreadyDismissed = false;
    try {
      alreadyDismissed =
        window.sessionStorage.getItem(BANNER_DISMISS_KEY) === "1";
    } catch {
      // ignore
    }

    queueMicrotask(() => {
      setInAppInfo(detected);
      if (alreadyDismissed) {
        setDismissed(true);
      }
    });

    if (!detected.canAutoRedirect) {
      return;
    }

    const externalUrl = buildExternalBrowserUrl(window.location.href, detected);
    if (!externalUrl) return;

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

  if (!inAppInfo || dismissed) return null;

  const handleOpenExternal = () => {
    if (typeof window === "undefined") return;
    const externalUrl = buildExternalBrowserUrl(window.location.href, inAppInfo);
    if (externalUrl) {
      window.location.href = externalUrl;
    }
  };

  const handleCopyLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback: prompt selection not needed, keep silent
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(BANNER_DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="region"
      aria-label="외부 브라우저 전환 안내"
      className="sticky top-0 z-40 w-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-sm"
    >
      <div className="max-w-3xl mx-auto px-3 py-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
        <p className="font-semibold leading-snug break-keep">
          {inAppInfo.kind === "kakaotalk"
            ? "카톡 화면에서는 인증번호 확인 시 페이지가 닫힐 수 있어요."
            : inAppInfo.canAutoRedirect
              ? `${inAppInfo.label} 화면에서는 로그인·결제가 끊길 수 있어요.`
              : `${inAppInfo.label}에서는 우측 상단 ··· → Safari로 열면 로그인·결제가 안전하게 유지돼요.`}
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          {inAppInfo.canAutoRedirect ? (
            <button
              type="button"
              onClick={handleOpenExternal}
              className="inline-flex items-center gap-1 rounded-full bg-white text-[#4e3a8f] px-2.5 py-1 text-[11px] font-black shadow-xs hover:bg-violet-50 transition whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              <span>브라우저로 열기</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1 rounded-full bg-white text-[#4e3a8f] px-2.5 py-1 text-[11px] font-black shadow-xs hover:bg-violet-50 transition whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span>복사됨</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>주소 복사</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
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

export const InAppBrowserRedirect = KakaoInAppRedirect;
