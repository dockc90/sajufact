"use client";

import Image from "next/image";
import {
  getStemEditorialMeta,
  PERSONAL_SWATCH_HEX,
  type LuckyFrameId,
  type SajuFrameId,
} from "@/lib/card-frames";
import {
  ELEMENT_BADGE_STYLES,
  type StemBgTheme,
  type StemBgVariant,
} from "@/lib/elementVisuals";
import type { LuckyRankInfo, LuckyRankVariant } from "@/lib/luckyRanks";
import { preventKoreanWidow } from "@/lib/text-balance";

const PERSONAL_SWATCH_ORDER = [
  PERSONAL_SWATCH_HEX.wood,
  PERSONAL_SWATCH_HEX.fire,
  PERSONAL_SWATCH_HEX.earth,
  PERSONAL_SWATCH_HEX.metal,
  PERSONAL_SWATCH_HEX.water,
] as const;

function HeroReceiptEdge({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 300 10"
      preserveAspectRatio="none"
      className={`w-full h-[6px] block shrink-0 ${flip ? "rotate-180" : ""}`}
    >
      <polygon
        fill="rgba(255,253,249,0.92)"
        points="0,10 10,0 20,10 30,0 40,10 50,0 60,10 70,0 80,10 90,0 100,10 110,0 120,10 130,0 140,10 150,0 160,10 170,0 180,10 190,0 200,10 210,0 220,10 230,0 240,10 250,0 260,10 270,0 280,10 290,0 300,10"
      />
    </svg>
  );
}

/**
 * Shared 100% full-bleed edge-to-edge hero artwork backdrop for all 8 frames.
 * Starts sharply at y = 0 with zero top blur and zero inner picture-frame margins,
 * feathering smoothly only behind the cute floating bottom reading card.
 */
function FullBleedHeroArtLayer({
  imageSrc,
  alt,
  bottomTint = "rgba(42,24,78,0.28)",
  iridescent = false,
  darkScrim = false,
}: {
  imageSrc: string;
  alt: string;
  bottomTint?: string;
  iridescent?: boolean;
  darkScrim?: boolean;
}) {
  return (
    <>
      {/* Ambient color-matched lower continuation behind floating sheet */}
      <Image
        src={imageSrc}
        alt=""
        fill
        aria-hidden="true"
        sizes="(max-width: 640px) 180px, 260px"
        quality={35}
        className={`object-cover scale-125 blur-[18px] saturate-125 pointer-events-none ${
          darkScrim ? "brightness-[0.78]" : "brightness-100"
        }`}
      />

      {/* Razor-sharp full-bleed artwork anchored from top=0 edge-to-edge (ZERO top blur!) */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[67%] w-full z-[1]"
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
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 640px) 46vw, 260px"
          quality={85}
          className="block object-cover object-[50%_42%]"
        />
      </div>

      {/* Delicate top contrast whisper */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[16%] z-[2]"
        style={{
          background: darkScrim
            ? "linear-gradient(180deg, rgba(24,15,44,0.38) 0%, transparent 100%)"
            : "linear-gradient(180deg, rgba(27,19,52,0.22) 0%, transparent 100%)",
        }}
      />

      {/* Lower mood wash strictly behind bottom reading overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[50%] z-[2]"
        style={{
          background: darkScrim
            ? "linear-gradient(180deg, transparent 0%, rgba(33,21,62,0.74) 34%, rgba(33,21,62,0.96) 86%)"
            : `linear-gradient(180deg, transparent 0%, ${bottomTint} 100%)`,
        }}
      />

      {/* Subtle holographic shimmer sheen for hidden frames */}
      {iridescent && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[3] rounded-[inherit] ring-[1.5px] ring-inset ring-white/60"
          style={{
            background:
              "linear-gradient(125deg, transparent 16%, rgba(255,255,255,0.22) 26%, rgba(216,180,254,0.10) 34%, transparent 44%, rgba(251,207,232,0.12) 70%, transparent 80%)",
          }}
        />
      )}
    </>
  );
}

