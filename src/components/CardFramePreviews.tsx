"use client";

import Image from "next/image";
import {
  buildPassportMrz,
  buildPersonalColorSwatches,
  formatShortLuckyColor,
  formatShortLuckyTime,
  getStemEditorialMeta,
  type LuckyFrameId,
  type SajuFrameId,
} from "@/lib/card-frames";
import {
  ELEMENT_BADGE_STYLES,
  STEM_BG_VARIANT_META,
  type StemBgTheme,
  type StemBgVariant,
} from "@/lib/elementVisuals";
import {
  LUCKY_RANK_VARIANT_META,
  type LuckyRankInfo,
  type LuckyRankVariant,
} from "@/lib/luckyRanks";
import type { NatureStoryProfile, TodayCardStory } from "@/lib/nature-story";
import type { SajuReport, TodayFortuneReport } from "@/lib/saju-types";
import { preventKoreanWidow } from "@/lib/text-balance";

export type CardPreviewRatio = "9:16" | "4:5";

function BrandMoonMark({ className = "w-2.5 h-2.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={`inline-block align-[-1px] mr-0.5 ${className}`}
    >
      <path d="M12 2.2c.6 0 1.1.5 1.1 1.1 0 1.4.4 2.5 1.2 3.3.8.8 1.9 1.2 3.3 1.2.6 0 1.1.5 1.1 1.1s-.5 1.1-1.1 1.1c-1.4 0-2.5.4-3.3 1.2-.8.8-1.2 1.9-1.2 3.3 0 .6-.5 1.1-1.1 1.1s-1.1-.5-1.1-1.1c0-1.4-.4-2.5-1.2-3.3-.8-.8-1.9-1.2-3.3-1.2-.6 0-1.1-.5-1.1-1.1s.5-1.1 1.1-1.1c1.4 0 2.5-.4 3.3-1.2.8-.8 1.2-1.9 1.2-3.3 0-.6.5-1.1 1.1-1.1ZM6.5 15.8c0-2.1 1.5-3.8 3.6-4.2-.4 1-.6 2.1-.6 3.2 0 2.8 1.6 5.2 4 6.3-.6.2-1.2.3-1.9.3-2.8 0-5.1-2.5-5.1-5.6Z" />
    </svg>
  );
}

function PearlBowSvg({ className = "w-14 h-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 42" fill="none" aria-hidden="true" className={className}>
      <path
        d="M48 21 C35 7, 10 8, 14 21 C18 33, 38 27, 48 22 Z"
        fill="rgba(255,255,255,0.92)"
        stroke="#d8b4fe"
        strokeWidth="1.8"
      />
      <path
        d="M48 21 C61 7, 86 8, 82 21 C78 33, 58 27, 48 22 Z"
        fill="rgba(255,255,255,0.92)"
        stroke="#f9a8d4"
        strokeWidth="1.8"
      />
      <path
        d="M46 23 C42 30, 36 35, 31 39 M50 23 C54 30, 60 35, 65 39"
        stroke="#d8b4fe"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="48" cy="21" r="5.5" fill="#fff" stroke="#c084fc" strokeWidth="1.6" />
      <circle cx="48" cy="21" r="2.3" fill="#f472b6" />
    </svg>
  );
}

