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
      className={`w-full h-[7px] block shrink-0 ${flip ? "rotate-180" : ""}`}
    >
      <polygon
        fill="#fffdf9"
        points="0,10 10,0 20,10 30,0 40,10 50,0 60,10 70,0 80,10 90,0 100,10 110,0 120,10 130,0 140,10 150,0 160,10 170,0 180,10 190,0 200,10 210,0 220,10 230,0 240,10 250,0 260,10 270,0 280,10 290,0 300,10"
      />
    </svg>
  );
}

function VariantBadge({
  tier,
  label,
}: {
  tier: "free" | "special" | "hidden";
  label: string;
}) {
  return (
    <span
      className={`absolute bottom-2 right-2 z-10 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold backdrop-blur-xs ${
        tier === "hidden"
          ? "bg-[#1b1334]/85 text-[#f7d78c] border border-[#f7d78c]/55"
          : "bg-[#1b1334]/78 text-white border border-white/30"
      }`}
    >
      {tier === "hidden" ? `✨ 히든 · ${label}` : `✦ 스페셜 · ${label}`}
    </span>
  );
}

export interface HeroLuckyPreviewCardProps {
  visibleOnMobile: boolean;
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
  visibleOnMobile,
  previewReady,
  frame,
  score,
  rank,
  imageSrc,
  variantMeta,
  onClick,
}: HeroLuckyPreviewCardProps) {
  const visibilityClass = visibleOnMobile ? "flex" : "hidden sm:flex";

  if (!previewReady) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden border-2 border-white/90 bg-[#fffcf9] text-[#261e3c] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:border-[#f7d78c] focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex-col`}
      >
        <div
          aria-hidden="true"
          className="h-[200px] sm:h-[184px] w-full bg-gradient-to-br from-[#ede9fe] via-[#f8f1fb] to-[#fff6ec] shrink-0"
        />
        <div className="px-4 py-3.5 flex flex-col gap-1.5 flex-1 justify-between bg-[#fffcf9]">
          <div className="h-5 opacity-0" aria-hidden="true" />
          <p className="font-serif text-[13px] sm:text-sm font-black leading-snug min-h-[2.6em] opacity-0">
            &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
          </p>
          <p className="text-xs font-extrabold text-[#9f2d5e]">
            오늘의 행운카드 · 4종 프레임 무료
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
        className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden p-[5px] bg-gradient-to-br from-[#f9edf2] via-[#f5eefb] to-[#fdf3eb] text-[#261e3c] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:ring-2 hover:ring-[#f7d78c] focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,transform] duration-200 flex-col`}
      >
        <div className="flex-1 rounded-[19px] bg-[#fffcf8] border border-[#f0dbe4] shadow-[inset_0_0_0_2px_rgba(181,72,114,0.05)] flex flex-col overflow-hidden">
          <div className="px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2 border-b border-[#efe1e8]">
            <span className="font-serif text-[11px] font-black text-[#261e3c] truncate">
              TO. 오늘의 나님에게
            </span>
            <span className="rounded-full bg-[#fdf2f7] text-[#9f2d5e] border border-[#f0dbe4] px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap shrink-0">
              ✦ 로즈 러브레터
            </span>
          </div>

          <div className="px-3 pt-2.5 pb-3 relative shrink-0">
            <div className="relative h-[156px] sm:h-[144px] w-full rounded-[12px] overflow-hidden border-2 border-white shadow-[0_8px_18px_rgba(159,45,94,0.16)] bg-[#f5edff]">
              <Image
                src={imageSrc}
                alt={`오늘의 행운카드 로즈 러브레터 ${rank.titleKo} ${variantMeta.label} 예시`}
                fill
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 640px) 92vw, 320px"
                quality={80}
                className="block object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
              />
              <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
            </div>
            {/* 로즈 왁스실 메달 */}
            <div
              aria-hidden="true"
              className="absolute bottom-0 left-6 w-10 h-10 rounded-full flex items-center justify-center shadow-[0_6px_14px_rgba(116,26,67,0.34)] z-10"
              style={{
                background:
                  "radial-gradient(circle at 32% 28%, #d46992 0%, #9f2d5e 62%, #741a43 100%)",
              }}
            >
              <div className="w-8 h-8 rounded-full border border-[#ffe8f0]/60 flex items-center justify-center text-[#fff7fa]">
                <span className="font-serif text-[12px] font-black leading-none tabular-nums">
                  {score}
                </span>
              </div>
            </div>
          </div>

          <div className="px-3.5 pb-3 pt-1 flex flex-col gap-1.5 flex-1 justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="font-serif text-base font-black leading-none text-[#9f2d5e] tabular-nums">
                {score}
                <span className="text-[11px] font-bold text-[#6a5f7d]">/100</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full ${rank.pillBg} px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap`}
              >
                ✦ {rank.titleKo}
              </span>
            </div>
            <p className="font-serif text-[13px] sm:text-sm font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
              &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
            </p>
            <p className="text-xs font-extrabold text-[#9f2d5e]">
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
        className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden p-2 bg-gradient-to-br from-[#eee4fc] via-[#fcebf4] to-[#fff1e8] text-[#261e3c] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:ring-2 hover:ring-[#f7d78c] focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,transform] duration-200 flex-col`}
      >
        <div className="flex-1 flex flex-col drop-shadow-[0_10px_16px_rgba(109,66,199,0.14)]">
          <HeroReceiptEdge />
          <div className="flex-1 bg-[#fffdf9] px-3.5 py-2 flex flex-col gap-2 justify-between">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-dashed border-[#dfd3f2]">
              <span className="font-mono text-[10px] font-black tracking-[0.08em] text-[#6d42c7] truncate">
                ✦ LUCKY RECEIPT
              </span>
              <span className="rounded-full bg-[#f5efff] text-[#4e3a8f] border border-[#dfd3f2] px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap shrink-0">
                ✦ 파스텔 영수증
              </span>
            </div>

            <div className="relative h-[146px] sm:h-[136px] w-full rounded-[10px] overflow-hidden border border-[#efe5f8] bg-[#f5edff] shrink-0">
              <Image
                src={imageSrc}
                alt={`오늘의 행운카드 파스텔 영수증 ${rank.titleKo} ${variantMeta.label} 예시`}
                fill
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 640px) 92vw, 320px"
                quality={80}
                className="block object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
              />
              <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
            </div>

            <div className="pt-1.5 border-t border-dashed border-[#dfd3f2] flex flex-col gap-1.5 flex-1 justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-lg font-black leading-none text-[#261e3c] tabular-nums">
                  {score}
                  <span className="text-[11px] font-bold text-[#6a5f7d]">/100</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full ${rank.pillBg} px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap`}
                >
                  ✦ {rank.titleKo}
                </span>
              </div>
              <p className="font-serif text-[13px] sm:text-sm font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
                &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
              </p>
              <p className="text-xs font-extrabold text-[#6d42c7]">
                오늘의 행운카드 · 파스텔 영수증
              </p>
            </div>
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
        className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden p-[5px] text-[#261e3c] shadow-[0_14px_36px_rgba(109,66,199,0.42)] hover:ring-2 hover:ring-[#f7d78c] focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,transform] duration-200 flex-col`}
        style={{
          background:
            "linear-gradient(135deg, #fde6f3 0%, #ddd6fe 28%, #bae6fd 56%, #fef3c7 82%, #fbcfe8 100%)",
        }}
      >
        <div
          className="flex-1 rounded-[19px] border border-white relative overflow-hidden flex flex-col justify-between"
          style={{
            background:
              "radial-gradient(circle at 20% 16%, rgba(255,255,255,0.92), transparent 46%), radial-gradient(circle at 84% 78%, rgba(244,182,226,0.34), transparent 46%), linear-gradient(168deg, #fcf8ff 0%, #fff4f9 52%, #f4f7ff 100%)",
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(125deg, transparent 22%, rgba(255,255,255,0.55) 34%, transparent 45%, rgba(216,180,254,0.16) 66%, transparent 78%)",
            }}
          />

          <div className="relative z-10 px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
            <span className="rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-[#fef08a] border border-[#f7d78c]/70 px-2.5 py-0.5 text-[10.5px] font-black tracking-wide whitespace-nowrap">
              ✨ 히든 포카
            </span>
            <span className="inline-flex items-baseline gap-0.5 rounded-lg bg-white/90 border border-[#e4d4fc] px-2 py-0.5 shrink-0">
              <strong className="font-serif text-[14px] font-black text-[#4e3a8f] leading-none tabular-nums">
                {score}
              </strong>
              <span className="text-[9px] font-black text-[#b54872]">PT</span>
            </span>
          </div>

          <div className="relative z-10 px-3 pt-0.5 shrink-0">
            <div
              className="w-full h-[156px] sm:h-[144px] rounded-t-[64px] rounded-b-[14px] p-[2.5px] shadow-[0_8px_18px_rgba(109,66,199,0.18)]"
              style={{
                background:
                  "linear-gradient(135deg, #fff 0%, #ddd6fe 36%, #fbcfe8 70%, #bae6fd 100%)",
              }}
            >
              <div className="relative w-full h-full rounded-t-[61px] rounded-b-[12px] overflow-hidden border border-white bg-[#f5edff]">
                <Image
                  src={imageSrc}
                  alt={`오늘의 행운카드 히든 포카 ${rank.titleKo} ${variantMeta.label} 예시`}
                  fill
                  loading="eager"
                  fetchPriority="high"
                  sizes="(max-width: 640px) 92vw, 320px"
                  quality={80}
                  className="block object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                />
                <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
              </div>
            </div>
          </div>

          <div className="relative z-10 px-3.5 py-3 flex flex-col gap-1.5 flex-1 justify-between">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full ${rank.pillBg} px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap`}
              >
                ✦ {rank.titleKo}
              </span>
              <span className="text-[10px] font-black tracking-wider text-[#6d42c7]">
                WISHCORE
              </span>
            </div>
            <p className="font-serif text-[13px] sm:text-sm font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
              &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
            </p>
            <p className="text-xs font-extrabold text-[#6d42c7]">
              오늘의 행운카드 · 진주 리본 포카
            </p>
          </div>
        </div>
      </button>
    );
  }

  // DEFAULT: "aurora" (문라이트 오로라 글래스)
  return (
    <button
      type="button"
      onClick={onClick}
      data-hero-lucky-frame="aurora"
      className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden border-2 border-white/90 bg-[#fffcf9] text-[#261e3c] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:border-[#f7d78c] focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex-col`}
    >
      <div className="relative h-[200px] sm:h-[184px] w-full overflow-hidden bg-[#f5edff] shrink-0">
        <Image
          src={imageSrc}
          alt={`오늘의 행운카드 오로라 글래스 ${rank.titleKo} ${variantMeta.label} 예시`}
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 640px) 92vw, 320px"
          quality={80}
          className="block object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
        />
        <span className="absolute top-2.5 left-2.5 z-10 rounded-full bg-[#1b1334]/80 text-white border border-white/30 px-2.5 py-1 text-[11px] font-extrabold backdrop-blur-xs">
          ✦ 오로라 글래스
        </span>
        <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
      </div>

      <div className="px-4 py-3.5 flex flex-col gap-1.5 flex-1 justify-between bg-[#fffcf9]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-serif text-xl font-black leading-none text-[#261e3c] tabular-nums">
            {score}
            <span className="text-xs font-bold text-[#6a5f7d]">/100</span>
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full ${rank.pillBg} px-2.5 py-0.5 text-[11px] font-black whitespace-nowrap`}
          >
            ✦ {rank.titleKo}
          </span>
        </div>
        <p className="font-serif text-[13px] sm:text-sm font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
          &ldquo;{preventKoreanWidow(rank.moodHeadline)}&rdquo;
        </p>
        <p className="text-xs font-extrabold text-[#9f2d5e]">
          오늘의 행운카드 · 오로라 글래스
        </p>
      </div>
    </button>
  );
}

export interface HeroSajuPreviewCardProps {
  visibleOnMobile: boolean;
  previewReady: boolean;
  frame: SajuFrameId;
  stemTheme: StemBgTheme;
  imageSrc: string;
  variant: StemBgVariant;
  variantMeta: { label: string; tier: "free" | "special" | "hidden" };
  onClick: () => void;
}

export function HeroSajuPreviewCard({
  visibleOnMobile,
  previewReady,
  frame,
  stemTheme,
  imageSrc,
  variant,
  variantMeta,
  onClick,
}: HeroSajuPreviewCardProps) {
  const visibilityClass = visibleOnMobile ? "flex" : "hidden sm:flex";
  const stemMeta = getStemEditorialMeta(stemTheme.stemHanja);
  const headline = `${stemTheme.stemLabelKo}의 기운이 담긴 나만의 사주 카드`;

  if (!previewReady) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden border-2 border-white/90 bg-[#fffcf9] text-[#261e3c] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:border-violet-200 focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex-col`}
      >
        <div
          aria-hidden="true"
          className="h-[200px] sm:h-[184px] w-full bg-gradient-to-br from-[#ede9fe] via-[#f8f1fb] to-[#fff6ec] shrink-0"
        />
        <div className="px-4 py-3.5 flex flex-col gap-1.5 flex-1 justify-between bg-[#fffcf9]">
          <div className="h-5 opacity-0" aria-hidden="true" />
          <p className="font-serif text-[13px] sm:text-sm font-black leading-snug min-h-[2.6em] opacity-0">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p className="text-xs font-extrabold text-[#4e3a8f]">
            내 사주 카드 · 오행 컬러 + 4기둥 무료
          </p>
        </div>
      </button>
    );
  }

  if (frame === "perfume") {
    return (
      <button
        type="button"
        onClick={onClick}
        data-hero-saju-frame="perfume"
        className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden p-[5px] bg-gradient-to-br from-[#f9f3ee] via-[#f5eef8] to-[#fdf6f0] text-[#261e3c] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:ring-2 hover:ring-[#f7d78c] focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,transform] duration-200 flex-col`}
      >
        <div className="flex-1 rounded-[15px] bg-[#fffdfb] border-[1.5px] border-[#261e3c] shadow-[inset_0_0_0_3px_#fffdfb,inset_0_0_0_4px_rgba(38,30,60,0.18)] flex flex-col overflow-hidden">
          <div className="px-3.5 pt-2.5 pb-1.5 border-b border-[#261e3c]/15 flex items-center justify-between gap-2">
            <span className="font-serif text-[10px] font-black tracking-[0.12em] text-[#261e3c] truncate">
              EAU DE SAJU · NO.{stemMeta.stemNo}
            </span>
            <span className="rounded-full bg-[#261e3c] text-[#fffdfb] px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap shrink-0">
              ✦ 향수 라벨
            </span>
          </div>

          <div className="px-3 pt-2.5 shrink-0">
            <div className="relative h-[150px] sm:h-[140px] w-full rounded-[6px] overflow-hidden border border-[#261e3c]/18 bg-[#f5edff]">
              <Image
                src={imageSrc}
                alt={`내 사주 카드 향수 라벨 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
                fill
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 640px) 92vw, 320px"
                quality={80}
                className="block object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
              />
              <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
            </div>
          </div>

          <div className="px-3.5 py-3 flex flex-col gap-1.5 flex-1 justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="font-serif text-[10px] font-bold tracking-[0.12em] text-[#9f2d5e] truncate">
                {stemMeta.perfumeTitle}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap shrink-0 ${
                  ELEMENT_BADGE_STYLES[stemTheme.element].soft
                }`}
              >
                {stemTheme.stemLabelKo}
              </span>
            </div>
            <p className="font-serif text-[13px] sm:text-sm font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
              &ldquo;{preventKoreanWidow(headline)}&rdquo;
            </p>
            <p className="text-xs font-extrabold text-[#4e3a8f]">
              내 사주 카드 · 시그니처 향수 라벨
            </p>
          </div>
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
        className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden border-2 border-white bg-gradient-to-b from-[#fdf7f8] via-[#f6effd] to-[#fff9f2] text-[#261e3c] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:border-[#f7d78c] focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex-col`}
      >
        <div className="bg-gradient-to-r from-[#4e3a8f] via-[#7c47c9] to-[#c1507e] text-white px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <p className="text-[8.5px] font-extrabold tracking-[0.14em] text-white/85">
              DALTO DESTINY ID
            </p>
            <p className="font-serif text-[12px] font-black leading-tight truncate">
              ✦ 사주 여권
            </p>
          </div>
          <span className="rounded-full bg-white/20 border border-white/45 px-2.5 py-0.5 text-[10px] font-black whitespace-nowrap shrink-0">
            {stemTheme.stemHanja}
            {stemMeta.elementHanja} · ID
          </span>
        </div>

        <div className="px-3 pt-2.5 shrink-0">
          <div className="relative h-[146px] sm:h-[136px] w-full rounded-[12px] overflow-hidden border-2 border-white shadow-[0_8px_18px_rgba(78,58,143,0.14)] bg-[#f5edff]">
            <Image
              src={imageSrc}
              alt={`내 사주 카드 사주 여권 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
              fill
              loading="eager"
              fetchPriority="high"
              sizes="(max-width: 640px) 92vw, 320px"
              quality={80}
              className="block object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
            />
            <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
          </div>
        </div>

        <div className="px-3.5 py-3 flex flex-col gap-1.5 flex-1 justify-between">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${
                ELEMENT_BADGE_STYLES[stemTheme.element].soft
              }`}
            >
              {stemTheme.stemLabelKo} · {stemTheme.themeLabel}
            </span>
            <span className="font-mono text-[9.5px] font-bold text-[#6a5f7d] truncate">
              P&lt;DALTO&lt;&lt;{stemMeta.engCode}
            </span>
          </div>
          <p className="font-serif text-[13px] sm:text-sm font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p className="text-xs font-extrabold text-[#4e3a8f]">
            내 사주 카드 · 달토 사주 여권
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
        className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden p-[5px] text-[#261e3c] shadow-[0_14px_36px_rgba(109,66,199,0.42)] hover:ring-2 hover:ring-[#f7d78c] focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,transform] duration-200 flex-col`}
        style={{
          background:
            "linear-gradient(135deg, #bae6fd 0%, #ddd6fe 28%, #fbcfe8 56%, #fef3c7 84%, #a7f3d0 100%)",
        }}
      >
        <div
          className="flex-1 rounded-[19px] border border-white relative overflow-hidden flex flex-col justify-between"
          style={{
            background:
              "radial-gradient(circle at 18% 14%, rgba(255,255,255,0.92), transparent 45%), radial-gradient(circle at 86% 84%, rgba(196,181,253,0.34), transparent 46%), linear-gradient(166deg, #faf6ff 0%, #fff4fa 50%, #f1f7ff 100%)",
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(125deg, transparent 22%, rgba(255,255,255,0.55) 34%, transparent 45%, rgba(186,230,253,0.18) 66%, transparent 78%)",
            }}
          />

          <div className="relative z-10 px-3.5 pt-2.5 pb-1.5 flex items-center justify-between gap-2">
            <span className="rounded-full bg-gradient-to-r from-[#1b1334] to-[#5b3cc4] text-[#fde68a] border border-[#f7d78c]/80 px-2.5 py-0.5 text-[10px] font-black tracking-wide whitespace-nowrap">
              ✦ 히든 오팔
            </span>
            <span className="text-[10.5px] font-black text-[#4e3a8f] whitespace-nowrap">
              {stemTheme.stemLabelKo}({stemTheme.stemHanja}) · #{variant}
            </span>
          </div>

          <div className="relative z-10 px-3 pt-0.5 shrink-0">
            <div
              className="w-full h-[156px] sm:h-[144px] p-[2.5px] rounded-[14px] shadow-[0_8px_18px_rgba(109,66,199,0.16)]"
              style={{
                background:
                  "linear-gradient(135deg, #a7f3d0, #c4b5fd, #f9a8d4, #fde68a)",
              }}
            >
              <div className="relative w-full h-full rounded-[12px] overflow-hidden border border-white bg-[#f5edff]">
                <Image
                  src={imageSrc}
                  alt={`내 사주 카드 히든 오팔 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
                  fill
                  loading="eager"
                  fetchPriority="high"
                  sizes="(max-width: 640px) 92vw, 320px"
                  quality={80}
                  className="block object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                />
                <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
              </div>
            </div>
          </div>

          <div className="relative z-10 px-3.5 py-3 flex flex-col gap-1.5 flex-1 justify-between">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${
                  ELEMENT_BADGE_STYLES[stemTheme.element].soft
                }`}
              >
                {stemTheme.stemLabelKo} · {stemTheme.themeLabel}
              </span>
              <span className="text-[9.5px] font-black tracking-wider text-[#4e3a8f]">
                OPAL EDITION
              </span>
            </div>
            <p className="font-serif text-[13px] sm:text-sm font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
              &ldquo;{preventKoreanWidow(headline)}&rdquo;
            </p>
            <p className="text-xs font-extrabold text-[#4e3a8f]">
              내 사주 카드 · 진주 오팔 보석함
            </p>
          </div>
        </div>
      </button>
    );
  }

  // DEFAULT: "personalColor" (오행 퍼스널 컬러)
  return (
    <button
      type="button"
      onClick={onClick}
      data-hero-saju-frame="personalColor"
      className={`${visibilityClass} group text-left rounded-[24px] overflow-hidden border-2 border-white/90 bg-[#fffcf9] text-[#261e3c] shadow-[0_14px_34px_rgba(12,8,30,0.4)] hover:border-violet-200 focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex-col`}
    >
      <div className="relative h-[200px] sm:h-[184px] w-full overflow-hidden bg-[#f5edff] shrink-0">
        <Image
          src={imageSrc}
          alt={`내 사주 카드 퍼스널 컬러 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 640px) 92vw, 320px"
          quality={80}
          className="block object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
        />
        <span className="absolute top-2.5 left-2.5 z-10 rounded-full bg-[#fffcf9]/95 text-[#9f2d5e] border border-[#f5d0e3] px-2.5 py-1 text-[11px] font-extrabold">
          ✦ 퍼스널 컬러
        </span>
        <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
      </div>

      <div className="px-4 py-3.5 flex flex-col gap-1.5 flex-1 justify-between bg-[#fffcf9]">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${
              ELEMENT_BADGE_STYLES[stemTheme.element].soft
            }`}
          >
            {stemTheme.stemLabelKo} · {stemTheme.themeLabel}
          </span>
          <div className="flex items-center gap-1" aria-hidden="true">
            {PERSONAL_SWATCH_ORDER.map((hex) => (
              <span
                key={hex}
                className="w-3 h-3 rounded-full border border-white shadow-2xs"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>
        <p className="font-serif text-[13px] sm:text-sm font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
          &ldquo;{preventKoreanWidow(headline)}&rdquo;
        </p>
        <p className="text-xs font-extrabold text-[#4e3a8f]">
          내 사주 카드 · 퍼스널 컬러
        </p>
      </div>
    </button>
  );
}
