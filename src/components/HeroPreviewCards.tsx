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
      className={`absolute bottom-1.5 right-1.5 z-10 rounded-full px-1.5 sm:px-2 py-0.5 text-[7.5px] sm:text-[9px] font-extrabold backdrop-blur-xs max-w-[90%] truncate ${
        tier === "hidden"
          ? "bg-[#1b1334]/85 text-[#f7d78c] border border-[#f7d78c]/55"
          : "bg-[#1b1334]/78 text-white border border-white/30"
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
    "group relative w-full aspect-[9/16] text-left rounded-[20px] sm:rounded-[26px] overflow-hidden shadow-[0_14px_34px_rgba(12,8,30,0.42)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex flex-col";

  if (!previewReady) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${cardBase} border-2 border-white/90 bg-[#f8effa] text-[#261e3c] p-2 sm:p-2.5 justify-between`}
      >
        <div
          aria-hidden="true"
          className="w-full aspect-[4/3] rounded-[12px] bg-gradient-to-br from-[#ede9fe] via-[#f8f1fb] to-[#fff6ec] mt-4"
        />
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
        className={`${cardBase} p-[4px] sm:p-[6px] bg-gradient-to-br from-[#f9edf2] via-[#f5eefb] to-[#fdf3eb] text-[#261e3c] hover:ring-2 hover:ring-[#f7d78c]/70`}
      >
        <div className="flex-1 min-h-0 rounded-[16px] sm:rounded-[20px] bg-[#fffcf8] border border-[#f0dbe4] shadow-[inset_0_0_0_2px_rgba(181,72,114,0.05)] px-2 sm:px-3 py-2 sm:py-3 flex flex-col justify-between gap-1.5 sm:gap-2 overflow-hidden">
          <div className="flex items-center justify-between gap-1 pb-1 border-b border-[#efe1e8] shrink-0">
            <span className="font-serif text-[8.5px] sm:text-[10.5px] font-black text-[#261e3c] truncate">
              TO. 오늘의 나
            </span>
            <span className="rounded-full bg-[#fdf2f7] text-[#9f2d5e] border border-[#f0dbe4] px-1.5 py-0.5 text-[7.5px] sm:text-[9px] font-extrabold whitespace-nowrap shrink-0">
              ✦ 러브레터
            </span>
          </div>

          {/* 4:3 비율 고정으로 좌우 토끼 잘림 원천 방지 */}
          <div className="relative pb-2.5 shrink-0">
            <div className="relative w-full aspect-[4/3] rounded-[10px] sm:rounded-[12px] overflow-hidden border-2 border-white shadow-[0_6px_16px_rgba(159,45,94,0.16)] bg-[#f5edff]">
              <Image
                src={imageSrc}
                alt={`오늘의 행운카드 로즈 러브레터 ${rank.titleKo} ${variantMeta.label} 예시`}
                fill
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 640px) 46vw, 240px"
                quality={80}
                className="block object-cover object-[50%_42%]"
              />
              <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
            </div>
            <div
              aria-hidden="true"
              className="absolute bottom-0 left-1/2 -translate-x-1/2 w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shadow-[0_4px_12px_rgba(116,26,67,0.34)] z-10"
              style={{
                background:
                  "radial-gradient(circle at 32% 28%, #d46992 0%, #9f2d5e 62%, #741a43 100%)",
              }}
            >
              <div className="w-5 h-5 sm:w-7 sm:h-7 rounded-full border border-[#ffe8f0]/60 flex items-center justify-center text-[#fff7fa]">
                <span className="font-serif text-[9px] sm:text-[11px] font-black leading-none tabular-nums">
                  {score}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1 sm:gap-1.5 shrink-0">
            <div className="flex items-center justify-between gap-1">
              <span className="font-serif text-[13px] sm:text-base font-black leading-none text-[#9f2d5e] tabular-nums">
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
            <div className="hidden sm:block rounded-lg bg-[#fdf4f8] border border-[#f3dce7] px-2 py-1 text-[9.5px] font-bold text-[#6a5f7d] truncate">
              P.S. {rank.subtitleKo} · 오늘의 행운 편지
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
        className={`${cardBase} p-1.5 sm:p-2.5 bg-gradient-to-br from-[#eee4fc] via-[#fcebf4] to-[#fff1e8] text-[#261e3c] hover:ring-2 hover:ring-[#f7d78c]/70`}
      >
        <div className="flex-1 min-h-0 flex flex-col drop-shadow-[0_8px_14px_rgba(109,66,199,0.14)]">
          <HeroReceiptEdge />
          <div className="flex-1 min-h-0 bg-[#fffdf9] px-2 sm:px-3 py-1.5 sm:py-2.5 flex flex-col justify-between gap-1.5 overflow-hidden">
            <div className="flex items-center justify-between gap-1 pb-1 border-b border-dashed border-[#dfd3f2] shrink-0">
              <span className="font-mono text-[7.5px] sm:text-[9.5px] font-black tracking-[0.06em] text-[#6d42c7] truncate">
                ✦ LUCKY RECEIPT
              </span>
              <span className="rounded-full bg-[#f5efff] text-[#4e3a8f] border border-[#dfd3f2] px-1.5 py-0.5 text-[7.5px] sm:text-[9px] font-extrabold whitespace-nowrap shrink-0">
                영수증
              </span>
            </div>

            {/* 4:3 비율 고정으로 좌우 토끼 잘림 원천 방지 */}
            <div className="relative w-full aspect-[4/3] rounded-[8px] sm:rounded-[10px] overflow-hidden border border-[#efe5f8] bg-[#f5edff] shrink-0">
              <Image
                src={imageSrc}
                alt={`오늘의 행운카드 파스텔 영수증 ${rank.titleKo} ${variantMeta.label} 예시`}
                fill
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 640px) 46vw, 240px"
                quality={80}
                className="block object-cover object-[50%_42%]"
              />
              <div className="absolute top-1 right-1 rounded-md bg-[#fffdf9]/92 border border-[#b54872] px-1 py-0.5 text-center text-[#b54872] rotate-[4deg]">
                <p className="font-serif text-[8px] sm:text-[10px] font-black leading-none tabular-nums">
                  {score}점
                </p>
              </div>
              <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
            </div>

            <div className="hidden sm:flex flex-col gap-1 text-[9.5px] border-b border-dashed border-[#dfd3f2] pb-1.5 shrink-0">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#6a5f7d]">오늘의 캐릭터</span>
                <strong className="font-black text-[#261e3c]">
                  ✦ {rank.rank}위 {rank.titleKo}
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#6a5f7d]">일진 등급</span>
                <strong className="font-black text-[#6d42c7]">{rank.subtitleKo}</strong>
              </div>
            </div>

            <div className="pt-1 sm:pt-0 border-t sm:border-t-0 border-dashed border-[#dfd3f2] flex flex-col gap-1 shrink-0">
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[13px] sm:text-base font-black leading-none text-[#261e3c] tabular-nums">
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
              <p className="text-[8px] sm:text-[10px] font-extrabold text-[#6d42c7] truncate">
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
        className={`${cardBase} p-[4px] sm:p-[5px] text-[#261e3c] hover:ring-2 hover:ring-[#f7d78c]/70`}
        style={{
          background:
            "linear-gradient(135deg, #fde6f3 0%, #ddd6fe 28%, #bae6fd 56%, #fef3c7 82%, #fbcfe8 100%)",
        }}
      >
        <div
          className="flex-1 min-h-0 rounded-[16px] sm:rounded-[21px] border border-white relative overflow-hidden px-2 sm:px-3 py-2 sm:py-3 flex flex-col justify-between gap-1.5 sm:gap-2"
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

          <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
            <span className="rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-[#fef08a] border border-[#f7d78c]/70 px-1.5 sm:px-2 py-0.5 text-[8px] sm:text-[9.5px] font-black tracking-wide whitespace-nowrap">
              ✨ 히든 포카
            </span>
            <span className="inline-flex items-baseline gap-0.5 rounded-md bg-white/90 border border-[#e4d4fc] px-1.5 py-0.5 shrink-0">
              <strong className="font-serif text-[10.5px] sm:text-[13px] font-black text-[#4e3a8f] leading-none tabular-nums">
                {score}
              </strong>
              <span className="text-[7px] sm:text-[8.5px] font-black text-[#b54872]">
                PT
              </span>
            </span>
          </div>

          {/* 4:3 완만한 아치 프레임으로 귀·측면 잘림 방지 */}
          <div className="relative z-10 shrink-0">
            <div
              className="w-full aspect-[4/3] rounded-t-[24px] sm:rounded-t-[38px] rounded-b-[11px] p-[2px] shadow-[0_6px_16px_rgba(109,66,199,0.16)]"
              style={{
                background:
                  "linear-gradient(135deg, #fff 0%, #ddd6fe 36%, #fbcfe8 70%, #bae6fd 100%)",
              }}
            >
              <div className="relative w-full h-full rounded-t-[22px] sm:rounded-t-[36px] rounded-b-[9px] overflow-hidden border border-white bg-[#f5edff]">
                <Image
                  src={imageSrc}
                  alt={`오늘의 행운카드 히든 포카 ${rank.titleKo} ${variantMeta.label} 예시`}
                  fill
                  loading="eager"
                  fetchPriority="high"
                  sizes="(max-width: 640px) 46vw, 240px"
                  quality={80}
                  className="block object-cover object-[50%_42%]"
                />
                <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
              </div>
            </div>
          </div>

          <div className="relative z-10 rounded-[12px] sm:rounded-[14px] bg-white/86 border border-white px-2 sm:px-2.5 py-1.5 sm:py-2 flex flex-col gap-1 shrink-0 shadow-2xs">
            <div className="flex items-center justify-between gap-1">
              <span
                className={`inline-flex items-center gap-0.5 rounded-full ${rank.pillBg} px-1.5 sm:px-2 py-0.5 text-[8px] sm:text-[10px] font-black whitespace-nowrap`}
              >
                ✦ {rank.titleKo}
              </span>
              <span className="text-[7.5px] sm:text-[9px] font-black tracking-wider text-[#6d42c7] truncate">
                WISHCORE
              </span>
            </div>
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

  // DEFAULT: "aurora" (FL1 문라이트 오로라 글래스 9:16)
  return (
    <button
      type="button"
      onClick={onClick}
      data-hero-lucky-frame="aurora"
      className={`${cardBase} border-2 border-white/90 bg-[#f8effa] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60 p-2 sm:p-2.5 justify-between`}
    >
      {/* Ambient blurred full-bleed aura */}
      <Image
        src={imageSrc}
        alt=""
        fill
        aria-hidden="true"
        sizes="(max-width: 640px) 180px, 260px"
        quality={35}
        className="object-cover scale-125 blur-[18px] saturate-125 brightness-105 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#40266c]/24 via-transparent to-[#2a184e]/26"
      />

      {/* Feathered 4:3 hero illustration over blurred 9:16 aurora backdrop */}
      <div
        className="pointer-events-none absolute inset-x-0 top-[12%] sm:top-[13%] w-full aspect-[4/3]"
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, black 12%, black 82%, transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 12%, black 82%, transparent 100%)",
        }}
      >
        <Image
          src={imageSrc}
          alt={`오늘의 행운카드 오로라 글래스 ${rank.titleKo} ${variantMeta.label} 예시`}
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 640px) 46vw, 240px"
          quality={82}
          className="block object-cover object-[50%_42%]"
        />
      </div>

      {/* Top pill & tier badge */}
      <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
        <span className="rounded-full bg-[#26184a]/65 backdrop-blur-md border border-white/40 text-white px-2 py-0.5 text-[7.5px] sm:text-[9.5px] font-extrabold whitespace-nowrap">
          ✦ 오로라 글래스
        </span>
        <span
          className={`rounded-full px-1.5 py-0.5 text-[7.5px] sm:text-[9px] font-extrabold backdrop-blur-xs truncate ${
            variantMeta.tier === "hidden"
              ? "bg-[#1b1334]/85 text-[#f7d78c] border border-[#f7d78c]/55"
              : "bg-[#1b1334]/70 text-white border border-white/30"
          }`}
        >
          {variantMeta.tier === "hidden" ? "✨ 히든" : "✦ 스페셜"}
        </span>
      </div>

      {/* Bottom Liquid Frosted Glass Sheet */}
      <div className="relative z-20 rounded-[14px] sm:rounded-[18px] bg-[#fffcfa]/90 backdrop-blur-md border border-white/95 shadow-[0_10px_24px_rgba(48,26,84,0.2)] px-2 sm:px-3 py-2 sm:py-3 flex flex-col gap-1 sm:gap-1.5 shrink-0">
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
    "group relative w-full aspect-[9/16] text-left rounded-[20px] sm:rounded-[26px] overflow-hidden shadow-[0_14px_34px_rgba(12,8,30,0.42)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f7d78c] transition-[box-shadow,border-color] duration-200 flex flex-col";
  const stemMeta = getStemEditorialMeta(stemTheme.stemHanja);
  const headline = `${stemTheme.stemLabelKo}의 기운이 담긴 사주 카드`;

  if (!previewReady) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${cardBase} border-2 border-white/90 bg-gradient-to-br from-[#fdf8f5] via-[#f7effc] to-[#fffaf4] text-[#261e3c] p-2 sm:p-2.5 justify-between`}
      >
        <div
          aria-hidden="true"
          className="w-full aspect-[4/3] rounded-[12px] bg-gradient-to-br from-[#ede9fe] via-[#f8f1fb] to-[#fff6ec] mt-4"
        />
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
        className={`${cardBase} border-2 border-white/85 bg-[#1e1538] text-white hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60 p-2 sm:p-2.5 justify-between`}
      >
        {/* Ambient blurred full-bleed aura */}
        <Image
          src={imageSrc}
          alt=""
          fill
          aria-hidden="true"
          sizes="(max-width: 640px) 180px, 260px"
          quality={35}
          className="object-cover scale-125 blur-[18px] saturate-125 brightness-[0.8] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{
            background:
              "linear-gradient(180deg, rgba(30,20,56,0.48) 0%, transparent 25%, transparent 48%, #21153e 92%)",
          }}
        />

        {/* Feathered 4:3 hero illustration over blurred 9:16 dream cover backdrop */}
        <div
          className="pointer-events-none absolute inset-x-0 top-[12%] sm:top-[13%] w-full aspect-[4/3] z-[2]"
          style={{
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0%, black 14%, black 78%, transparent 100%)",
            maskImage:
              "linear-gradient(to bottom, transparent 0%, black 14%, black 78%, transparent 100%)",
          }}
        >
          <Image
            src={imageSrc}
            alt={`내 사주 카드 드림 매거진 커버 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
            fill
            loading="eager"
            fetchPriority="high"
            sizes="(max-width: 640px) 46vw, 240px"
            quality={82}
            className="block object-cover object-[50%_42%]"
          />
        </div>

        {/* Bottom plum editorial scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[54%] z-[3]"
          style={{
            background:
              "linear-gradient(180deg, transparent 0%, rgba(33,21,62,0.74) 34%, rgba(33,21,62,0.96) 86%)",
          }}
        />

        {/* Top Editorial Masthead */}
        <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
          <span className="font-serif text-[7px] sm:text-[9px] font-black tracking-[0.12em] text-white/92 truncate">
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
            <span
              className={`rounded-full px-1.5 py-0.5 text-[7px] sm:text-[8.5px] font-extrabold backdrop-blur-xs whitespace-nowrap shrink-0 ${
                variantMeta.tier === "hidden"
                  ? "bg-[#1b1334]/85 text-[#f7d78c] border border-[#f7d78c]/55"
                  : "bg-white/15 text-white border border-white/30"
              }`}
            >
              {variantMeta.tier === "hidden" ? "✨ 히든" : "✦ 스페셜"}
            </span>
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
        className={`${cardBase} border-2 border-white bg-gradient-to-b from-[#fdf7f8] via-[#f6effd] to-[#fff9f2] text-[#261e3c] hover:border-[#f7d78c] hover:ring-2 hover:ring-[#f7d78c]/60`}
      >
        <div className="bg-gradient-to-r from-[#4e3a8f] via-[#7c47c9] to-[#c1507e] text-white px-2.5 sm:px-3 py-1.5 sm:py-2 flex items-center justify-between gap-1 shrink-0">
          <div className="min-w-0">
            <p className="text-[6.5px] sm:text-[8px] font-extrabold tracking-[0.12em] text-white/85 truncate">
              DALTO DESTINY ID
            </p>
            <p className="font-serif text-[10px] sm:text-[12px] font-black leading-tight truncate">
              ✦ 사주 여권
            </p>
          </div>
          <span className="rounded-full bg-white/20 border border-white/45 px-1.5 sm:px-2 py-0.5 text-[8px] sm:text-[9.5px] font-black whitespace-nowrap shrink-0">
            {stemTheme.stemHanja}
            {stemMeta.elementHanja}
          </span>
        </div>

        <div className="flex-1 min-h-0 px-2 sm:px-3 py-2 sm:py-2.5 flex flex-col justify-between gap-1.5 sm:gap-2">
          {/* 4:3 비율 고정으로 좌우 토끼 잘림 원천 방지 */}
          <div className="relative w-full aspect-[4/3] rounded-[10px] sm:rounded-[12px] overflow-hidden border-2 border-white shadow-[0_6px_16px_rgba(78,58,143,0.14)] bg-[#f5edff] shrink-0">
            <Image
              src={imageSrc}
              alt={`내 사주 카드 사주 여권 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
              fill
              loading="eager"
              fetchPriority="high"
              sizes="(max-width: 640px) 46vw, 240px"
              quality={80}
              className="block object-cover object-[50%_42%]"
            />
            <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
          </div>

          <div className="hidden sm:grid grid-cols-2 gap-1.5 shrink-0">
            <div className="rounded-lg bg-white/92 border border-[#ede2f4] px-2 py-1">
              <p className="text-[7.5px] font-bold text-[#6a5f7d]">타고난 물상</p>
              <p className="text-[9.5px] font-black text-[#261e3c] truncate">
                {stemTheme.themeLabel}
              </p>
            </div>
            <div className="rounded-lg bg-white/92 border border-[#ede2f4] px-2 py-1">
              <p className="text-[7.5px] font-bold text-[#6a5f7d]">일간 코드</p>
              <p className="text-[9.5px] font-black text-[#4e3a8f] truncate">
                {stemTheme.stemLabelKo} ({stemTheme.stemHanja})
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1 shrink-0">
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
        className={`${cardBase} p-[4px] sm:p-[5px] text-[#261e3c] hover:ring-2 hover:ring-[#f7d78c]/70`}
        style={{
          background:
            "linear-gradient(135deg, #bae6fd 0%, #ddd6fe 28%, #fbcfe8 56%, #fef3c7 84%, #a7f3d0 100%)",
        }}
      >
        <div
          className="flex-1 min-h-0 rounded-[16px] sm:rounded-[21px] border border-white relative overflow-hidden px-2 sm:px-3 py-2 sm:py-3 flex flex-col justify-between gap-1.5 sm:gap-2"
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

          <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
            <span className="rounded-full bg-gradient-to-r from-[#1b1334] to-[#5b3cc4] text-[#fde68a] border border-[#f7d78c]/80 px-1.5 sm:px-2 py-0.5 text-[7.5px] sm:text-[9.5px] font-black tracking-wide whitespace-nowrap">
              ✦ 히든 오팔
            </span>
            <span className="text-[8px] sm:text-[9.5px] font-black text-[#4e3a8f] whitespace-nowrap shrink-0">
              {stemTheme.stemHanja} · #{variant}
            </span>
          </div>

          {/* 4:3 비율 고정으로 좌우 토끼 잘림 원천 방지 */}
          <div className="relative z-10 shrink-0">
            <div
              className="w-full aspect-[4/3] p-[2px] rounded-[11px] sm:rounded-[13px] shadow-[0_6px_16px_rgba(109,66,199,0.16)]"
              style={{
                background:
                  "linear-gradient(135deg, #a7f3d0, #c4b5fd, #f9a8d4, #fde68a)",
              }}
            >
              <div className="relative w-full h-full rounded-[9px] sm:rounded-[11px] overflow-hidden border border-white bg-[#f5edff]">
                <Image
                  src={imageSrc}
                  alt={`내 사주 카드 히든 오팔 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
                  fill
                  loading="eager"
                  fetchPriority="high"
                  sizes="(max-width: 640px) 46vw, 240px"
                  quality={80}
                  className="block object-cover object-[50%_42%]"
                />
                <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
              </div>
            </div>
          </div>

          <div className="relative z-10 hidden sm:grid grid-cols-4 gap-1 shrink-0">
            {["년주", "월주", "일주 ★", "시주"].map((pillar, idx) => (
              <div
                key={pillar}
                className={`rounded-lg border px-1 py-1 text-center ${
                  idx === 2
                    ? "bg-gradient-to-b from-[#f3e8ff] to-[#fdf2f8] border-[#b54872]"
                    : "bg-white/88 border-[#e4d4fc]"
                }`}
              >
                <p className="text-[7px] font-extrabold text-[#6a5f7d] truncate">
                  {pillar}
                </p>
                <p className="font-serif text-[10px] font-black text-[#261e3c]">
                  {idx === 2 ? stemTheme.stemHanja : "✦"}
                </p>
              </div>
            ))}
          </div>

          <div className="relative z-10 flex flex-col gap-1 shrink-0">
            <div className="flex items-center justify-between gap-1">
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-1.5 sm:px-2 py-0.5 text-[8px] sm:text-[10px] font-extrabold whitespace-nowrap truncate ${
                  ELEMENT_BADGE_STYLES[stemTheme.element].soft
                }`}
              >
                {stemTheme.stemLabelKo} · {stemTheme.themeLabel}
              </span>
              <span className="text-[7.5px] sm:text-[9px] font-black tracking-wider text-[#4e3a8f] shrink-0">
                OPAL
              </span>
            </div>
            <p className="font-serif text-[10px] sm:text-[12.5px] font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
              &ldquo;{preventKoreanWidow(headline)}&rdquo;
            </p>
            <p className="text-[8px] sm:text-[10px] font-extrabold text-[#4e3a8f] truncate">
              내 사주 카드 · 진주 오팔 보석함
            </p>
          </div>
        </div>
      </button>
    );
  }

  // DEFAULT: "personalColor" (FS1 오행 퍼스널 컬러 9:16)
  return (
    <button
      type="button"
      onClick={onClick}
      data-hero-saju-frame="personalColor"
      className={`${cardBase} border-2 border-white/90 bg-gradient-to-br from-[#fdf8f5] via-[#f7effc] to-[#fffaf4] text-[#261e3c] hover:border-violet-200 hover:ring-2 hover:ring-violet-200/60 p-1.5 sm:p-2`}
    >
      <div className="flex-1 min-h-0 rounded-[15px] sm:rounded-[19px] bg-white/90 border border-white px-2 sm:px-2.5 py-2 sm:py-3 flex flex-col justify-between gap-1.5 sm:gap-2 shadow-[0_6px_16px_rgba(78,58,143,0.06)] overflow-hidden">
        <div className="flex items-center justify-between gap-1 shrink-0">
          <span className="rounded-full bg-[#fffcf9] text-[#9f2d5e] border border-[#f5d0e3] px-1.5 sm:px-2 py-0.5 text-[7.5px] sm:text-[9.5px] font-black whitespace-nowrap">
            ✦ 퍼스널 컬러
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

        {/* 4:3 비율 고정으로 좌우 토끼 잘림 원천 방지 */}
        <div className="relative w-full aspect-[4/3] rounded-[10px] sm:rounded-[12px] overflow-hidden border border-white shadow-xs bg-[#f5edff] shrink-0">
          <Image
            src={imageSrc}
            alt={`내 사주 카드 퍼스널 컬러 ${stemTheme.themeLabel} ${variantMeta.label} 예시`}
            fill
            loading="eager"
            fetchPriority="high"
            sizes="(max-width: 640px) 46vw, 240px"
            quality={80}
            className="block object-cover object-[50%_42%]"
          />
          <VariantBadge tier={variantMeta.tier} label={variantMeta.label} />
        </div>

        {/* 5 Personal Color Swatches */}
        <div
          className="flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg bg-white border border-[#ede4f5] py-1 sm:py-1.5 px-1.5 shrink-0"
          aria-hidden="true"
        >
          {PERSONAL_SWATCH_ORDER.map((hex) => (
            <span
              key={hex}
              className="w-3 h-3 sm:w-4 sm:h-4 rounded-full border-[1.5px] border-white shadow-2xs"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>

        <div className="flex flex-col gap-1 shrink-0">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-1.5 sm:px-2 py-0.5 text-[8px] sm:text-[10px] font-extrabold whitespace-nowrap truncate ${
                ELEMENT_BADGE_STYLES[stemTheme.element].soft
              }`}
            >
              {stemTheme.emoji} {stemTheme.stemLabelKo} · {stemTheme.themeLabel}
            </span>
          </div>
          <p className="font-serif text-[10px] sm:text-[12.5px] font-black leading-snug text-[#261e3c] break-keep text-balance line-clamp-2 min-h-[2.6em]">
            &ldquo;{preventKoreanWidow(headline)}&rdquo;
          </p>
          <p className="text-[8px] sm:text-[10px] font-extrabold text-[#4e3a8f] truncate">
            내 사주 카드 · 오행 퍼스널 컬러
          </p>
        </div>
      </div>
    </button>
  );
}