function ReceiptSawtooth({ flip = false }: { flip?: boolean }) {
  const step = 16;
  const count = 20;
  const pts: string[] = [];
  if (!flip) {
    for (let i = 0; i < count; i++) {
      pts.push(`${i * step},7`, `${i * step + step / 2},0`);
    }
    pts.push(`${count * step},7`);
  } else {
    pts.push("0,0", `${count * step},0`);
    for (let i = count; i > 0; i--) {
      pts.push(`${i * step},0`, `${i * step - step / 2},7`);
    }
    pts.push("0,0");
  }
  return (
    <svg
      viewBox={`0 0 ${count * step} 7`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="block w-full h-[6px] shrink-0"
    >
      <polygon points={pts.join(" ")} fill="rgba(255,253,249,0.92)" />
    </svg>
  );
}

function PastelBarcode() {
  const bars = [
    0, 5, 9, 15, 19, 25, 30, 36, 41, 45, 51, 57, 62, 67, 73, 78, 84, 89, 94,
    100, 105, 111, 116, 121, 127, 132, 138, 143, 149, 155,
  ];
  return (
    <svg
      viewBox="0 0 160 20"
      fill="none"
      aria-hidden="true"
      className="w-[116px] h-[14px]"
    >
      {bars.map((x, i) => (
        <rect
          key={x}
          x={x}
          y={0}
          width={i % 3 === 0 ? 3.2 : i % 2 === 0 ? 1.8 : 1.2}
          height={20}
          fill="#6d42c7"
          opacity={i % 4 === 0 ? 0.72 : 0.48}
        />
      ))}
    </svg>
  );
}

function FullBleedPreviewBackdrop({
  imageSrc,
  alt,
  is916,
  bottomTint = "rgba(42,24,78,0.28)",
  iridescent = false,
  darkScrim = false,
}: {
  imageSrc: string;
  alt: string;
  is916: boolean;
  bottomTint?: string;
  iridescent?: boolean;
  darkScrim?: boolean;
}) {
  return (
    <>
      <Image
        src={imageSrc}
        alt=""
        fill
        aria-hidden="true"
        sizes="340px"
        quality={35}
        className={`object-cover scale-125 blur-[20px] saturate-125 pointer-events-none ${
          darkScrim ? "brightness-[0.78]" : ""
        }`}
      />
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 w-full z-[1] ${
          is916 ? "h-[67%]" : "h-[71%]"
        }`}
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, black 0%, black 84%, transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, black 0%, black 84%, transparent 100%)",
        }}
      >
        <Image
          src={imageSrc}
          alt={alt}
          fill
          sizes="340px"
          quality={85}
          className="object-cover object-[50%_42%]"
        />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[15%] z-[2]"
        style={{
          background: darkScrim
            ? "linear-gradient(180deg, rgba(24,15,44,0.38) 0%, transparent 100%)"
            : "linear-gradient(180deg, rgba(27,19,52,0.22) 0%, transparent 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[50%] z-[2]"
        style={{
          background: darkScrim
            ? "linear-gradient(180deg, transparent 0%, rgba(33,21,62,0.74) 34%, rgba(33,21,62,0.96) 86%)"
            : `linear-gradient(180deg, transparent 0%, ${bottomTint} 100%)`,
        }}
      />
      {iridescent && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[3] rounded-[inherit] ring-[2px] ring-inset ring-white/60"
          style={{
            background:
              "linear-gradient(125deg, transparent 16%, rgba(255,255,255,0.22) 26%, rgba(216,180,254,0.10) 34%, transparent 44%, rgba(251,207,232,0.12) 70%, transparent 80%)",
          }}
        />
      )}
    </>
  );
}

export function LockClockOverlay({
  dateText,
  topClass = "top-[44px]",
  tone = "light",
}: {
  dateText: string;
  topClass?: string;
  tone?: "light" | "dark";
}) {
  const toneClass =
    tone === "dark"
      ? "text-[#261e3c] drop-shadow-[0_1px_10px_rgba(255,255,255,0.95)]"
      : "text-white drop-shadow-[0_2px_12px_rgba(27,19,52,0.72)]";
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 ${topClass} z-30 text-center ${toneClass}`}
    >
      <p className="text-[9.5px] font-bold tracking-wide opacity-95">{dateText}</p>
      <p className="font-serif text-[34px] font-black leading-none tracking-tight mt-0.5">
        09:00
      </p>
    </div>
  );
}

// =========================================================================
// LUCKY CARD PREVIEW (4 FRAMES: aurora | letter | receipt | wishcore)
// =========================================================================

