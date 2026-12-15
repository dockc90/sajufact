"use client";

import Image from "next/image";
import { withAssetVersion } from "@/lib/asset-version";
import {
  getStemEditorialMeta,
  type LuckyFrameId,
  type SajuFrameId,
} from "@/lib/card-frames";
import type {
  StemBgTheme,
  StemBgVariant,
  StemHanjaKey,
} from "@/lib/elementVisuals";
import type { LuckyRankInfo, LuckyRankVariant } from "@/lib/luckyRanks";
import type { ElementKey } from "@/lib/saju-types";
import { preventKoreanWidow } from "@/lib/text-balance";

const ELEMENT_HERO_PALETTE: Record<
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

interface SamplePillar {
  label: string;
  hanja: string;
  stemElement: ElementKey;
  isMe?: boolean;
}

const SAMPLE_PILLARS_BY_STEM: Record<StemHanjaKey, readonly SamplePillar[]> = {
  甲: [
    { label: "년주", hanja: "乙巳", stemElement: "wood" },
    { label: "월주", hanja: "丙寅", stemElement: "fire" },
    { label: "일주", hanja: "甲子", stemElement: "wood", isMe: true },
    { label: "시주", hanja: "壬申", stemElement: "water" },
  ],
  乙: [
    { label: "년주", hanja: "丁亥", stemElement: "fire" },
    { label: "월주", hanja: "戊寅", stemElement: "earth" },
    { label: "일주", hanja: "乙卯", stemElement: "wood", isMe: true },
    { label: "시주", hanja: "癸未", stemElement: "water" },
  ],
  丙: [
    { label: "년주", hanja: "甲寅", stemElement: "wood" },
    { label: "월주", hanja: "戊辰", stemElement: "earth" },
    { label: "일주", hanja: "丙午", stemElement: "fire", isMe: true },
    { label: "시주", hanja: "庚寅", stemElement: "metal" },
  ],
  丁: [
    { label: "년주", hanja: "乙卯", stemElement: "wood" },
    { label: "월주", hanja: "己未", stemElement: "earth" },
    { label: "일주", hanja: "丁巳", stemElement: "fire", isMe: true },
    { label: "시주", hanja: "辛亥", stemElement: "metal" },
  ],
  戊: [
    { label: "년주", hanja: "丙午", stemElement: "fire" },
    { label: "월주", hanja: "庚申", stemElement: "metal" },
    { label: "일주", hanja: "戊辰", stemElement: "earth", isMe: true },
    { label: "시주", hanja: "甲寅", stemElement: "wood" },
  ],
  己: [
    { label: "년주", hanja: "丁巳", stemElement: "fire" },
    { label: "월주", hanja: "辛酉", stemElement: "metal" },
    { label: "일주", hanja: "己未", stemElement: "earth", isMe: true },
    { label: "시주", hanja: "乙卯", stemElement: "wood" },
  ],
  庚: [
    { label: "년주", hanja: "戊辰", stemElement: "earth" },
    { label: "월주", hanja: "壬子", stemElement: "water" },
    { label: "일주", hanja: "庚申", stemElement: "metal", isMe: true },
    { label: "시주", hanja: "丙午", stemElement: "fire" },
  ],
  辛: [
    { label: "년주", hanja: "己未", stemElement: "earth" },
    { label: "월주", hanja: "癸亥", stemElement: "water" },
    { label: "일주", hanja: "辛酉", stemElement: "metal", isMe: true },
    { label: "시주", hanja: "丁巳", stemElement: "fire" },
  ],
  壬: [
    { label: "년주", hanja: "庚申", stemElement: "metal" },
    { label: "월주", hanja: "甲寅", stemElement: "wood" },
    { label: "일주", hanja: "壬子", stemElement: "water", isMe: true },
    { label: "시주", hanja: "戊辰", stemElement: "earth" },
  ],
  癸: [
    { label: "년주", hanja: "辛酉", stemElement: "metal" },
    { label: "월주", hanja: "乙卯", stemElement: "wood" },
    { label: "일주", hanja: "癸亥", stemElement: "water", isMe: true },
    { label: "시주", hanja: "己未", stemElement: "earth" },
  ],
};

function resolveHeroGradeShort(score: number): string {
  if (score >= 88) return "대길";
  if (score >= 78) return "상승";
  if (score >= 66) return "순항";
  return "충전";
}

function resolveHeroSealLabel(score: number): string {
  if (score >= 85) return "대길(大吉)";
  if (score >= 70) return "길운(吉運)";
  if (score >= 55) return "평온(平穩)";
  return "충전(充電)";
}

/**
 * Full-bleed edge-to-edge storybook hero artwork layer (82% razor-sharp from y = 0).
 * Matches the server/canvas cosine feather dissolve with zero opaque bottom boxes.
 */
