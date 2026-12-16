"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { withAssetVersion } from "@/lib/asset-version";
import type { MenuCategory } from "@/lib/saju-types";
import { preventKoreanWidow } from "@/lib/text-balance";

interface AnalyzingMediaConfig {
  videoSrc: string;
  posterSrc: string;
  alt: string;
  isPortrait: boolean;
  badgeText: (userName: string, partnerName?: string) => string;
  headline: string;
}

const DEFAULT_MEDIA: AnalyzingMediaConfig = {
  videoSrc: "/mascot/dalto-mortar-loop-v3.mp4",
  posterSrc: "/mascot/dalto-mortar-v3.webp",
  alt: "달 위에서 절구 찧는 2D 수채화 달토끼 달토 애니메이션",
  isPortrait: false,
  badgeText: (userName, partnerName) =>
    partnerName
      ? `🐇 ${userName} × ${partnerName} 인연 절구 찧는 중`
      : `🐇 ${userName}의 원국 절구 찧는 중`,
  headline: "달토가 달에서 절구 찧으며 사주 분석\u00A0중...\u00A0🐇🌕",
};

const MENU_MEDIA_MAP: Partial<Record<MenuCategory, AnalyzingMediaConfig>> = {
  lifetime: {
    videoSrc: "/mascot/loops/dalto-basic-loop.mp4",
    posterSrc: "/mascot/dalto-basic-v3.webp",
    alt: "구름 위 오행 등불을 든 달토 애니메이션",
    isPortrait: true,
    badgeText: (userName) => `🏮 ${userName}의 정밀 사주 원국 제작 중`,
    headline: "달토가 오행 등불을 밝혀 정밀 사주를 제작하는\u00A0중...\u00A0🐇✨",
  },
  wealth: {
    videoSrc: "/mascot/loops/dalto-basic-loop.mp4",
    posterSrc: "/mascot/dalto-basic-v3.webp",
    alt: "구름 위 오행 등불을 든 달토 애니메이션",
    isPortrait: true,
    badgeText: (userName) => `🏮 ${userName}의 재물·사주 원국 제작 중`,
    headline: "달토가 오행 등불을 밝혀 정밀 사주를 제작하는\u00A0중...\u00A0🐇✨",
  },
  newyear2027: {
    videoSrc: "/mascot/loops/dalto-newyear2027-loop.mp4",
    posterSrc: "/mascot/dalto-newyear2027-v3.webp",
    alt: "2027 해돋이 복주머니 달토 애니메이션",
    isPortrait: true,
    badgeText: (userName) => `🌅 ${userName}의 2027 정미년 신년운세 제작 중`,
    headline: "달토가 2027 정미년 복주머니를 열어 풀이하는\u00A0중...\u00A0🐇🌅",
  },
  love: {
    videoSrc: "/mascot/loops/dalto-love-loop.mp4",
    posterSrc: "/mascot/dalto-love-v3.webp",
    alt: "한옥 마루 벚꽃과 붉은실 달토 애니메이션",
    isPortrait: true,
    badgeText: (userName) => `🌸 ${userName}의 연애·도화살 운세 제작 중`,
    headline: "달토가 붉은 인연의 실을 따라 연애운을 보는\u00A0중...\u00A0🐇🌸",
  },
  compatibility: {
    videoSrc: "/mascot/loops/dalto-compat-loop.mp4",
    posterSrc: "/mascot/dalto-compat-v3.webp",
    alt: "보랏빛 등나무 오행 궁합 달토 애니메이션",
    isPortrait: true,
    badgeText: (userName, partnerName) =>
      `💞 ${userName} × ${partnerName || "상대방"} 오행 궁합 제작 중`,
    headline: "달토가 두 분의 오행 궁합을 정밀 대조하는\u00A0중...\u00A0🐇💕",
  },
  daeun: {
    videoSrc: "/mascot/loops/dalto-daeun-loop.mp4",
    posterSrc: "/mascot/dalto-daeun-v3.webp",
    alt: "오로라 10년 대운 나침반 달토 애니메이션",
    isPortrait: true,
    badgeText: (userName) => `🧭 ${userName}의 인생 10년 대운 제작 중`,
    headline: "달토가 대운 나침반으로 10년 흐름을 읽는\u00A0중...\u00A0🐇🧭",
  },
  yeonun: {
    videoSrc: "/mascot/loops/dalto-yeonun-loop.mp4",
    posterSrc: "/mascot/dalto-yeonun-v3.webp",
    alt: "구름바다 항해 3년 흐름 달토 애니메이션",
    isPortrait: true,
    badgeText: (userName) => `⛵ ${userName}의 2026–2028 3년 흐름 제작 중`,
    headline: "달토가 구름바다 너머 3년 운세를 항해하는\u00A0중...\u00A0🐇⛵",
  },
  taekil: {
    videoSrc: "/mascot/loops/dalto-taekil-loop.mp4",
    posterSrc: "/mascot/dalto-taekil-v3.webp",
    alt: "한옥 모래시계 길일·택일 달토 애니메이션",
    isPortrait: true,
    badgeText: (userName) => `⏳ ${userName}의 맞춤 길일·택일 제작 중`,
    headline: "달토가 모래시계를 돌려 대박 길일을 고르는\u00A0중...\u00A0🐇⏳",
  },
  exam: {
    videoSrc: "/mascot/loops/dalto-exam-loop.mp4",
    posterSrc: "/mascot/dalto-exam-v3.webp",
    alt: "안경 쓴 시험·합격 두루마리 달토 애니메이션",
    isPortrait: true,
    badgeText: (userName) => `🎓 ${userName}의 시험·합격운 리포트 제작 중`,
    headline: "달토가 합격 두루마리를 펼쳐 타이밍을 보는\u00A0중...\u00A0🐇🎓",
  },
};

