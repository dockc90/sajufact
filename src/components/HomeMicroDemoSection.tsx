"use client";

import { useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import type { MenuCategory } from "@/lib/saju-types";
import { preventKoreanWidow } from "@/lib/text-balance";

interface HomeMicroDemoSectionProps {
  onRunMenu: (menu: MenuCategory) => void;
  onOpenChat: (initialContext?: string) => void;
}

type MoodKey = "love" | "career" | "mind";

const MICRO_DEMO_ITEMS: Array<{
  id: MoodKey;
  emoji: string;
  chip: string;
  question: string;
  daltoReply: string;
  actionTip: string;
  ctaLabel: string;
  targetMenu: MenuCategory;
}> = [
  {
    id: "love",
    emoji: "💕",
    chip: "연애·인연",
    question: "요즘 자꾸 신경 쓰이는 사람, 나랑 잘 맞을까?",
    daltoReply:
      "달토가 일지(배우자궁)와 오행 상생·상극을 먼저 살펴봐요. 겉으로는 무심해 보여도 내 부족한 오행을 채워주는 사람인지, 아니면 잠깐 스치는 도화 바람인지 사주 원국과 올해 월운에서 또렷하게 갈려요.",
    actionTip: "오늘의 팁 · 답장을 재기 전에 내 일간과 상대의 리듬 차이부터 확인해 보세요.",
    ctaLabel: "연애·도화살 30% 무료로 보기",
    targetMenu: "love",
  },
  {
    id: "career",
    emoji: "💰",
    chip: "2027 돈·이직",
    question: "버틸까, 옮길까? 2027 정미년에 돈이 풀리는 달은?",
    daltoReply:
      "2027 정미년(丁未)은 따뜻한 불과 흙의 해라, 내 사주에 목·화·금이 어떻게 놓였는지에 따라 '치고 나갈 달'과 '현금을 지킬 달'이 분명해요. 12개월 흐름 곡선에서 내 황금 달 2개를 미리 캘린더에 표시해 두면 훨씬 덜 흔들려요.",
    actionTip: "오늘의 팁 · 충동 결정보다 내 상승 달(황금 월)에 맞춰 이력서·계약을 배치하세요.",
    ctaLabel: "2027 정미년 흐름 무료 보기",
    targetMenu: "newyear2027",
  },
  {
    id: "mind",
    emoji: "🫧",
    chip: "지친 마음·방향",
    question: "남들 속도에 맞추다 지쳤는데, 원래 내 페이스가 뭘까?",
    daltoReply:
      "사주에는 저마다 다르게 피는 계절이 있어요. 남이 봄에 달린다고 겨울에 태어난 나무가 조급해할 필요는 없어요. 내가 어떤 자연 물상으로 태어났는지 알면 억지 노력을 내려놓고 힘이 붙는 방향이 보여요.",
    actionTip: "오늘의 팁 · 오늘 밤 11시마다 무료 수다권 1장(3회)이 열려요. 편하게 털어놓아도 좋아요.",
    ctaLabel: "990원 사주 앞부분 무료 보기",
    targetMenu: "lifetime",
  },
];

const EXPERIENCE_SCENES = [
  {
    emoji: "🌿",
    badge: "만세력 + 자연 물상",
    title: "한자 몰라도 이해되는 내 기질",
    desc: "진태양시 보정 4기둥 8글자를 큰 소나무·보석·봄비 같은 10가지 자연 물상과 부족 오행 개운 처방으로 풀어드려요.",
  },
  {
    emoji: "📅",
    badge: "2027 월운 · .ics 캘린더",
    title: "황금 달·주의 달을 폰 캘린더로",
    desc: "12개월 운세 파동 그래프를 보고, 내게 유리한 황금 달과 길일을 애플·구글 캘린더에 원터치로 담아둘 수 있어요.",
  },
  {
    emoji: "🎴",
    badge: "9:16 잠금화면 · 1:1 상담",
    title: "소장용 카드 & 매일 무료 수다권",
    desc: "오늘의 신분 행운카드와 9:16 개운 잠금화면 배경을 저장하고, 매일 밤 11시 충전되는 무료 수다권으로 바로 질문해요.",
  },
];

export function HomeMicroDemoSection({
  onRunMenu,
  onOpenChat,
}: HomeMicroDemoSectionProps) {
  const [selectedMood, setSelectedMood] = useState<MoodKey>("love");
  const activeItem =
    MICRO_DEMO_ITEMS.find((item) => item.id === selectedMood) ??
    MICRO_DEMO_ITEMS[0];

  return (
    <section className="space-y-3.5 text-left">
      {/* 1초 달토 맛보기 미니 인터랙션 */}
      <div className="glass-card rounded-3xl p-4 sm:p-5 border border-violet-200/80 bg-gradient-to-br from-[#fffaf5]/95 via-[#fdf5fc]/95 to-[#f5f0ff]/95 space-y-3.5 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-[#4c3787] px-2.5 py-0.5 text-[10.5px] font-black">
              <Sparkles className="w-3 h-3" />
              1초 달토 맛보기 · 체험 미리보기
            </span>
            <span className="text-[10.5px] font-bold text-slate-400">
              로그인 없이 바로 눌러보기
            </span>
          </div>
          <h2 className="font-serif text-base sm:text-lg font-black text-[#2b2242] break-keep text-balance">
            {preventKoreanWidow("지금 마음속에서 가장 걸리는 주제를 눌러보세요")}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {MICRO_DEMO_ITEMS.map((item) => {
            const active = item.id === selectedMood;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedMood(item.id)}
                className={`rounded-2xl px-2.5 py-2.5 text-center border transition ${
                  active
                    ? "bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] text-white border-transparent shadow-sm"
                    : "bg-white/90 text-[#2b2242] border-violet-100 hover:border-violet-300"
                }`}
              >
                <span className="block text-base leading-none mb-1">
                  {item.emoji}
                </span>
                <span className="block text-[11px] sm:text-xs font-black whitespace-nowrap">
                  {item.chip}
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl bg-white/95 border border-violet-100 p-3.5 sm:p-4 space-y-2.5 shadow-2xs">
          <p className="text-xs font-black text-[#5c489b] break-keep">
            Q. “{activeItem.question}”
          </p>
          <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed break-keep">
            🐇 <strong className="text-[#2b2242]">달토의 한마디:</strong>{" "}
            {activeItem.daltoReply}
          </p>
          <p className="rounded-xl bg-amber-50/90 border border-amber-200/70 px-3 py-2 text-[11px] font-semibold text-amber-900 break-keep">
            {activeItem.actionTip}
          </p>
          <div className="flex flex-col sm:flex-row gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onRunMenu(activeItem.targetMenu)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 text-white px-3.5 py-2.5 text-xs font-black shadow-xs transition"
            >
              {activeItem.ctaLabel}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenChat(activeItem.question)}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200 text-[#4c3787] px-3.5 py-2.5 text-xs font-extrabold transition shrink-0"
            >
              💬 달토에게 바로 묻기
            </button>
          </div>
        </div>
      </div>

      {/* 정직한 기능 미리보기 3카드 (허위 후기·가짜 별점 대신 실제 제공 기능 안내) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs sm:text-sm font-extrabold text-[#2b2242]">
            🌙 이런 순간에 달토사주를 열어보세요
          </span>
          <span className="text-[10.5px] font-bold text-slate-400">
            EXPERIENCE PREVIEW
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {EXPERIENCE_SCENES.map((scene) => (
            <div
              key={scene.title}
              className="glass-card rounded-2xl p-3.5 border border-white/95 space-y-1.5"
            >
              <div className="flex items-center gap-1.5">
                <span className="text-base">{scene.emoji}</span>
                <span className="rounded-full bg-violet-50 border border-violet-100 text-[#5c489b] px-2 py-0.5 text-[10px] font-extrabold">
                  {scene.badge}
                </span>
              </div>
              <p className="text-xs font-black text-[#2b2242] break-keep">
                {scene.title}
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed break-keep">
                {scene.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