export interface LuckyCardPreviewProps {
  frame: LuckyFrameId;
  ratio: CardPreviewRatio;
  showLockClock?: boolean;
  report: SajuReport;
  todayData: TodayFortuneReport;
  todayStory: TodayCardStory;
  todayRank: LuckyRankInfo;
  imageSrc: string;
  variantId: LuckyRankVariant;
}

export function LuckyCardPreview({
  frame,
  ratio,
  showLockClock = false,
  report,
  todayData,
  todayStory,
  todayRank,
  imageSrc,
  variantId,
}: LuckyCardPreviewProps) {
  const is916 = ratio === "9:16";
  const shellSize = is916
    ? "w-full max-w-[300px] aspect-[9/16]"
    : "w-full max-w-[340px] aspect-[4/5]";
  const shortTime = formatShortLuckyTime(todayData.luckyTime);
  const shortColor = formatShortLuckyColor(report.talisman.luckyColor);
  const variantMeta = LUCKY_RANK_VARIANT_META[variantId];
  const isHiddenArt = variantMeta?.tier === "hidden";

  if (frame === "letter") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(116,26,67,0.22)] border-2 border-[#f3dce7] bg-[#f8effa] p-3 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${todayRank.titleKo} 로즈 러브레터`}
          is916={is916}
          bottomTint="rgba(148,56,98,0.28)"
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

        <div className="relative z-10 flex items-center justify-between gap-1.5">
          <span className="rounded-full bg-[#fffaf8]/90 backdrop-blur-md border border-[#f0dbe4] px-2.5 py-1 font-serif text-[10px] font-black text-[#261e3c] truncate">
            ♥ TO. {report.input.name || "오늘의 나"}님에게
          </span>
          <span className="rounded-full bg-[#9f2d5e]/88 text-[#fff7fa] px-2.5 py-1 text-[9px] font-extrabold shrink-0">
            {todayStory.todayDateShort}
          </span>
        </div>

        <div className="relative z-20 pt-5 shrink-0">
          <div
            aria-hidden="true"
            className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-10 rounded-full flex items-center justify-center shadow-[0_6px_16px_rgba(116,26,67,0.36)] z-30"
            style={{
              background:
                "radial-gradient(circle at 32% 28%, #d46992 0%, #9f2d5e 62%, #741a43 100%)",
            }}
          >
            <div className="w-8 h-8 rounded-full border border-[#ffe8f0]/65 flex flex-col items-center justify-center text-[#fff7fa]">
              <span className="font-serif text-[12px] font-black leading-none">{todayStory.score}</span>
              <span className="text-[5.5px] font-black tracking-wider">LUCKY</span>
            </div>
          </div>

          <div className="rounded-[20px] bg-[#fffbf9]/90 backdrop-blur-md border border-[#f2d0de] px-3.5 pt-6 pb-3 text-center space-y-1.5 shadow-[0_14px_30px_rgba(116,26,67,0.2)]">
            <p className="text-[9.5px] font-black text-[#9f2d5e]">
              ✦ {todayRank.rank}위 {todayRank.titleKo} · {todayRank.subtitleKo}
            </p>
            <p className="font-serif text-[13px] font-black text-[#261e3c] leading-snug break-keep">
              &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
            </p>
            <p className="text-[9.5px] text-[#4c435e] leading-relaxed break-keep line-clamp-2">
              {todayRank.moodDesc}
            </p>
            <div className="rounded-full bg-[#fdf4f8] border border-[#f3d6e3] px-2.5 py-1 text-[9px] font-bold text-[#83224e] truncate">
              P.S. {shortTime} · {shortColor} · {todayData.luckyDirection}
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-dashed border-[#e8d2de] text-[8.5px]">
              <span className="font-bold text-[#6a5f7d]">FROM. 달토 아틀리에</span>
              <span className="font-serif font-black text-[#4e3a8f]">
                <BrandMoonMark /> daltosaju.com
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (frame === "receipt") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(62,34,114,0.22)] border-2 border-white/90 bg-[#f4ebfc] p-3 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${todayRank.titleKo} 파스텔 영수증`}
          is916={is916}
          bottomTint="rgba(92,56,152,0.28)"
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

        <div className="relative z-10 flex items-start justify-between gap-1.5">
          <span className="rounded-full bg-[#fffdf9]/90 backdrop-blur-md border border-[#dfd3f2] px-2.5 py-1 font-mono text-[8.5px] font-extrabold text-[#4e3a8f] truncate">
            ✦ DALTO LUCKY LAB
          </span>
          <span className="rotate-3 rounded-xl bg-[#fffdf9]/92 border-2 border-[#b54872] px-2 py-0.5 text-center shadow-sm shrink-0">
            <span className="block text-[7px] font-black text-[#b54872]">
              RANK {String(todayRank.rank).padStart(2, "0")}
            </span>
            <span className="block font-serif text-[12px] font-black text-[#b54872] leading-tight">
              {todayStory.score}점
            </span>
          </span>
        </div>

        <div className="relative z-20 flex flex-col shrink-0 drop-shadow-[0_12px_24px_rgba(62,34,114,0.22)]">
          <ReceiptSawtooth />
          <div className="bg-[#fffdf9]/92 backdrop-blur-md px-3.5 py-2.5 space-y-1.5">
            <div className="space-y-1 text-[9.5px] pb-1.5 border-b-2 border-[#b54872]">
              <div className="flex justify-between">
                <span className="text-[#6a5f7d] font-bold">오늘의 캐릭터</span>
                <span className="text-[#261e3c] font-black">
                  ✦ {todayRank.rank}위 {todayRank.titleKo}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6a5f7d] font-bold">골든타임 · 컬러</span>
                <span className="text-[#261e3c] font-black truncate max-w-[60%]">
                  {shortTime} · {shortColor}
                </span>
              </div>
            </div>
            <p className="font-serif text-[12.5px] font-black text-[#261e3c] text-center leading-snug break-keep">
              &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
            </p>
            <div className="flex flex-col items-center gap-1 pt-0.5">
              <PastelBarcode />
              <span className="font-mono text-[8px] font-extrabold text-[#6d42c7]">
                ✦ daltosaju.com · HAVE A LUCKY DAY ♥
              </span>
            </div>
          </div>
          <ReceiptSawtooth flip />
        </div>
      </div>
    );
  }

  if (frame === "wishcore") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(109,66,199,0.25)] border-2 border-[#e4d4fc] bg-[#f8effa] p-3 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${todayRank.titleKo} 히든 포카`}
          is916={is916}
          bottomTint="rgba(98,56,168,0.30)"
          iridescent
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

        <div className="relative z-10 flex flex-col items-center gap-1">
          <div className="w-full flex items-center justify-between gap-1.5">
            <span className="rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] border border-white/70 text-white px-2.5 py-1 text-[9px] font-black">
              ✦ {isHiddenArt ? "HIDDEN" : "WISHCORE"} · {todayStory.scoreTier}
            </span>
            <span className="rounded-xl bg-white/90 border border-[#e4d4fc] px-2 py-0.5 font-serif text-[12px] font-black text-[#4e3a8f]">
              {todayStory.score}
              <span className="font-sans text-[8px] text-[#b54872] ml-0.5">PT</span>
            </span>
          </div>
          <PearlBowSvg />
        </div>

        <div className="relative z-20 pt-3.5 shrink-0">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 z-30">
            <span
              className={`inline-flex items-center gap-1 rounded-full ${todayRank.pillBg} border-2 border-white shadow-md px-3 py-0.5 text-[9.5px] font-black whitespace-nowrap`}
            >
              ✦ {todayRank.rank}위 {todayRank.titleKo} · {todayRank.subtitleKo}
            </span>
          </div>
          <div className="rounded-[20px] bg-[#fffcff]/88 backdrop-blur-md border border-[#ebdaff] px-3.5 pt-5 pb-3 text-center space-y-1.5 shadow-[0_14px_30px_rgba(109,66,199,0.22)]">
            <p className="font-serif text-[13px] font-black text-[#261e3c] leading-snug break-keep">
              &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
            </p>
            <p className="text-[9.5px] text-[#4c435e] leading-relaxed break-keep line-clamp-2">
              {todayRank.moodDesc}
            </p>
            <div className="flex flex-wrap justify-center gap-1">
              <span className="rounded-full bg-[#f8f0ff] border border-[#e4d4fc] text-[#4e3a8f] px-2 py-0.5 text-[8.5px] font-extrabold">
                길시 {shortTime}
              </span>
              <span className="rounded-full bg-[#f8f0ff] border border-[#e4d4fc] text-[#4e3a8f] px-2 py-0.5 text-[8.5px] font-extrabold">
                {shortColor}
              </span>
            </div>
            <p className="font-serif text-[9px] font-black text-[#4e3a8f]">
              <BrandMoonMark /> daltosaju.com
            </p>
          </div>
        </div>
      </div>
    );
  }

  // DEFAULT: "aurora" (FL1 문라이트 오로라 글래스 — 100% full-bleed from y = 0)
  return (
    <div
      className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(78,58,143,0.24)] border-2 border-white/95 bg-[#f8effa] p-3 flex flex-col justify-between select-none`}
    >
      <FullBleedPreviewBackdrop
        imageSrc={imageSrc}
        alt={`${todayRank.titleKo} 오로라 글래스`}
        is916={is916}
        bottomTint="rgba(42,24,78,0.28)"
      />
      {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

      <div className="relative z-10 flex justify-center">
        <span className="rounded-full bg-[#20143e]/58 backdrop-blur-md border border-white/50 text-white px-3 py-1 text-[9px] font-extrabold">
          ✦ {todayStory.todayDateShort} · {todayStory.todayGanZhiLabel} · DALTO
        </span>
      </div>

      <div className="relative z-20 rounded-[22px] bg-[#fffcfa]/88 backdrop-blur-md border-2 border-white/95 shadow-[0_14px_30px_rgba(48,26,84,0.22)] px-3.5 py-3 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#9f2d5e]/15">
          <div className="flex items-baseline gap-1">
            <span className="font-serif text-[28px] font-black leading-none text-[#261e3c] tabular-nums">
              {todayStory.score}
            </span>
            <span className="text-[10px] font-extrabold text-[#6a5f7d]">/100</span>
          </div>
          <div className="text-right">
            <span
              className={`inline-flex items-center gap-0.5 rounded-full ${todayRank.pillBg} px-2.5 py-0.5 text-[9.5px] font-black whitespace-nowrap`}
            >
              ✦ {todayRank.rank}위 {todayRank.titleKo}
            </span>
            <p className="text-[8.5px] font-bold text-[#6a5f7d] mt-0.5">
              {todayRank.subtitleKo} · {todayStory.scoreGradeLabel.split("·")[0].trim()}
            </p>
          </div>
        </div>

        <div className="space-y-1">
          <p className="font-serif text-[13px] font-black text-[#261e3c] leading-snug break-keep">
            &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
          </p>
          <p className="text-[9.5px] text-[#4c435e] leading-relaxed break-keep line-clamp-2">
            {todayRank.moodDesc}
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          <span className="rounded-full bg-[#fdf2f7] border border-[#f5d0e3] text-[#83224e] px-2 py-0.5 text-[8.5px] font-extrabold">
            길시 {shortTime}
          </span>
          <span className="rounded-full bg-[#fdf2f7] border border-[#f5d0e3] text-[#83224e] px-2 py-0.5 text-[8.5px] font-extrabold">
            방위 {todayData.luckyDirection}
          </span>
          <span className="rounded-full bg-[#fdf2f7] border border-[#f5d0e3] text-[#83224e] px-2 py-0.5 text-[8.5px] font-extrabold">
            {shortColor}
          </span>
        </div>

        <p className="text-right font-serif text-[9px] font-black text-[#4e3a8f]">
          <BrandMoonMark /> daltosaju.com
        </p>
      </div>
    </div>
  );
}