const DEFAULT_STAGES = [
  {
    step: "01",
    title: "만세력 8글자 절구에 담아 곱게 빻는 중...",
    sub: "양력/음력 절기 오차까지 0.01초 단위로 보정하고 있어요",
  },
  {
    step: "02",
    title: "오행 비율 & 2027 정미년 운기를 체에 거르는 중...",
    sub: "타고난 기운의 과다·결핍과 재물·인연 타이밍을 정밀 추출해요",
  },
  {
    step: "03",
    title: "달토의 핵심 풀이 + 따뜻한 처방전 완성! 🐇✨",
    sub: "결과 리포트와 달토 사주 카드를 예쁘게 포장하고 있어요",
  },
];

const COMPAT_STAGES = [
  {
    step: "01",
    title: "두 사람의 만세력·오행 절구에 담아 맞추는 중...",
    sub: "나와 상대방의 일주·시주 기운을 정밀하게 대조하고 있어요",
  },
  {
    step: "02",
    title: "일주 합·충과 오행 보완 궁합 점수 추출 중...",
    sub: "서로 채워주는 기운과 부딪히는 포인트를 짚어내고 있어요",
  },
  {
    step: "03",
    title: "달토의 정밀 궁합 리포트 완성! 🐇💕",
    sub: "두 분의 궁합 점수와 인연 공략법을 예쁘게 포장하고 있어요",
  },
];

