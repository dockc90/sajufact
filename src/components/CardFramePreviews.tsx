"use client";

import Image from "next/image";
import { withAssetVersion } from "@/lib/asset-version";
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
    lightBorder: string;
    prismTint: string;
    dotHex: string;
  }
> = {
  wood: {
    darkBg: "#12211c",
    duskRgb: "16, 30, 26",
    chipBg: "#e6faee",
    accentHex: "#15803d",
    deepInk: "#14532d",
    lightText: "#dcfce7",
    lightBorder: "rgba(187, 247, 208, 0.52)",
    prismTint: "rgba(167, 243, 208, 0.22)",
    dotHex: "#4ade80",
  },
  fire: {
    darkBg: "#271422",
    duskRgb: "38, 16, 32",
    chipBg: "#ffe8ee",
    accentHex: "#be185d",
    deepInk: "#881337",
    lightText: "#ffe4e6",
    lightBorder: "rgba(253, 164, 175, 0.55)",
    prismTint: "rgba(251, 207, 232, 0.24)",
    dotHex: "#fb7185",
  },
  earth: {
    darkBg: "#241b12",
    duskRgb: "36, 26, 16",
    chipBg: "#fef5df",
    accentHex: "#b45309",
    deepInk: "#78350f",
    lightText: "#fef3c7",
    lightBorder: "rgba(253, 230, 138, 0.55)",
    prismTint: "rgba(253, 230, 138, 0.22)",
    dotHex: "#f59e0b",
  },
  metal: {
    darkBg: "#1a182b",
    duskRgb: "26, 24, 46",
    chipBg: "#eef2ff",
    accentHex: "#4f46e5",
    deepInk: "#312e81",
    lightText: "#e0e7ff",
    lightBorder: "rgba(199, 210, 254, 0.55)",
    prismTint: "rgba(199, 210, 254, 0.24)",
    dotHex: "#a5b4fc",
  },
  water: {
    darkBg: "#111b2e",
    duskRgb: "16, 26, 48",
    chipBg: "#e0efff",
    accentHex: "#1d4ed8",
    deepInk: "#1e3a8a",
    lightText: "#dbeafe",
    lightBorder: "rgba(147, 197, 253, 0.55)",
    prismTint: "rgba(186, 230, 253, 0.24)",
    dotHex: "#60a5fa",
  },
};

const PILLAR_STICKER_STYLES: Record<
  ElementKey,
  { bg: string; ink: string; dot: string }
> = {
  wood: { bg: "#dcfce7", ink: "#14532d", dot: "#4ade80" },
  fire: { bg: "#ffe4e6", ink: "#9f1239", dot: "#fb7185" },
  earth: { bg: "#fef3c7", ink: "#78350f", dot: "#f59e0b" },
  metal: { bg: "#eef2ff", ink: "#312e81", dot: "#a5b4fc" },
  water: { bg: "#e0eaff", ink: "#1e3a8a", dot: "#60a5fa" },
};

function parsePreviewDateParts(todayDateShort: string, todayGanZhiLabel: string) {
  const mMatch = todayDateShort.match(/(\d{1,2}월)/);
  const dMatch = todayDateShort.match(/(\d{1,2}일)/);
  const hMatch = todayGanZhiLabel.match(/\(([^)]+)\)/);
  return {
    monthText: mMatch?.[1] || "오늘",
    dayText: dMatch?.[1] || "운세",
    hanjaGanZhi: hMatch?.[1] || "吉日",
  };
}

function resolveLuckSealText(score: number): string {
  if (score >= 85) return "대길(大吉)";
  if (score >= 70) return "길운(吉運)";
  if (score >= 55) return "평온(平穩)";
  return "충전(充電)";
}

