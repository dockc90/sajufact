"use client";

import { useState } from "react";
import { MessageCircle, Sparkles } from "lucide-react";

interface ReflectionOption {
  id: string;
  emoji: string;
  label: string;
  daltoReply: string;
  chatPrompt: string;
}

interface InteractiveReflectionCutProps {
  variant: "temperament" | "risk" | "love";
  userName: string;
  missingElementKo: string;
  bestMonthLabel: string;
  onAskDalto?: (prompt: string) => void;
}

export function InteractiveReflectionCut({
  variant,
  userName,
  missingElementKo,
  bestMonthLabel,
  onAskDalto,
}: InteractiveReflectionCutProps) {
  const [pickedId, setPickedId] = useState<string | null>(null);

  const config: {
    question: string;
    options: ReflectionOption[];
  } =
    variant === "love"
      ? {
          question: `${userName}님, 요즘 연애·인연에서 가장 마음이 쓰이는 쪽은 어디인가요?`,
          options: [
            {
              id: "new",
              emoji: "🌱",
              label: "새로운 인연이 언제 올지",
              daltoReply: `${bestMonthLabel} 전후로 도화·인연 문이 가장 크게 열려요. 소개팅보다 취향·일상이 겹치는 자리에서 먼저 가볍게 웃어주는 순간 흐름이 바뀝니다.`,
              chatPrompt: `${bestMonthLabel} 전후로 새 인연을 만나려면 어디에 가고 뭘 준비하면 좋을까?`,
            },
            {
              id: "some",
              emoji: "💓",
              label: "지금 신경 쓰이는 그 사람 마음",
              daltoReply: `혼자 속으로 시뮬레이션을 돌릴수록 오해가 커지는 사주예요. 답장을 재기보다 가벼운 안부·공통 화제 하나로 상대의 온도를 3일만 관찰해 보세요.`,
              chatPrompt: `지금 신경 쓰이는 사람에게 내가 먼저 다가가도 될지, 어떤 말투가 잘 통할지 봐줘.`,
            },
            {
              id: "heal",
              emoji: "🫧",
              label: "지친 연애 패턴 끊어내기",
              daltoReply: `늘 맞추다 혼자 서운해지는 패턴은 부족한 ${missingElementKo} 기운이 비어 있을 때 반복돼요. 내 기준 1가지를 먼저 지키는 연습이 진짜 좋은 인연을 데려옵니다.`,
              chatPrompt: `내가 연애에서 반복해서 손해 보는 패턴을 끊고 좋은 인연을 만나는 법 알려줘.`,
            },
          ],
        }
      : variant === "risk"
      ? {
          question: `${userName}님, 2027 정미년에 가장 먼저 지키고 싶은 목표는 무엇인가요?`,
          options: [
            {
              id: "money",
              emoji: "💰",
              label: "통장 잔고·현금 흐름 키우기",
              daltoReply: `${bestMonthLabel} 상승 구간에 수입 파이프를 넓히되, 지출 주의 달엔 72시간 결제 보류 룰만 지켜도 체감 저축액이 눈에 띄게 달라져요.`,
              chatPrompt: `2027년에 내 사주로 돈이 가장 잘 모이는 구체적인 수익·저축 전략 짜줘.`,
            },
            {
              id: "career",
              emoji: "🚀",
              label: "이직·승진·커리어 판 바꾸기",
              daltoReply: `감정적인 퇴사보다 ${bestMonthLabel}을 타깃으로 포트폴리오·조건표를 미리 3곳 이상 비교해 두면 훨씬 유리한 연봉과 자리를 잡을 수 있어요.`,
              chatPrompt: `2027년 이직·승진 타이밍과 연봉 협상 전략을 내 사주 기준으로 알려줘.`,
            },
            {
              id: "peace",
              emoji: "🛡️",
              label: "큰 실수·사람 스트레스 막기",
              daltoReply: `올해는 부족한 ${missingElementKo} 기운을 챙기며 감정적 약속·구두 합의를 피하는 것만으로도 80%의 리스크를 원천 차단할 수 있어요.`,
              chatPrompt: `2027년에 내가 가장 조심해야 할 인간관계·계약 함정과 예방법 알려줘.`,
            },
          ],
        }
      : {
          question: `${userName}님, 방금 읽은 기질 풀이 중 가장 찔렸던 포인트는 무엇인가요?`,
          options: [
            {
              id: "overthink",
              emoji: "🧠",
              label: "속으로만 혼자 끙끙 앓는 습관",
              daltoReply: `겉으론 침착해 보여도 머릿속 탭이 20개씩 켜져 있기 쉬워요. 밤늦게 결론 내리지 말고 종이에 3줄만 적어 내려놓으면 부족한 ${missingElementKo} 기운이 금방 회복돼요.`,
              chatPrompt: `생각이 너무 많아서 지칠 때 내 사주에 딱 맞는 멘탈 리셋법 알려줘.`,
            },
            {
              id: "speed",
              emoji: "⚡",
              label: "꽂히면 달리고 금방 번아웃 오는 패턴",
              daltoReply: `폭발적인 몰입력이 큰 무기지만 속도 조절이 핵심이에요. ${bestMonthLabel}처럼 운이 밀어줄 때 집중하고 평소엔 의식적으로 20% 여백을 남겨두세요.`,
              chatPrompt: `내 사주의 강점을 살리면서 번아웃 없이 성과를 내는 나만의 리듬 알려줘.`,
            },
            {
              id: "people",
              emoji: "🤝",
              label: "남 챙기다 내 에너지를 다 쓰는 점",
              daltoReply: `정이 많아서 거절을 미루다 뒤늦게 지치는 구조예요. 올해는 '나를 채워주는 사람'과 '에너지만 빼가는 사람'의 선을 부드럽지만 분명히 그어보세요.`,
              chatPrompt: `내 사주에서 나에게 복을 주는 귀인과 거리를 둬야 할 상극 유형 알려줘.`,
            },
          ],
        };

  const picked = config.options.find((o) => o.id === pickedId) ?? null;

  return (
    <section className="glass-card rounded-3xl p-4 sm:p-5 border border-violet-200/80 bg-gradient-to-br from-[#fffaf5]/95 via-[#fdf4fc]/95 to-[#f5efff]/95 space-y-3 text-left">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-[#4c3787] px-2.5 py-0.5 text-[10px] font-black">
          <Sparkles className="w-3 h-3" />
          달토의 1초 질문 컷 · 지금 내 마음 체크
        </span>
        <p className="font-serif text-sm font-black text-[#261e3c] break-keep">
          {config.question}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {config.options.map((opt) => {
          const active = opt.id === pickedId;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPickedId(opt.id)}
              className={`rounded-2xl px-3 py-2.5 text-left border transition text-xs font-extrabold flex items-center gap-2 break-keep ${
                active
                  ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white border-transparent shadow-sm"
                  : "bg-white/95 text-[#261e3c] border-violet-100 hover:border-violet-300"
              }`}
            >
              <span className="text-base shrink-0">{opt.emoji}</span>
              <span className="leading-snug">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {picked && (
        <div className="rounded-2xl bg-white/95 border border-violet-200/80 p-3.5 space-y-2.5 shadow-2xs">
          <p className="text-xs text-slate-700 leading-relaxed break-keep">
            🐇 <strong className="text-[#4c3787]">달토의 즉답:</strong>{" "}
            {picked.daltoReply}
          </p>
          {onAskDalto && (
            <button
              type="button"
              onClick={() => onAskDalto(picked.chatPrompt)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200 text-[#4c3787] px-3 py-1.5 text-[11px] font-extrabold transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              이 주제로 달토 1:1 상담실에 바로 물어보기 →
            </button>
          )}
        </div>
      )}
    </section>
  );
}