// =========================================================================
// SAJU CARD PREVIEW (4 FRAMES: personalColor | dreamCover | passport | opalHidden)
// =========================================================================

export interface SajuCardPreviewProps {
  frame: SajuFrameId;
  ratio: CardPreviewRatio;
  showLockClock?: boolean;
  report: SajuReport;
  nature: NatureStoryProfile;
  stemVisual: StemBgTheme & { badgeLabel: string };
  todayDateShort: string;
  variantId: StemBgVariant;
}

export function SajuCardPreview({
  frame,
  ratio,
  showLockClock = false,
  report,
  nature,
  stemVisual,
  todayDateShort,
  variantId,
}: SajuCardPreviewProps) {
  const is916 = ratio === "9:16";
  const shellSize = is916
    ? "w-full max-w-[300px] aspect-[9/16]"
    : "w-full max-w-[340px] aspect-[4/5]";

  const cleanHeadline = nature.cardHeadline.replace(/\s*팔자$/u, "");
  const stemMeta = getStemEditorialMeta(report.dayMasterHanja);
  const elStyle = ELEMENT_BADGE_STYLES[stemVisual.element];
  const swatches = buildPersonalColorSwatches(report);
  const mrzCode = buildPassportMrz(report);
  const variantMeta = STEM_BG_VARIANT_META[variantId];
  const tierShort = report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR";
  const imageSrc =
    variantId === 1
      ? `/images/bg/${stemVisual.themeKey}.webp`
      : `/images/bg/${stemVisual.themeKey}-${variantId}.webp`;

  if (frame === "dreamCover") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(33,21,62,0.34)] border-2 border-white/85 bg-[#1e1538] text-white p-3.5 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${stemVisual.themeLabel} 드림 커버`}
          is916={is916}
          darkScrim
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="font-serif text-[10px] font-black tracking-[0.12em] text-white/95">
            DALTO ATELIER
          </span>
          <span className="rounded-full bg-white/92 text-[#261e3c] px-2.5 py-0.5 text-[9.5px] font-black">
            ✦ {stemVisual.stemLabelKo}({stemVisual.stemHanja})
          </span>
        </div>

        <div className="relative z-20 space-y-1.5 shrink-0">
          <p className="text-[8.5px] font-extrabold tracking-[0.1em] text-[#f9a8d4]">
            {stemMeta.editorialTitle} · {tierShort}
          </p>
          <p className="font-serif text-[24px] font-black leading-none text-white">
            {stemVisual.themeLabel}
          </p>
          <p className="font-serif text-[12.5px] font-bold text-[#fde2d2] leading-snug break-keep">
            &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
          </p>
          <p className="text-[9.5px] text-[#f6eeff]/90 leading-relaxed break-keep line-clamp-2">
            {nature.metaphorDesc}
          </p>
          <div className="flex flex-wrap gap-1 pt-0.5">
            <span className="rounded-full bg-white/16 border border-white/30 px-2 py-0.5 text-[8.5px] font-extrabold">
              {nature.dominantSummary}
            </span>
            <span className="rounded-full bg-white/16 border border-white/30 px-2 py-0.5 text-[8.5px] font-extrabold">
              {nature.missingNameKo} {nature.missingPct}% 보완
            </span>
          </div>
          <p className="text-right font-serif text-[9px] font-black text-[#f7d78c]">
            <BrandMoonMark /> daltosaju.com
          </p>
        </div>
      </div>
    );
  }

  if (frame === "passport") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(42,24,78,0.24)] border-2 border-white/90 bg-[#f6effd] p-3 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${stemVisual.themeLabel} 사주 여권`}
          is916={is916}
          bottomTint="rgba(44,28,86,0.30)"
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

        <div className="relative z-10 flex items-start justify-between gap-2">
          <span className="rounded-full bg-gradient-to-r from-[#291c4d]/90 to-[#6d42c7]/90 border border-[#f7d78c]/65 text-[#fff9ec] px-2.5 py-1 text-[8.5px] font-black">
            ✦ PASSPORT · 사주 여권
          </span>
          <div className="rotate-6 w-12 h-12 rounded-full bg-[#fffcfa]/90 border-2 border-dashed border-[#6d42c7] flex flex-col items-center justify-center text-[#4e3a8f] shadow-sm shrink-0">
            <span className="text-[6px] font-black">DALTO</span>
            <span className="font-serif text-[12px] font-black leading-none">
              {stemVisual.stemHanja}
              {stemMeta.elementHanja}
            </span>
          </div>
        </div>

        <div className="relative z-20 rounded-[20px] bg-[#fffcf9]/90 backdrop-blur-md border border-[#ebe0f6] px-3 py-2.5 space-y-2 shadow-[0_14px_30px_rgba(42,24,78,0.22)] shrink-0">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-xl bg-white/92 border border-[#ede2f4] px-2 py-1">
              <p className="text-[7.5px] font-bold text-[#6a5f7d]">타고난 물상</p>
              <p className="text-[9.5px] font-black text-[#261e3c] truncate">
                {stemVisual.stemLabelKo} · {stemVisual.themeLabel}
              </p>
            </div>
            <div className="rounded-xl bg-white/92 border border-[#ede2f4] px-2 py-1">
              <p className="text-[7.5px] font-bold text-[#6a5f7d]">채워줄 오행</p>
              <p className="text-[9.5px] font-black text-[#9f2d5e] truncate">
                {nature.missingNameKo} {nature.missingPct}% 보완
              </p>
            </div>
          </div>
          <p className="font-serif text-[12.5px] font-black text-[#261e3c] text-center leading-snug break-keep">
            &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
          </p>
          <div className="flex items-center justify-between pt-1.5 border-t border-dashed border-[#e2d1ea] text-[8px]">
            <span className="font-mono font-bold text-[#6a5f7d] truncate max-w-[62%]">
              {mrzCode}
            </span>
            <span className="font-serif font-black text-[#4e3a8f]">
              <BrandMoonMark /> daltosaju.com
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (frame === "opalHidden") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(88,52,168,0.26)] border-2 border-[#e4d4fc] bg-[#f8effa] p-3 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${stemVisual.themeLabel} 히든 오팔`}
          is916={is916}
          bottomTint="rgba(72,46,134,0.30)"
          iridescent
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

        <div className="relative z-10 flex flex-col items-center gap-1">
          <div className="w-full flex items-center justify-between gap-1.5">
            <span className="rounded-full bg-gradient-to-r from-[#1b1334] to-[#5b3cc4] border border-[#f7d78c]/80 text-[#fde68a] px-2.5 py-1 text-[8.5px] font-black">
              ✦ HIDDEN OPAL
            </span>
            <span className="rounded-full bg-white/90 border border-[#d8b4fe] text-[#4e3a8f] px-2 py-0.5 text-[8.5px] font-black">
              ★ #{variantId} {variantMeta?.label ?? "히든"}
            </span>
          </div>
          <PearlBowSvg />
        </div>

        <div className="relative z-20 pt-3 shrink-0">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 z-30">
            <span className="inline-flex items-center rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] border-2 border-white text-white shadow-md px-3 py-0.5 text-[9.5px] font-black whitespace-nowrap">
              ✦ {stemVisual.stemLabelKo}({stemVisual.stemHanja}) · {stemVisual.themeLabel}
            </span>
          </div>
          <div className="rounded-[20px] bg-[#fffcff]/89 backdrop-blur-md border border-[#e4d4fc] px-3 pt-5 pb-2.5 text-center space-y-1.5 shadow-[0_14px_30px_rgba(88,52,168,0.22)]">
            <div className="grid grid-cols-4 gap-1">
              {report.pillars.slice(0, 4).map((p) => {
                const isMe = p.label === "일주";
                return (
                  <div
                    key={p.label}
                    className={`rounded-xl border py-1 px-0.5 ${
                      isMe
                        ? "bg-gradient-to-b from-[#f3e8ff] to-[#fdf2f8] border-[#b54872]"
                        : "bg-white/92 border-[#e4d4fc]"
                    }`}
                  >
                    <p className="text-[7px] font-extrabold text-[#6a5f7d]">
                      {p.label}
                      {isMe ? " ★" : ""}
                    </p>
                    <p className="font-serif text-[12px] font-black text-[#261e3c]">
                      {p.hanja}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="font-serif text-[12.5px] font-black text-[#261e3c] leading-snug break-keep">
              &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
            </p>
            <p className="font-serif text-[9px] font-black text-[#4e3a8f]">
              <BrandMoonMark /> daltosaju.com
            </p>
          </div>
        </div>
      </div>
    );
  }

  // DEFAULT: "personalColor" (FS1 오행 퍼스널 컬러 — 100% full-bleed from y = 0)
  return (
    <div
      className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(48,26,84,0.24)] border-2 border-white/95 bg-[#f7effc] p-3 flex flex-col justify-between select-none`}
    >
      <FullBleedPreviewBackdrop
        imageSrc={imageSrc}
        alt={`${stemVisual.themeLabel} 퍼스널 컬러`}
        is916={is916}
        bottomTint="rgba(56,36,98,0.28)"
      />
      {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="rounded-full bg-[#fffcfa]/90 backdrop-blur-md border border-white text-[#261e3c] px-2.5 py-1 font-serif text-[10px] font-black">
          ✦ {stemVisual.stemLabelKo}({stemVisual.stemHanja}) · {stemVisual.themeLabel}
        </span>
        <span className={`rounded-full px-2.5 py-1 text-[9px] font-black ${elStyle.soft}`}>
          {tierShort}
        </span>
      </div>

      <div className="relative z-20 rounded-[20px] bg-[#fffcfa]/90 backdrop-blur-md border-2 border-white/95 px-3 py-2.5 space-y-2 shadow-[0_14px_30px_rgba(48,26,84,0.22)] shrink-0">
        <div className="flex items-center justify-between rounded-xl bg-white/92 border border-[#ede4f5] px-2 py-1.5">
          {swatches.map((sw) => (
            <div key={sw.label} className="flex flex-col items-center gap-0.5">
              <span
                className="w-4 h-4 rounded-full border-2 border-white shadow-xs"
                style={{ backgroundColor: sw.hex }}
              />
              <span
                className={`text-[7.5px] font-extrabold ${
                  sw.isMissing ? "text-[#9f2d5e]" : "text-[#4c435e]"
                }`}
              >
                {sw.label}
              </span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {report.pillars.slice(0, 4).map((p) => {
            const pStyle = ELEMENT_BADGE_STYLES[p.stemElement];
            const isMe = p.label === "일주";
            return (
              <div
                key={p.label}
                className="rounded-xl py-1 px-0.5 text-center border"
                style={{
                  backgroundColor: pStyle.softBgHex,
                  borderColor: isMe ? pStyle.accentHex : "#e9dff2",
                }}
              >
                <p className="text-[7px] font-extrabold text-[#4c435e]">
                  {p.label}
                  {isMe ? " ★" : ""}
                </p>
                <p
                  className="font-serif text-[12px] font-black leading-tight"
                  style={{ color: pStyle.inkHex }}
                >
                  {p.hanja}
                </p>
              </div>
            );
          })}
        </div>

        <p className="font-serif text-[12.5px] font-black text-[#261e3c] text-center leading-snug break-keep">
          &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
        </p>

        <div className="flex items-center justify-between pt-1.5 border-t border-[#ede2f6] text-[8.5px]">
          <span className="font-extrabold text-[#9f2d5e] truncate max-w-[60%]">
            개운 · {formatShortLuckyColor(nature.missingColorShort)} · {nature.missingNumbers}
          </span>
          <span className="font-serif font-black text-[#4e3a8f]">
            <BrandMoonMark /> daltosaju.com
          </span>
        </div>
      </div>
    </div>
  );
}