function FullBleedPreviewBackdrop({
  imageSrc,
  alt,
  is916,
  duskRgb = "26, 16, 44",
  duskStrength = 0.72,
  topScrimStrength = 0.34,
  acrylic = false,
  prismTint = "rgba(216, 180, 254, 0.20)",
}: {
  imageSrc: string;
  alt: string;
  is916: boolean;
  duskRgb?: string;
  duskStrength?: number;
  topScrimStrength?: number;
  acrylic?: boolean;
  prismTint?: string;
}) {
  const versionedSrc = withAssetVersion(imageSrc);
  return (
    <>
      <Image
        src={versionedSrc}
        alt=""
        fill
        aria-hidden="true"
        sizes="340px"
        quality={80}
        className="object-cover scale-125 blur-[20px] saturate-115 brightness-[0.84] pointer-events-none"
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
          src={versionedSrc}
          alt={alt}
          fill
          sizes="340px"
          quality={80}
          className="object-cover object-[50%_44%]"
        />
      </div>
      {topScrimStrength > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[16%] z-[2]"
          style={{
            background: `linear-gradient(180deg, rgba(${duskRgb}, ${topScrimStrength.toFixed(2)}) 0%, transparent 100%)`,
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] z-[2]"
        style={{
          background: `linear-gradient(180deg, transparent 0%, rgba(${duskRgb}, ${(
            duskStrength * 0.48
          ).toFixed(2)}) 40%, rgba(${duskRgb}, ${duskStrength.toFixed(2)}) 100%)`,
        }}
      />
      {acrylic && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[3]"
            style={{
              background: `linear-gradient(125deg, transparent 12%, rgba(255,255,255,0.22) 22%, ${prismTint} 30%, transparent 40%, rgba(186,230,253,0.16) 72%, transparent 88%)`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[5px] z-[4] rounded-[22px] border border-white/60 shadow-[inset_0_1px_1px_rgba(255,255,255,0.8)]"
          />
        </>
      )}
    </>
  );
}

function OrientalCornersOverlay({ color }: { color: string }) {
  const cornerSvg = (className: string, flipX = false, flipY = false) => (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`pointer-events-none absolute w-4.5 h-4.5 z-[6] ${className}`}
      style={{
        transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`,
      }}
    >
      <path
        d="M2 22V7Q2 2 7 2H22"
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M6.5 17V6.5H17"
        fill="none"
        stroke={color}
        strokeWidth="1.1"
        strokeOpacity="0.65"
        strokeLinecap="round"
      />
      <circle cx="6.5" cy="6.5" r="1.4" fill={color} />
    </svg>
  );

  return (
    <>
      {cornerSvg("top-2 left-2", false, false)}
      {cornerSvg("top-2 right-2", true, false)}
      {cornerSvg("bottom-2 left-2", false, true)}
      {cornerSvg("bottom-2 right-2", true, true)}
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
  const gradeShort = todayStory.scoreGradeLabel.split("·")[0].trim();
  const dateClean = todayStory.todayDateShort.replace(/\s*\([^)]*\)/, "");
  const sealLabel = resolveLuckSealText(todayStory.score);

  // B. 달빛 동화 포스터 (박스 0) — synced with drawLuckyPoster
  if (frame === "letter") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(20,14,38,0.34)] border-2 border-white/85 bg-[#1c132c] text-white p-3.5 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${todayRank.titleKo} 달빛 동화 포스터`}
          is916={is916}
          duskRgb="24, 14, 42"
          duskStrength={0.96}
          topScrimStrength={0.54}
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

        <div className="relative z-10 flex flex-col items-center text-center pt-0.5">
          <div className="flex items-center justify-center gap-2 w-full">
            <span className="h-[1px] w-6 bg-[#fff3d6]/65 shrink-0" aria-hidden="true" />
            <span className="font-gowun-dodum text-[8.5px] text-[#fff3d6] truncate drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)]">
              {dateClean} · {todayStory.todayGanZhiLabel}
            </span>
            <span className="h-[1px] w-6 bg-[#fff3d6]/65 shrink-0" aria-hidden="true" />
          </div>
          <span className="font-gowun-batang text-[7.5px] font-bold tracking-[0.12em] text-white/78 mt-0.5">
            DALTO MOONLIGHT TALE
          </span>
        </div>

        <div className="relative z-20 flex flex-col items-center text-center space-y-1.5 pb-1 shrink-0">
          <p className="font-gowun-dodum text-[9px] text-[#f7d78c] drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)]">
            오늘의 신분 · {todayRank.rank}위 · {gradeShort}
          </p>
          <div className="flex items-baseline justify-center gap-1.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
            <span className="font-gowun-batang text-[25px] font-bold leading-none text-white">
              {todayRank.titleKo}
            </span>
            <span className="font-gowun-batang text-[14px] font-bold leading-none text-[#fde68a] tabular-nums">
              {todayStory.score}점
            </span>
          </div>
          <div
            className="w-12 h-[1px]"
            style={{
              background:
                "linear-gradient(90deg, rgba(247,215,140,0) 0%, rgba(247,215,140,0.85) 50%, rgba(247,215,140,0) 100%)",
            }}
            aria-hidden="true"
          />
          <p className="font-gowun-batang text-[12px] font-bold text-[#fff6db] leading-snug drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] break-keep">
            &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
          </p>
          <p className="font-gowun-dodum text-[9px] text-white/88 leading-relaxed break-keep line-clamp-2">
            {todayRank.moodDesc}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
            {[
              `길시 ${shortTime}`,
              `방위 ${todayData.luckyDirection}`,
              shortColor,
            ].map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-white/11 border border-[#f7d78c]/42 px-2 py-0.5 font-gowun-dodum text-[8px] text-[#fff5dc]"
              >
                {chip}
              </span>
            ))}
          </div>
          <p className="font-gowun-batang text-[8px] font-bold text-[#fff3d6]/68">
            daltosaju.com
          </p>
        </div>
      </div>
    );
  }

  // C. 동양화 낙관 & 한지 띠지 — synced with drawLuckySealObi
  if (frame === "receipt") {
    const { monthText, dayText, hanjaGanZhi } = parsePreviewDateParts(
      todayStory.todayDateShort,
      todayStory.todayGanZhiLabel
    );
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(36,24,14,0.32)] border-2 border-[#ebd9bd] bg-[#261b30] text-[#261e3c] flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${todayRank.titleKo} 동양화 낙관`}
          is916={is916}
          duskRgb="36, 26, 44"
          duskStrength={0.56}
          topScrimStrength={0.22}
        />
        <OrientalCornersOverlay color="rgba(255,234,185,0.88)" />
        {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

        <div className="relative z-10 flex items-start justify-between gap-2 px-4 pt-4">
          <div className="flex flex-col items-center justify-center rounded-[6px] bg-[#fffaf0]/92 border border-[#d4a359] px-1.5 py-1.5 shadow-[0_4px_12px_rgba(32,18,12,0.24)] leading-tight">
            <span className="font-yeon-sung text-[10px] text-[#9f2d5e]">달토</span>
            <span className="w-3 h-[1px] bg-[#d4a359] my-0.5" aria-hidden="true" />
            <span className="font-gowun-batang text-[8.5px] font-bold text-[#2b2038]">
              {monthText}
            </span>
            <span className="font-gowun-batang text-[8.5px] font-bold text-[#2b2038]">
              {dayText}
            </span>
            <span className="font-gowun-batang text-[8px] font-bold text-[#78583c] mt-0.5">
              {hanjaGanZhi}
            </span>
          </div>

          <div className="rotate-[4deg] rounded-[8px] bg-[#ba2e3e]/92 border-[1.5px] border-[#ffd9de] p-[2.5px] shadow-[0_4px_14px_rgba(120,20,32,0.38)] shrink-0">
            <div className="rounded-[5px] border border-[#ffe8ec]/75 px-2.5 py-1 text-center leading-none">
              <span className="block font-yeon-sung text-[8.5px] text-[#ffe8ec] whitespace-nowrap">
                길운·{todayRank.rank}위
              </span>
              <span className="block font-yeon-sung text-[19px] text-white tabular-nums mt-0.5">
                {todayStory.score}
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-20 mb-4 shrink-0">
          <div
            aria-hidden="true"
            className="h-[1.5px] w-full"
            style={{
              background:
                "linear-gradient(90deg, rgba(212,163,89,0.25) 0%, #e5be75 50%, rgba(212,163,89,0.25) 100%)",
            }}
          />
          <div className="bg-[#fffaf1]/88 backdrop-blur-xs px-4 py-2.5 space-y-1.5 shadow-[0_8px_20px_rgba(24,14,8,0.24)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="font-yeon-sung text-[19px] leading-none text-[#261e3c] truncate">
                  {todayRank.titleKo}
                </span>
                <span className="font-gowun-batang text-[9px] font-bold text-[#925b0c] truncate">
                  {todayRank.subtitleKo} · {gradeShort}
                </span>
              </div>
              <span className="rounded-[4px] border border-[#b5384a] px-1.5 py-0.5 font-gowun-batang text-[8.5px] font-bold text-[#b5384a] whitespace-nowrap shrink-0">
                {sealLabel}
              </span>
            </div>

            <p className="font-gowun-batang text-[11.5px] font-bold text-[#261e3c] leading-snug break-keep">
              &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
            </p>
            <p className="font-gowun-dodum text-[9px] text-[#4c435e] leading-relaxed break-keep line-clamp-2">
              {todayRank.moodDesc}
            </p>
            <div className="flex items-center justify-between text-[8.5px] pt-1 border-t border-[#b48c56]/38 text-[#78583c]">
              <span className="font-gowun-dodum truncate">
                길시 {shortTime} · 방위 {todayData.luckyDirection} · {shortColor}
              </span>
              <span className="font-yeon-sung text-[10px] text-[#4e3a8f] shrink-0">
                달토사주
              </span>
            </div>
          </div>
          <div
            aria-hidden="true"
            className="h-[1.5px] w-full"
            style={{
              background:
                "linear-gradient(90deg, rgba(212,163,89,0.25) 0%, #e5be75 50%, rgba(212,163,89,0.25) 100%)",
            }}
          />
        </div>
      </div>
    );
  }

  // D. 투명 아크릴 키링 포카 — synced with drawLuckyAcrylic
  if (frame === "wishcore") {
    return (
      <div
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(28,16,64,0.36)] border-2 border-white/85 bg-[#1f1538] text-white p-3.5 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${todayRank.titleKo} 투명 아크릴 키링`}
          is916={is916}
          duskRgb="35, 20, 66"
          duskStrength={0.82}
          topScrimStrength={0.24}
          acrylic
          prismTint="rgba(216, 180, 254, 0.20)"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-20"
        >
          <span className="w-4 h-4 rounded-full bg-white/25 border-[1.5px] border-white/88 shadow-[inset_0_1px_3px_rgba(0,0,0,0.35),0_1px_5px_rgba(255,255,255,0.45)] block" />
        </div>
        {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

        {/* Top pills positioned below keyring eyelet */}
        <div className="relative z-10 flex items-center justify-between gap-1.5 pt-5">
          <span className="rounded-full bg-[#1c1234]/46 backdrop-blur-xs border border-white/58 px-2.5 py-0.5 font-jua text-[8.5px] text-white truncate">
            {dateClean} · #{variantId} {variantMeta?.label ?? "히든"}
          </span>
          <span className="rounded-full bg-white/26 backdrop-blur-xs border border-white/75 px-2.5 py-0.5 font-jua text-[8.5px] text-white shrink-0">
            NO.{String(todayRank.rank).padStart(2, "0")} {todayRank.titleKo}
          </span>
        </div>

        {/* Bottom: Score Orb + Glass Bubble + 3 Frosted Widgets */}
        <div className="relative z-20 flex flex-col gap-1.5 shrink-0">
          <div className="flex items-stretch gap-1.5">
            <div className="w-[54px] shrink-0 rounded-[14px] bg-gradient-to-br from-[#a855f7]/72 to-[#ec4899]/72 border border-white/82 flex flex-col items-center justify-center py-2 px-1 text-center shadow-sm">
              <span className="font-jua text-[20px] leading-none text-white tabular-nums">
                {todayStory.score}
              </span>
              <span className="font-gowun-dodum text-[7.5px] text-[#fff0f8] mt-0.5 whitespace-nowrap">
                점 · {gradeShort}
              </span>
            </div>

            <div className="flex-1 min-w-0 rounded-[14px] bg-white/22 backdrop-blur-sm border border-white/64 px-2.5 py-2 flex flex-col justify-center gap-0.5">
              <p className="font-jua text-[11px] text-white leading-snug drop-shadow-[0_1px_4px_rgba(24,10,48,0.45)] break-keep">
                &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
              </p>
              <p className="font-gowun-dodum text-[8.5px] text-white/92 leading-snug break-keep line-clamp-2">
                {todayRank.moodDesc}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {[
              { k: "행운 길시", v: shortTime },
              { k: "행운 방위", v: todayData.luckyDirection },
              { k: "행운 컬러", v: shortColor },
            ].map((w) => (
              <div
                key={w.k}
                className="rounded-[10px] bg-[#180f30]/46 border border-white/46 py-1.5 px-1 text-center leading-tight"
              >
                <span className="block font-gowun-dodum text-[7px] text-[#f9a8d4]">
                  {w.k}
                </span>
                <span className="block font-jua text-[8.5px] text-white truncate mt-0.5">
                  {w.v}
                </span>
              </div>
            ))}
          </div>

          <p className="text-center font-jua text-[8px] text-white/88">
            daltosaju.com · CLEAR ACRYLIC EDITION
          </p>
        </div>
      </div>
    );
  }

  // DEFAULT A. 다꾸 스티커 & 말풍선 포카 — synced with drawLuckySticker
  return (
    <div
      className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(40,20,76,0.28)] border-2 border-white/90 bg-[#2a1e44] text-[#261e3c] p-3.5 flex flex-col justify-between select-none`}
    >
      <FullBleedPreviewBackdrop
        imageSrc={imageSrc}
        alt={`${todayRank.titleKo} 다꾸 스티커 포카`}
        is916={is916}
        duskRgb="42, 26, 64"
        duskStrength={0.58}
        topScrimStrength={0.16}
      />
      {is916 && showLockClock && <LockClockOverlay dateText={todayStory.todayDateShort} />}

      <div className="relative z-10 flex items-start justify-between gap-2">
        <span className="-rotate-3 rounded-[10px] bg-[#fffbf0]/95 border-2 border-white shadow-sm px-2.5 py-1 font-jua text-[9.5px] text-[#3b2458]">
          {dateClean} · 오늘의 달토
        </span>
        <div className="rotate-[7deg] w-[52px] h-[52px] rounded-full bg-gradient-to-br from-[#ff7eb3] to-[#c0488e] border-[2.5px] border-white shadow-md flex flex-col items-center justify-center leading-none shrink-0">
          <span className="font-jua text-[7px] text-[#fff0f7]">LUCKY!</span>
          <span className="font-jua text-[20px] text-white tabular-nums my-[0.5px]">
            {todayStory.score}
          </span>
          <span className="font-jua text-[7px] text-[#ffe4f0]">
            {gradeShort} ★
          </span>
        </div>
      </div>

      <div className="relative z-20 flex flex-col gap-1.5 shrink-0">
        <div className="relative pt-3">
          <span
            className={`-rotate-2 absolute top-0 left-1.5 z-30 inline-flex items-center rounded-full ${todayRank.pillBg} border-2 border-white shadow-sm px-2.5 py-0.5 font-jua text-[10px] text-white max-w-[78%] truncate`}
          >
            {todayRank.rank}위 {todayRank.titleKo} · {todayRank.subtitleKo}
          </span>
          <svg
            viewBox="0 0 22 12"
            aria-hidden="true"
            className="absolute top-[5px] right-7 z-20 w-4.5 h-2.5"
          >
            <path
              d="M2 12L11 2L20 12"
              fill="#fffdf7"
              stroke="#4e3a8f"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>
          <div className="rounded-[18px] bg-[#fffdf7]/96 border-2 border-[#4e3a8f] shadow-[3px_4px_0_rgba(78,58,143,0.28)] px-3 pt-3.5 pb-2.5 space-y-1 text-center">
            <p className="font-jua text-[12.5px] text-[#261e3c] leading-snug break-keep">
              &ldquo;{preventKoreanWidow(todayRank.moodHeadline)}&rdquo;
            </p>
            <p className="font-gaegu text-[11px] font-bold text-[#5b4875] leading-snug break-keep line-clamp-2">
              {todayRank.moodDesc}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
          <span className="-rotate-2 rounded-full bg-[#fff0f6] border-[1.5px] border-white text-[#9f2d5e] px-2 py-0.5 font-jua text-[8.5px] shadow-xs">
            길시 {shortTime}
          </span>
          <span className="rotate-[1.5deg] rounded-full bg-[#f3ecff] border-[1.5px] border-white text-[#4e3a8f] px-2 py-0.5 font-jua text-[8.5px] shadow-xs">
            방위 {todayData.luckyDirection}
          </span>
          <span className="-rotate-[1.5deg] rounded-full bg-[#fff8e6] border-[1.5px] border-white text-[#925b0c] px-2 py-0.5 font-jua text-[8.5px] shadow-xs">
            {shortColor}
          </span>
        </div>

        <p className="text-center font-jua text-[8.5px] text-white/92">
          daltosaju.com
        </p>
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
  const tierShort =
    report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR · 상위 3%";
  const tierTop = tierShort.split("·")[0]?.trim() || "SSR";
  const tierBot = tierShort.split("·")[1]?.trim() || "상위 3%";
  const pillars = report.pillars.slice(0, 4);
  const imageSrc =
    variantId === 1
      ? `/images/bg/${stemVisual.themeKey}.webp`
      : `/images/bg/${stemVisual.themeKey}-${variantId}.webp`;

  // B. 물상 감성 포스터 (박스 0) — synced with drawSajuPoster
  if (frame === "dreamCover") {
    return (
      <div
        style={{ backgroundColor: elPal.darkBg }}
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(20,14,38,0.36)] border-2 border-white/85 text-white p-3.5 flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${stemVisual.themeLabel} 물상 동화 포스터`}
          is916={is916}
          duskRgb={elPal.duskRgb}
          duskStrength={0.96}
          topScrimStrength={0.54}
        />
        {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

        <div className="relative z-10 flex flex-col items-center text-center pt-0.5">
          <div className="flex items-center justify-center gap-2 w-full">
            <span
              className="h-[1px] w-5 shrink-0"
              style={{ backgroundColor: elPal.lightBorder }}
              aria-hidden="true"
            />
            <span
              className="font-gowun-dodum text-[8px] truncate drop-shadow-xs"
              style={{ color: elPal.lightText }}
            >
              NO.{stemMeta.stemNo} · {stemVisual.stemLabelKo}({stemVisual.stemHanja}
              {stemMeta.elementHanja}) · {tierShort}
            </span>
            <span
              className="h-[1px] w-5 shrink-0"
              style={{ backgroundColor: elPal.lightBorder }}
              aria-hidden="true"
            />
          </div>
          <span className="font-gowun-batang text-[7.5px] font-bold text-white/75 mt-0.5 truncate max-w-full">
            {stemMeta.editorialTitle} · 사주 물상 도감
          </span>
        </div>

        <div className="relative z-20 flex flex-col items-center text-center space-y-1.5 pb-1 shrink-0">
          <p className="font-gowun-batang text-[24px] font-bold leading-none text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
            {stemVisual.themeLabel}
          </p>

          <div className="grid grid-cols-4 gap-2 w-full max-w-[210px] pt-0.5">
            {pillars.map((p) => {
              const isMe = p.label === "일주";
              return (
                <div key={p.label} className="text-center leading-tight">
                  <span
                    className="block font-gowun-dodum text-[7.5px]"
                    style={{
                      color: isMe ? "#fde68a" : "rgba(255,255,255,0.68)",
                    }}
                  >
                    {p.label}
                    {isMe ? " ★" : ""}
                  </span>
                  <span
                    className="block font-gowun-batang text-[13px] font-bold"
                    style={{ color: isMe ? elPal.lightText : "#ffffff" }}
                  >
                    {p.hanja}
                  </span>
                </div>
              );
            })}
          </div>

          <div
            className="w-12 h-[1px]"
            style={{
              background: `linear-gradient(90deg, rgba(255,255,255,0) 0%, ${elPal.lightText} 50%, rgba(255,255,255,0) 100%)`,
            }}
            aria-hidden="true"
          />

          <p
            className="font-gowun-batang text-[12px] font-bold leading-snug break-keep"
            style={{ color: elPal.lightText }}
          >
            &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
          </p>
          <p className="font-gowun-dodum text-[9px] text-white/88 leading-relaxed break-keep line-clamp-2">
            {nature.metaphorDesc}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
            {[
              nature.dominantSummary,
              `${nature.missingNameKo} ${nature.missingPct}% 보완`,
              `개운 ${formatShortLuckyColor(nature.missingColorShort)}`,
            ].map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-white/11 border px-2 py-0.5 font-gowun-dodum text-[7.5px]"
                style={{
                  borderColor: elPal.lightBorder,
                  color: elPal.lightText,
                }}
              >
                {chip}
              </span>
            ))}
          </div>
          <p className="font-gowun-batang text-[8px] font-bold text-white/68">
            daltosaju.com
          </p>
        </div>
      </div>
    );
  }

  // C. 명리 낙관 & 한지 띠지 — synced with drawSajuSealObi
  if (frame === "passport") {
    return (
      <div
        style={{ backgroundColor: elPal.darkBg }}
        className={`${shellSize} relative rounded-[28px] overflow-hidden shadow-[0_20px_48px_rgba(36,24,14,0.32)] border-2 border-[#ebd9bd] text-[#1d2432] flex flex-col justify-between select-none`}
      >
        <FullBleedPreviewBackdrop
          imageSrc={imageSrc}
          alt={`${stemVisual.themeLabel} 명리 낙관`}
          is916={is916}
          duskRgb={elPal.duskRgb}
          duskStrength={0.56}
          topScrimStrength={0.22}
        />
        <OrientalCornersOverlay color={elPal.lightText} />
        {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

        <div className="relative z-10 flex items-start justify-between gap-2 px-4 pt-4">
          <div
            className="flex flex-col items-center justify-center rounded-[6px] bg-[#fcfefa]/92 border px-2 py-1.5 shadow-[0_4px_12px_rgba(16,24,20,0.24)] leading-tight"
            style={{ borderColor: elPal.accentHex }}
          >
            <span
              className="font-yeon-sung text-[10px]"
              style={{ color: elPal.accentHex }}
            >
              물상
            </span>
            <span
              className="w-3 h-[1px] my-0.5"
              style={{ backgroundColor: elPal.accentHex }}
              aria-hidden="true"
            />
            <span
              className="font-gowun-batang text-[12px] font-bold"
              style={{ color: elPal.deepInk }}
            >
              {stemVisual.stemHanja}
            </span>
            <span
              className="font-gowun-batang text-[12px] font-bold"
              style={{ color: elPal.deepInk }}
            >
              {stemMeta.elementHanja}
            </span>
          </div>

          <div className="-rotate-[4deg] rounded-[8px] bg-[#ba2e3e]/92 border-[1.5px] border-[#ffd9de] p-[2.5px] shadow-[0_4px_14px_rgba(120,20,32,0.38)] shrink-0">
            <div className="rounded-[5px] border border-[#ffe8ec]/75 px-2.5 py-1 text-center leading-none">
              <span className="block font-yeon-sung text-[8px] text-[#ffe8ec] whitespace-nowrap">
                {tierBot}
              </span>
              <span className="block font-yeon-sung text-[14px] text-white mt-0.5 whitespace-nowrap">
                {stemVisual.themeLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-20 mb-4 shrink-0">
          <div
            aria-hidden="true"
            className="h-[1.5px] w-full"
            style={{
              background: `linear-gradient(90deg, rgba(255,255,255,0.2) 0%, ${elPal.dotHex} 50%, rgba(255,255,255,0.2) 100%)`,
            }}
          />
          <div className="bg-[#fcfdf8]/88 backdrop-blur-xs px-4 py-2.5 space-y-1.5 shadow-[0_8px_20px_rgba(24,14,8,0.24)]">
            <div className="flex items-center justify-between gap-2">
              <span
                className="font-yeon-sung text-[17px] leading-none truncate"
                style={{ color: elPal.deepInk }}
              >
                {stemVisual.stemLabelKo} · {stemVisual.themeLabel}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {pillars.map((p) => {
                  const st = PILLAR_STICKER_STYLES[p.stemElement];
                  const isMe = p.label === "일주";
                  return (
                    <span
                      key={p.label}
                      className="rounded-[4px] px-1.5 py-0.5 font-gowun-batang text-[8.5px] font-bold leading-none"
                      style={{
                        backgroundColor: isMe ? elPal.accentHex : st.bg,
                        color: isMe ? "#ffffff" : st.ink,
                      }}
                    >
                      {p.hanja}
                    </span>
                  );
                })}
              </div>
            </div>

            <p className="font-gowun-batang text-[11.5px] font-bold text-[#1d2432] leading-snug break-keep">
              &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
            </p>
            <p className="font-gowun-dodum text-[9px] text-[#3f4a56] leading-relaxed break-keep line-clamp-2">
              {nature.metaphorDesc}
            </p>
            <div className="flex items-center justify-between text-[8.5px] pt-1 border-t border-black/10">
              <span
                className="font-gowun-dodum truncate"
                style={{ color: elPal.accentHex }}
              >
                오행 {nature.dominantSummary} · 보완 {nature.missingNameKo}
              </span>
              <span className="font-yeon-sung text-[10px] text-[#4e3a8f] shrink-0">
                달토사주
              </span>
            </div>
          </div>
          <div
            aria-hidden="true"
            className="h-[1.5px] w-full"
            style={{
              background: `linear-gradient(90deg, rgba(255,255,255,0.2) 0%, ${elPal.dotHex} 50%, rgba(255,255,255,0.2) 100%)`,
            }}
          />
        </div>
      </div>
    );
  }

  // D. 오팔 투명 아크릴 키링 포카 — synced with drawSajuAcrylic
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
          duskStrength={0.82}
          topScrimStrength={0.24}
          acrylic
          prismTint={elPal.prismTint}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-20"
        >
          <span className="w-4 h-4 rounded-full bg-white/25 border-[1.5px] border-white/88 shadow-[inset_0_1px_3px_rgba(0,0,0,0.35),0_1px_5px_rgba(255,255,255,0.45)] block" />
        </div>
        {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

        {/* Top pills positioned below keyring eyelet */}
        <div className="relative z-10 flex items-center justify-between gap-1.5 pt-5">
          <span
            className="rounded-full backdrop-blur-xs border px-2.5 py-0.5 font-jua text-[8.5px] text-white truncate"
            style={{
              backgroundColor: `rgba(${elPal.duskRgb}, 0.50)`,
              borderColor: elPal.lightBorder,
            }}
          >
            {stemVisual.stemLabelKo}({stemVisual.stemHanja}) · {stemVisual.themeLabel}
          </span>
          <span className="rounded-full bg-white/26 backdrop-blur-xs border border-white/74 px-2.5 py-0.5 font-jua text-[8.5px] text-white shrink-0">
            ★ #{variantId} {variantMeta?.label ?? "히든"}
          </span>
        </div>

        {/* Bottom: Sheer Headline Bubble + 4 Color-Dot Pillar Capsules */}
        <div className="relative z-20 flex flex-col gap-1.5 shrink-0">
          <div className="rounded-[16px] bg-white/21 backdrop-blur-sm border border-white/64 px-3 py-2 text-center space-y-1 shadow-[0_8px_20px_rgba(24,12,56,0.28)]">
            <p className="font-jua text-[12px] text-white leading-snug drop-shadow-[0_1px_4px_rgba(10,20,30,0.5)] break-keep">
              &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
            </p>
            <p className="font-gowun-dodum text-[8.5px] text-white/92 leading-snug break-keep line-clamp-2">
              {nature.metaphorDesc}
            </p>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {pillars.map((p) => {
              const st = PILLAR_STICKER_STYLES[p.stemElement];
              const isMe = p.label === "일주";
              return (
                <div
                  key={p.label}
                  className="rounded-[10px] border py-1.5 px-1 text-center leading-tight"
                  style={{
                    backgroundColor: isMe
                      ? "rgba(255,255,255,0.30)"
                      : `rgba(${elPal.duskRgb}, 0.48)`,
                    borderColor: isMe
                      ? elPal.lightText
                      : "rgba(255,255,255,0.44)",
                  }}
                >
                  <span className="flex items-center justify-center gap-0.5 font-gowun-dodum text-[7px] text-white/90 whitespace-nowrap">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: st.dot }}
                      aria-hidden="true"
                    />
                    {p.label}
                    {isMe ? "★" : ""}
                  </span>
                  <span className="block font-gowun-batang text-[12px] font-bold text-white mt-0.5">
                    {p.hanja}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="text-center font-jua text-[8px] text-white/88 truncate">
            보완 {nature.missingNameKo} · 개운 {formatShortLuckyColor(nature.missingColorShort)} · daltosaju.com
          </p>
        </div>
      </div>
    );
  }

  // DEFAULT A. 다꾸 사주 스티커 & 말풍선 — synced with drawSajuSticker
  const pillarRotations = [
    "-rotate-3",
    "rotate-2",
    "-rotate-[1.5deg]",
    "rotate-3",
  ];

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
        duskStrength={0.64}
        topScrimStrength={0.16}
      />
      {is916 && showLockClock && <LockClockOverlay dateText={todayDateShort} />}

      <div className="relative z-10 flex items-start justify-between gap-2">
        <span
          className="-rotate-3 rounded-full border-2 border-white shadow-sm px-2.5 py-0.5 font-jua text-[9.5px] truncate"
          style={{ backgroundColor: elPal.chipBg, color: elPal.deepInk }}
        >
          {stemVisual.stemLabelKo}({stemVisual.stemHanja}) · {stemVisual.themeLabel}
        </span>

        <div className="rotate-[5deg] rounded-[10px] bg-gradient-to-br from-[#fde68a] to-[#f59e0b] border-2 border-white shadow-md px-2.5 py-1 text-center leading-none shrink-0">
          <span className="block font-jua text-[7.5px] text-[#78350f]">
            {tierTop}
          </span>
          <span className="block font-jua text-[11.5px] text-white mt-0.5 whitespace-nowrap">
            {tierBot}
          </span>
        </div>
      </div>

      <div className="relative z-20 flex flex-col gap-1.5 shrink-0">
        <div className="relative pt-2">
          <svg
            viewBox="0 0 22 12"
            aria-hidden="true"
            className="absolute top-0 left-[56%] z-20 w-4.5 h-2.5"
          >
            <path
              d="M2 12L11 2L20 12"
              fill="#fffef8"
              stroke={elPal.accentHex}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>
          <div
            className="rounded-[18px] bg-[#fffef8]/96 border-2 px-3 py-2.5 space-y-1 text-center"
            style={{
              borderColor: elPal.accentHex,
              boxShadow: `3px 4px 0 rgba(${elPal.duskRgb}, 0.36)`,
            }}
          >
            <p
              className="font-jua text-[12.5px] leading-snug break-keep"
              style={{ color: elPal.deepInk }}
            >
              &ldquo;{preventKoreanWidow(cleanHeadline)}&rdquo;
            </p>
            <p className="font-gaegu text-[11px] font-bold text-[#3d4652] leading-snug break-keep line-clamp-2">
              {nature.metaphorDesc}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 pt-0.5">
          {pillars.map((p, idx) => {
            const st = PILLAR_STICKER_STYLES[p.stemElement];
            const isMe = p.label === "일주";
            return (
              <div
                key={p.label}
                className={`${pillarRotations[idx] ?? ""} rounded-[10px] border-2 py-1 px-0.5 text-center leading-tight shadow-sm`}
                style={{
                  backgroundColor: st.bg,
                  borderColor: isMe ? "#fde047" : "#ffffff",
                  color: st.ink,
                }}
              >
                <span className="block font-jua text-[7.5px] whitespace-nowrap">
                  {p.label}
                  {isMe ? " ★" : ""}
                </span>
                <span className="block font-gowun-batang text-[12.5px] font-bold">
                  {p.hanja}
                </span>
              </div>
            );
          })}
        </div>

        <p className="text-center font-jua text-[8px] text-white/92 truncate">
          개운 컬러 {formatShortLuckyColor(nature.missingColorShort)} · 행운숫자 {nature.missingNumbers} · daltosaju.com
        </p>
      </div>
    </div>
  );
}
