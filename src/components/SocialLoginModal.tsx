"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { signInWithSupabaseOAuth } from "@/lib/supabase-browser";

interface SocialLoginModalProps {
  open: boolean;
  onClose: () => void;
  onSelectProvider?: (provider: "naver" | "kakao" | "google", label: string) => void;
}

export function SocialLoginModal({
  open,
  onClose,
}: SocialLoginModalProps) {
  const [loadingProvider, setLoadingProvider] = useState<
    "naver" | "kakao" | "google" | null
  >(null);
  const [lastProvider, setLastProvider] = useState<
    "naver" | "kakao" | "google" | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    try {
      const saved = window.localStorage.getItem("sajufact_last_login_provider_v1");
      if (saved === "naver" || saved === "kakao" || saved === "google") {
        setLastProvider(saved);
      }
    } catch {
      // ignore
    }
  }, [open]);

  if (!open) return null;

  const handleOAuth = async (provider: "naver" | "kakao" | "google") => {
    setErrorMsg(null);
    setLoadingProvider(provider);
    try {
      window.localStorage.setItem("sajufact_last_login_provider_v1", provider);
    } catch {
      // ignore
    }

    if (provider === "naver") {
      window.location.href = "/api/auth/naver";
      return;
    }

    const res = await signInWithSupabaseOAuth(provider);
    if (!res.ok) {
      setLoadingProvider(null);
      setErrorMsg(
        res.error || "소셜 로그인 연결에 실패했습니다. 잠시 후 다시 시도해 주세요."
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-violet-950/45 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 32, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-[420px] rounded-t-[30px] sm:rounded-[30px] bg-gradient-to-b from-[#fffaf5] via-[#fdf5fb] to-white p-6 shadow-2xl border border-white space-y-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <img
              src="/mascot/dalto-party.jpg"
              alt="달토끼 달토"
              className="w-12 h-12 rounded-2xl object-cover border-2 border-orange-200 shadow-sm shrink-0"
            />
            <div className="text-left">
              <span className="inline-block rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[10px] font-extrabold mb-1">
                3초 간편 로그인
              </span>
              <h3 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                달토사주 보름달 켜기 🐇✨
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-full hover:bg-violet-100/70 text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed text-left bg-white/85 rounded-2xl p-3.5 border border-violet-100">
          로그인하면 나만의 달토 보름달이 켜지고, 본인·가족·연인·친구·동료의 사주를 저장해 언제든 꺼내볼 수 있어요!
        </p>

        {errorMsg && (
          <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-2xl px-3.5 py-2.5 text-center">
            {errorMsg}
          </p>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => void handleOAuth("naver")}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#03C75A] hover:brightness-95 disabled:opacity-60 text-white text-sm font-black flex items-center justify-center gap-2 shadow-sm transition"
          >
            <span className="font-black text-base leading-none">N</span>
            <span>
              {loadingProvider === "naver"
                ? "네이버 로그인 이동 중..."
                : "네이버로 시작하기"}
            </span>
            {lastProvider === "naver" && (
              <span className="ml-1 rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-extrabold text-white">
                최근 로그인
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => void handleOAuth("kakao")}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#FEE500] hover:brightness-95 disabled:opacity-60 text-[#191919] text-sm font-black flex items-center justify-center gap-2 shadow-sm transition"
          >
            <span className="text-base leading-none">💬</span>
            <span>
              {loadingProvider === "kakao"
                ? "카카오 로그인 이동 중..."
                : "카카오로 3초 시작하기"}
            </span>
            {lastProvider === "kakao" && (
              <span className="ml-1 rounded-full bg-[#191919]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#191919]">
                최근 로그인
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => void handleOAuth("google")}
            className="w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-200 text-slate-800 text-sm font-black flex items-center justify-center gap-2 shadow-2xs transition"
          >
            <span className="font-black text-base text-[#4285F4] leading-none">G</span>
            <span>
              {loadingProvider === "google"
                ? "구글 로그인 이동 중..."
                : "구글로 시작하기"}
            </span>
            {lastProvider === "google" && (
              <span className="ml-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-extrabold text-violet-700">
                최근 로그인
              </span>
            )}
          </button>
        </div>

        <p className="text-[10.5px] text-slate-400 text-center">
          로그인 즉시 오늘 일진 무료 · 매일 무료 수다권 1장 &amp; 결과 영구 보관함을 이용할 수 있어요.
        </p>
      </motion.div>
    </div>
  );
}
