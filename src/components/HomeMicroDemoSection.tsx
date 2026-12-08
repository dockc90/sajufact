"use client";

import { useState } from "react";
import { ArrowRight, Coins, Heart, MessageCircle, Moon } from "lucide-react";
import type { MenuCategory } from "@/lib/saju-types";
import { preventKoreanWidow } from "@/lib/text-balance";

interface HomeMicroDemoSectionProps {
  onRunMenu: (menu: MenuCategory) => void;
  onOpenChat: (initialContext?: string) => void;
}

type MoodKey = "love" | "career" | "mind";

const MICRO_DEMO_ITEMS: Array<{
  id: MoodKey;
  icon: "love" | "career" | "mind";
  chip: string;
  question: string;
  daltoReply: string;
  actionTip: string;
  ctaLabel: string;
  targetMenu: MenuCategory;
}> = [
  {
    id: "love",
    icon: "love",
    chip: "연애·인연",
    question: "요즘 자꾸 신경 쓰이는 사람, 나랑 잘 맞을까?",
    daltoReply:
      "타고난 연애 성향과 상대와의 오행 궁합을 함께 살펴봐요. 겉으로는 무심해 보여도 내 부족한 기운을 채워주는 인연인지, 잠깐 스치는 설렘인지 사주 흐름에서 또렷하게 갈려요.",
    actionTip: "오늘의 처방 · 답장 속도를 재기 전에 나와 상대의 감정 리듬 차이부터 확인해 보세요.",
    ctaLabel: "연애·인연운 30% 무료로 보기",
    targetMenu: "love",
  },
  {
    id: "career",
    icon: "career",
    chip: "2027 돈·이직",
    question: "버틸까, 옮길까? 2027년에 돈이 풀리는 달은?",
    daltoReply:
      "2027년(정미년)은 따뜻한 불과 흙의 기운이 강한 해라, 내 사주 구성에 따라 치고 나갈 달과 현금을 지킬 달이 분명해요. 12개월 흐름에서 내 황금 달 2개를 캘린더에 미리 표시해 두면 훨씬 덜 흔들려요.",
    actionTip: "오늘의 처방 · 충동 결정보다 내 상승 달(황금 월)에 맞춰 이력서와 계약을 배치하세요.",
    ctaLabel: "2027 신년 흐름 무료 보기",
    targetMenu: "newyear2027",
  },
  {
    id: "mind",
    icon: "mind",
    chip: "지친 마음·방향",
    question: "남들 속도에 맞추다 지쳤는데, 원래 내 페이스가 뭘까?",
    daltoReply:
      "사람마다 각자 잘 피어나는 계절이 달라요. 남이 봄에 달린다고 겨울에 태어난 나무가 조급해할 필요는 없어요. 나를 닮은 자연 물상을 알면 억지 노력을 내려놓고 힘이 붙는 방향이 보여요.",
    actionTip: "오늘의 처방 · 매일 밤 11시마다 무료 수다권 1장(3회)이 충전돼요. 편하게 털어놓아도 좋아요.",
    ctaLabel: "990원 사주 앞부분 무료 보기",
    targetMenu: "lifetime",
  },
];

function MoodIcon({ type, active }: { type: "love" | "career" | "mind"; active: boolean }) {
  const cls = `w-4 h-4 shrink-0 ${active ? "text-amber-200" : "text-[#6d42c7]"}`;
  if (type === "love") return <Heart className={cls} aria-hidden="true" />;
  if (type === "career") return <Coins className={cls} aria-hidden="true" />;
  return <Moon className={cls} aria-hidden="true" />;
}

export function HomeMicroDemoSection({
  onRunMenu,
  onOpenChat,
}: HomeMicroDemoSectionProps) {
  const [selectedMood, setSelectedMood] = useState<MoodKey>("love");
  const activeItem =
    MICRO_DEMO_ITEMS.find((item) => item.id === selectedMood) ??
    MICRO_DEMO_ITEMS[0];

  return (
    <section
      aria-labelledby="home-micro-demo-heading"
      className="glass-card rounded-[28px] p-5 sm:p-6 space-y-4 text-left"
    >
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <h2
          id="home-micro-demo-heading"
          className="font-serif text-lg sm:text-xl font-black text-[#261e3c] break-keep text-balance"
        >
          {preventKoreanWidow("지금 마음속에서 가장 걸리는 고민을 골라보세요")}
        </h2>
        <span className="text-xs font-semibold text-slate-500">
          로그인 없이 1초 미리보기
        </span>
      </div>

      <div
        role="tablist"
        aria-label="고민 주제 미리보기"
        className="grid grid-cols-3 gap-2"
      >
        {MICRO_DEMO_ITEMS.map((item) => {
          const active = item.id === selectedMood;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedMood(item.id)}
              className={`min-h-[48px] rounded-2xl px-2.5 py-2.5 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center border transition ${
                active
                  ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white border-transparent shadow-sm"
                  : "bg-[#fffcf9] text-[#261e3c] border-[#e9dff2] hover:border-[#6d42c7]/45"
              }`}
            >
              <MoodIcon type={item.icon} active={active} />
              <span className="text-xs sm:text-[13px] font-black whitespace-nowrap">
                {item.chip}
              </span>
            </button>
          );
        })}
      </div>

      <div className="pt-4 border-t border-[#e9dff2] space-y-3">
        <p className="text-[13.5px] sm:text-sm font-black text-[#4e3a8f] break-keep">
          Q. &ldquo;{activeItem.question}&rdquo;
        </p>
        <p className="text-[13.5px] sm:text-sm text-[#4c435e] leading-[1.7] break-keep">
          🐇 <strong className="text-[#261e3c]">달토의 한마디:</strong>{" "}
          {activeItem.daltoReply}
        </p>
        <p className="text-xs sm:text-[13px] font-semibold text-[#925b0c] bg-[#fff4e8] px-3.5 py-2.5 rounded-xl leading-relaxed break-keep">
          {activeItem.actionTip}
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onRunMenu(activeItem.targetMenu)}
            className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white px-4 py-3 text-[13px] sm:text-sm font-black shadow-sm transition"
          >
            {activeItem.ctaLabel}
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => onOpenChat(activeItem.question)}
            className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#f3edf8] hover:bg-[#e9dff2] text-[#4e3a8f] px-4 py-3 text-[13px] sm:text-sm font-extrabold transition shrink-0"
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            달토에게 바로 묻기
          </button>
        </div>
      </div>
    </section>
  );
}
