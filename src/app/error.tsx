"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Home, RefreshCw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[DaltoSaju ErrorBoundary]", error?.digest || error?.message);
  }, [error]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] text-[#261e3c] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-[32px] glass-card border border-white/90 p-7 sm:p-8 shadow-[0_24px_60px_rgba(42,29,79,0.16)] text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-3xl moonlight-atelier-bg flex items-center justify-center shadow-md border border-violet-300/25">
          <span className="text-3xl" aria-hidden="true">
            🌕
          </span>
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 px-3 py-1 text-[11px] font-extrabold">
            일시적인 화면 오류
          </span>
          <h1 className="font-serif text-xl sm:text-2xl font-black text-[#261e3c] leading-snug break-keep">
            달토가 잠깐 숨을 고르고 있어요
          </h1>
          <p className="text-sm text-[#4c435e] leading-relaxed break-keep">
            일시적인 네트워크 또는 화면 오류가 발생했습니다. 보유 당근과 결제된
            결과지는 서버에 안전하게 보관되어 있으니 안심하고 다시 시도해 주세요.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-sm font-black shadow-md transition inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            화면 다시 불러오기
          </button>
          <Link
            href="/"
            className="w-full py-3 px-4 rounded-2xl bg-white/90 border border-[#e9dff2] text-[#4e3a8f] text-xs font-extrabold hover:bg-violet-50/70 transition inline-flex items-center justify-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            홈으로 이동하기
          </Link>
        </div>
      </div>
    </div>
  );
}
