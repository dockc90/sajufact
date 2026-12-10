"use client";

import Image from "next/image";
import {
  formatShortLuckyColor,
  formatShortLuckyTime,
  getStemEditorialMeta,
  type LuckyFrameId,
  type SajuFrameId,
} from "@/lib/card-frames";
import {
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
import type { ElementKey, SajuReport, TodayFortuneReport } from "@/lib/saju-types";
import { preventKoreanWidow } from "@/lib/text-balance";

export type CardPreviewRatio = "9:16" | "4:5";

const ELEMENT_PREVIEW_PALETTE: Record<
  ElementKey,
  {
    darkBg: string;
    duskRgb: string;
    chipBg: string;
    accentHex: string;
    deepInk: string;
    lightText: string;
    prismTint: string;
  }
> = {
  wood: {
    darkBg: "#12211c",
    duskRgb: "16, 30, 26",
    chipBg: "#e6faee",
    accentHex: "#15803d",
    deepInk: "#14532d",
    lightText: "#dcfce7",
    prismTint: "rgba(167, 243, 208, 0.22)",
  },
  fire: {
    darkBg: "#271422",
    duskRgb: "38, 16, 32",
    chipBg: "#ffe8ee",
    accentHex: "#be185d",
    deepInk: "#881337",
    lightText: "#ffe4e6",
    prismTint: "rgba(251, 207, 232, 0.24)",
  },
  earth: {
    darkBg: "#241b12",
    duskRgb: "36, 26, 16",
    chipBg: "#fef5df",
    accentHex: "#b45309",
    deepInk: "#78350f",
    lightText: "#fef3c7",
    prismTint: "rgba(253, 230, 138, 0.22)",
  },
  metal: {
    darkBg: "#1a182b",
    duskRgb: "26, 24, 46",
    chipBg: "#eef2ff",
    accentHex: "#4f46e5",
    deepInk: "#312e81",
    lightText: "#e0e7ff",
    prismTint: "rgba(199, 210, 254, 0.24)",
  },
  water: {
    darkBg: "#111b2e",
    duskRgb: "16, 26, 48",
    chipBg: "#e0efff",
    accentHex: "#1d4ed8",
    deepInk: "#1e3a8a",
    lightText: "#dbeafe",
    prismTint: "rgba(186, 230, 253, 0.24)",
  },
};

function SparkleIcon({
  className = "w-3 h-3",
  color = "#fff8dc",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill={color} aria-hidden="true" className={className}>
      <path d="M12 1.5L14.4 9.6L22.5 12L14.4 14.4L12 22.5L9.6 14.4L1.5 12L9.6 9.6L12 1.5Z" />
    </svg>
  );
}

function FullBleedPreviewBackdrop({
  imageSrc,
  alt,
  is916,
  duskRgb = "22, 18, 36",
  duskStrength = 0.72,
  acrylic = false,
  prismTint = "rgba(216, 180, 254, 0.20)",
}: {
  imageSrc: string;
  alt: string;
  is916: boolean;
  duskRgb?: string;
  duskStrength?: number;
  acrylic?: boolean;
  prismTint?: string;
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
        className="object-cover scale-125 blur-[20px] saturate-125 brightness-[0.82] pointer-events-none"
      />
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 w-full z-[1] ${
          is916 ? "h-[82%]" : "h-[90%]"
        }`}
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, black 0%, black 74%, rgba(0,0,0,0.82) 82%, rgba(0,0,0,0.34) 91%, transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, black 0%, black 74%, rgba(0,0,0,0.82) 82%, rgba(0,0,0,0.34) 91%, transparent 100%)",
        }}
      >
        <Image
          src={imageSrc}
          alt={alt}
          fill
          sizes="340px"
          quality={85}
          className="object-cover object-[50%_44%]"
        />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[14%] z-[2]"
        style={{
          background:
            "linear-gradient(180deg, rgba(18,12,34,0.34) 0%, transparent 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] z-[2]"
        style={{
          background: `linear-gradient(180deg, transparent 0%, rgba(${duskRgb}, ${(
            duskStrength * 0.48
          ).toFixed(2)}) 44%, rgba(${duskRgb}, ${duskStrength.toFixed(2)}) 100%)`,
        }}
      />
      {acrylic && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[3]"
            style={{
              background: `linear-gradient(125deg, transparent 10%, rgba(255,255,255,0.28) 22%, ${prismTint} 34%, transparent 46%, rgba(251,207,232,0.18) 68%, transparent 80%)`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[6px] z-[4] rounded-[22px] border border-white/65 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)]"
          />
        </>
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
// A. 다꾸 스티커 | B. 감성 포스터 (박스 0) | C. 동양화 낙관 | D. 투명 아크릴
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

  // B. 달빛 동화 포스터 (박스 0)
  if (frame === "letter") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(20,14,38,0.34)] border-2 border-white/80 bg-[#161224] text-white p-3.5 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${todayRank.titleKo} 달빛 동화 포스터`}
          is916={is916}
          duskRgb="20, 14, 38"
          duskStrength={0.92}
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="font-gowun-batang text-[9.5px] tracking-[0.12em] text-[#fff8ee]/92 drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)] truncate">
            {todayStory.todayDateShort} · DALTO
          </span>
          <span className="font-gowun-batang text-[14px] font-bold text-[#ffe6a8] drop-shadow-[0_1px_5px_rgba(12,8,28,0.9)] tabular-nums">
            {todayStory.score}점
          </span>
        </div>

        <div className="relative z-20 flex flex-col items-center text-center space-y-1.5 pb-1 shrink-0">
          <p className="text-[9.5px] font-semibold tracking-wider text-[#f7d78c] drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)]">
            ✦ {todayRank.rank}위 {todayRank.titleKo} · {todayRank.subtitleKo}
          </p>
          <p className="font-gowun-batang text-[15px] font-bold text-[#fffdf8] leading-snug drop-shadow-[0_2px_8px_rgba(10,6,24,0.9)] break-keep">
            &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
          </p>
          <p className="font-gowun-batang text-[10px] text-white/85 leading-relaxed break-keep line-clamp-2">
            {todayRank.moodDesc}
          </p>
          <p className="text-[8.5px] font-semibold text-[#ffe8b6]/90">
            {shortTime} · {shortColor} · {todayData.luckyDirection}
          </p>
          <p className="text-[8.5px] font-bold text-white/70">✦ daltosaju.com</p>
        </div>
      </div>
    );
  }

  // C. 조선 주홍 낙관 & 한지 띠지
  if (frame === "receipt") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(36,24,14,0.32)] border-2 border-[#ebd9bd] bg-[#211812] text-[#2b1f18] flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${todayRank.titleKo} 조선 주홍 낙관`}
          is916={is916}
          duskRgb="36, 26, 18"
          duskStrength={0.62}
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

        <div className="relative z-10 flex items-start justify-between gap-2 p-3.5">
          <span className="rounded-md bg-[#fbf5e6]/90 border border-[#d9c4a1] px-2.5 py-1 font-gowun-batang text-[9.5px] font-bold text-[#4a3525]">
            {todayStory.todayDateShort} · {todayRank.rank}위 {todayRank.titleKo}
          </span>
          <span className="rotate-3 rounded-[8px] bg-[#b91c1c]/92 border-2 border-[#fde4df]/85 px-2.5 py-1 text-center shadow-[0_4px_12px_rgba(120,16,16,0.42)] shrink-0">
            <span className="block font-yeon-sung text-[15px] leading-none text-[#fff6f4] tabular-nums">
              {todayStory.score}점
            </span>
            <span className="block font-gowun-batang text-[8px] font-bold text-[#fde2dd]">
              {todayStory.score >= 85 ? "대길(大吉)" : "길운(吉運)"}
            </span>
          </span>
        </div>

        <div className="relative z-20 mb-3.5 bg-[#fbf5e6]/92 backdrop-blur-sm border-y border-[#d6be96] px-4 py-2.5 flex items-center gap-2.5 shadow-[0_8px_20px_rgba(24,14,8,0.28)] shrink-0">
          <span
            aria-hidden="true"
            className="w-[3.5px] self-stretch rounded-full bg-[#b91c1c] shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-gowun-batang text-[13px] font-bold text-[#2b1f18] leading-snug break-keep">
              &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
            </p>
            <p className="font-gowun-batang text-[9.5px] text-[#5a4332] leading-relaxed break-keep line-clamp-2">
              {todayRank.moodDesc}
            </p>
            <div className="flex items-center justify-between text-[8.5px] pt-0.5 text-[#7a5a42]">
              <span className="truncate">
                {shortTime} · {shortColor}
              </span>
              <span className="font-bold text-[#9a2323] shrink-0">✦ daltosaju.com</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // D. 투명 아크릴 키링 · 홀로그램
  if (frame === "wishcore") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(28,16,64,0.36)] border-2 border-white/85 bg-[#1b1236] text-white p-3.5 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${todayRank.titleKo} 투명 아크릴 키링`}
          is916={is916}
          duskRgb="26, 16, 54"
          duskStrength={0.78}
          acrylic
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20"
        >
          <span className="w-5 h-5 rounded-full bg-[#1a1030]/65 border-2 border-white/90 shadow-[inset_0_1px_4px_rgba(0,0,0,0.55),0_1px_6px_rgba(255,255,255,0.55)] block" />
        </div>
        {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

        <div className="relative z-10 flex items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/22 backdrop-blur-md border border-white/55 px-2.5 py-0.5 text-[9px] font-bold text-white">
            <SparkleIcon className="w-2.5 h-2.5" /> {variantMeta?.label ?? "히든"}
          </span>
          <span className="rounded-full bg-white/24 backdrop-blur-md border border-white/55 px-2.5 py-0.5 font-gowun-dodum text-[11px] font-bold text-[#fff5c4] tabular-nums">
            {todayStory.score}PT
          </span>
        </div>

        <div className="relative z-20 rounded-[20px] bg-white/20 backdrop-blur-md border border-white/55 px-3.5 py-3 text-center space-y-1.5 shadow-[0_10px_28px_rgba(24,12,56,0.34)] shrink-0">
          <p className="text-[9.5px] font-bold text-[#fde68a]">
            ✦ {todayRank.rank}위 {todayRank.titleKo} · {todayRank.subtitleKo}
          </p>
          <p className="font-gowun-dodum text-[13.5px] font-bold text-white leading-snug break-keep">
            &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
          </p>
          <p className="font-gowun-dodum text-[9.5px] text-white/88 leading-relaxed break-keep line-clamp-2">
            {todayRank.moodDesc}
          </p>
          <p className="text-[8.5px] font-semibold text-white/80">
            {shortTime} · {shortColor} · ✦ daltosaju.com
          </p>
        </div>
      </div>
    );
  }

  // DEFAULT A. 다꾸 스티커 & 말풍선 포카
  return (
    <div
      className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(40,20,76,0.28)] border-2 border-white/90 bg-[#2b1f42] text-[#261e3c] p-3.5 flex flex-col justify-between select-none`}
    >
      <FullBleedPreviewBackdrop
        imageSrc={imageSrc}
        alt={`${todayRank.titleKo} 다꾸 스티커 포카`}
        is916={is916}
        duskRgb="36, 24, 62"
        duskStrength={0.62}
      />
      {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

      <div className="relative z-10 flex items-start justify-between gap-2">
        <span className="-rotate-1 rounded-full bg-[#fffdf6]/95 border-2 border-white shadow-sm px-2.5 py-0.5 font-jua text-[10px] text-[#55368a]">
          {todayStory.todayDateShort}
        </span>
        <span className="rotate-3 rounded-xl bg-gradient-to-br from-[#fff9dc] to-[#ffe196] border-2 border-white shadow-md px-2.5 py-0.5 font-jua text-[13px] text-[#6b3a12] tabular-nums">
          ★ {todayStory.score}점
        </span>
      </div>

      <div className="relative z-20 flex flex-col gap-1.5 shrink-0">
        <div className="flex items-end justify-between px-1">
          <span
            className={`-rotate-2 inline-flex items-center rounded-full ${todayRank.pillBg} border-2 border-white shadow-sm px-2.5 py-0.5 font-jua text-[10.5px]`}
          >
            {todayRank.rank}위 {todayRank.titleKo}
          </span>
          <svg viewBox="0 0 22 12" aria-hidden="true" className="w-5 h-2.5 mr-6 -mb-2 shrink-0">
            <path d="M11 0L21 12H1L11 0Z" fill="#fffef9" />
          </svg>
        </div>

        <div className="rounded-[20px] bg-[#fffef9]/96 border-2 border-white px-3.5 py-2.5 space-y-1.5 shadow-[0_12px_26px_rgba(28,16,54,0.3)]">
          <p className="font-jua text-[13px] text-[#2d1e46] leading-snug break-keep">
            &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
          </p>
          <p className="font-gaegu text-[11px] font-bold text-[#5a4770] leading-snug break-keep line-clamp-2">
            {todayRank.moodDesc}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
            <div className="flex flex-wrap gap-1">
              <span className="rounded-full bg-[#fdf2f7] border border-[#f5d0e3] text-[#83224e] px-2 py-0.5 text-[8.5px] font-bold">
                {shortTime}
              </span>
              <span className="rounded-full bg-[#f5efff] border border-[#dfd3f2] text-[#4e3a8f] px-2 py-0.5 text-[8.5px] font-bold">
                {shortColor}
              </span>
            </div>
            <span className="font-jua text-[9px] text-[#6d42c7]">✦ daltosaju.com</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// SAJU CARD PREVIEW (4 FRAMES: personalColor | dreamCover | passport | opalHidden)
// A. 다꾸 스티커 | B. 감성 포스터 (박스 0) | C. 명리 낙관 | D. 오팔 아크릴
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
  const elPal = ELEMENT_PREVIEW_PALETTE[stemVisual.element];
  const variantMeta = STEM_BG_VARIANT_META[variantId];
  const imageSrc =
    variantId === 1
      ? `/images/bg/${stemVisual.themeKey}.webp`
      : `/images/bg/${stemVisual.themeKey}-${variantId}.webp`;

  // B. 물상 동화 포스터 (박스 0)
  if (frame === "dreamCover") {
    return (
      <div
        style={{ backgroundColor: elPal.darkBg }}
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(20,14,38,0.36)] border-2 border-white/80 text-white p-3.5 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${stemVisual.themeLabel} 물상 동화 포스터`}
          is916={is916}
          duskRgb={elPal.duskRgb}
          duskStrength={0.92}
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="font-gowun-batang text-[9.5px] tracking-[0.12em] text-white/90 drop-shadow-xs">
            {stemMeta.engCode} · DALTO
          </span>
          <span
            className="font-gowun-batang text-[16px] font-bold drop-shadow-xs"
            style={{ color: elPal.lightText }}
          >
            {stemVisual.stemHanja}
          </span>
        </div>

        <div className="relative z-20 flex flex-col items-center text-center space-y-1.5 pb-1 shrink-0">
          <p className="text-[9px] font-semibold tracking-wider" style={{ color: elPal.lightText }}>
            ✦ {stemVisual.stemLabelKo}({stemVisual.stemHanja}) · {nature.dominantSummary}
          </p>
          <p className="font-gowun-batang text-[22px] font-bold leading-none text-white drop-shadow-[0_2px_8px_rgba(10,6,24,0.9)]">
            {stemVisual.themeLabel}
          </p>
          <p className="font-gowun-batang text-[13px] text-white/95 leading-snug break-keep">
            &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
          </p>
          <p className="font-gowun-batang text-[9.5px] text-white/82 leading-relaxed break-keep line-clamp-2">
            {nature.metaphorDesc}
          </p>
          <p className="text-[8.5px] font-bold text-white/70">✦ daltosaju.com</p>
        </div>
      </div>
    );
  }

  // C. 명리 주홍 낙관 & 한지 띠지
  if (frame === "passport") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(36,24,14,0.32)] border-2 border-[#ebd9bd] bg-[#211812] text-[#2b1f18] flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${stemVisual.themeLabel} 명리 주홍 낙관`}
          is916={is916}
          duskRgb="36, 26, 18"
          duskStrength={0.62}
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

        <div className="relative z-10 flex items-start justify-between gap-2 p-3.5">
          <span className="rounded-md bg-[#fbf5e6]/90 border border-[#d9c4a1] px-2.5 py-1 font-gowun-batang text-[10px] font-bold text-[#3f2c1f]">
            {stemVisual.stemLabelKo}({stemVisual.stemHanja}) · {stemVisual.themeLabel}
          </span>
          <span className="rotate-3 rounded-[8px] bg-[#b91c1c]/92 border-2 border-[#fde4df]/85 px-2.5 py-1 text-center shadow-[0_4px_12px_rgba(120,16,16,0.42)] shrink-0">
            <span className="block font-yeon-sung text-[16px] leading-none text-[#fff6f4]">
              {stemMeta.elementHanja}
            </span>
            <span className="block font-gowun-batang text-[8px] font-bold text-[#fde2dd]">
              명리
            </span>
          </span>
        </div>

        <div className="relative z-20 mb-3.5 bg-[#fbf5e6]/92 backdrop-blur-sm border-y border-[#d6be96] px-4 py-2.5 flex items-center gap-2.5 shadow-[0_8px_20px_rgba(24,14,8,0.28)] shrink-0">
          <span
            aria-hidden="true"
            className="w-[3.5px] self-stretch rounded-full bg-[#b91c1c] shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-gowun-batang text-[13px] font-bold text-[#2b1f18] leading-snug break-keep">
              &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
            </p>
            <p className="font-gowun-batang text-[9.5px] text-[#5a4332] leading-relaxed break-keep line-clamp-2">
              {nature.metaphorDesc}
            </p>
            <div className="flex items-center justify-between text-[8.5px] pt-0.5 text-[#7a5a42]">
              <span className="truncate">{nature.dominantSummary}</span>
              <span className="font-bold text-[#9a2323] shrink-0">✦ daltosaju.com</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // D. 오팔 투명 아크릴 키링 포카
  if (frame === "opalHidden") {
    return (
      <div
        style={{ backgroundColor: elPal.darkBg }}
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(28,16,64,0.36)] border-2 border-white/85 text-white p-3.5 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${stemVisual.themeLabel} 오팔 투명 아크릴 키링`}
          is916={is916}
          duskRgb={elPal.duskRgb}
          duskStrength={0.78}
          acrylic
          prismTint={elPal.prismTint}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20"
        >
          <span className="w-5 h-5 rounded-full bg-[#1a1030]/65 border-2 border-white/90 shadow-[inset_0_1px_4px_rgba(0,0,0,0.55),0_1px_6px_rgba(255,255,255,0.55)] block" />
        </div>
        {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

        <div className="relative z-10 flex items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/22 backdrop-blur-md border border-white/55 px-2.5 py-0.5 text-[9px] font-bold text-white">
            <SparkleIcon className="w-2.5 h-2.5" /> {variantMeta?.label ?? "오팔"}
          </span>
          <span className="rounded-full bg-white/24 backdrop-blur-md border border-white/55 px-2.5 py-0.5 font-gowun-dodum text-[10px] font-bold text-white">
            {stemVisual.stemLabelKo}({stemVisual.stemHanja})
          </span>
        </div>

        <div className="relative z-20 rounded-[20px] bg-white/20 backdrop-blur-md border border-white/55 px-3.5 py-3 text-center space-y-1.5 shadow-[0_10px_28px_rgba(24,12,56,0.34)] shrink-0">
          <p className="font-gowun-dodum text-[15px] font-bold" style={{ color: elPal.lightText }}>
            {stemVisual.themeLabel}
          </p>
          <p className="font-gowun-dodum text-[12.5px] font-bold text-white leading-snug break-keep">
            &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
          </p>
          <p className="font-gowun-dodum text-[9.5px] text-white/88 leading-relaxed break-keep line-clamp-2">
            {nature.metaphorDesc}
          </p>
          <p className="text-[8.5px] font-semibold text-white/80">
            {nature.dominantSummary} · ✦ daltosaju.com
          </p>
        </div>
      </div>
    );
  }

  // DEFAULT A. 다꾸 사주 스티커 & 말풍선
  return (
    <div
      style={{ backgroundColor: elPal.darkBg }}
      className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(40,20,76,0.28)] border-2 border-white/90 text-[#261e3c] p-3.5 flex flex-col justify-between select-none`}
    >
      <FullBleedPreviewBackdrop
        imageSrc={imageSrc}
        alt={`${stemVisual.themeLabel} 다꾸 사주 스티커`}
        is916={is916}
        duskRgb={elPal.duskRgb}
        duskStrength={0.62}
      />
      {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

      <div className="relative z-10 flex items-start justify-between gap-2">
        <span
          className="-rotate-1 rounded-full border-2 border-white shadow-sm px-2.5 py-0.5 font-jua text-[10px]"
          style={{ backgroundColor: elPal.chipBg, color: elPal.deepInk }}
        >
          {stemVisual.stemLabelKo}({stemVisual.stemHanja})
        </span>
        <span className="rotate-2 rounded-full bg-[#fffdf6]/95 border-2 border-white shadow-sm px-2.5 py-0.5 font-jua text-[9.5px] text-[#55368a]">
          {variantMeta?.label ?? "사주 포카"}
        </span>
      </div>

      <div className="relative z-20 flex flex-col gap-1.5 shrink-0">
        <div className="flex items-end justify-between px-1">
          <span
            className="-rotate-2 inline-flex items-center rounded-full border-2 border-white shadow-sm px-2.5 py-0.5 font-jua text-[10.5px]"
            style={{ backgroundColor: elPal.accentHex, color: "#ffffff" }}
          >
            {stemVisual.themeLabel}
          </span>
          <svg viewBox="0 0 22 12" aria-hidden="true" className="w-5 h-2.5 mr-6 -mb-2 shrink-0">
            <path d="M11 0L21 12H1L11 0Z" fill="#fffef9" />
          </svg>
        </div>

        <div className="rounded-[20px] bg-[#fffef9]/96 border-2 border-white px-3.5 py-2.5 space-y-1.5 shadow-[0_12px_26px_rgba(24,16,48,0.3)]">
          <p className="font-jua text-[13px] text-[#2d1e46] leading-snug break-keep">
            &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
          </p>
          <p className="font-gaegu text-[11px] font-bold text-[#5a4770] leading-snug break-keep line-clamp-2">
            {nature.metaphorDesc}
          </p>
          <div className="flex items-center justify-between gap-1 pt-0.5">
            <span
              className="rounded-full px-2 py-0.5 text-[8.5px] font-bold truncate"
              style={{ backgroundColor: elPal.chipBg, color: elPal.deepInk }}
            >
              {nature.dominantSummary}
            </span>
            <span className="font-jua text-[9px] shrink-0" style={{ color: elPal.accentHex }}>
              ✦ daltosaju.com
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