function TierPill({
  tier,
  label,
}: {
  tier: "free" | "special" | "hidden";
  label: string;
}) {
  return (
    <span
      className={`rounded-full px-1.5 sm:px-2 py-0.5 text-[7.5px] sm:text-[9px] font-extrabold backdrop-blur-xs whitespace-nowrap shrink-0 ${
        tier === "hidden"
          ? "bg-[#1b1334]/85 text-[#f7d78c] border border-[#f7d78c]/55"
          : "bg-[#1b1334]/68 text-white border border-white/35"
      }`}
    >
      {tier === "hidden" ? `✨ 히든 · ${label}` : `✦ ${label}`}
    </span>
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
          <p className="font-serif text-[10px] sm:text-xs font-black leading-snug min-h-[2.6em] opacity-0">
            &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
          </p>
          <p className="text-[8.5px] sm:text-[10.5px] font-extrabold text-[#9f2d5e]">
            오늘의 행운카드 · 9:16
          </p>
        </div>
      </button>
    );
  }

  if (frame === "letter") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-lucky-frame="letter"
        className={`${cardBase} border-2 border-[#f3dce7] bg-[#f8effa] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`오늘의 행운카드 로즈 러브레터 ${rank.titleKo} ${variantMeta.label} 예시`}
          bottomTint="rgba(148,56,98,0.28)"
        />

        {/* Top floating rose airmail pill */}
        <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
          <span className="rounded-full bg-[#fffaf8]/90 backdrop-blur-md border border-[#f0dbe4] text-[#261e3c] font-serif px-2 py-0.5 text-[7.5px] sm:text-[9.5px] font-black truncate">
            ♥ TO. 오늘의 나
          </span>
          <span className="rounded-full bg-[#9f2d5e]/90 text-[#fff7fa] border border-[#ffe8f0]/50 px-1.5 sm:px-2 py-0.5 text-[7.5px] sm:text-[9px] font-extrabold whitespace-nowrap shrink-0">
            ✦ 러브레터
          </span>
        </div>

        {/* Floating rose-vellum letter card with perched 3D wax seal */}
        <div className="relative z-20 pt-3.5 sm:pt-4 shrink-0">
          <div
            aria-hidden="true"
            className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shadow-[0_4px_12px_rgba(116,26,67,0.36)] z-30"
            style={{
              background:
                "radial-gradient(circle at 32% 28%, #d46992 0%, #9f2d5e 62%, #741a43 100%)",
            }}
          >
            <div className="w-5 h-5 sm:w-7 sm:h-7 rounded-full border border-[#ffe8f0]/65 flex items-center justify-center text-[#fff7fa]">
              <span className="font-serif text-[9px] sm:text-[11px] font-black leading-none tabular-nums">
                {score}
              </span>
            </div>
          </div>

          <div className="rounded-[14px] sm:rounded-[18px] bg-[#fffbf9]/90 backdrop-blur-md border border-[#f2d0de] shadow-[0_10px_24px_rgba(116,26,67,0.22)] px-2 sm:px-3 pt-4 sm:pt-5 pb-2 sm:pb-2.5 flex flex-col gap-1 text-center">
            <p className="text-[8px] sm:text-[10px] font-black text-[#9f2d5e] truncate">
              ✦ {rank.rank}위 {rank.titleKo} · {rank.subtitleKo}
            </p>
            <p className="font-serif text-[10px] sm:text-[12.5px] font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
              &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
            </p>
            <div className="hidden sm:block rounded-full bg-[#fdf4f8] border border-[#f3dce7] px-2 py-0.5 text-[9px] font-bold text-[#83224e] truncate">
              P.S. 오늘의 행운 편지 · {variantMeta.label}
            </div>
            <p className="text-[8px] sm:text-[10px] font-extrabold text-[#9f2d5e] truncate">
              오늘의 행운카드 · 로즈 러브레터
            </p>
          </div>
        </div>
      </button>
    );
  }

  if (frame === "receipt") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-lucky-frame="receipt"
        className={`${cardBase} border-2 border-white/90 bg-[#f4ebfc] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`오늘의 행운카드 파스텔 영수증 ${rank.titleKo} ${variantMeta.label} 예시`}
          bottomTint="rgba(92,56,152,0.28)"
        />

        {/* Top floating lab pill + tilted score stamp */}
        <div className="relative z-10 flex items-start justify-between gap-1 shrink-0">
          <span className="rounded-full bg-[#fffdf9]/90 backdrop-blur-md border border-[#dfd3f2] text-[#4e3a8f] font-mono px-2 py-0.5 text-[7px] sm:text-[8.5px] font-extrabold truncate">
            ✦ DALTO LAB
          </span>
          <span className="rotate-3 rounded-lg bg-[#fffdf9]/92 border-[1.5px] border-[#b54872] text-[#b54872] px-1.5 py-0.5 text-[8px] sm:text-[9.5px] font-black shadow-xs whitespace-nowrap shrink-0">
            {score}점
          </span>
        </div>

        {/* Floating serrated-edge receipt stub */}
        <div className="relative z-20 flex flex-col shrink-0 drop-shadow-[0_10px_22px_rgba(62,34,114,0.22)]">
          <HeroReceiptEdge />
          <div className="bg-[#fffdf9]/92 backdrop-blur-md px-2 sm:px-3 py-1.5 sm:py-2 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[8px] sm:text-[9.5px] border-b border-dashed border-[#e6daf5] pb-1">
              <span className="font-bold text-[#6a5f7d]">오늘의 캐릭터</span>
              <span className="font-black text-[#261e3c]">
                ✦ {rank.rank}위 {rank.titleKo}
              </span>
            </div>
            <p className="font-serif text-[10px] sm:text-[12px] font-black leading-snug text-[#261e3c] text-center break-keep text-balance line-clamp-2 min-h-[2.6em]">
              &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
            </p>
            <p className="text-[8px] sm:text-[9.5px] font-extrabold text-[#6d42c7] text-center truncate">
              오늘의 행운카드 · 파스텔 영수증
            </p>
          </div>
          <HeroReceiptEdge flip />
        </div>
      </button>
    );
  }

  if (frame === "wishcore") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-lucky-frame="wishcore"
        className={`${cardBase} border-2 border-[#e4d4fc] bg-[#f8effa] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/70`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`오늘의 행운카드 히든 포카 ${rank.titleKo} ${variantMeta.label} 예시`}
          bottomTint="rgba(98,56,168,0.30)"
          iridescent
        />

        {/* Top floating holographic tier & score badges */}
        <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
          <span className="rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white border border-white/60 px-2 py-0.5 text-[7.5px] sm:text-[9px] font-black whitespace-nowrap">
            ✨ 히든 포카
          </span>
          <span className="rounded-lg bg-white/90 border border-[#e4d4fc] px-1.5 py-0.5 font-serif text-[9px] sm:text-[11px] font-black text-[#4e3a8f] tabular-nums shrink-0">
            {score}
            <span className="font-sans text-[7px] text-[#b54872] ml-0.5">PT</span>
          </span>
        </div>

        {/* Floating opalescent pearl collector sheet */}
        <div className="relative z-20 pt-2.5 sm:pt-3 shrink-0">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 z-30">
            <span
              className={`inline-flex items-center gap-0.5 rounded-full ${rank.pillBg} border-[1.5px] border-white shadow-sm px-2 sm:px-2.5 py-0.5 text-[8px] sm:text-[10px] font-black whitespace-nowrap`}
            >
              ✦ {rank.rank}위 {rank.titleKo}
            </span>
          </div>
          <div className="rounded-[14px] sm:rounded-[18px] bg-[#fffcff]/88 backdrop-blur-md border border-[#ebdaff] shadow-[0_10px_24px_rgba(109,66,199,0.22)] px-2 sm:px-3 pt-3.5 sm:pt-4 pb-2 sm:pb-2.5 flex flex-col gap-1 text-center">
            <p className="font-serif text-[10px] sm:text-[12.5px] font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
              &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
            </p>
            <p className="text-[8px] sm:text-[10px] font-extrabold text-[#6d42c7] truncate">
              오늘의 행운카드 · 진주 리본 포카
            </p>
          </div>
        </div>
      </button>
    );
  }

  // DEFAULT: "aurora" (FL1 문라이트 오로라 글래스 9:16 — 100% full-bleed from y = 0)
  return (
    <button
      type="button"
      onClick={onClick}
      data-hero-lucky-frame="aurora"
      className={`${cardBase} border-2 border-white/90 bg-[#f8effa] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
    >
      <FullBleedHeroArtLayer
        imageSrc={imageSrc}
        alt={`오늘의 행운카드 오로라 글래스 ${rank.titleKo} ${variantMeta.label} 예시`}
        bottomTint="rgba(42,24,78,0.28)"
      />

      {/* Top pill & tier badge */}
      <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
        <span className="rounded-full bg-[#20143e]/62 backdrop-blur-md border border-white/45 text-white px-2 py-0.5 text-[7.5px] sm:text-[9.5px] font-extrabold whitespace-nowrap">
          ✦ 오로라 글래스
        </span>
        <TierPill tier={variantMeta.tier} label={variantMeta.label} />
      </div>

      {/* Bottom Liquid Frosted Glass Sheet */}
      <div className="relative z-20 rounded-[14px] sm:rounded-[18px] bg-[#fffcfa]/88 backdrop-blur-md border border-white/95 shadow-[0_10px_24px_rgba(48,26,84,0.22)] px-2 sm:px-3 py-2 sm:py-2.5 flex flex-col gap-1 sm:gap-1.5 shrink-0">
        <div className="flex items-center justify-between gap-1">
          <span className="font-serif text-[16px] sm:text-[22px] font-black leading-none text-[#261e3c] tabular-nums">
            {score}
            <span className="text-[8px] sm:text-[10px] font-bold text-[#6a5f7d]">
              /100
            </span>
          </span>
          <span
            className={`inline-flex items-center gap-0.5 rounded-full ${rank.pillBg} px-1.5 sm:px-2 py-0.5 text-[8px] sm:text-[10px] font-black whitespace-nowrap`}
          >
            ✦ {rank.titleKo}
          </span>
        </div>
        <p className="font-serif text-[10px] sm:text-[12.5px] font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
          &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
        </p>
        <div className="hidden sm:flex items-center gap-1 flex-wrap">
          <span className="rounded-full bg-[#fdf2f7] border border-[#f5d0e3] text-[#83224e] text-[8.5px] font-extrabold px-2 py-0.5">
            {rank.subtitleKo}
          </span>
          <span className="rounded-full bg-[#f5efff] border border-[#dfd3f2] text-[#4e3a8f] text-[8.5px] font-extrabold px-2 py-0.5">
            9:16 잠금화면
          </span>
        </div>
        <p className="text-[8px] sm:text-[10px] font-extrabold text-[#9f2d5e] truncate">
          오늘의 행운카드 · 오로라 글래스
        </p>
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
          <p className="font-serif text-[10px] sm:text-xs font-black leading-snug min-h-[2.6em] opacity-0">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p className="text-[8.5px] sm:text-[10.5px] font-extrabold text-[#4e3a8f]">
            내 사주 카드 · 9:16
          </p>
        </div>
      </button>
    );
  }

  if (frame === "dreamCover") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-saju-frame="dreamCover"
        className={`${cardBase} border-2 border-white/85 bg-[#1e1538] text-white hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`내 사주 카드 드림 매거진 커버 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
          darkScrim
        />

        {/* Top Editorial Masthead */}
        <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
          <span className="font-serif text-[7px] sm:text-[9px] font-black tracking-[0.12em] text-white/95 drop-shadow-xs truncate">
            DALTO ATELIER
          </span>
          <span className="rounded-full bg-white/92 text-[#261e3c] px-1.5 sm:px-2 py-0.5 text-[7.5px] sm:text-[9px] font-black whitespace-nowrap shrink-0">
            ✦ {stemTheme.stemLabelKo}({stemTheme.stemHanja})
          </span>
        </div>

        {/* Bottom Magazine Cover Copy */}
        <div className="relative z-20 flex flex-col gap-0.5 sm:gap-1 shrink-0">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-1 bottom-4 font-serif text-[56px] sm:text-[74px] font-black leading-none text-[#f9a8d4] opacity-[0.14] select-none"
          >
            {stemTheme.stemHanja}
          </span>

          <div className="relative z-10 flex items-center justify-between gap-1">
            <span className="text-[6.5px] sm:text-[8px] font-extrabold tracking-[0.1em] text-[#f9a8d4] uppercase truncate">
              {stemMeta.editorialTitle}
            </span>
            <TierPill tier={variantMeta.tier} label={variantMeta.label} />
          </div>

          <p className="relative z-10 font-serif text-[14px] sm:text-[18px] font-black text-white leading-tight tracking-tight truncate">
            {stemTheme.themeLabel}
          </p>

          <p className="relative z-10 font-serif text-[9.5px] sm:text-[11.5px] font-bold leading-snug text-[#fde2d2] break-keep text-balance line-clamp-2 min-h-[2.6em]">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>

          <p className="relative z-10 text-[8px] sm:text-[10px] font-extrabold text-[#f5c6aa] truncate">
            내 사주 카드 · 드림 매거진 커버
          </p>
        </div>
      </button>
    );
  }

  if (frame === "passport") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-saju-frame="passport"
        className={`${cardBase} border-2 border-white/90 bg-[#f6effd] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`내 사주 카드 사주 여권 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
          bottomTint="rgba(44,28,86,0.30)"
        />

        {/* Top floating passport pill + cute dashed immigration stamp */}
        <div className="relative z-10 flex items-start justify-between gap-1 shrink-0">
          <span className="rounded-full bg-gradient-to-r from-[#291c4d]/90 to-[#6d42c7]/90 border border-[#f7d78c]/65 text-[#fff9ec] px-2 py-0.5 text-[7.5px] sm:text-[9px] font-black whitespace-nowrap">
            ✦ 사주 여권
          </span>
          <span className="rotate-6 rounded-full bg-[#fffcfa]/90 border border-dashed border-[#6d42c7] text-[#4e3a8f] px-1.5 py-0.5 font-serif text-[8.5px] sm:text-[10px] font-black shadow-xs whitespace-nowrap shrink-0">
            {stemTheme.stemHanja}
            {stemMeta.elementHanja}
          </span>
        </div>

        {/* Bottom floating pastel passport visa card */}
        <div className="relative z-20 rounded-[14px] sm:rounded-[18px] bg-[#fffcf9]/90 backdrop-blur-md border border-[#ebe0f6] shadow-[0_10px_24px_rgba(42,24,78,0.22)] px-2 sm:px-3 py-2 sm:py-2.5 flex flex-col gap-1 shrink-0">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-1.5 sm:px-2 py-0.5 text-[8px] sm:text-[10px] font-extrabold whitespace-nowrap truncate ${
                ELEMENT_BADGE_STYLES[stemTheme.element].soft
              }`}
            >
              {stemTheme.stemLabelKo} · {stemTheme.themeLabel}
            </span>
          </div>
          <p className="font-serif text-[10px] sm:text-[12.5px] font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p className="font-mono text-[7.5px] sm:text-[9px] font-bold text-[#6a5f7d] pt-0.5 border-t border-dashed border-[#e2d1ea] truncate">
            P&lt;DALTO&lt;&lt;{stemMeta.engCode}
          </p>
        </div>
      </button>
    );
  }

  if (frame === "opalHidden") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-saju-frame="opalHidden"
        className={`${cardBase} border-2 border-[#e4d4fc] bg-[#f8effa] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/70`}
      >
        <FullBleedHeroArtLayer
          imageSrc={imageSrc}
          alt={`내 사주 카드 히든 오팔 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
          bottomTint="rgba(72,46,134,0.30)"
          iridescent
        />

        {/* Top floating hidden opal badge + edition chip */}
        <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
          <span className="rounded-full bg-gradient-to-r from-[#1b1334] to-[#5b3cc4] text-[#fde68a] border border-[#f7d78c]/80 px-1.5 sm:px-2 py-0.5 text-[7.5px] sm:text-[9px] font-black tracking-wide whitespace-nowrap">
            ✦ 히든 오팔
          </span>
          <span className="rounded-full bg-white/90 border border-[#d8b4fe] px-1.5 py-0.5 text-[7.5px] sm:text-[9px] font-black text-[#4e3a8f] whitespace-nowrap shrink-0">
            ★ #{variant}
          </span>
        </div>

        {/* Bottom floating milky-opal collector sheet */}
        <div className="relative z-20 rounded-[14px] sm:rounded-[18px] bg-[#fffcff]/88 backdrop-blur-md border border-[#e4d4fc] shadow-[0_10px_24px_rgba(88,52,168,0.22)] px-2 sm:px-3 py-2 sm:py-2.5 flex flex-col gap-1 shrink-0">
          <div className="hidden sm:grid grid-cols-4 gap-1">
            {["년주", "월주", "일주 ★", "시주"].map((pillar, idx) => (
              <div
                key={pillar}
                className={`rounded-md border px-1 py-0.5 text-center ${
                  idx === 2
                    ? "bg-gradient-to-b from-[#f3e8ff] to-[#fdf2f8] border-[#b54872]"
                    : "bg-white/88 border-[#e4d4fc]"
                }`}
              >
                <p className="text-[6.5px] font-extrabold text-[#6a5f7d] truncate">
                  {pillar}
                </p>
                <p className="font-serif text-[9.5px] font-black text-[#261e3c]">
                  {idx === 2 ? stemTheme.stemHanja : "✦"}
                </p>
              </div>
            ))}
          </div>
          <p className="font-serif text-[10px] sm:text-[12.5px] font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p className="text-[8px] sm:text-[10px] font-extrabold text-[#4e3a8f] truncate">
            내 사주 카드 · 진주 오팔 보석함
          </p>
        </div>
      </button>
    );
  }

  // DEFAULT: "personalColor" (FS1 오행 퍼스널 컬러 9:16 — 100% full-bleed from y = 0)
  return (
    <button
      type="button"
      onClick={onClick}
      data-hero-saju-frame="personalColor"
      className={`${cardBase} border-2 border-white/90 bg-[#f7effc] text-[#261e3c] hover:border-violet-200 hover:ring-2 hover:ring-violet-200/60`}
    >
      <FullBleedHeroArtLayer
        imageSrc={imageSrc}
        alt={`내 사주 카드 퍼스널 컬러 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
        bottomTint="rgba(56,36,98,0.28)"
      />

      {/* Top floating stem & element badges */}
      <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
        <span className="rounded-full bg-[#fffcfa]/90 backdrop-blur-md text-[#261e3c] border border-white px-2 py-0.5 text-[7.5px] sm:text-[9.5px] font-black whitespace-nowrap">
          ✦ {stemTheme.stemLabelKo}({stemTheme.stemHanja})
        </span>
        <span
          className={`rounded-full px-1.5 py-0.5 text-[7.5px] sm:text-[9px] font-black shrink-0 ${
            ELEMENT_BADGE_STYLES[stemTheme.element].soft
          }`}
        >
          {stemTheme.stemHanja}
          {stemMeta.elementHanja}
        </span>
      </div>

      {/* Bottom floating frosted personal-color reading card */}
      <div className="relative z-20 rounded-[14px] sm:rounded-[18px] bg-[#fffcfa]/90 backdrop-blur-md border border-white/95 shadow-[0_10px_24px_rgba(48,26,84,0.22)] px-2 sm:px-3 py-2 sm:py-2.5 flex flex-col gap-1 sm:gap-1.5 shrink-0">
        {/* 5 Personal Color Swatch Beads */}
        <div
          className="flex items-center justify-center gap-1.5 sm:gap-2 rounded-full bg-white/90 border border-[#ede4f5] py-1 px-2"
          aria-hidden="true"
        >
          {PERSONAL_SWATCH_ORDER.map((hex) => (
            <span
              key={hex}
              className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full border border-white shadow-2xs"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>

        <p className="font-serif text-[10px] sm:text-[12.5px] font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
          &ldquo;{preventKoreanWidow(headline)}&rdquo;
        </p>
        <p className="text-[8px] sm:text-[10px] font-extrabold text-[#4e3a8f] truncate">
          내 사주 카드 · 오행 퍼스널 컬러
        </p>
      </div>
    </button>
  );
}