function FullBleedHeroArtLayer({
  imageSrc,
  alt,
  duskRgb = "26, 16, 44",
  duskStrength = 0.72,
  topScrimStrength = 0.34,
  acrylic = false,
  prismTint = "rgba(216, 180, 254, 0.20)",
}: {
  imageSrc: string;
  alt: string;
  duskRgb?: string;
  duskStrength?: number;
  topScrimStrength?: number;
  acrylic?: boolean;
  prismTint?: string;
}) {
  const versionedSrc = withAssetVersion(imageSrc);
  return (
    <>
      {/* Color-matched ambient continuation behind the bottom dissolve */}
      <Image
        src={versionedSrc}
        alt=""
        fill
        loading="eager"
        aria-hidden="true"
        sizes="(max-width: 640px) 46vw, 260px"
        quality={80}
        className="object-cover scale-125 blur-[18px] saturate-115 brightness-[0.84] pointer-events-none"
      />

      {/* Razor-sharp full-bleed hero artwork covering 82% of card height from y = 0 */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[82%] w-full z-[1]"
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
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 640px) 46vw, 260px"
          quality={80}
          className="block object-cover object-[50%_44%]"
        />
      </div>

      {/* Gentle top edge legibility whisper */}
      {topScrimStrength > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[16%] z-[2]"
          style={{
            background: `linear-gradient(180deg, rgba(${duskRgb}, ${topScrimStrength.toFixed(2)}) 0%, transparent 100%)`,
          }}
        />
      )}

      {/* Smooth painterly bottom scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] z-[2]"
        style={{
          background: `linear-gradient(180deg, transparent 0%, rgba(${duskRgb}, ${(
            duskStrength * 0.48
          ).toFixed(2)}) 40%, rgba(${duskRgb}, ${duskStrength.toFixed(2)}) 100%)`,
        }}
      />

      {/* Transparent acrylic bevel + holographic rainbow sheen for Concept D */}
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
            className="pointer-events-none absolute inset-[3.5px] sm:inset-[5px] z-[4] rounded-[16px] sm:rounded-[21px] border border-white/60 shadow-[inset_0_1px_1px_rgba(255,255,255,0.8)]"
          />
        </>
      )}
    </>
  );
}

function KeyringHoleBadge() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1.5 sm:top-2 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center"
    >
      <span className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-white/25 border-[1.5px] border-white/88 shadow-[inset_0_1px_2px_rgba(0,0,0,0.35),0_1px_4px_rgba(255,255,255,0.45)] block" />
    </div>
  );
}

/**
 * 4-corner traditional double-L bracket ornaments matching drawOrientalCorners in card-canvas-frames.ts
 */
function OrientalCornersOverlay({ color }: { color: string }) {
  const cornerSvg = (className: string, flipX = false, flipY = false) => (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`pointer-events-none absolute w-3.5 h-3.5 sm:w-4.5 sm:h-4.5 z-[6] ${className}`}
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
      {cornerSvg("top-1.5 left-1.5 sm:top-2 sm:left-2", false, false)}
      {cornerSvg("top-1.5 right-1.5 sm:top-2 sm:right-2", true, false)}
      {cornerSvg("bottom-1.5 left-1.5 sm:bottom-2 sm:left-2", false, true)}
      {cornerSvg("bottom-1.5 right-1.5 sm:bottom-2 sm:right-2", true, true)}
    </>
  );
}

export interface HeroLuckyPreviewCardProps {
  previewReady: boolean;
  frame: LuckyFrameId;
  score: number;
  rank: LuckyRankInfo;
  imageSrc: string;
  variant: LuckyRankVariant;
  variantMeta: { label: string; tier: "free" | "special" | "hidden" };
  onClick: () => void;
}