export function AnalyzingView({
  userName,
  partnerName,
  menu,
  fastMode = false,
}: {
  userName: string;
  partnerName?: string;
  menu?: MenuCategory;
  fastMode?: boolean;
}) {
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    const step1Ms = fastMode ? 450 : 1000;
    const step2Ms = fastMode ? 900 : 2000;
    const t1 = setTimeout(() => setStageIdx(1), step1Ms);
    const t2 = setTimeout(() => setStageIdx(2), step2Ms);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [fastMode]);

  const stages = partnerName ? COMPAT_STAGES : DEFAULT_STAGES;
  const current = stages[stageIdx];
  const media = (menu && MENU_MEDIA_MAP[menu]) || DEFAULT_MEDIA;
  const displayName = userName || "당신";
  const isDetailedSaju = menu !== "today";

  return (
    <div className="min-h-[82vh] flex flex-col items-center justify-center px-3 sm:px-5 py-8 text-center relative">
      {/* 메뉴별 맞춤 달토 루프 영상 & 몽글몽글 파스텔 오라 */}
      <div
        className={`relative flex items-center justify-center mb-8 ${
          media.isPortrait ? "w-[260px] sm:w-[300px]" : "w-full max-w-xl sm:max-w-2xl"
        }`}
      >
        <div className="absolute w-72 h-72 sm:w-80 sm:h-80 rounded-full bg-gradient-to-tr from-[#f8c4b4]/55 via-[#fde6b8]/60 to-[#d9c2f8]/55 blur-2xl animate-pulse" />

        {/* 둥실둥실 떠다니는 미니 당근 & 달 */}
        <motion.span
          animate={{ y: [0, -6, 0], rotate: [-8, 8, -8] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-3 left-3 z-20 rounded-full bg-white/90 px-2.5 py-1 text-base shadow-md border border-orange-200"
        >
          🥕
        </motion.span>
        <motion.span
          animate={{ y: [0, 6, 0], scale: [1, 1.1, 1] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-3 right-3 z-20 rounded-full bg-white/90 px-2.5 py-1 text-base shadow-md border border-violet-200"
        >
          🌕
        </motion.span>

        <div
          style={{ WebkitMaskImage: "-webkit-radial-gradient(white, black)" }}
          className={`relative z-10 isolate overflow-hidden shadow-[0_22px_60px_rgba(92,72,155,0.22)] bg-[#291c4d] border border-white/60 ${
            media.isPortrait
              ? "w-full aspect-[3/4] rounded-[30px]"
              : "w-full max-w-xl sm:max-w-2xl aspect-video rounded-3xl"
          }`}
        >
          <video
            key={media.videoSrc}
            src={withAssetVersion(media.videoSrc)}
            poster={withAssetVersion(media.posterSrc)}
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            aria-label={media.alt}
            className="block w-full h-full object-cover object-center scale-[1.02] transform-gpu"
          />
        </div>

        <div className="absolute -bottom-3.5 z-20">
          <span className="inline-flex items-center gap-1.5 font-serif text-xs sm:text-sm font-black tracking-wide text-[#523e88] bg-white/95 px-4 py-1.5 rounded-full shadow-md border border-violet-200/80 whitespace-nowrap">
            {media.badgeText(displayName, partnerName)}
          </span>
        </div>
      </div>

      {/* 단계별 안내 카드 */}
      <div className="w-full max-w-md glass-card rounded-3xl p-6 space-y-3 border border-white/90">
        <p className="font-serif text-base sm:text-lg font-black text-[#3b2d66] leading-snug break-keep text-balance">
          {partnerName && !menu
            ? "달토가 달에서 절구 찧으며 두 분의 궁합 분석\u00A0중...\u00A0🐇💕"
            : media.headline}
        </p>

        {isDetailedSaju && (
          <p className="text-xs font-semibold text-[#6a5f7d] leading-relaxed break-keep text-balance bg-violet-50/80 border border-violet-100/90 rounded-xl px-3.5 py-2">
            {preventKoreanWidow(
              "정밀 사주 리포트를 맞춤 제작하는 중이라 잠시 시간이 걸릴 수 있어요. 화면을 닫지 말고 조금만 기다려 주세요 ✨"
            )}
          </p>
        )}

        <div className="flex items-center justify-center gap-2">
          {stages.map((s, idx) => (
            <span
              key={s.step}
              className={`h-2 rounded-full transition-all duration-500 ${
                idx <= stageIdx
                  ? "w-9 bg-gradient-to-r from-violet-400 via-rose-400 to-orange-400"
                  : "w-3 bg-violet-100"
              }`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={current.step}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="bg-white/75 rounded-2xl p-3.5 border border-violet-100/80"
          >
            <p className="text-[11px] font-extrabold tracking-widest text-orange-500 mb-1">
              DALTO SCANNING · {current.step} / 03
            </p>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug mb-1 break-keep text-balance">
              {preventKoreanWidow(current.title)}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed break-keep text-balance">
              {preventKoreanWidow(current.sub)}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
