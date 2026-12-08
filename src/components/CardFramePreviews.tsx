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

function PearlBowSvg({ className = "w-16 h-7" }: { className?: string }) {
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
      <polygon points={pts.join(" ")} fill="#fffdf9" />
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
      className="w-[116px] h-[15px]"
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

export function LockClockOverlay({
  dateText,
  topClass = "top-[46px]",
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
        className={`${shellSize} rounded-[26px] relative overflow-hidden select-none shadow-[0_22px_50px_rgba(159,45,94,0.18)] bg-gradient-to-br from-[#f9edf2] via-[#f5eefb] to-[#fdf3eb] p-2.5 flex transition-all duration-300`}
      >
        {is916 && showLockClock && (
          <LockClockOverlay
            dateText={todayStory.todayDateShort}
            topClass="top-[56px]"
            tone="dark"
          />
        )}
        <div className="flex-1 rounded-[19px] bg-[#fffcf8] border border-[#f0dbe4] px-3.5 py-3 flex flex-col justify-between shadow-[inset_0_0_0_3px_rgba(181,72,114,0.05)]">
          {/* Header */}
          <div className="flex items-center justify-between pb-1.5 border-b border-[#efe1e8]">
            <span className="font-serif text-[11px] font-black text-[#261e3c] truncate">
              TO. {report.input.name || "오늘의 나"}님에게
            </span>
            <span className="text-[9px] font-extrabold tracking-wider text-[#9f2d5e] shrink-0">
              {todayStory.todayDateShort}
            </span>
          </div>

          {/* Photo + Wax Seal */}
          <div className="relative pb-3">
            <div
              className={`relative ${
                is916
                  ? "w-full h-[188px]"
                  : "w-full max-w-[240px] mx-auto h-[164px]"
              } rounded-[12px] overflow-hidden border-2 border-white shadow-[0_8px_20px_rgba(159,45,94,0.14)]`}
            >
              <Image
                src={imageSrc}
                alt={`${todayRank.titleKo} 달토 일러스트`}
                fill
                sizes="(max-width: 640px) 280px, 320px"
                quality={82}
                className="object-cover object-[50%_42%]"
              />
            </div>
            {/* Dusty Rose Wax Seal */}
            <div
              className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-[46px] h-[46px] rounded-full flex items-center justify-center shadow-[0_6px_14px_rgba(116,26,67,0.34)]"
              style={{
                background:
                  "radial-gradient(circle at 32% 28%, #d46992 0%, #9f2d5e 62%, #741a43 100%)",
              }}
            >
              <div className="w-[36px] h-[36px] rounded-full border border-[#ffe8f0]/55 flex flex-col items-center justify-center text-[#fff7fa]">
                <span className="font-serif text-[14px] font-black leading-none">
                  {todayStory.score}
                </span>
                <span className="text-[6px] font-black tracking-widest opacity-85">
                  LUCKY
                </span>
              </div>
            </div>
          </div>

          {/* Copy */}
          <div className="text-center space-y-1 px-0.5">
            <p className="text-[9.5px] font-black text-[#9f2d5e]">
              ✦ {todayRank.rank}위 {todayRank.titleKo} · {todayRank.subtitleKo}
            </p>
            <h4
              className={`font-serif font-black text-[#261e3c] leading-snug break-keep text-balance ${
                is916 ? "text-[13.5px]" : "text-[12.5px]"
              }`}
            >
              “{preventKoreanWidow(todayRank.moodHeadline)}”
            </h4>
            <p
              className={`text-[#4c435e] font-medium leading-relaxed break-keep line-clamp-2 ${
                is916 ? "text-[9.5px]" : "text-[9px]"
              }`}
            >
              {preventKoreanWidow(todayRank.moodDesc)}
            </p>
          </div>

          {/* P.S. Tip box (9:16 full / 4:5 compact) */}
          {is916 && (
            <div className="rounded-xl bg-[#fdf5f8] border border-[#f4d9e4] px-2.5 py-2 text-center space-y-0.5">
              <p className="text-[8.5px] font-black text-[#9f2d5e]">
                P.S. 오늘의 작은 행운 팁
              </p>
              <p className="text-[9.2px] font-bold text-[#3d3452] leading-snug break-keep line-clamp-2">
                {shortTime} · {shortColor} 포인트 · {todayData.luckyDirection}
              </p>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between pt-1.5 border-t border-dashed border-[#e9d7e0] text-[8.5px] font-extrabold text-[#6a5f7d]">
            <span>FROM. 달토 아틀리에</span>
            <span className="font-serif text-[9.5px] font-black text-[#4e3a8f] tracking-wider">
              <BrandMoonMark />
              daltosaju.com
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (frame === "receipt") {
    return (
      <div
        className={`${shellSize} rounded-[26px] relative overflow-hidden select-none shadow-[0_22px_50px_rgba(109,66,199,0.18)] bg-gradient-to-br from-[#eee4fc] via-[#fcebf4] to-[#fff1e8] ${
          is916 ? "px-4 py-3.5" : "px-4 py-2.5"
        } flex transition-all duration-300`}
      >
        {is916 && showLockClock && (
          <LockClockOverlay
            dateText={todayStory.todayDateShort}
            topClass="top-[68px]"
            tone="dark"
          />
        )}
        <div className="flex-1 flex flex-col drop-shadow-[0_12px_18px_rgba(109,66,199,0.15)]">
          <ReceiptSawtooth />
          <div className="flex-1 bg-[#fffdf9] px-3.5 py-2.5 flex flex-col justify-between text-left">
            <div className="text-center space-y-0.5">
              <p className="text-[9.5px] font-black tracking-[0.14em] text-[#6d42c7]">
                ✦ DALTO LUCKY ATELIER ✦
              </p>
              <p className="font-mono text-[8px] font-bold text-[#6a5f7d]">
                {todayStory.todayDateShort} ({todayStory.todayGanZhiLabel}) · LUCKY RECEIPT
              </p>
            </div>

            <div className="border-t border-dashed border-[#dfd3f2]" />

            <div
              className={`relative ${
                is916
                  ? "w-full h-[164px]"
                  : "w-full max-w-[214px] mx-auto h-[146px]"
              } rounded-[10px] overflow-hidden border border-[#efe5f8]`}
            >
              <Image
                src={imageSrc}
                alt={`${todayRank.titleKo} 달토 일러스트`}
                fill
                sizes="(max-width: 640px) 260px, 300px"
                quality={82}
                className="object-cover object-[50%_42%]"
              />
              <div className="absolute top-1.5 right-1.5 rounded-lg bg-[#fffdf9]/92 border-[1.5px] border-[#b54872] px-1.5 py-0.5 text-center text-[#b54872] rotate-[4deg]">
                <p className="text-[7px] font-black leading-none">
                  RANK {String(todayRank.rank).padStart(2, "0")}
                </p>
                <p className="font-serif text-[11px] font-black leading-tight">
                  {todayStory.score}점
                </p>
              </div>
            </div>

            <div className="space-y-1 text-[9px]">
              <div className="flex items-center justify-between border-b border-dotted border-[#e7dcf6] pb-0.5">
                <span className="font-bold text-[#6a5f7d]">오늘의 캐릭터</span>
                <strong className="font-black text-[#261e3c]">
                  ✦ {todayRank.rank}위 {todayRank.titleKo}
                </strong>
              </div>
              <div className="flex items-center justify-between border-b border-dotted border-[#e7dcf6] pb-0.5">
                <span className="font-bold text-[#6a5f7d]">행운 골든타임</span>
                <strong className="font-black text-[#261e3c]">{shortTime}</strong>
              </div>
              {is916 && (
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#6a5f7d]">럭키 컬러</span>
                  <strong className="font-black text-[#261e3c]">{shortColor}</strong>
                </div>
              )}
            </div>

            <div className="border-t-[1.5px] border-[#b54872]" />

            <div className="text-center space-y-0.5">
              <p className="text-[7.5px] font-black tracking-[0.12em] text-[#b54872]">
                TODAY&apos;S FORTUNE MESSAGE
              </p>
              <h4
                className={`font-serif font-black text-[#261e3c] leading-snug break-keep text-balance ${
                  is916 ? "text-[12.5px]" : "text-[11.5px]"
                }`}
              >
                “{preventKoreanWidow(todayRank.moodHeadline)}”
              </h4>
              {is916 && (
                <p className="text-[8.8px] font-medium text-[#4c435e] leading-snug break-keep line-clamp-2">
                  {preventKoreanWidow(todayRank.moodDesc)}
                </p>
              )}
            </div>

            <div className="flex flex-col items-center gap-1 pt-0.5">
              <PastelBarcode />
              <span className="text-[8px] font-extrabold text-[#4e3a8f] tracking-wider">
                <BrandMoonMark className="w-2 h-2" />
                daltosaju.com · HAVE A LUCKY DAY ♥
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
        className={`${shellSize} rounded-[26px] relative overflow-hidden select-none shadow-[0_22px_52px_rgba(109,66,199,0.22)] p-[6px] flex transition-all duration-300`}
        style={{
          background:
            "linear-gradient(135deg, #fde6f3 0%, #ddd6fe 28%, #bae6fd 56%, #fef3c7 82%, #fbcfe8 100%)",
        }}
      >
        {is916 && showLockClock && (
          <LockClockOverlay
            dateText={todayStory.todayDateShort}
            topClass="top-[48px]"
            tone="dark"
          />
        )}
        <div
          className="flex-1 rounded-[20px] px-3 py-2.5 relative overflow-hidden flex flex-col justify-between border border-white"
          style={{
            background:
              "radial-gradient(circle at 20% 16%, rgba(255,255,255,0.92), transparent 46%), radial-gradient(circle at 84% 78%, rgba(244,182,226,0.34), transparent 46%), linear-gradient(168deg, #fcf8ff 0%, #fff4f9 52%, #f4f7ff 100%)",
          }}
        >
          {/* Shimmer overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(125deg, transparent 22%, rgba(255,255,255,0.58) 34%, transparent 45%, rgba(216,180,254,0.16) 66%, transparent 78%)",
            }}
          />

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between">
            <span className="rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white text-[8.5px] font-black tracking-wider px-2.5 py-0.5">
              ✦ {isHiddenArt ? "HIDDEN" : "WISHCORE"} · {todayStory.scoreTier}
            </span>
            <span className="inline-flex items-baseline gap-0.5 rounded-lg bg-white/90 border border-[#e4d4fc] px-2 py-0.5">
              <strong className="font-serif text-[14px] font-black text-[#4e3a8f] leading-none">
                {todayStory.score}
              </strong>
              <span className="text-[7.5px] font-black text-[#b54872]">PT</span>
            </span>
          </div>

          {/* Ribbon + Arch Frame */}
          <div className="relative z-10 flex flex-col items-center">
            <PearlBowSvg className="w-[62px] h-[26px] -mb-2.5 z-20" />
            <div
              className={`w-full ${
                is916
                  ? "max-w-[260px] aspect-[4/3] rounded-t-[54px]"
                  : "max-w-[240px] h-[164px] rounded-t-[42px]"
              } rounded-b-[18px] p-[4px] shadow-[0_10px_22px_rgba(109,66,199,0.18)]`}
              style={{
                background:
                  "linear-gradient(135deg, #fff 0%, #ddd6fe 36%, #fbcfe8 70%, #bae6fd 100%)",
              }}
            >
              <div
                className={`relative w-full h-full ${
                  is916 ? "rounded-t-[50px]" : "rounded-t-[38px]"
                } rounded-b-[14px] overflow-hidden border-[1.5px] border-white`}
              >
                <Image
                  src={imageSrc}
                  alt={`${todayRank.titleKo} 히든 포카`}
                  fill
                  sizes="(max-width: 640px) 260px, 300px"
                  quality={82}
                  className="object-cover object-[50%_42%]"
                />
                <span className="absolute bottom-3.5 right-2 rounded-full bg-[#26184a]/75 text-[#fef08a] border border-white/50 px-2 py-0.5 text-[7.5px] font-extrabold">
                  ★ #{variantId} {variantMeta?.label}
                </span>
              </div>
            </div>
            <div
              className={`-mt-3 z-20 rounded-full border-[1.5px] border-white px-3 py-1 text-[9.5px] font-black text-white shadow-md ${todayRank.pillBg}`}
            >
              ✦ {todayRank.rank}위 {todayRank.titleKo} · {todayRank.subtitleKo}
            </div>
          </div>

          {/* Quote Plate */}
          <div className="relative z-10 rounded-[16px] bg-white/88 border border-white px-3 py-2 text-center space-y-1 shadow-2xs">
            <h4
              className={`font-serif font-black text-[#261e3c] leading-snug break-keep text-balance ${
                is916 ? "text-[13px]" : "text-[12px]"
              }`}
            >
              “{preventKoreanWidow(todayRank.moodHeadline)}”
            </h4>
            <p
              className={`text-[#4c435e] font-medium leading-snug break-keep line-clamp-2 ${
                is916 ? "text-[9px]" : "text-[8.5px]"
              }`}
            >
              {preventKoreanWidow(todayRank.moodDesc)}
            </p>
            {is916 && (
              <div className="flex items-center justify-center gap-1 flex-wrap pt-0.5">
                <span className="rounded-full bg-[#f8f0ff] border border-[#e9d8fc] text-[#5b379c] text-[8px] font-extrabold px-2 py-0.5">
                  ♥ {shortTime}
                </span>
                <span className="rounded-full bg-[#f8f0ff] border border-[#e9d8fc] text-[#5b379c] text-[8px] font-extrabold px-2 py-0.5">
                  ✦ {shortColor}
                </span>
                <span className="rounded-full bg-[#f8f0ff] border border-[#e9d8fc] text-[#5b379c] text-[8px] font-extrabold px-2 py-0.5">
                  ☾ #{variantId}/12
                </span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="relative z-10 flex items-center justify-between text-[8px] font-extrabold text-[#6a5f7d]">
            <span>WISHCORE PHOTOCARD</span>
            <span className="font-serif text-[9px] font-black text-[#4e3a8f] tracking-wider">
              <BrandMoonMark className="w-2 h-2" />
              daltosaju.com
            </span>
          </div>
        </div>
      </div>
    );
  }

  // DEFAULT: "aurora" (FL1 문라이트 오로라 글래스)
  return (
    <div
      className={`${shellSize} rounded-[26px] relative overflow-hidden select-none shadow-[0_22px_52px_rgba(78,58,143,0.22)] bg-[#f8effa] p-3 flex flex-col justify-between transition-all duration-300`}
    >
      {/* Ambient blurred aura */}
      <Image
        src={imageSrc}
        alt=""
        fill
        aria-hidden="true"
        sizes="340px"
        quality={35}
        className="object-cover scale-125 blur-[24px] saturate-125 brightness-105 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#40266c]/25 via-transparent to-[#2a184e]/25"
      />

      {/* Feathered Hero Illustration (4:3 ratio prevents left/right rabbit clipping) */}
      <div
        className={`pointer-events-none absolute inset-x-0 ${
          is916 ? "top-[62px] aspect-[4/3]" : "top-[16px] h-[234px]"
        }`}
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, black 12%, black 82%, transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 12%, black 82%, transparent 100%)",
        }}
      >
        <Image
          src={imageSrc}
          alt={`${todayRank.titleKo} (${todayStory.score}점) 달토 일러스트`}
          fill
          sizes="(max-width: 640px) 300px, 340px"
          quality={85}
          className="object-cover object-[50%_42%]"
        />
      </div>

      {is916 && showLockClock && (
        <LockClockOverlay
          dateText={todayStory.todayDateShort}
          topClass="top-[44px]"
        />
      )}

      {/* Top Translucent Pill */}
      <div className="relative z-10 flex justify-center pt-0.5">
        <span className="rounded-full bg-[#26184a]/45 backdrop-blur-md border border-white/45 text-white text-[8.5px] font-extrabold tracking-wider px-3 py-1">
          ✦ {todayStory.todayDateShort} · {todayStory.todayGanZhiLabel} · DALTO
        </span>
      </div>

      {/* Bottom Liquid Frosted Glass Sheet */}
      <div
        className={`relative z-20 rounded-[20px] bg-[#fffcfa]/88 backdrop-blur-xl border border-white/95 shadow-[0_14px_34px_rgba(48,26,84,0.2)] text-left ${
          is916 ? "px-3.5 py-3 space-y-2" : "px-3.5 py-2.5 space-y-1.5"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-0.5">
            <span
              className={`font-serif font-black leading-none tracking-tight text-[#261e3c] ${
                is916 ? "text-[30px]" : "text-[25px]"
              }`}
            >
              {todayStory.score}
            </span>
            <span className="text-[9.5px] font-extrabold text-[#6a5f7d]">/100</span>
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9.5px] font-black shadow-2xs ${todayRank.pillBg}`}
            >
              ✦ {todayRank.rank}위 {todayRank.titleKo}
            </span>
            <span className="text-[8.5px] font-bold text-[#6a5f7d]">
              {todayRank.subtitleKo} · {todayStory.scoreGradeLabel.split("·")[0].trim()}
            </span>
          </div>
        </div>

        <div className="h-px bg-[#9f2d5e]/12" />

        <h4
          className={`font-serif font-black text-[#261e3c] leading-snug break-keep text-balance ${
            is916 ? "text-[13px]" : "text-[12px]"
          }`}
        >
          “{preventKoreanWidow(todayRank.moodHeadline)}”
        </h4>

        <p
          className={`text-[#4c435e] font-medium leading-relaxed break-keep line-clamp-2 ${
            is916 ? "text-[9.5px]" : "text-[9px]"
          }`}
        >
          {preventKoreanWidow(todayRank.moodDesc)}
        </p>

        <div className="flex items-center gap-1 flex-wrap">
          <span className="rounded-full bg-[#fdf2f7] border border-[#f5d0e3] text-[#83224e] text-[8px] font-extrabold px-2 py-0.5">
            길시 {shortTime}
          </span>
          <span className="rounded-full bg-[#fdf2f7] border border-[#f5d0e3] text-[#83224e] text-[8px] font-extrabold px-2 py-0.5">
            방위 {todayData.luckyDirection}
          </span>
          <span className="rounded-full bg-[#fdf2f7] border border-[#f5d0e3] text-[#83224e] text-[8px] font-extrabold px-2 py-0.5">
            {shortColor}
          </span>
        </div>

        <div className="text-right">
          <span className="font-serif text-[9px] font-black tracking-wider text-[#4e3a8f]">
            <BrandMoonMark className="w-2 h-2" />
            daltosaju.com
          </span>
        </div>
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
  const missStyle = ELEMENT_BADGE_STYLES[nature.missingKey];
  const swatches = buildPersonalColorSwatches(report);
  const mrzCode = buildPassportMrz(report);
  const variantMeta = STEM_BG_VARIANT_META[variantId];
  const displayPillars = report.pillars.slice(0, 4);
  const tierShort = report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR";

  if (frame === "dreamCover") {
    return (
      <div
        className={`${shellSize} rounded-[26px] relative overflow-hidden select-none shadow-[0_22px_52px_rgba(30,20,56,0.34)] bg-[#1e1538] text-white flex flex-col justify-between transition-all duration-300 ${
          is916 ? "px-4 pt-3.5 pb-3" : "px-4 pt-3 pb-2.5"
        }`}
      >
        {/* Ambient blurred full-bleed aura */}
        <Image
          src={stemVisual.bgImage}
          alt=""
          fill
          aria-hidden="true"
          sizes="340px"
          quality={35}
          className="object-cover scale-125 blur-[24px] saturate-125 brightness-[0.8] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{
            background:
              "linear-gradient(180deg, rgba(30,20,56,0.48) 0%, transparent 25%, transparent 48%, #21153e 92%)",
          }}
        />

        {/* Feathered Hero Illustration (4:3 ratio prevents left/right rabbit clipping) */}
        <div
          className={`pointer-events-none absolute inset-x-0 z-[2] ${
            is916 ? "top-[58px] aspect-[4/3]" : "top-[16px] h-[234px]"
          }`}
          style={{
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0%, black 14%, black 78%, transparent 100%)",
            maskImage:
              "linear-gradient(to bottom, transparent 0%, black 14%, black 78%, transparent 100%)",
          }}
        >
          <Image
            src={stemVisual.bgImage}
            alt={`${stemVisual.themeLabel} 달토 일러스트`}
            fill
            sizes="(max-width: 640px) 300px, 340px"
            quality={85}
            className="object-cover object-[50%_42%]"
          />
        </div>

        {/* Rich bottom plum editorial scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%] z-[3]"
          style={{
            background:
              "linear-gradient(180deg, transparent 0%, rgba(33,21,62,0.74) 34%, rgba(33,21,62,0.96) 86%)",
          }}
        />

        {is916 && showLockClock && (
          <LockClockOverlay
            dateText={todayDateShort}
            topClass="top-[44px]"
          />
        )}

        {/* Top Editorial Masthead */}
        <div className="relative z-20 flex items-center justify-between gap-2">
          <span className="font-serif text-[10px] font-black tracking-[0.18em] text-white/92">
            DALTO ATELIER
          </span>
          <span className="rounded-full bg-white/92 text-[#261e3c] px-2.5 py-0.5 text-[9.5px] font-black shadow-2xs whitespace-nowrap">
            ✦ {stemVisual.stemLabelKo}({stemVisual.stemHanja})
          </span>
        </div>

        {/* Bottom Magazine Cover Editorial Zone */}
        <div
          className={`relative z-20 flex flex-col text-left ${
            is916 ? "gap-2" : "gap-1.5"
          }`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -right-1 bottom-7 font-serif font-black leading-none text-[#f9a8d4] opacity-[0.14] select-none ${
              is916 ? "text-[112px]" : "text-[88px]"
            }`}
          >
            {stemVisual.stemHanja}
          </span>

          <div className="relative z-10 flex flex-col gap-1">
            <span className="text-[8px] font-extrabold tracking-[0.14em] text-[#f9a8d4] uppercase truncate">
              {stemMeta.editorialTitle} · {tierShort}
            </span>
            <h3
              className={`font-serif font-black text-white leading-[1.12] tracking-tight ${
                is916 ? "text-[24px]" : "text-[20px]"
              }`}
            >
              {stemVisual.themeLabel}
            </h3>
            <p
              className={`font-serif font-bold text-[#fde2d2] leading-snug break-keep text-balance ${
                is916 ? "text-[12px]" : "text-[11px]"
              }`}
            >
              “{preventKoreanWidow(cleanHeadline)}”
            </p>
            <p
              className={`text-[#f6eeff]/88 font-medium leading-relaxed break-keep line-clamp-2 ${
                is916 ? "text-[9.5px]" : "text-[8.5px]"
              }`}
            >
              {preventKoreanWidow(nature.metaphorDesc)}
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap gap-1">
            <span className="rounded-full bg-white/14 border border-white/28 text-white px-2 py-0.5 text-[8.5px] font-extrabold backdrop-blur-xs">
              {nature.dominantSummary}
            </span>
            <span className="rounded-full bg-white/14 border border-white/28 text-white px-2 py-0.5 text-[8.5px] font-extrabold backdrop-blur-xs">
              {nature.missingNameKo} {nature.missingPct}% 보완
            </span>
            <span className="rounded-full bg-white/14 border border-white/28 text-white px-2 py-0.5 text-[8.5px] font-extrabold backdrop-blur-xs">
              행운 {nature.missingNumbers}
            </span>
          </div>

          <div className="relative z-10 text-right font-serif text-[9px] font-black tracking-[0.1em] text-[#f5c6aa]">
            <BrandMoonMark className="w-2 h-2" />
            daltosaju.com
          </div>
        </div>
      </div>
    );
  }

  if (frame === "passport") {
    const tags = (report.hashtags || []).slice(0, 3);
    return (
      <div
        className={`${shellSize} rounded-[26px] relative overflow-hidden select-none shadow-[0_22px_50px_rgba(109,66,199,0.2)] border-2 border-white bg-gradient-to-b from-[#fdf7f8] via-[#f6effd] to-[#fff9f2] flex flex-col transition-all duration-300`}
      >
        {is916 && showLockClock && (
          <LockClockOverlay
            dateText={todayDateShort}
            topClass="top-[62px]"
            tone="dark"
          />
        )}
        {/* Gradient Top Banner */}
        <div className="bg-gradient-to-r from-[#4e3a8f] via-[#7c47c9] to-[#c1507e] text-white px-4 py-2.5 flex items-center justify-between shrink-0">
          <div className="text-left">
            <p className="text-[7.5px] font-extrabold tracking-[0.16em] opacity-85">
              DALTO DESTINY ID
            </p>
            <p className="font-serif text-[12px] font-black leading-tight">
              나의 천명 신분증
            </p>
          </div>
          <span className="rounded-full bg-white/20 border border-white/45 px-2.5 py-0.5 text-[9px] font-black">
            {stemVisual.stemHanja}
            {stemMeta.elementHanja} · ID
          </span>
        </div>

        <div className="flex-1 px-3.5 py-2.5 flex flex-col justify-between text-left">
          {/* Portrait + Stamp */}
          <div
            className={`relative ${
              is916 ? "w-full" : "w-full max-w-[218px] mx-auto"
            }`}
          >
            <div
              className={`relative w-full ${
                is916 ? "h-[178px]" : "h-[148px]"
              } rounded-[14px] overflow-hidden border-2 border-white shadow-[0_8px_18px_rgba(109,66,199,0.14)]`}
            >
              <Image
                src={stemVisual.bgImage}
                alt={`${stemVisual.themeLabel} 달토 일러스트`}
                fill
                sizes="(max-width: 640px) 270px, 310px"
                quality={82}
                className="object-cover object-[50%_42%]"
              />
            </div>
            <div
              className="absolute top-2 right-2 w-[48px] h-[48px] rounded-full border-[1.5px] border-dashed bg-[#fffcfa]/92 flex flex-col items-center justify-center rotate-[10deg] shadow-xs"
              style={{ borderColor: elStyle.accentHex, color: elStyle.inkHex }}
            >
              <span className="text-[6px] font-black tracking-widest opacity-75">
                DALTO
              </span>
              <strong className="font-serif text-[11.5px] font-black leading-none">
                {stemVisual.stemHanja}
                {stemMeta.elementHanja}
              </strong>
              <span className="text-[6.5px] font-extrabold">
                {stemVisual.themeLabel}
              </span>
            </div>
          </div>

          {/* 2x2 Spec Grid */}
          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-[10px] bg-white/92 border border-[#ede2f4] px-2.5 py-1.5">
              <p className="text-[7.5px] font-bold text-[#6a5f7d]">타고난 물상</p>
              <p className="text-[9.5px] font-black text-[#261e3c] truncate">
                {stemVisual.stemLabelKo} · {stemVisual.themeLabel}
              </p>
            </div>
            <div className="rounded-[10px] bg-white/92 border border-[#ede2f4] px-2.5 py-1.5">
              <p className="text-[7.5px] font-bold text-[#6a5f7d]">핵심 매력</p>
              <p
                className="text-[9.5px] font-black truncate"
                style={{ color: elStyle.inkHex }}
              >
                {nature.dominantSummary}
              </p>
            </div>
            <div className="rounded-[10px] bg-white/92 border border-[#ede2f4] px-2.5 py-1.5">
              <p className="text-[7.5px] font-bold text-[#6a5f7d]">채워줄 오행</p>
              <p
                className="text-[9.5px] font-black truncate"
                style={{ color: missStyle.inkHex }}
              >
                {nature.missingNameKo} {nature.missingPct}% 보완
              </p>
            </div>
            <div className="rounded-[10px] bg-white/92 border border-[#ede2f4] px-2.5 py-1.5">
              <p className="text-[7.5px] font-bold text-[#6a5f7d]">개운 컬러·숫자</p>
              <p className="text-[9.5px] font-black text-[#261e3c] truncate">
                {formatShortLuckyColor(nature.missingColorShort)} ·{" "}
                {nature.missingNumbers}
              </p>
            </div>
          </div>

          {/* Quote + Tags */}
          <div className="rounded-[12px] bg-white/86 border border-[#ede2f4] px-2.5 py-2 text-center space-y-1.5">
            <h4
              className={`font-serif font-black text-[#261e3c] leading-snug break-keep text-balance ${
                is916 ? "text-[12.5px]" : "text-[11.5px]"
              }`}
            >
              “{preventKoreanWidow(cleanHeadline)}”
            </h4>
            {tags.length > 0 && (
              <div className="flex items-center justify-center gap-1 flex-wrap">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-[#fdf2f7] text-[#9f2d5e] text-[8px] font-extrabold px-2 py-0.5"
                  >
                    {tag.startsWith("#") ? tag : `#${tag}`}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* MRZ Footer */}
          <div className="flex items-center justify-between pt-1.5 border-t border-dashed border-[#e2d1ea]">
            <span className="font-mono text-[7.5px] font-bold text-[#6a5f7d] truncate max-w-[60%]">
              {mrzCode}
            </span>
            <span className="font-serif text-[8.8px] font-black text-[#4e3a8f] shrink-0">
              <BrandMoonMark className="w-2 h-2" />
              daltosaju.com
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (frame === "opalHidden") {
    return (
      <div
        className={`${shellSize} rounded-[26px] relative overflow-hidden select-none shadow-[0_22px_52px_rgba(109,66,199,0.22)] p-[6px] flex transition-all duration-300`}
        style={{
          background:
            "linear-gradient(135deg, #bae6fd 0%, #ddd6fe 28%, #fbcfe8 56%, #fef3c7 84%, #a7f3d0 100%)",
        }}
      >
        {is916 && showLockClock && (
          <LockClockOverlay
            dateText={todayDateShort}
            topClass="top-[48px]"
            tone="dark"
          />
        )}
        <div
          className="flex-1 rounded-[20px] px-3 py-2.5 relative overflow-hidden flex flex-col justify-between border border-white"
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
                "linear-gradient(125deg, transparent 22%, rgba(255,255,255,0.58) 34%, transparent 45%, rgba(186,230,253,0.18) 66%, transparent 78%)",
            }}
          />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="rounded-full bg-gradient-to-r from-[#1b1334] to-[#5b3cc4] text-[#fde68a] border border-[#f7d78c]/80 text-[8px] font-black tracking-wider px-2.5 py-0.5">
              ✦ HIDDEN OPAL EDITION
            </span>
            <span className="text-[9.5px] font-black text-[#4e3a8f]">
              {stemVisual.stemLabelKo}({stemVisual.stemHanja}) · #{variantId}
            </span>
          </div>

          {/* Opal-beveled Artwork */}
          <div
            className={`relative z-10 ${
              is916
                ? "w-full h-[186px]"
                : "w-full max-w-[218px] mx-auto h-[148px]"
            } p-[2.5px] rounded-[15px] shadow-[0_10px_22px_rgba(109,66,199,0.16)]`}
            style={{
              background:
                "linear-gradient(135deg, #a7f3d0, #c4b5fd, #f9a8d4, #fde68a)",
            }}
          >
            <div className="relative w-full h-full rounded-[12.5px] overflow-hidden border border-white">
              <Image
                src={stemVisual.bgImage}
                alt={`${stemVisual.themeLabel} 히든 오팔 카드`}
                fill
                sizes="(max-width: 640px) 270px, 310px"
                quality={82}
                className="object-cover object-[50%_42%]"
              />
              <span className="absolute bottom-2 right-2 rounded-full bg-[#1b1334]/75 text-[#fef08a] border border-[#f7d78c]/60 px-2 py-0.5 text-[7.5px] font-extrabold">
                ★ #{variantId} {variantMeta?.label}
              </span>
            </div>
          </div>

          {/* 4 Pillars Pearl Chips */}
          <div className="relative z-10 grid grid-cols-4 gap-1.5">
            {displayPillars.map((p) => {
              const isMe = p.label === "일주";
              return (
                <div
                  key={p.label}
                  className={`rounded-[10px] border px-1 py-1 text-center ${
                    isMe
                      ? "bg-gradient-to-b from-[#f3e8ff] to-[#fdf2f8] border-[#b54872]"
                      : "bg-white/88 border-[#e4d4fc]"
                  }`}
                >
                  <p className="text-[7px] font-extrabold text-[#6a5f7d]">
                    {p.label}
                    {isMe ? " ★" : ""}
                  </p>
                  <p className="font-serif text-[12px] font-black text-[#261e3c] leading-tight">
                    {p.hanja}
                  </p>
                  <p className="text-[7.5px] font-bold text-[#6d42c7]">
                    {p.hangul}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Copy */}
          <div className="relative z-10 text-center space-y-1 px-0.5">
            <h4
              className={`font-serif font-black text-[#261e3c] leading-snug break-keep text-balance ${
                is916 ? "text-[13px]" : "text-[12px]"
              }`}
            >
              “{preventKoreanWidow(cleanHeadline)}”
            </h4>
            <p
              className={`text-[#4c435e] font-medium leading-snug break-keep line-clamp-2 ${
                is916 ? "text-[9px]" : "text-[8.5px]"
              }`}
            >
              {preventKoreanWidow(nature.metaphorDesc)}
            </p>
          </div>

          {is916 && (
            <div className="relative z-10 rounded-xl bg-white/86 border border-[#e4d4fc] px-2.5 py-1.5 text-center text-[8.5px] font-extrabold text-[#4e3a8f] truncate">
              ✦ 개운 · {nature.missingNameKo} · {nature.missingColorShort} ·{" "}
              {nature.missingNumbers}
            </div>
          )}

          <div className="relative z-10 text-center font-serif text-[9px] font-black text-[#4e3a8f] tracking-wider">
            <BrandMoonMark className="w-2 h-2" />
            daltosaju.com
          </div>
        </div>
      </div>
    );
  }

  // DEFAULT: "personalColor" (FS1 오행 퍼스널 컬러 진단 카드)
  return (
    <div
      className={`${shellSize} rounded-[26px] relative overflow-hidden select-none shadow-[0_22px_50px_rgba(78,58,143,0.18)] bg-gradient-to-br from-[#fdf8f5] via-[#f7effc] to-[#fffaf4] p-2.5 flex transition-all duration-300`}
    >
      {is916 && showLockClock && (
        <LockClockOverlay
          dateText={todayDateShort}
          topClass="top-[58px]"
          tone="dark"
        />
      )}
      <div className="flex-1 rounded-[19px] bg-white/86 border border-white px-3 py-2.5 flex flex-col justify-between shadow-[0_6px_18px_rgba(78,58,143,0.06)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="text-left min-w-0">
            <p className="text-[7.5px] font-black tracking-[0.14em] text-[#9f2d5e]">
              PERSONAL OHAENG COLOR
            </p>
            <p className="font-serif text-[12px] font-black text-[#261e3c] truncate">
              {stemVisual.stemLabelKo}({stemVisual.stemHanja}) ·{" "}
              {stemVisual.themeLabel}
            </p>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[8.5px] font-black shrink-0 ${elStyle.soft}`}
          >
            {tierShort}
          </span>
        </div>

        {/* Artwork */}
        <div
          className={`relative ${
            is916
              ? "w-full h-[172px]"
              : "w-full max-w-[210px] mx-auto h-[144px]"
          } rounded-[13px] overflow-hidden border-2 border-white shadow-[0_8px_18px_rgba(78,58,143,0.11)]`}
        >
          <Image
            src={stemVisual.bgImage}
            alt={`${stemVisual.themeLabel}(${stemVisual.stemLabelKo}) 달토 일러스트`}
            fill
            sizes="(max-width: 640px) 270px, 310px"
            quality={82}
            className="object-cover object-[50%_42%]"
          />
        </div>

        {/* 5 Personal Color Swatches */}
        <div className="grid grid-cols-5 gap-1 rounded-[12px] bg-white border border-[#ede4f5] px-1.5 py-1.5">
          {swatches.map((sw) => (
            <div key={sw.key} className="flex flex-col items-center gap-0.5">
              <span
                className="w-5 h-5 rounded-full border-2 border-white shadow-xs"
                style={{ backgroundColor: sw.hex }}
              />
              <span
                className={`text-[7.5px] font-extrabold whitespace-nowrap ${
                  sw.isMissing ? "text-[#9f2d5e]" : "text-[#4c435e]"
                }`}
              >
                {sw.label}
              </span>
            </div>
          ))}
        </div>

        {/* 4 Pillars Chips */}
        <div className="grid grid-cols-4 gap-1.5">
          {displayPillars.map((p) => {
            const pStyle = ELEMENT_BADGE_STYLES[p.stemElement];
            const isMe = p.label === "일주";
            return (
              <div
                key={p.label}
                className="rounded-[9px] border px-1 py-1 text-center"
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
                  className="font-serif text-[11.5px] font-black leading-tight"
                  style={{ color: pStyle.inkHex }}
                >
                  {p.hanja}
                </p>
                <p className="text-[7px] font-bold text-[#6a5f7d]">
                  {p.hangul}
                </p>
              </div>
            );
          })}
        </div>

        {/* Copy */}
        <div className="text-center space-y-0.5 px-0.5">
          <h4
            className={`font-serif font-black text-[#261e3c] leading-snug break-keep text-balance ${
              is916 ? "text-[13px]" : "text-[11.5px]"
            }`}
          >
            “{preventKoreanWidow(cleanHeadline)}”
          </h4>
          {is916 && (
            <p className="text-[9px] font-medium text-[#4c435e] leading-snug break-keep line-clamp-2">
              {preventKoreanWidow(nature.metaphorDesc)}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-1.5 border-t border-[#efe5f7] text-[8px] font-extrabold text-[#9f2d5e]">
          <span className="truncate max-w-[60%]">
            개운 · {formatShortLuckyColor(nature.missingColorShort)} ·{" "}
            {nature.missingNumbers}
          </span>
          <span className="font-serif text-[9px] font-black text-[#4e3a8f] tracking-wider shrink-0">
            <BrandMoonMark className="w-2 h-2" />
            daltosaju.com
          </span>
        </div>
      </div>
    </div>
  );
}
