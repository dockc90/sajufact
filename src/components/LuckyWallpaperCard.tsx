"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Smartphone } from "lucide-react";
import type { SajuReport } from "@/lib/saju-types";
import { buildNatureStory } from "@/lib/nature-story";

interface LuckyWallpaperCardProps {
  report: SajuReport;
}

export function LuckyWallpaperCard({ report }: LuckyWallpaperCardProps) {
  const [showClockOverlay, setShowClockOverlay] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [doneToast, setDoneToast] = useState<string | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nature = useMemo(() => buildNatureStory(report), [report]);

  useEffect(() => {
    let cancelled = false;
    const paint = async () => {
      try {
        const { renderLuckyWallpaperToCanvas } = await import(
          "@/lib/card-canvas-renderer"
        );
        if (cancelled) return;
        const offscreen = document.createElement("canvas");
        await renderLuckyWallpaperToCanvas(offscreen, report);
        if (cancelled) return;
        const target = canvasRef.current;
        if (!target) return;
        if (target.width !== offscreen.width) target.width = offscreen.width;
        if (target.height !== offscreen.height) target.height = offscreen.height;
        const tctx = target.getContext("2d");
        if (!tctx) return;
        tctx.clearRect(0, 0, target.width, target.height);
        tctx.drawImage(offscreen, 0, 0);
        setCanvasReady(true);
      } catch {
        // Keep DOM fallback visible if canvas unavailable
      }
    };
    void paint();
    return () => {
      cancelled = true;
    };
  }, [report]);

  const handleSaveWallpaper = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const { renderLuckyWallpaperPng } = await import(
        "@/lib/card-canvas-renderer"
      );
      const rendered = await renderLuckyWallpaperPng({ report });
      const canShareFile =
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [rendered.file] });

      if (canShareFile) {
        try {
          await navigator.share({
            files: [rendered.file],
            title: `${report.input.name}님 개운 잠금화면`,
          });
          setDoneToast("잠금화면 이미지를 공유·저장했어요!");
          setTimeout(() => setDoneToast(null), 2600);
          return;
        } catch {
          // 사용자가 공유 취소 시 일반 다운로드 폴백
        }
      }

      const a = document.createElement("a");
      a.href = rendered.dataUrl;
      a.download = rendered.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setDoneToast("9:16 고화질 잠금화면 PNG를 저장했어요!");
      setTimeout(() => setDoneToast(null), 2600);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section className="glass-card rounded-3xl p-4 sm:p-5 border border-violet-200/80 space-y-3.5 text-left">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="space-y-0.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-[#4c3787] px-2.5 py-0.5 text-[10px] font-black">
            📱 9:16 감성 개운 잠금화면
          </span>
          <h3 className="font-serif text-sm sm:text-base font-black text-[#261e3c]">
            {nature.missingNameKo} 보완 미니멀 배경화면 미리보기
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowClockOverlay((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold border transition ${
            showClockOverlay
              ? "bg-[#291c4d] text-white border-transparent"
              : "bg-white text-[#4c3787] border-violet-200 hover:bg-violet-50"
          }`}
        >
          <Smartphone className="w-3 h-3" />
          {showClockOverlay ? "잠금화면 시계 ON" : "잠금화면 시계 OFF"}
        </button>
      </div>

      {/* 9:16 잠금화면 미리보기 프레임 (저장되는 PNG와 100% 동일한 Canvas) */}
      <div className="flex justify-center">
        <div
          className="relative w-[220px] sm:w-[240px] aspect-[9/16] rounded-[30px] border-4 border-white shadow-[0_18px_42px_rgba(92,72,155,0.2)] overflow-hidden bg-gradient-to-b from-[#fdf6f0] via-[#f5efff] to-[#fff9f3] select-none"
          data-wysiwyg-wallpaper-preview="canvas"
          data-wysiwyg-ready={canvasReady ? "true" : "false"}
        >
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`${report.input.name}님 ${nature.missingNameKo} 보완 9:16 개운 잠금화면 미리보기`}
            className={`absolute inset-0 w-full h-full block pointer-events-none select-none transition-opacity duration-200 ${
              canvasReady ? "opacity-100 z-10" : "opacity-0"
            }`}
          />

          {/* 상단 시계 Safe Area 오버레이 (미리보기 전용 · 저장 PNG에는 미포함) */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 pt-7 px-4 text-center flex flex-col items-center justify-start">
            {showClockOverlay ? (
              <div className="text-[#261e3c]/85 drop-shadow-[0_1px_10px_rgba(255,255,255,0.95)]">
                <p className="text-[9px] font-bold tracking-wide opacity-80">
                  월요일 · 12월 5일
                </p>
                <p className="font-serif text-4xl font-black leading-none tracking-tight mt-0.5">
                  09:00
                </p>
              </div>
            ) : (
              <span className="text-[9.5px] font-bold text-slate-400/90">
                상단 시계 안전 여백
              </span>
            )}
          </div>

          {/* 초기 Canvas 하이드레이션 이전 폴백 */}
          {!canvasReady && (
            <div className="relative z-0 w-full h-full flex flex-col justify-between p-4 text-center">
              <div className="min-h-[78px]" />
              <div className="w-16 h-16 mx-auto rounded-full bg-white/85 border border-violet-200/70 shadow-sm flex items-center justify-center text-3xl">
                {nature.missingEmoji}
              </div>
              <div className="rounded-2xl bg-white/85 backdrop-blur-xs border border-white p-3 space-y-1.5 shadow-xs">
                <p className="text-[9.5px] font-extrabold text-[#5c489b]">
                  {report.talisman.talismanTitle}
                </p>
                <p className="font-serif text-[10.5px] font-black text-[#261e3c] leading-snug break-keep">
                  “{report.talisman.talismanMantra}”
                </p>
                <p className="text-[9px] font-bold text-slate-500">
                  {nature.missingColorShort} · 숫자 {nature.missingNumbers} ·{" "}
                  {report.talisman.luckyDirection}
                </p>
                <p className="font-serif text-[9px] font-black tracking-widest text-[#55447a]/75 pt-0.5">
                  🐇 daltosaju.com
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={downloading}
        onClick={() => void handleSaveWallpaper()}
        className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-xs font-black shadow-md flex items-center justify-center gap-1.5 transition disabled:opacity-60"
      >
        {doneToast ? (
          <>
            <Check className="w-4 h-4 text-amber-200" />
            <span>{doneToast}</span>
          </>
        ) : (
          <>
            <Download className="w-4 h-4" />
            <span>
              {downloading
                ? "9:16 고화질 생성 중..."
                : "9:16 감성 개운 잠금화면 저장하기"}
            </span>
          </>
        )}
      </button>
    </section>
  );
}
