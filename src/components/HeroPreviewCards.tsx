"use client";

import Image from "next/image";
import {
  getStemEditorialMeta,
  type LuckyFrameId,
  type SajuFrameId,
} from "@/lib/card-frames";
import type { StemBgTheme, StemBgVariant } from "@/lib/elementVisuals";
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

function SparkleMark({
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

/**
 * Full-bleed edge-to-edge storybook hero artwork layer (82% razor-sharp from y = 0).
 * Matches the server/canvas cosine feather dissolve with zero opaque bottom boxes.
 */
function FullBleedHeroArtLayer({
  imageSrc,
  alt,
  duskRgb = "22, 18, 36",
  duskStrength = 0.72,
  acrylic = false,
  prismTint = "rgba(216, 180, 254, 0.20)",
}: {
  imageSrc: string;
  alt: string;
  duskRgb?: string;
  duskStrength?: number;
  acrylic?: boolean;
  prismTint?: string;
}) {
  return (
    <>
      {/* Color-matched ambient continuation behind the bottom dissolve */}
      <Image
        src={imageSrc}
        alt=""
        fill
        aria-hidden="true"
        sizes="(max-width: 640px) 180px, 260px"
        quality={35}
        className="object-cover scale-125 blur-[18px] saturate-125 brightness-[0.82] pointer-events-none"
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
          src={imageSrc}
          alt={alt}
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 640px) 46vw, 260px"
          quality={85}
          className="block object-cover object-[50%_44%]"
        />
      </div>

      {/* Gentle top edge legibility whisper */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[14%] z-[2]"
        style={{
          background:
            "linear-gradient(180deg, rgba(18,12,34,0.34) 0%, transparent 100%)",
        }}
      />

      {/* Smooth painterly bottom scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] z-[2]"
        style={{
          background: `linear-gradient(180deg, transparent 0%, rgba(${duskRgb}, ${(
            duskStrength * 0.48
          ).toFixed(2)}) 44%, rgba(${duskRgb}, ${duskStrength.toFixed(2)}) 100%)`,
        }}
      />

      {/* Transparent acrylic bevel + holographic rainbow sheen for Concept D */}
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
            className="pointer-events-none absolute inset-[4px] sm:inset-[5px] z-[4] rounded-[16px] sm:rounded-[21px] border border-white/65 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)]"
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
      className="pointer-events-none absolute top-2 sm:top-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center"
    >
      <span className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-[#1a1030]/65 border-[1.5px] border-white/90 shadow-[inset_0_1px_3px_rgba(0,0,0,0.55),0_1px_6px_rgba(255,255,255,0.55)] block" />
    </div>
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
  variantMeta,
  onClick,
}: HeroLuckyPreviewCardProps) {
  const cardBase =
    "group relative w-full aspect-[9/16] text-left rounded-[20px] sm:rounded-[26px] overflow-hidden shadow-[0_14px_34px_rgba(12,8,30,0.42)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex flex-col justify-between p-2 sm:p-2.5";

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
  if (frame === "letter") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-lucky-frame="letter"
        className={`${cardBase} border-2 border-white/80 bg-[#161224] text-white hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`오늘의 행운카드 달빛 동화 포스터 ${rank.titleKo} ${variantMeta.label} 예시`}
          duskRgb="20, 14, 38"
          duskStrength={0.92}
        />

        {/* Minimal cinematic top caption (ZERO boxes) */}
        <div className="relative z-10 flex items-center justify-between gap-1 px-0.5 shrink-0">
          <span className="font-gowun-batang text-[7px] sm:text-[9px] tracking-[0.12em] text-[#fff8ee]/90 drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)] truncate">
            DALTO CINEMA
          </span>
          <span className="font-gowun-batang text-[10px] sm:text-[13px] font-bold text-[#ffe6a8] drop-shadow-[0_1px_5px_rgba(12,8,28,0.9)] tabular-nums shrink-0">
            {score}점
          </span>
        </div>

        {/* Pure floating movie subtitle typography (ZERO opaque boxes) */}
        <div className="relative z-20 flex flex-col items-center text-center gap-1 pb-0.5 px-1 shrink-0">
          <p className="text-[7.5px] sm:text-[9.5px] font-semibold tracking-wider text-[#f7d78c] drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)]">
            ✦ {rank.rank}위 {rank.titleKo} · {rank.subtitleKo}
          </p>
          <p className="font-gowun-batang text-[11px] sm:text-[13.5px] font-bold leading-snug text-[#fffdf8] drop-shadow-[0_2px_8px_rgba(10,6,24,0.92)] break-keep text-balance line-clamp-2 min-h-[2.6em]">
            &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
          </p>
          <div className="w-8 h-[1px] bg-[#f7d78c]/60 my-0.5" aria-hidden="true" />
          <p className="text-[7.5px] sm:text-[9.5px] font-semibold text-white/80 truncate">
            오늘의 행운카드 · 감성 포스터
          </p>
        </div>
      </button>
    );
  }

  // C. 조선 주홍 낙관 & 한지 띠지 — internal ID: "receipt"
  if (frame === "receipt") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-lucky-frame="receipt"
        className={`${cardBase} p-0 border-2 border-[#ebd9bd] bg-[#211812] text-[#2b1f18] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`오늘의 행운카드 조선 주홍 낙관 ${rank.titleKo} ${variantMeta.label} 예시`}
          duskRgb="36, 26, 18"
          duskStrength={0.62}
        />

        {/* Top row: minimal hanji bookmark pill + carved vermilion seal */}
        <div className="relative z-10 flex items-start justify-between gap-1 p-2 sm:p-2.5 shrink-0">
          <span className="rounded-md bg-[#fbf5e6]/88 backdrop-blur-xs border border-[#d9c4a1] px-1.5 py-0.5 font-gowun-batang text-[7.5px] sm:text-[9px] font-bold text-[#4a3525] truncate">
            {rank.rank}위 {rank.titleKo}
          </span>
          <span className="rotate-3 rounded-[6px] bg-[#b91c1c]/92 border-[1.5px] border-[#fde4df]/85 px-1.5 py-0.5 text-center shadow-[0_3px_10px_rgba(120,16,16,0.42)] shrink-0">
            <span className="block font-yeon-sung text-[10px] sm:text-[13px] leading-none text-[#fff6f4] tabular-nums">
              {score}점
            </span>
            <span className="block font-gowun-batang text-[6px] sm:text-[7.5px] font-bold text-[#fde2dd] leading-tight">
              {score >= 85 ? "대길" : "길운"}
            </span>
          </span>
        </div>

        {/* Bottom slim mulberry hanji obi sash (book-band) */}
        <div className="relative z-20 mb-2 sm:mb-2.5 bg-[#fbf5e6]/90 backdrop-blur-sm border-y border-[#d6be96] px-2.5 sm:px-3 py-1.5 sm:py-2 flex items-center gap-2 shadow-[0_6px_18px_rgba(24,14,8,0.28)] shrink-0">
          <span
            aria-hidden="true"
            className="w-[3px] self-stretch rounded-full bg-[#b91c1c] shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-gowun-batang text-[10px] sm:text-[12.5px] font-bold leading-snug text-[#2b1f18] break-keep text-balance line-clamp-2 min-h-[2.5em]">
              &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
            </p>
            <p className="text-[7.5px] sm:text-[9px] font-bold text-[#9a2323] truncate">
              오늘의 행운카드 · 동양화 낙관
            </p>
          </div>
        </div>
      </button>
    );
  }

  // D. 투명 아크릴 키링 · 홀로그램 — internal ID: "wishcore"
  if (frame === "wishcore") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-lucky-frame="wishcore"
        className={`${cardBase} border-2 border-white/85 bg-[#1b1236] text-white hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/70`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`오늘의 행운카드 투명 아크릴 키링 ${rank.titleKo} ${variantMeta.label} 예시`}
          duskRgb="26, 16, 54"
          duskStrength={0.78}
          acrylic
        />
        <KeyringHoleBadge />

        {/* Top row flanking the keyring punch */}
        <div className="relative z-10 flex items-center justify-between gap-1 pt-0.5 shrink-0">
          <span className="inline-flex items-center gap-0.5 rounded-full bg-white/22 backdrop-blur-md border border-white/55 px-1.5 sm:px-2 py-0.5 text-[7px] sm:text-[8.5px] font-bold text-white whitespace-nowrap">
            <SparkleMark className="w-2.5 h-2.5" /> 히든
          </span>
          <span className="rounded-full bg-white/24 backdrop-blur-md border border-white/55 px-1.5 sm:px-2 py-0.5 font-gowun-dodum text-[8px] sm:text-[10px] font-bold text-[#fff5c4] tabular-nums shrink-0">
            {score}PT
          </span>
        </div>

        {/* Frosted crystal acrylic strip */}
        <div className="relative z-20 rounded-[14px] sm:rounded-[16px] bg-white/20 backdrop-blur-md border border-white/55 shadow-[0_8px_22px_rgba(24,12,56,0.32)] px-2 sm:px-2.5 py-1.5 sm:py-2 flex flex-col gap-0.5 text-center shrink-0">
          <p className="text-[7.5px] sm:text-[9.5px] font-bold text-[#fde68a] truncate">
            ✦ {rank.rank}위 {rank.titleKo} · {variantMeta.label}
          </p>
          <p className="font-gowun-dodum text-[10px] sm:text-[12px] leading-snug text-white drop-shadow-[0_1px_4px_rgba(16,8,40,0.65)] break-keep text-balance line-clamp-2 min-h-[2.5em]">
            &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
          </p>
          <p className="text-[7.5px] sm:text-[9px] font-semibold text-white/85 truncate">
            오늘의 행운카드 · 투명 아크릴
          </p>
        </div>
      </button>
    );
  }

  // DEFAULT A. 다꾸 스티커 & 말풍선 포카 — internal ID: "aurora"
  return (
    <button
      type="button"
      onClick={onClick}
      data-hero-lucky-frame="aurora"
      className={`${cardBase} border-2 border-white/90 bg-[#2b1f42] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
    >
      <FullBleedHeroArtLayer
        imageSrc={imageSrc}
        alt={`오늘의 행운카드 다꾸 스티커 ${rank.titleKo} ${variantMeta.label} 예시`}
        duskRgb="36, 24, 62"
        duskStrength={0.62}
      />

      {/* Top die-cut stickers: cream title tag + golden star score */}
      <div className="relative z-10 flex items-start justify-between gap-1 shrink-0">
        <span className="-rotate-1 rounded-full bg-[#fffdf6]/95 border-[1.5px] border-white shadow-[0_3px_10px_rgba(32,16,60,0.28)] px-2 py-0.5 font-jua text-[8px] sm:text-[10px] text-[#55368a] whitespace-nowrap">
          다꾸 포카
        </span>
        <span className="rotate-3 rounded-xl bg-gradient-to-br from-[#fff9dc] to-[#ffe196] border-[2px] border-white shadow-[0_4px_12px_rgba(40,20,64,0.34)] px-1.5 sm:px-2 py-0.5 font-jua text-[9.5px] sm:text-[12px] text-[#6b3a12] tabular-nums whitespace-nowrap shrink-0">
          ★ {score}점
        </span>
      </div>

      {/* Bottom: tilted die-cut rank sticker + cute hand-drawn speech bubble */}
      <div className="relative z-20 flex flex-col gap-1 shrink-0">
        <div className="flex items-end justify-between px-1">
          <span
            className={`-rotate-2 inline-flex items-center rounded-full ${rank.pillBg} border-[1.5px] border-white shadow-sm px-2 py-0.5 font-jua text-[8px] sm:text-[10px] whitespace-nowrap`}
          >
            {rank.rank}위 {rank.titleKo}
          </span>
          {/* Upward bunny speech bubble pointer tail on right-center */}
          <svg
            viewBox="0 0 18 10"
            aria-hidden="true"
            className="w-3.5 h-2 mr-4 -mb-1.5 drop-shadow-xs shrink-0"
          >
            <path d="M9 0L17 10H1L9 0Z" fill="#fffef9" />
          </svg>
        </div>

        <div className="rounded-[15px] sm:rounded-[18px] bg-[#fffef9]/96 border-[2px] border-white shadow-[0_8px_20px_rgba(28,16,54,0.32)] px-2 sm:px-2.5 py-1.5 sm:py-2 flex flex-col gap-0.5">
          <p className="font-jua text-[10px] sm:text-[12px] leading-snug text-[#2d1e46] break-keep text-balance line-clamp-2 min-h-[2.5em]">
            &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
          </p>
          <p className="font-gaegu text-[9px] sm:text-[11px] font-bold text-[#9f2d5e] truncate">
            오늘의 행운카드 · 다꾸 스티커
          </p>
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
  variantMeta,
  onClick,
}: HeroSajuPreviewCardProps) {
  const cardBase =
    "group relative w-full aspect-[9/16] text-left rounded-[20px] sm:rounded-[26px] overflow-hidden shadow-[0_14px_34px_rgba(12,8,30,0.42)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex flex-col justify-between p-2 sm:p-2.5";
  const stemMeta = getStemEditorialMeta(stemTheme.stemHanja);
  const elPal = ELEMENT_HERO_PALETTE[stemTheme.element];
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

  // B. 물상 동화 포스터 (박스 0) — internal ID: "dreamCover"
  if (frame === "dreamCover") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-saju-frame="dreamCover"
        style={{ backgroundColor: elPal.darkBg }}
        className={`${cardBase} border-2 border-white/80 text-white hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`내 사주 카드 물상 동화 포스터 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
          duskRgb={elPal.duskRgb}
          duskStrength={0.92}
        />

        {/* Minimal cinematic top caption (ZERO boxes) */}
        <div className="relative z-10 flex items-center justify-between gap-1 px-0.5 shrink-0">
          <span className="font-gowun-batang text-[7px] sm:text-[9px] tracking-[0.12em] text-white/90 drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)] truncate">
            {stemMeta.engCode}
          </span>
          <span
            className="font-gowun-batang text-[11px] sm:text-[14px] font-bold drop-shadow-[0_1px_5px_rgba(12,8,28,0.9)] shrink-0"
            style={{ color: elPal.lightText }}
          >
            {stemTheme.stemHanja}
          </span>
        </div>

        {/* Pure floating poster copy (ZERO opaque boxes) */}
        <div className="relative z-20 flex flex-col items-center text-center gap-0.5 pb-0.5 px-1 shrink-0">
          <p
            className="text-[7.5px] sm:text-[9px] font-semibold tracking-wider drop-shadow-[0_1px_4px_rgba(12,8,28,0.85)]"
            style={{ color: elPal.lightText }}
          >
            ✦ {stemTheme.stemLabelKo}({stemTheme.stemHanja})
          </p>
          <p className="font-gowun-batang text-[13px] sm:text-[16px] font-bold text-white leading-tight drop-shadow-[0_2px_8px_rgba(10,6,24,0.9)] truncate max-w-full">
            {stemTheme.themeLabel}
          </p>
          <p className="font-gowun-batang text-[9.5px] sm:text-[11.5px] leading-snug text-white/92 drop-shadow-[0_1px_6px_rgba(10,6,24,0.9)] break-keep text-balance line-clamp-2 min-h-[2.5em]">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p className="text-[7.5px] sm:text-[9px] font-semibold text-white/78 truncate">
            내 사주 카드 · 감성 포스터
          </p>
        </div>
      </button>
    );
  }

  // C. 명리 주홍 낙관 & 한지 띠지 — internal ID: "passport"
  if (frame === "passport") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-saju-frame="passport"
        className={`${cardBase} p-0 border-2 border-[#ebd9bd] bg-[#211812] text-[#2b1f18] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`내 사주 카드 명리 주홍 낙관 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
          duskRgb="36, 26, 18"
          duskStrength={0.62}
        />

        {/* Top row: vertical hanji bookmark + vermilion stamp */}
        <div className="relative z-10 flex items-start justify-between gap-1 p-2 sm:p-2.5 shrink-0">
          <span className="rounded-md bg-[#fbf5e6]/90 border border-[#d9c4a1] px-1.5 py-0.5 font-gowun-batang text-[8px] sm:text-[9.5px] font-bold text-[#3f2c1f] truncate">
            {stemTheme.stemLabelKo}({stemTheme.stemHanja})
          </span>
          <span className="rotate-3 rounded-[6px] bg-[#b91c1c]/92 border-[1.5px] border-[#fde4df]/85 px-1.5 py-0.5 text-center shadow-[0_3px_10px_rgba(120,16,16,0.42)] shrink-0">
            <span className="block font-yeon-sung text-[11px] sm:text-[14px] leading-none text-[#fff6f4]">
              {stemMeta.elementHanja}
            </span>
            <span className="block font-gowun-batang text-[6px] sm:text-[7.5px] font-bold text-[#fde2dd] leading-tight">
              명리
            </span>
          </span>
        </div>

        {/* Bottom slim mulberry hanji obi sash */}
        <div className="relative z-20 mb-2 sm:mb-2.5 bg-[#fbf5e6]/90 backdrop-blur-sm border-y border-[#d6be96] px-2.5 sm:px-3 py-1.5 sm:py-2 flex items-center gap-2 shadow-[0_6px_18px_rgba(24,14,8,0.28)] shrink-0">
          <span
            aria-hidden="true"
            className="w-[3px] self-stretch rounded-full bg-[#b91c1c] shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-gowun-batang text-[10px] sm:text-[12.5px] font-bold leading-snug text-[#2b1f18] truncate">
              {stemTheme.themeLabel}
            </p>
            <p className="font-gowun-batang text-[8.5px] sm:text-[10px] text-[#5a4332] line-clamp-1">
              &ldquo;{preventKoreanWidow(headline)}&rdquo;
            </p>
            <p className="text-[7.5px] sm:text-[9px] font-bold text-[#9a2323] truncate">
              내 사주 카드 · 명리 낙관
            </p>
          </div>
        </div>
      </button>
    );
  }

  // D. 오팔 투명 아크릴 키링 포카 — internal ID: "opalHidden"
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
          duskStrength={0.78}
          acrylic
          prismTint={elPal.prismTint}
        />
        <KeyringHoleBadge />

        <div className="relative z-10 flex items-center justify-between gap-1 pt-0.5 shrink-0">
          <span className="inline-flex items-center gap-0.5 rounded-full bg-white/22 backdrop-blur-md border border-white/55 px-1.5 sm:px-2 py-0.5 text-[7px] sm:text-[8.5px] font-bold text-white whitespace-nowrap">
            <SparkleMark className="w-2.5 h-2.5" /> 오팔
          </span>
          <span className="rounded-full bg-white/24 backdrop-blur-md border border-white/55 px-1.5 sm:px-2 py-0.5 font-gowun-dodum text-[7.5px] sm:text-[9.5px] font-bold text-white shrink-0">
            {stemTheme.stemLabelKo}({stemTheme.stemHanja})
          </span>
        </div>

        <div className="relative z-20 rounded-[14px] sm:rounded-[16px] bg-white/20 backdrop-blur-md border border-white/55 shadow-[0_8px_22px_rgba(24,12,56,0.32)] px-2 sm:px-2.5 py-1.5 sm:py-2 flex flex-col gap-0.5 text-center shrink-0">
          <p
            className="font-gowun-dodum text-[11px] sm:text-[13px] font-bold leading-tight truncate"
            style={{ color: elPal.lightText }}
          >
            {stemTheme.themeLabel}
          </p>
          <p className="font-gowun-dodum text-[9px] sm:text-[11px] leading-snug text-white break-keep text-balance line-clamp-2 min-h-[2.4em]">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p className="text-[7.5px] sm:text-[9px] font-semibold text-white/85 truncate">
            내 사주 카드 · 오팔 아크릴
          </p>
        </div>
      </button>
    );
  }

  // DEFAULT A. 다꾸 사주 스티커 & 말풍선 — internal ID: "personalColor"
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
        duskStrength={0.62}
      />

      {/* Top die-cut stickers */}
      <div className="relative z-10 flex items-start justify-between gap-1 shrink-0">
        <span
          className="-rotate-1 rounded-full border-[1.5px] border-white shadow-[0_3px_10px_rgba(24,16,44,0.28)] px-2 py-0.5 font-jua text-[8px] sm:text-[10px] whitespace-nowrap"
          style={{ backgroundColor: elPal.chipBg, color: elPal.deepInk }}
        >
          {stemTheme.stemLabelKo}({stemTheme.stemHanja})
        </span>
        <span className="rotate-2 rounded-full bg-[#fffdf6]/95 border-[1.5px] border-white shadow-sm px-1.5 sm:px-2 py-0.5 font-jua text-[7.5px] sm:text-[9px] text-[#55368a] whitespace-nowrap shrink-0">
          {variantMeta.label}
        </span>
      </div>

      {/* Bottom: tilted theme sticker + cute speech bubble */}
      <div className="relative z-20 flex flex-col gap-1 shrink-0">
        <div className="flex items-end justify-between px-1">
          <span
            className="-rotate-2 inline-flex items-center rounded-full border-[1.5px] border-white shadow-sm px-2 py-0.5 font-jua text-[8.5px] sm:text-[10.5px] whitespace-nowrap"
            style={{ backgroundColor: elPal.accentHex, color: "#ffffff" }}
          >
            {stemTheme.themeLabel}
          </span>
          <svg
            viewBox="0 0 18 10"
            aria-hidden="true"
            className="w-3.5 h-2 mr-4 -mb-1.5 drop-shadow-xs shrink-0"
          >
            <path d="M9 0L17 10H1L9 0Z" fill="#fffef9" />
          </svg>
        </div>

        <div className="rounded-[15px] sm:rounded-[18px] bg-[#fffef9]/96 border-[2px] border-white shadow-[0_8px_20px_rgba(24,16,48,0.32)] px-2 sm:px-2.5 py-1.5 sm:py-2 flex flex-col gap-0.5">
          <p className="font-jua text-[10px] sm:text-[12px] leading-snug text-[#2d1e46] break-keep text-balance line-clamp-2 min-h-[2.5em]">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p
            className="font-gaegu text-[9px] sm:text-[11px] font-bold truncate"
            style={{ color: elPal.accentHex }}
          >
            내 사주 카드 · 다꾸 스티커
          </p>
        </div>
      </div>
    </button>
  );
}