export function HeroLuckyPreviewCard({
  previewReady,
  frame,
  score,
  rank,
  imageSrc,
  variant,
  variantMeta,
  onClick,
}: HeroLuckyPreviewCardProps) {
  const cardBase =
    "group relative w-full aspect-[9/16] text-left rounded-[20px] sm:rounded-[26px] overflow-hidden shadow-[0_14px_34px_rgba(12,8,30,0.42)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex flex-col justify-between p-2 sm:p-2.5";

  const gradeShort = resolveHeroGradeShort(score);
  const sealLabel = resolveHeroSealLabel(score);

  if (!previewReady) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${cardBase} border-2 border-white/90 bg-gradient-to-br from-[#ede9fe] via-[#f8f1fb] to-[#fff6ec] text-[#261e3c]`}
      >
        <div className="h-4 opacity-0" aria-hidden="true" />
        <div className="rounded-[14px] bg-[#fffcfa]/90 border border-white px-2.5 py-2 space-y-1 shrink-0">
          <div className="h-4 opacity-0" aria-hidden="true" />
          <p className="font-jua text-[10px] sm:text-xs leading-snug min-h-[2.6em] opacity-0">
            &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
          </p>
          <p className="text-[8.5px] sm:text-[10.5px] font-extrabold text-[#9f2d5e]">
            오늘의 행운카드 · 9:16
          </p>
        </div>
      </button>
    );
  }

  // B. 달빛 동화 포스터 (박스 0) — internal ID: "letter"
  // Synced with drawLuckyPoster in card-canvas-frames.ts
  if (frame === "letter") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-lucky-frame="letter"
        className={`${cardBase} border-2 border-white/85 bg-[#1c132c] text-white hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`오늘의 행운카드 달빛 동화 포스터 ${rank.titleKo} ${variantMeta.label} 예시`}
          duskRgb="24, 14, 42"
          duskStrength={0.96}
          topScrimStrength={0.54}
        />

        {/* Delicate Centered Poster Header (ZERO boxes) */}
        <div className="relative z-10 flex flex-col items-center text-center pt-0.5 shrink-0">
          <div className="flex items-center justify-center gap-1.5 w-full">
            <span className="h-[1px] w-4 sm:w-6 bg-[#fff3d6]/65 shrink-0" aria-hidden="true" />
            <span className="font-gowun-dodum text-[6.5px] sm:text-[8.5px] text-[#fff3d6] tracking-wide truncate drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)]">
              오늘의 일진 · 달토
            </span>
            <span className="h-[1px] w-4 sm:w-6 bg-[#fff3d6]/65 shrink-0" aria-hidden="true" />
          </div>
          <span className="font-gowun-batang text-[6px] sm:text-[7.5px] font-bold tracking-[0.12em] text-white/78 mt-0.5 drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)]">
            DALTO MOONLIGHT TALE
          </span>
        </div>

        {/* Pure Floating Typography (Big Title + Score, Gold Divider, Quote, Whisper Pill) */}
        <div className="relative z-20 flex flex-col items-center text-center gap-1 pb-0.5 px-0.5 shrink-0">
          <p className="font-gowun-dodum text-[7px] sm:text-[9px] text-[#f7d78c] drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)] truncate max-w-full">
            오늘의 신분 · {rank.rank}위 · {gradeShort}
          </p>
          <div className="flex items-baseline justify-center gap-1 drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)]">
            <span className="font-gowun-batang text-[17px] sm:text-[22px] font-bold leading-none text-white">
              {rank.titleKo}
            </span>
            <span className="font-gowun-batang text-[10.5px] sm:text-[13.5px] font-bold leading-none text-[#fde68a] tabular-nums">
              {score}점
            </span>
          </div>
          <div
            className="w-10 sm:w-12 h-[1px] my-0.5"
            style={{
              background:
                "linear-gradient(90deg, rgba(247,215,140,0) 0%, rgba(247,215,140,0.85) 50%, rgba(247,215,140,0) 100%)",
            }}
            aria-hidden="true"
          />
          <p className="font-gowun-batang text-[9.5px] sm:text-[11.5px] font-bold leading-snug text-[#fff6db] drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)] break-keep text-balance line-clamp-2">
            &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
          </p>
          <span className="mt-0.5 inline-flex items-center rounded-full bg-white/11 border border-[#f7d78c]/42 px-2 py-0.5 font-gowun-dodum text-[6.5px] sm:text-[8px] text-[#fff5dc] truncate max-w-full">
            오늘의 행운카드 · 감성 포스터
          </span>
        </div>
      </button>
    );
  }

  // C. 동양화 낙관 & 한지 띠지 — internal ID: "receipt"
  // Synced with drawLuckySealObi in card-canvas-frames.ts
  if (frame === "receipt") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-lucky-frame="receipt"
        className={`${cardBase} p-0 border-2 border-[#ebd9bd] bg-[#261b30] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`오늘의 행운카드 동양화 낙관 ${rank.titleKo} ${variantMeta.label} 예시`}
          duskRgb="36, 26, 44"
          duskStrength={0.56}
          topScrimStrength={0.22}
        />
        <OrientalCornersOverlay color="rgba(255,234,185,0.88)" />

        {/* Top row: Vertical cream hanji bookmark + Square tilted vermilion seal */}
        <div className="relative z-10 flex items-start justify-between gap-1 px-2.5 pt-2.5 sm:px-3.5 sm:pt-3.5 shrink-0">
          <div className="flex flex-col items-center justify-center rounded-[5px] bg-[#fffaf0]/92 border border-[#d4a359] px-1 py-1 sm:px-1.5 sm:py-1.5 shadow-[0_4px_12px_rgba(32,18,12,0.24)] leading-tight">
            <span className="font-yeon-sung text-[7.5px] sm:text-[9.5px] text-[#9f2d5e]">
              달토
            </span>
            <span className="w-2.5 h-[1px] bg-[#d4a359] my-0.5" aria-hidden="true" />
            <span className="font-gowun-batang text-[6.5px] sm:text-[8px] font-bold text-[#2b2038]">
              오늘
            </span>
            <span className="font-gowun-batang text-[6.5px] sm:text-[8px] font-bold text-[#78583c]">
              吉日
            </span>
          </div>

          <div className="rotate-[4deg] relative rounded-[7px] bg-[#ba2e3e]/92 border-[1.5px] border-[#ffd9de] p-[2px] shadow-[0_4px_12px_rgba(120,20,32,0.38)] shrink-0">
            <div className="rounded-[4.5px] border border-[#ffe8ec]/75 px-1.5 py-0.5 sm:px-2 sm:py-1 text-center leading-none">
              <span className="block font-yeon-sung text-[6.5px] sm:text-[8px] text-[#ffe8ec] whitespace-nowrap">
                길운·{rank.rank}위
              </span>
              <span className="block font-yeon-sung text-[13px] sm:text-[17px] text-white tabular-nums mt-0.5">
                {score}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom slim full-width hanji book-obi (띠지) with top & bottom gold lines */}
        <div className="relative z-20 mb-2.5 sm:mb-3.5 shrink-0">
          <div
            aria-hidden="true"
            className="h-[1.5px] w-full"
            style={{
              background:
                "linear-gradient(90deg, rgba(212,163,89,0.25) 0%, #e5be75 50%, rgba(212,163,89,0.25) 100%)",
            }}
          />
          <div className="bg-[#fffaf1]/88 backdrop-blur-xs px-2.5 sm:px-3.5 py-1.5 sm:py-2 space-y-1 shadow-[0_6px_18px_rgba(24,14,8,0.24)]">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-baseline gap-1 min-w-0">
                <span className="font-yeon-sung text-[14px] sm:text-[18px] leading-none text-[#261e3c] truncate">
                  {rank.titleKo}
                </span>
                <span className="font-gowun-batang text-[6.5px] sm:text-[8px] font-bold text-[#925b0c] truncate hidden min-[400px]:inline">
                  {rank.subtitleKo}
                </span>
              </div>
              <span className="rounded-[3.5px] border border-[#b5384a] px-1 py-[1px] font-gowun-batang text-[6.5px] sm:text-[8px] font-bold text-[#b5384a] whitespace-nowrap shrink-0">
                {sealLabel}
              </span>
            </div>

            <p className="font-gowun-batang text-[9px] sm:text-[11px] font-bold leading-snug text-[#261e3c] break-keep text-balance line-clamp-2">
              &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
            </p>

            <div className="pt-0.5 border-t border-[#b48c56]/38 flex items-center justify-between gap-1">
              <span className="font-gowun-dodum text-[6.5px] sm:text-[8px] text-[#78583c] truncate">
                오늘의 행운카드 · 동양화 낙관
              </span>
              <span className="font-yeon-sung text-[8px] sm:text-[9.5px] text-[#4e3a8f] shrink-0">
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
      </button>
    );
  }

  // D. 투명 아크릴 키링 포카 (히든 전용) — internal ID: "wishcore"
  // Synced with drawLuckyAcrylic in card-canvas-frames.ts
  if (frame === "wishcore") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-lucky-frame="wishcore"
        className={`${cardBase} border-2 border-white/85 bg-[#1f1538] text-white hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/70`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`오늘의 행운카드 투명 아크릴 키링 ${rank.titleKo} ${variantMeta.label} 예시`}
          duskRgb="35, 20, 66"
          duskStrength={0.82}
          topScrimStrength={0.24}
          acrylic
          prismTint="rgba(216, 180, 254, 0.20)"
        />
        <KeyringHoleBadge />

        {/* Top pills positioned BELOW keyring eyelet */}
        <div className="relative z-10 flex items-center justify-between gap-1 pt-3.5 sm:pt-4.5 shrink-0">
          <span className="rounded-full bg-[#1c1234]/46 backdrop-blur-xs border border-white/58 px-1.5 sm:px-2 py-0.5 font-jua text-[6.5px] sm:text-[8.5px] text-white truncate max-w-[52%]">
            #{variant} {variantMeta.label}
          </span>
          <span className="rounded-full bg-white/26 backdrop-blur-xs border border-white/75 px-1.5 sm:px-2 py-0.5 font-jua text-[6.5px] sm:text-[8.5px] text-white truncate max-w-[46%]">
            NO.{String(rank.rank).padStart(2, "0")} {rank.titleKo}
          </span>
        </div>

        {/* Bottom: Separated Sheer Glass Widgets (Score Orb + Glass Bubble + 3 Frosted Mini Widgets) */}
        <div className="relative z-20 flex flex-col gap-1 sm:gap-1.5 shrink-0">
          <div className="flex items-stretch gap-1 sm:gap-1.5">
            <div className="w-[40px] sm:w-[52px] shrink-0 rounded-[11px] sm:rounded-[14px] bg-gradient-to-br from-[#a855f7]/72 to-[#ec4899]/72 border border-white/82 flex flex-col items-center justify-center py-1 px-0.5 text-center shadow-[0_6px_14px_rgba(24,12,56,0.3)]">
              <span className="font-jua text-[14px] sm:text-[18px] leading-none text-white tabular-nums">
                {score}
              </span>
              <span className="font-gowun-dodum text-[6px] sm:text-[7.5px] text-[#fff0f8] mt-0.5 whitespace-nowrap">
                점 · {gradeShort}
              </span>
            </div>

            <div className="flex-1 min-w-0 rounded-[11px] sm:rounded-[14px] bg-white/22 backdrop-blur-sm border border-white/64 px-2 py-1.5 flex items-center shadow-[0_6px_16px_rgba(24,12,56,0.28)]">
              <p className="font-jua text-[8.5px] sm:text-[10.5px] leading-snug text-white drop-shadow-[0_1px_4px_rgba(24,10,48,0.5)] break-keep text-balance line-clamp-2">
                &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {[
              { k: "신분", v: rank.titleKo },
              { k: "운세", v: gradeShort },
              { k: "에디션", v: "아크릴" },
            ].map((w) => (
              <div
                key={w.k}
                className="rounded-[7px] sm:rounded-[9px] bg-[#180f30]/46 border border-white/46 py-1 px-0.5 text-center leading-tight"
              >
                <span className="block font-gowun-dodum text-[5.5px] sm:text-[7px] text-[#f9a8d4]">
                  {w.k}
                </span>
                <span className="block font-jua text-[7px] sm:text-[8.5px] text-white truncate">
                  {w.v}
                </span>
              </div>
            ))}
          </div>

          <p className="text-center font-jua text-[6.5px] sm:text-[8px] text-white/88 truncate">
            오늘의 행운카드 · 투명 아크릴
          </p>
        </div>
      </button>
    );
  }

  // DEFAULT A. 다꾸 스티커 & 말풍선 포카 — internal ID: "aurora"
  // Synced with drawLuckySticker in card-canvas-frames.ts
  return (
    <button
      type="button"
      onClick={onClick}
      data-hero-lucky-frame="aurora"
      className={`${cardBase} border-2 border-white/90 bg-[#2a1e44] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
    >
      <FullBleedHeroArtLayer
        imageSrc={imageSrc}
        alt={`오늘의 행운카드 다꾸 스티커 ${rank.titleKo} ${variantMeta.label} 예시`}
        duskRgb="42, 26, 64"
        duskStrength={0.58}
        topScrimStrength={0.16}
      />

      {/* Top: Tilted cream date sticker + Pink circular LUCKY score sticker */}
      <div className="relative z-10 flex items-start justify-between gap-1 shrink-0">
        <span className="-rotate-3 rounded-[9px] bg-[#fffbf0]/95 border-[1.5px] border-white shadow-[0_3px_10px_rgba(38,24,62,0.22)] px-2 py-0.5 font-jua text-[7.5px] sm:text-[9.5px] text-[#3b2458] whitespace-nowrap">
          오늘의 달토
        </span>
        <div className="rotate-[7deg] relative w-[38px] h-[38px] sm:w-[48px] sm:h-[48px] rounded-full bg-gradient-to-br from-[#ff7eb3] to-[#c0488e] border-[2px] border-white shadow-[0_4px_12px_rgba(82,24,68,0.36)] flex flex-col items-center justify-center leading-none shrink-0">
          <span className="font-jua text-[5px] sm:text-[6.5px] text-[#fff0f7] tracking-tight">
            LUCKY!
          </span>
          <span className="font-jua text-[13px] sm:text-[17px] text-white tabular-nums my-[0.5px]">
            {score}
          </span>
          <span className="font-jua text-[5px] sm:text-[6.5px] text-[#ffe4f0]">
            {gradeShort} ★
          </span>
        </div>
      </div>

      {/* Bottom: Floating die-cut rank pill + Comic speech bubble (#4e3a8f border) + Tilted mini chips */}
      <div className="relative z-20 flex flex-col gap-1 shrink-0">
        <div className="relative pt-2.5 sm:pt-3">
          {/* Floating tilted rank pill overlapping top-left */}
          <span
            className={`-rotate-2 absolute top-0 left-1 z-30 inline-flex items-center rounded-full ${rank.pillBg} border-[1.5px] border-white shadow-[0_3px_10px_rgba(42,20,76,0.28)] px-2 py-0.5 font-jua text-[7.5px] sm:text-[9.5px] text-white whitespace-nowrap max-w-[75%] truncate`}
          >
            {rank.rank}위 {rank.titleKo}
          </span>

          {/* Comic speech tail on right-center */}
          <svg
            viewBox="0 0 22 12"
            aria-hidden="true"
            className="absolute top-[5px] sm:top-[6px] right-4 sm:right-6 z-20 w-3.5 h-2 sm:w-4 sm:h-2.5"
          >
            <path
              d="M2 12L11 2L20 12"
              fill="#fffdf7"
              stroke="#4e3a8f"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </svg>

          {/* Comic speech bubble body */}
          <div className="rounded-[13px] sm:rounded-[16px] bg-[#fffdf7]/96 border-[1.8px] border-[#4e3a8f] shadow-[2.5px_3px_0_rgba(78,58,143,0.28)] px-2 sm:px-2.5 pt-2.5 sm:pt-3 pb-1.5 sm:pb-2 text-center">
            <p className="font-jua text-[9.5px] sm:text-[11.5px] leading-snug text-[#261e3c] break-keep text-balance line-clamp-2">
              &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
            </p>
          </div>
        </div>

        {/* Tilted pastel mini chips matching drawLuckySticker */}
        <div className="flex items-center justify-center gap-1 pt-0.5">
          <span className="-rotate-2 rounded-full bg-[#fff0f6] border-[1.5px] border-white px-1.5 py-[1px] font-jua text-[6.5px] sm:text-[8px] text-[#9f2d5e] shadow-xs whitespace-nowrap">
            오늘의 행운
          </span>
          <span className="rotate-[1.5deg] rounded-full bg-[#f3ecff] border-[1.5px] border-white px-1.5 py-[1px] font-jua text-[6.5px] sm:text-[8px] text-[#4e3a8f] shadow-xs whitespace-nowrap">
            다꾸 스티커
          </span>
        </div>
      </div>
    </button>
  );
}

export interface HeroSajuPreviewCardProps {
  previewReady: boolean;
  frame: SajuFrameId;
  stemTheme: StemBgTheme;
  imageSrc: string;
  variant: StemBgVariant;
  variantMeta: { label: string; tier: "free" | "special" | "hidden" };
  onClick: () => void;
}

export function HeroSajuPreviewCard({
  previewReady,
  frame,
  stemTheme,
  imageSrc,
  variant,
  variantMeta,
  onClick,
}: HeroSajuPreviewCardProps) {
  const cardBase =
    "group relative w-full aspect-[9/16] text-left rounded-[20px] sm:rounded-[26px] overflow-hidden shadow-[0_14px_34px_rgba(12,8,30,0.42)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex flex-col justify-between p-2 sm:p-2.5";
  const stemMeta = getStemEditorialMeta(stemTheme.stemHanja);
  const elPal = ELEMENT_HERO_PALETTE[stemTheme.element];
  const samplePillars = SAMPLE_PILLARS_BY_STEM[stemTheme.stemHanja];
  const headline = `${stemTheme.stemLabelKo}의 기운이 담긴 사주 카드`;

  if (!previewReady) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${cardBase} border-2 border-white/90 bg-gradient-to-br from-[#ede9fe] via-[#f8f1fb] to-[#fff6ec] text-[#261e3c]`}
      >
        <div className="h-4 opacity-0" aria-hidden="true" />
        <div className="rounded-[14px] bg-white/90 border border-[#ede4f5] px-2.5 py-2 space-y-1 shrink-0">
          <div className="h-4 opacity-0" aria-hidden="true" />
          <p className="font-jua text-[10px] sm:text-xs leading-snug min-h-[2.6em] opacity-0">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p className="text-[8.5px] sm:text-[10.5px] font-extrabold text-[#4e3a8f]">
            내 사주 카드 · 9:16
          </p>
        </div>
      </button>
    );
  }

  // B. 물상 감성 포스터 (박스 0) — internal ID: "dreamCover"
  // Synced with drawSajuPoster in card-canvas-frames.ts
  if (frame === "dreamCover") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-saju-frame="dreamCover"
        style={{ backgroundColor: elPal.darkBg }}
        className={`${cardBase} border-2 border-white/85 text-white hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`내 사주 카드 물상 동화 포스터 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
          duskRgb={elPal.duskRgb}
          duskStrength={0.96}
          topScrimStrength={0.54}
        />

        {/* Delicate Centered Poster Header (ZERO boxes) */}
        <div className="relative z-10 flex flex-col items-center text-center pt-0.5 shrink-0">
          <div className="flex items-center justify-center gap-1.5 w-full">
            <span
              className="h-[1px] w-3.5 sm:w-5 shrink-0"
              style={{ backgroundColor: elPal.lightBorder }}
              aria-hidden="true"
            />
            <span
              className="font-gowun-dodum text-[6.5px] sm:text-[8.5px] tracking-wide truncate drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)]"
              style={{ color: elPal.lightText }}
            >
              NO.{stemMeta.stemNo} · {stemTheme.stemLabelKo}({stemTheme.stemHanja}
              {stemMeta.elementHanja})
            </span>
            <span
              className="h-[1px] w-3.5 sm:w-5 shrink-0"
              style={{ backgroundColor: elPal.lightBorder }}
              aria-hidden="true"
            />
          </div>
          <span className="font-gowun-batang text-[6px] sm:text-[7.5px] font-bold tracking-[0.08em] text-white/76 mt-0.5 truncate max-w-full drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)]">
            {stemMeta.engCode} · 사주 물상 도감
          </span>
        </div>

        {/* Pure Floating Poster Typography (Big Title + Inline 4-Pillar Calligraphy + Divider + Quote) */}
        <div className="relative z-20 flex flex-col items-center text-center gap-1 pb-0.5 px-0.5 shrink-0">
          <p className="font-gowun-batang text-[17px] sm:text-[22px] font-bold text-white leading-none drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)] truncate max-w-full">
            {stemTheme.themeLabel}
          </p>

          {/* Inline 4-Pillar Calligraphy */}
          <div className="grid grid-cols-4 gap-1 w-full max-w-[148px] sm:max-w-[190px] pt-0.5">
            {samplePillars.map((p) => (
              <div key={p.label} className="text-center leading-tight">
                <span
                  className="block font-gowun-dodum text-[5.5px] sm:text-[7px] whitespace-nowrap"
                  style={{
                    color: p.isMe ? "#fde68a" : "rgba(255,255,255,0.68)",
                  }}
                >
                  {p.label}
                  {p.isMe ? "★" : ""}
                </span>
                <span
                  className="block font-gowun-batang text-[9.5px] sm:text-[12px] font-bold"
                  style={{ color: p.isMe ? elPal.lightText : "#ffffff" }}
                >
                  {p.hanja}
                </span>
              </div>
            ))}
          </div>

          <div
            className="w-10 sm:w-12 h-[1px]"
            style={{
              background: `linear-gradient(90deg, rgba(255,255,255,0) 0%, ${elPal.lightText} 50%, rgba(255,255,255,0) 100%)`,
            }}
            aria-hidden="true"
          />

          <p
            className="font-gowun-batang text-[9px] sm:text-[11px] font-bold leading-snug drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] break-keep text-balance line-clamp-2"
            style={{ color: elPal.lightText }}
          >
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>

          <span
            className="inline-flex items-center rounded-full bg-white/11 border px-2 py-0.5 font-gowun-dodum text-[6.5px] sm:text-[8px] truncate max-w-full"
            style={{
              borderColor: elPal.lightBorder,
              color: elPal.lightText,
            }}
          >
            내 사주 카드 · 감성 포스터
          </span>
        </div>
      </button>
    );
  }

  // C. 명리 낙관 & 한지 띠지 — internal ID: "passport"
  // Synced with drawSajuSealObi in card-canvas-frames.ts
  if (frame === "passport") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-saju-frame="passport"
        style={{ backgroundColor: elPal.darkBg }}
        className={`${cardBase} p-0 border-2 border-[#ebd9bd] text-[#1d2432] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`내 사주 카드 명리 낙관 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
          duskRgb={elPal.duskRgb}
          duskStrength={0.56}
          topScrimStrength={0.22}
        />
        <OrientalCornersOverlay color={elPal.lightText} />

        {/* Top row: Vertical hanja bookmark + Tilted vermilion artist stamp */}
        <div className="relative z-10 flex items-start justify-between gap-1 px-2.5 pt-2.5 sm:px-3.5 sm:pt-3.5 shrink-0">
          <div
            className="flex flex-col items-center justify-center rounded-[5px] bg-[#fcfefa]/92 border px-1.5 py-1 sm:px-1.5 sm:py-1.5 shadow-[0_4px_12px_rgba(16,24,20,0.24)] leading-tight"
            style={{ borderColor: elPal.accentHex }}
          >
            <span
              className="font-yeon-sung text-[7.5px] sm:text-[9.5px]"
              style={{ color: elPal.accentHex }}
            >
              물상
            </span>
            <span
              className="w-2.5 h-[1px] my-0.5"
              style={{ backgroundColor: elPal.accentHex }}
              aria-hidden="true"
            />
            <span
              className="font-gowun-batang text-[9px] sm:text-[11px] font-bold"
              style={{ color: elPal.deepInk }}
            >
              {stemTheme.stemHanja}
            </span>
            <span
              className="font-gowun-batang text-[9px] sm:text-[11px] font-bold"
              style={{ color: elPal.deepInk }}
            >
              {stemMeta.elementHanja}
            </span>
          </div>

          <div className="-rotate-[4deg] relative rounded-[7px] bg-[#ba2e3e]/92 border-[1.5px] border-[#ffd9de] p-[2px] shadow-[0_4px_12px_rgba(120,20,32,0.38)] shrink-0">
            <div className="rounded-[4.5px] border border-[#ffe8ec]/75 px-1.5 py-0.5 sm:px-2 sm:py-1 text-center leading-none">
              <span className="block font-yeon-sung text-[6px] sm:text-[7.5px] text-[#ffe8ec] whitespace-nowrap">
                상위 3%
              </span>
              <span className="block font-yeon-sung text-[10.5px] sm:text-[13.5px] text-white mt-0.5 whitespace-nowrap">
                {stemTheme.themeLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom slim full-width hanji book-obi (띠지) with 4 inline mini hanja seals */}
        <div className="relative z-20 mb-2.5 sm:mb-3.5 shrink-0">
          <div
            aria-hidden="true"
            className="h-[1.5px] w-full"
            style={{
              background: `linear-gradient(90deg, rgba(255,255,255,0.2) 0%, ${elPal.dotHex} 50%, rgba(255,255,255,0.2) 100%)`,
            }}
          />
          <div className="bg-[#fcfdf8]/88 backdrop-blur-xs px-2.5 sm:px-3.5 py-1.5 sm:py-2 space-y-1 shadow-[0_6px_18px_rgba(24,14,8,0.24)]">
            <div className="flex items-center justify-between gap-1">
              <span
                className="font-yeon-sung text-[12px] sm:text-[15.5px] leading-none truncate"
                style={{ color: elPal.deepInk }}
              >
                {stemTheme.stemLabelKo} · {stemTheme.themeLabel}
              </span>
              <div className="flex items-center gap-[2px] shrink-0">
                {samplePillars.map((p) => {
                  const st = PILLAR_STICKER_STYLES[p.stemElement];
                  return (
                    <span
                      key={p.label}
                      className="rounded-[3px] px-[2.5px] sm:px-1 py-[1px] font-gowun-batang text-[6px] sm:text-[7.5px] font-bold leading-none"
                      style={{
                        backgroundColor: p.isMe ? elPal.accentHex : st.bg,
                        color: p.isMe ? "#ffffff" : st.ink,
                      }}
                    >
                      {p.hanja}
                    </span>
                  );
                })}
              </div>
            </div>

            <p className="font-gowun-batang text-[8.5px] sm:text-[10.5px] font-bold leading-snug text-[#1d2432] break-keep text-balance line-clamp-2">
              &ldquo;{preventKoreanWidow(headline)}&rdquo;
            </p>

            <div className="pt-0.5 border-t border-black/10 flex items-center justify-between gap-1">
              <span
                className="font-gowun-dodum text-[6.5px] sm:text-[8px] truncate"
                style={{ color: elPal.accentHex }}
              >
                내 사주 카드 · 명리 낙관
              </span>
              <span className="font-yeon-sung text-[8px] sm:text-[9.5px] text-[#4e3a8f] shrink-0">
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
      </button>
    );
  }

  // D. 오팔 투명 아크릴 키링 포카 (히든 전용) — internal ID: "opalHidden"
  // Synced with drawSajuAcrylic in card-canvas-frames.ts
  if (frame === "opalHidden") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-saju-frame="opalHidden"
        style={{ backgroundColor: elPal.darkBg }}
        className={`${cardBase} border-2 border-white/85 text-white hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/70`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`내 사주 카드 오팔 투명 아크릴 키링 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
          duskRgb={elPal.duskRgb}
          duskStrength={0.82}
          topScrimStrength={0.24}
          acrylic
          prismTint={elPal.prismTint}
        />
        <KeyringHoleBadge />

        {/* Top pills positioned BELOW keyring eyelet, matching drawSajuAcrylic */}
        <div className="relative z-10 flex items-center justify-between gap-1 pt-3.5 sm:pt-4.5 shrink-0">
          <span
            className="rounded-full backdrop-blur-xs border px-1.5 sm:px-2 py-0.5 font-jua text-[6.5px] sm:text-[8.5px] text-white truncate max-w-[54%]"
            style={{
              backgroundColor: `rgba(${elPal.duskRgb}, 0.50)`,
              borderColor: elPal.lightBorder,
            }}
          >
            {stemTheme.stemLabelKo}({stemTheme.stemHanja}) · {stemTheme.themeLabel}
          </span>
          <span className="rounded-full bg-white/26 backdrop-blur-xs border border-white/74 px-1.5 sm:px-2 py-0.5 font-jua text-[6.5px] sm:text-[8.5px] text-white truncate max-w-[44%]">
            ★ #{variant} {variantMeta.label}
          </span>
        </div>

        {/* Bottom: Sheer Headline Bubble + 4 Color-Dot Pillar Capsules */}
        <div className="relative z-20 flex flex-col gap-1 sm:gap-1.5 shrink-0">
          <div className="rounded-[12px] sm:rounded-[14px] bg-white/21 backdrop-blur-sm border border-white/64 shadow-[0_6px_16px_rgba(24,12,56,0.28)] px-2 sm:px-2.5 py-1.5 text-center">
            <p className="font-jua text-[9px] sm:text-[11px] leading-snug text-white drop-shadow-[0_1px_4px_rgba(10,20,30,0.5)] break-keep text-balance line-clamp-2">
              &ldquo;{preventKoreanWidow(headline)}&rdquo;
            </p>
          </div>

          <div className="grid grid-cols-4 gap-0.5 sm:gap-1">
            {samplePillars.map((p) => {
              const st = PILLAR_STICKER_STYLES[p.stemElement];
              return (
                <div
                  key={p.label}
                  className="rounded-[7px] sm:rounded-[9px] border py-1 px-0.5 text-center leading-tight"
                  style={{
                    backgroundColor: p.isMe
                      ? "rgba(255,255,255,0.30)"
                      : `rgba(${elPal.duskRgb}, 0.48)`,
                    borderColor: p.isMe
                      ? elPal.lightText
                      : "rgba(255,255,255,0.44)",
                  }}
                >
                  <span className="flex items-center justify-center gap-[2px] font-gowun-dodum text-[5.5px] sm:text-[7px] text-white/90 whitespace-nowrap">
                    <span
                      className="w-1 h-1 rounded-full shrink-0"
                      style={{ backgroundColor: st.dot }}
                      aria-hidden="true"
                    />
                    {p.label}
                    {p.isMe ? "★" : ""}
                  </span>
                  <span className="block font-gowun-batang text-[9px] sm:text-[11.5px] font-bold text-white mt-0.5">
                    {p.hanja}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="text-center font-jua text-[6.5px] sm:text-[8px] text-white/88 truncate">
            내 사주 카드 · 오팔 아크릴
          </p>
        </div>
      </button>
    );
  }

  // DEFAULT A. 다꾸 사주 스티커 & 말풍선 — internal ID: "personalColor"
  // Synced with drawSajuSticker in card-canvas-frames.ts
  const pillarRotations = [
    "-rotate-3",
    "rotate-2",
    "-rotate-[1.5deg]",
    "rotate-3",
  ];

  return (
    <button
      type="button"
      onClick={onClick}
      data-hero-saju-frame="personalColor"
      style={{ backgroundColor: elPal.darkBg }}
      className={`${cardBase} border-2 border-white/90 text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
    >
      <FullBleedHeroArtLayer
        imageSrc={imageSrc}
        alt={`내 사주 카드 다꾸 사주 스티커 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
        duskRgb={elPal.duskRgb}
        duskStrength={0.64}
        topScrimStrength={0.16}
      />

      {/* Top: Tilted Die-Cut Stem Sticker + Gold Rarity Badge */}
      <div className="relative z-10 flex items-start justify-between gap-1 shrink-0">
        <span
          className="-rotate-3 rounded-full border-[1.5px] border-white shadow-[0_3px_10px_rgba(16,32,26,0.26)] px-1.5 sm:px-2 py-0.5 font-jua text-[7px] sm:text-[9px] truncate max-w-[66%]"
          style={{ backgroundColor: elPal.chipBg, color: elPal.deepInk }}
        >
          {stemTheme.stemLabelKo}({stemTheme.stemHanja}) · {stemTheme.themeLabel}
        </span>

        <div className="rotate-[5deg] rounded-[8px] bg-gradient-to-br from-[#fde68a] to-[#f59e0b] border-[1.5px] border-white shadow-[0_4px_12px_rgba(42,26,10,0.28)] px-1.5 sm:px-2 py-0.5 text-center leading-none shrink-0">
          <span className="block font-jua text-[5.5px] sm:text-[7px] text-[#78350f]">
            SSR
          </span>
          <span className="block font-jua text-[8px] sm:text-[10px] text-white mt-0.5 whitespace-nowrap">
            상위 3%
          </span>
        </div>
      </div>

      {/* Bottom: Comic Speech Bubble (element accent border) + 4 Tilted Pillar Stickers */}
      <div className="relative z-20 flex flex-col gap-1 sm:gap-1.5 shrink-0">
        <div className="relative pt-1.5">
          <svg
            viewBox="0 0 22 12"
            aria-hidden="true"
            className="absolute top-0 left-[58%] z-20 w-3.5 h-2 sm:w-4 sm:h-2.5"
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
            className="rounded-[13px] sm:rounded-[16px] bg-[#fffef8]/96 border-[1.8px] px-2 sm:px-2.5 py-1.5 sm:py-2 text-center"
            style={{
              borderColor: elPal.accentHex,
              boxShadow: `2.5px 3px 0 rgba(${elPal.duskRgb}, 0.36)`,
            }}
          >
            <p
              className="font-jua text-[9.5px] sm:text-[11.5px] leading-snug break-keep text-balance line-clamp-2"
              style={{ color: elPal.deepInk }}
            >
              &ldquo;{preventKoreanWidow(headline)}&rdquo;
            </p>
          </div>
        </div>

        {/* 4 Tilted Die-Cut Pillar Stickers */}
        <div className="grid grid-cols-4 gap-0.5 sm:gap-1 pt-0.5">
          {samplePillars.map((p, idx) => {
            const st = PILLAR_STICKER_STYLES[p.stemElement];
            return (
              <div
                key={p.label}
                className={`${pillarRotations[idx] ?? ""} rounded-[7px] sm:rounded-[9px] border-[1.5px] py-0.5 sm:py-1 px-0.5 text-center leading-tight shadow-[0_3px_8px_rgba(16,24,32,0.26)]`}
                style={{
                  backgroundColor: st.bg,
                  borderColor: p.isMe ? "#fde047" : "#ffffff",
                  color: st.ink,
                }}
              >
                <span className="block font-jua text-[5.5px] sm:text-[7px] whitespace-nowrap">
                  {p.label}
                  {p.isMe ? "★" : ""}
                </span>
                <span className="block font-gowun-batang text-[9px] sm:text-[11.5px] font-bold">
                  {p.hanja}
                </span>
              </div>
            );
          })}
        </div>

        <p className="text-center font-jua text-[6.5px] sm:text-[8px] text-white/90 truncate">
          내 사주 카드 · 다꾸 스티커
        </p>
      </div>
    </button>
  );
}
