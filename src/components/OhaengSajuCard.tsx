"use client";

import type { ReactNode } from "react";
import type {
  ElementVisualComposition,
  SynergyParticleType,
} from "@/lib/elementVisuals";

export interface OhaengSajuCardProps {
  visuals: ElementVisualComposition;
  mascotImage: string;
  mascotAlt: string;
  ratio: "9:16" | "4:5";
  fadeColorClass: string;
  topLeftBadge?: ReactNode;
  topRightBadge?: ReactNode;
  heightClassName?: string;
}

function OhaengParticleOverlay({
  particleType,
}: {
  particleType: SynergyParticleType;
}) {
  if (particleType === "petals") {
    return (
      <svg
        viewBox="0 0 360 280"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="w-full h-full"
      >
        <defs>
          <radialGradient id="petalGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fbcfe8" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#f9a8d4" stopOpacity="0.35" />
          </radialGradient>
        </defs>
        {[
          { x: 46, y: 84, r: -28, s: 1 },
          { x: 96, y: 128, r: 22, s: 0.85 },
          { x: 278, y: 92, r: 34, s: 1.05 },
          { x: 318, y: 146, r: -18, s: 0.9 },
          { x: 64, y: 196, r: 42, s: 0.95 },
          { x: 304, y: 204, r: -40, s: 1 },
          { x: 145, y: 74, r: 14, s: 0.72 },
          { x: 228, y: 76, r: -20, s: 0.78 },
        ].map((p, idx) => (
          <path
            key={idx}
            d="M0,-8 C5,-5 5,4 0,8 C-5,4 -5,-5 0,-8 Z"
            fill="url(#petalGlow)"
            transform={`translate(${p.x} ${p.y}) rotate(${p.r}) scale(${p.s})`}
          />
        ))}
        <circle cx="52" cy="148" r="3" fill="#ffffff" fillOpacity="0.72" />
        <circle cx="310" cy="112" r="2.5" fill="#d1fae5" fillOpacity="0.82" />
        <circle cx="282" cy="176" r="3.2" fill="#ffffff" fillOpacity="0.68" />
      </svg>
    );
  }

  if (particleType === "sunbeams") {
    return (
      <svg
        viewBox="0 0 360 280"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id="beamGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#fef08a" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points="0,0 130,0 240,280 90,280" fill="url(#beamGrad)" />
        <polygon points="210,0 320,0 360,190 290,280" fill="url(#beamGrad)" />
        {[
          { x: 54, y: 92, r: 11, o: 0.52 },
          { x: 88, y: 158, r: 7, o: 0.48 },
          { x: 306, y: 102, r: 12, o: 0.5 },
          { x: 278, y: 164, r: 8, o: 0.44 },
          { x: 64, y: 218, r: 9, o: 0.42 },
          { x: 314, y: 214, r: 10, o: 0.46 },
        ].map((b, idx) => (
          <circle
            key={idx}
            cx={b.x}
            cy={b.y}
            r={b.r}
            fill="#fef08a"
            fillOpacity={b.o}
          />
        ))}
        <circle cx="72" cy="120" r="3" fill="#ffffff" fillOpacity="0.85" />
        <circle cx="288" cy="134" r="2.8" fill="#ffffff" fillOpacity="0.82" />
      </svg>
    );
  }

  if (particleType === "droplets") {
    return (
      <svg
        viewBox="0 0 360 280"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="w-full h-full"
      >
        {[
          { x: 52, y: 98, s: 1 },
          { x: 86, y: 162, s: 0.85 },
          { x: 308, y: 94, s: 1.05 },
          { x: 274, y: 154, s: 0.82 },
          { x: 64, y: 212, s: 0.9 },
          { x: 302, y: 210, s: 0.95 },
        ].map((d, idx) => (
          <g
            key={idx}
            transform={`translate(${d.x} ${d.y}) scale(${d.s})`}
          >
            <path
              d="M0,-8 C3.5,-2 6,2.5 6,5.5 A6,6 0 1,1 -6,5.5 C-6,2.5 -3.5,-2 0,-8 Z"
              fill="#e0f2fe"
              fillOpacity="0.78"
              stroke="#ffffff"
              strokeOpacity="0.85"
              strokeWidth="0.9"
            />
          </g>
        ))}
        <circle
          cx="48"
          cy="142"
          r="9"
          fill="none"
          stroke="#bae6fd"
          strokeOpacity="0.55"
          strokeWidth="1.2"
        />
        <circle
          cx="314"
          cy="176"
          r="11"
          fill="none"
          stroke="#c7d2fe"
          strokeOpacity="0.5"
          strokeWidth="1.2"
        />
      </svg>
    );
  }

  if (particleType === "stardust") {
    return (
      <svg
        viewBox="0 0 360 280"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="w-full h-full"
      >
        {[
          { x: 52, y: 92, s: 1 },
          { x: 96, y: 156, s: 0.72 },
          { x: 308, y: 94, s: 1.05 },
          { x: 276, y: 154, s: 0.8 },
          { x: 58, y: 210, s: 0.9 },
          { x: 304, y: 208, s: 0.86 },
        ].map((st, idx) => (
          <path
            key={idx}
            d="M0,-9 L2.2,-2.2 L9,0 L2.2,2.2 L0,9 L-2.2,2.2 L-9,0 L-2.2,-2.2 Z"
            fill="#fef3c7"
            fillOpacity="0.88"
            transform={`translate(${st.x} ${st.y}) scale(${st.s})`}
          />
        ))}
        {[
          [72, 128, 2.6],
          [290, 126, 2.4],
          [84, 184, 2.2],
          [268, 190, 2.8],
          [134, 80, 2],
          [232, 82, 2],
        ].map(([cx, cy, r], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={r}
            fill="#ffffff"
            fillOpacity="0.82"
          />
        ))}
      </svg>
    );
  }

  // earthglow
  return (
    <svg
      viewBox="0 0 360 280"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="w-full h-full"
    >
      {[
        { x: 52, y: 102, r: 9, c: "#fde68a", o: 0.65 },
        { x: 88, y: 162, r: 6, c: "#fed7aa", o: 0.6 },
        { x: 308, y: 98, r: 10, c: "#fef08a", o: 0.64 },
        { x: 274, y: 162, r: 7, c: "#fde68a", o: 0.58 },
        { x: 64, y: 212, r: 8, c: "#ffffff", o: 0.52 },
        { x: 302, y: 212, r: 8, c: "#fde68a", o: 0.62 },
      ].map((m, idx) => (
        <g key={idx}>
          <circle cx={m.x} cy={m.y} r={m.r} fill={m.c} fillOpacity={m.o * 0.45} />
          <circle cx={m.x} cy={m.y} r={m.r * 0.42} fill="#ffffff" fillOpacity={0.86} />
        </g>
      ))}
    </svg>
  );
}

