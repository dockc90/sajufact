"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { withAssetVersion } from "@/lib/asset-version";
import { preventKoreanWidow } from "@/lib/text-balance";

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
  fastMode = false,
}: {
  userName: string;
  partnerName?: string;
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

  return (
    <div className="min-h-[82vh] flex flex-col items-center justify-center px-3 sm:px-5 py-8 text-center relative">
      {/* 달토끼 달토 절구 찧기 풀블리드 루프 영상 & 몽글몽글 파스텔 오라 */}
      <div className="relative w-full max-w-xl sm:max-w-2xl flex items-center justify-center mb-8">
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
          className="relative z-10 isolate w-full max-w-xl sm:max-w-2xl aspect-video rounded-3xl overflow-hidden shadow-[0_22px_60px_rgba(92,72,155,0.22)] bg-[#291c4d]"
        >
          <video
            src={withAssetVersion("/mascot/dalto-mortar-loop-v3.mp4")}
            poster={withAssetVersion("/mascot/dalto-mortar-v3.webp")}
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            aria-label="달 위에서 절구 찧는 2D 수채화 달토끼 달토 애니메이션"
            className="block w-full h-full object-cover object-center scale-[1.03] transform-gpu"
          />
        </div>

        <div className="absolute -bottom-3.5 z-20">
          <span className="inline-flex items-center gap-1.5 font-serif text-xs sm:text-sm font-black tracking-wide text-[#523e88] bg-white/95 px-4 py-1.5 rounded-full shadow-md border border-violet-200/80 whitespace-nowrap">
            {partnerName
              ? `🐇 ${userName || "당신"} × ${partnerName} 인연 절구 찧는 중`
              : `🐇 ${userName || "당신"}의 원국 절구 찧는 중`}
          </span>
        </div>
      </div>

      {/* 단계별 안내 카드 */}
      <div className="w-full max-w-md glass-card rounded-3xl p-6 space-y-3 border border-white/90">
        <p className="font-serif text-base sm:text-lg font-black text-[#3b2d66] leading-snug break-keep text-balance">
          {partnerName
            ? "달토가 달에서 절구 찧으며 두 분의 궁합 분석\u00A0중...\u00A0🐇💕"
            : "달토가 달에서 절구 찧으며 사주 분석\u00A0중...\u00A0🐇🌕"}
        </p>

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