export function OhaengSajuCard({
  visuals,
  mascotImage,
  mascotAlt,
  ratio,
  fadeColorClass,
  topLeftBadge,
  topRightBadge,
  heightClassName,
}: OhaengSajuCardProps) {
  const stageHeight =
    heightClassName ??
    (ratio === "9:16" ? "h-[256px] sm:h-[276px]" : "h-[196px] sm:h-[212px]");

  const medallionSize =
    ratio === "9:16"
      ? "w-[154px] h-[162px] sm:w-[166px] sm:h-[174px]"
      : "w-[118px] h-[120px] sm:w-[126px] sm:h-[128px]";

  return (
    <div
      className={`relative w-full overflow-hidden shrink-0 bg-gradient-to-br ${visuals.mainTheme.fallbackGradient} ${stageHeight}`}
    >
      {/* Layer 1: 10천간 자연물 메인 배경 일러스트 */}
      <img
        src={visuals.mainTheme.bgImage}
        alt={`${visuals.mainTheme.themeLabel}(${visuals.mainTheme.stemLabelKo}) 배경`}
        crossOrigin="anonymous"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-white/15 via-transparent to-white/25 pointer-events-none"
      />

      {/* Layer 2: 상생/보완 오행 파스텔 오라 & 파티클 */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none mix-blend-screen opacity-80"
        style={{ backgroundImage: visuals.synergyMeta.auraGradientCss }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-85"
        style={{ backgroundImage: visuals.synergyMeta.radialGlowCss }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
      >
        <OhaengParticleOverlay particleType={visuals.synergyMeta.particleType} />
      </div>

      {/* Layer 3-A: 상단 배지 & 오늘의 기운 × 보완 오라 필(Pill) 배지 */}
      <div className="relative z-10 px-2.5 pt-2.5 flex flex-col gap-1.5 pointer-events-none">
        {(topLeftBadge || topRightBadge) && (
          <div className="flex items-center justify-between gap-1.5">
            {topLeftBadge}
            {topRightBadge}
          </div>
        )}

        <div className="flex justify-center">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[9px] sm:text-[9.5px] font-extrabold text-[#36275c] shadow-xs max-w-full truncate backdrop-blur-md border"
            style={{
              backgroundColor: visuals.synergyMeta.pillAccentBg,
              borderColor: visuals.synergyMeta.pillAccentBorder,
            }}
          >
            <span aria-hidden="true">✨</span>
            <span className="truncate">{visuals.pillText}</span>
          </span>
        </div>
      </div>

      {/* Layer 3-B: 중앙 하단 달토끼 마스코트 초상 (배경과 오라가 주변으로 살아나는 아치 프레임) */}
      <div className="absolute inset-x-0 bottom-1 z-10 flex justify-center pointer-events-none">
        <div
          className={`relative overflow-hidden rounded-t-[999px] rounded-b-[26px] ring-2 ring-white/90 shadow-[0_0_28px_rgba(255,255,255,0.85)] bg-white/40 ${medallionSize}`}
        >
          <img
            src={mascotImage}
            alt={mascotAlt}
            crossOrigin="anonymous"
            className="w-full h-full object-cover object-[50%_18%]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-t-[999px] rounded-b-[26px] shadow-[inset_0_0_16px_rgba(255,255,255,0.45)] pointer-events-none"
          />
        </div>
      </div>

      {/* 하단 패널과의 부드러운 경계 페이드 */}
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-0 h-8 z-10 bg-gradient-to-t ${fadeColorClass} to-transparent pointer-events-none`}
      />
    </div>
  );
}
