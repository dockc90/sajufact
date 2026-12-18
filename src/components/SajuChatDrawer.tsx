"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MessageCircleHeart,
  Plus,
  Send,
  Sparkles,
  Ticket,
  X,
} from "lucide-react";
import { getNext23KstCountdown } from "@/lib/saju-constants";
import { withAssetVersion } from "@/lib/asset-version";
import {
  CHAT_PERSONAS,
  CHAT_TOPIC_CATEGORIES,
  getChatPersona,
} from "@/lib/chat-personas";
import type {
  ChatMessage,
  ChatPersonaId,
  SajuReport,
  WalletProfile,
} from "@/lib/saju-types";
import { buildOrderAuthHeaders } from "@/lib/order-client";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { buildWalletAuthHeaders } from "@/lib/wallet-client";
import type { SanitizedWallet } from "@/lib/wallet-db";
import { withParticle } from "@/lib/korean";
import { LEGAL_NOTICES } from "@/lib/legal";
import { LOCKED_PREVIEW_NOTICE } from "@/lib/paywall-policy";

export interface ChatConsumptionReceipt {
  kind: "followup" | "ticket" | "coin";
  label: string;
  prevTickets: number;
  prevCoins: number;
  prevFollowUps: number;
}

interface SajuChatDrawerProps {
  open: boolean;
  orderCode?: string | null;
  initialServerMessages?: ChatMessage[];
  walletId: string;
  profile: WalletProfile;
  coins: number;
  freeChatTickets?: number;
  followUpCredits?: number;
  initialContext?: string;
  initialPersonaId?: ChatPersonaId;
  activeReport?: SajuReport | null;
  isReportUnlocked?: boolean;
  onClose: () => void;
  onConsumeForChat: () => ChatConsumptionReceipt | null;
  onRefundForChat?: (receipt: ChatConsumptionReceipt) => void;
  onOpenChargeModal: () => void;
  onMessagesSynced?: (messages: ChatMessage[]) => void;
  onWalletSynced?: (wallet: SanitizedWallet) => void;
  onUnauthorized?: () => void;
}

type ChatStep = "select-model" | "select-topic" | "chat";

let messageSeq = 0;

function createChatMessage(
  role: "user" | "assistant",
  content: string,
  suggestions?: string[]
): ChatMessage {
  messageSeq += 1;
  return {
    id: `${role === "user" ? "u" : "a"}-${Date.now()}-${messageSeq}`,
    role,
    content,
    createdAt: new Date().toISOString(),
    ...(suggestions ? { suggestions } : {}),
  };
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-extrabold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderFormattedContent(text: string) {
  const lines = text.split("\n");
  const isSectionHeader = (line: string) =>
    /^(🎯|🔍|📅|✅|🍀|📌|💊|🌷)\s*/.test(line.trim());

  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <span key={lineIdx} className="block h-1.5" />;
    }
    if (isSectionHeader(trimmed)) {
      return (
        <span
          key={lineIdx}
          className="block mt-2.5 first:mt-0 text-[12.5px] font-black text-[#3b2870]"
        >
          {renderInlineBold(line)}
        </span>
      );
    }
    return (
      <span key={lineIdx} className="block">
        {renderInlineBold(line)}
      </span>
    );
  });
}

const REPORT_MENU_LABEL: Record<string, string> = {
  lifetime: "990원 평생 사주",
  newyear2027: "2027 신년운세",
  wealth: "재물·직업·이직운",
  love: "연애·도화살 운세",
  compatibility: "너와 나의 오행 궁합",
  daeun: "인생 10년 대운",
  yeonun: "2026~2028 3년 흐름",
  taekil: "계약·이직·고백 길일",
  exam: "시험·합격운",
  health: "오행 체질·건강 진단",
  today: "오늘 일진 · 행운카드",
};

function cleanReportField(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed === LOCKED_PREVIEW_NOTICE ||
    trimmed.includes("잠금 해제 후 공개")
  ) {
    return "";
  }
  return trimmed;
}

function buildReportDbSummary(
  report: SajuReport,
  isUnlocked = true
): string {
  const menuLabel = REPORT_MENU_LABEL[report.input.menu] ?? report.input.menu;
  const lines: string[] = [
    `[리포트 종류] ${menuLabel}${isUnlocked ? "" : " (30% 미리보기 상태)"}`,
    `[내담자] ${report.input.name} (${report.dayMasterHangul}${report.dayBranchHangul ?? ""}일주 / 최강: ${report.dominantElement}, 결핍: ${report.weakestElement})`,
    `[핵심 한줄] ${report.oneLineFact}`,
  ];

  const mistakeRule = cleanReportField(report.criticalMistake2027.actionRule);
  lines.push(
    `[2027 주의] ${report.criticalMistake2027.dangerMonth} - ${report.criticalMistake2027.title}${mistakeRule ? ` (${mistakeRule})` : ""}`,
    `[2027 횡재] ${report.windfallTiming.bestMonth} - ${report.windfallTiming.moneyRoute}`
  );

  if (report.compatibility) {
    const c = report.compatibility;
    lines.push(
      `[궁합 대상] ${c.partnerName} (${c.relationLabel ?? "상대방"}) / 오행: ${c.userElementKo ?? ""} × ${c.partnerElementKo ?? ""} / 궁합점수: ${c.score}점 (${c.gradeLabel})`,
      `[궁합 헤드라인] ${c.headline}`
    );
    const dynamicRole = cleanReportField(c.dynamicRole);
    const conflictPoint = cleanReportField(c.conflictPoint);
    const solutionTip = cleanReportField(c.solutionTip);
    if (isUnlocked && dynamicRole) lines.push(`[에너지 역학] ${dynamicRole}`);
    if (isUnlocked && conflictPoint) lines.push(`[갈등 주의] ${conflictPoint}`);
    if (isUnlocked && solutionTip) lines.push(`[솔루션] ${solutionTip}`);
    if (c.todayCompat) {
      lines.push(
        `[오늘 궁합] ${c.todayCompat.dateLabel} ${c.todayCompat.score}점 (${c.todayCompat.keyword}) - ${c.todayCompat.tip}`
      );
    }
    if (isUnlocked && c.tomorrowCompat) {
      const tomorrowTip = cleanReportField(c.tomorrowCompat.tip);
      lines.push(
        `[내일 궁합] ${c.tomorrowCompat.dateLabel} ${c.tomorrowCompat.score}점 (${c.tomorrowCompat.keyword})${tomorrowTip ? ` - ${tomorrowTip}` : ""}`
      );
    }
    if (isUnlocked && c.actionMissions?.length) {
      const validMissions = c.actionMissions
        .filter((m) => cleanReportField(m.action))
        .map((m) => `${m.title}: ${m.action}`);
      if (validMissions.length > 0) {
        lines.push(`[추천 행동 미션] ${validMissions.join(" / ")}`);
      }
    }
    if (isUnlocked && c.cheatKeys) {
      const charm = cleanReportField(c.cheatKeys.charmLine);
      const reconcile = cleanReportField(c.cheatKeys.reconcileSignal);
      if (charm) lines.push(`[호감도 한마디] ${charm}`);
      if (reconcile) lines.push(`[화해 시그널] ${reconcile}`);
    }
  } else if (report.input.menu === "love" && report.loveReport) {
    lines.push(
      `[연애 패턴] ${report.loveReport.patternTitle}`,
      `[끌림 포인트] ${report.loveReport.attractionTrigger}`
    );
    const timing = cleanReportField(report.loveReport.goldenTiming);
    const rx = cleanReportField(report.loveReport.lovePrescription);
    if (isUnlocked && timing) lines.push(`[도화 타이밍] ${timing}`);
    if (isUnlocked && rx) lines.push(`[연애 처방] ${rx}`);
  } else if (report.input.menu === "daeun" && report.daeunReport) {
    const goldenAge = cleanReportField(report.daeunReport.goldenAge);
    const headline = cleanReportField(report.daeunReport.headline);
    if (isUnlocked && (goldenAge || headline)) {
      lines.push(`[대운 황금기] ${goldenAge}${headline ? ` - ${headline}` : ""}`);
    }
    if (isUnlocked) {
      const validDecades = report.daeunReport.decades
        .filter((d) => d.score > 0 && cleanReportField(d.summary))
        .map((d) => `${d.ageRange} ${d.ganZhi}(${d.score}점): ${d.summary}`);
      if (validDecades.length > 0) {
        lines.push(`[10년 대운] ${validDecades.join(" / ")}`);
      }
    }
  } else if (report.input.menu === "yeonun" && report.yeonunReport) {
    lines.push(
      `[3년 연운] ${report.yeonunReport.headline} / ${report.yeonunReport.years
        .map((y) => `${y.year}년(${y.score}점·${y.badge})`)
        .join(", ")}`
    );
  } else if (report.input.menu === "taekil" && report.taekilReport) {
    if (isUnlocked) {
      const validDates = report.taekilReport.recommendedDates
        .filter((d) => cleanReportField(d.dateLabel))
        .map((d) => `${d.dateLabel}(${d.purpose})`);
      if (validDates.length > 0) {
        lines.push(`[추천 길일] ${validDates.join(", ")}`);
      }
      const avoid = cleanReportField(report.taekilReport.avoidDatesNote);
      if (avoid) lines.push(`[피할 날] ${avoid}`);
    }
  } else if (report.input.menu === "exam" && report.examReport) {
    lines.push(`[공부 스타일] ${report.examReport.strengthStudyStyle}`);
    if (isUnlocked) {
      if (report.examReport.passScore > 0) {
        lines.push(
          `[합격 지수] ${report.examReport.passScore}점 (${report.examReport.passGradeLabel})`
        );
      }
      const months = cleanReportField(report.examReport.bestExamMonths);
      const trap = cleanReportField(report.examReport.cautionTrap);
      if (months) lines.push(`[합격 피크] ${months}`);
      if (trap) lines.push(`[주의 함정] ${trap}`);
    }
  } else if (report.input.menu === "health") {
    lines.push(`[취약 부위] ${report.healthReport.vulnerableOrgans}`);
    const burnout = cleanReportField(report.healthReport.burnoutPattern);
    const caution = cleanReportField(report.healthReport.cautionSeason2027);
    const rx = cleanReportField(report.healthReport.dailyPrescription);
    if (isUnlocked && burnout) lines.push(`[번아웃 신호] ${burnout}`);
    if (isUnlocked && caution) lines.push(`[건강 주의 시기] ${caution}`);
    if (isUnlocked && rx) lines.push(`[일상 건강 처방] ${rx}`);
  } else if (report.input.menu === "lifetime") {
    lines.push(`[본성] ${report.coreFactReport.temperament}`);
    const leak = cleanReportField(report.coreFactReport.moneyLeakHabit);
    const toxic = cleanReportField(report.coreFactReport.toxicRelationWarning);
    if (isUnlocked && leak) lines.push(`[소비 습관] ${leak}`);
    if (isUnlocked && toxic) lines.push(`[상극 주의] ${toxic}`);
  } else if (report.input.menu === "today" && report.todayReport) {
    lines.push(
      `[오늘 일진] ${report.todayReport.score}점 - ${report.todayReport.headline} (행운시간: ${report.todayReport.luckyTime}, 피할 행동: ${report.todayReport.avoidAction})`
    );
  }

  return lines.join("\n");
}

function buildReportSuggestions(report: SajuReport): string[] {
  if (report.compatibility) {
    const p = report.compatibility.partnerName;
    return [
      `${p}님과 오늘·내일 잘 지내는 팁은?`,
      `${p}님과 절대 피해야 할 말투·행동은?`,
      `${p}님 마음을 여는 핵심 대화법은?`,
      `우리 관계가 더 좋아지려면 뭘 바꿀까?`,
    ];
  }
  switch (report.input.menu) {
    case "love":
      return [
        "내 도화 타이밍에 인연 만나는 법은?",
        "연애할 때 자꾸 반복되는 내 약점은?",
        "나와 잘 맞는 상대 성향이 궁금해",
        "지금 썸/연애에서 먼저 할 행동은?",
      ];
    case "daeun":
      return [
        "황금 대운 오기 전에 뭘 준비할까?",
        "대운 바뀌는 시기에 피해야 할 선택은?",
        "내 평생 가장 큰 재물 기회는 언제야?",
        "10년 대운에서 커리어 방향 잡는 법은?",
      ];
    case "yeonun":
      return [
        "2026~2028년 중 승부수 던질 해는?",
        "3년 흐름에서 이직·사업 타이밍은?",
        "손실 피하려면 어느 시기를 조심할까?",
        "3개년 재물 모으는 핵심 전략은?",
      ];
    case "taekil":
      return [
        "추천 길일 중에 가장 좋은 날 하나만!",
        "피해야 할 날에 일정이 겹치면 어떡해?",
        "계약·이직 당일 운 올리는 행동은?",
        "고백·중요 연락하기 좋은 시간대는?",
      ];
    case "exam":
      return [
        "합격 확률 높이는 나만의 공부 루틴은?",
        "시험 직전 멘탈 흔들릴 때 대처법은?",
        "시험 당일 가장 조심해야 할 실수는?",
        "내 사주에 잘 맞는 시험 과목·직렬은?",
      ];
    case "lifetime":
      return [
        "내 사주에서 돈 새는 구멍 막는 법은?",
        "나를 도와주는 귀인은 어떤 사람이야?",
        "내 타고난 무기를 직업에 쓰는 법은?",
        "평생 조심해야 할 인간관계 유형은?",
      ];
    case "today":
      return [
        "오늘 하루 가장 조심해야 할 순간은?",
        "오늘 행운 시간대에 뭘 하면 좋을까?",
        "오늘 금전·소비에서 주의할 점은?",
        "오늘 대인관계·연락 운은 어때?",
      ];
    default:
      return [
        "2027년에 가장 조심할 달과 이유는?",
        "2027년 돈·기회가 터지는 달은?",
        "올해 내 사주에서 꼭 바꿀 습관 1개는?",
        "올해 나를 돕는 귀인 특징이 궁금해",
      ];
  }
}

function getStorageKey(walletId: string, personaId: ChatPersonaId): string {
  return `sajufact_chat_${walletId}_${personaId}`;
}

function loadPersonaMessages(
  walletId: string,
  personaId: ChatPersonaId
): ChatMessage[] {
  try {
    const raw = localStorage.getItem(getStorageKey(walletId, personaId));
    if (raw) {
      const parsed = JSON.parse(raw) as ChatMessage[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    // 레거시 단일 키(fact 페르소나 호환)
    if (personaId === "fact") {
      const legacy = localStorage.getItem(`sajufact_chat_${walletId}`);
      if (legacy) {
        const parsedLegacy = JSON.parse(legacy) as ChatMessage[];
        if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
          return parsedLegacy;
        }
      }
    }
  } catch {
    // ignore storage parse errors
  }
  return [];
}

export function SajuChatDrawer({
  open,
  orderCode = null,
  initialServerMessages,
  walletId,
  profile,
  coins,
  freeChatTickets = 0,
  followUpCredits = 0,
  initialContext,
  initialPersonaId,
  activeReport = null,
  isReportUnlocked = true,
  onClose,
  onConsumeForChat,
  onRefundForChat,
  onOpenChargeModal,
  onMessagesSynced,
  onWalletSynced,
  onUnauthorized,
}: SajuChatDrawerProps) {
  const [step, setStep] = useState<ChatStep>("select-model");
  const [intakeStepIdx, setIntakeStepIdx] = useState(0);
  const [selectedPersonaId, setSelectedPersonaId] =
    useState<ChatPersonaId>("fact");
  const [selectedCategoryId, setSelectedCategoryId] =
    useState<string>("overall");
  const [selectedSubTopics, setSelectedSubTopics] = useState<string[]>([]);
  const [intakeAnswers, setIntakeAnswers] = useState<Record<string, string>>(
    {}
  );
  const [customDetail, setCustomDetail] = useState("");
  const [refundNotice, setRefundNotice] = useState<string | null>(null);
  const [noCarrotModalOpen, setNoCarrotModalOpen] = useState(false);
  const [countdownLabel, setCountdownLabel] = useState("");
  const [personaHistoryMap, setPersonaHistoryMap] = useState<
    Partial<Record<ChatPersonaId, boolean>>
  >({});

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const pendingReportIntroRef = useRef<{
    personaId: ChatPersonaId;
    msg: ChatMessage;
  } | null>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (noCarrotModalOpen) setNoCarrotModalOpen(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, noCarrotModalOpen, onClose]);

  const activePersona = getChatPersona(selectedPersonaId);
  const activeCategory =
    CHAT_TOPIC_CATEGORIES.find((c) => c.id === selectedCategoryId) ??
    CHAT_TOPIC_CATEGORIES[0];
  const totalWizardSteps = 2 + activeCategory.intakeQuestions.length + 1;

  const refreshPersonaHistoryFlags = () => {
    const flags: Partial<Record<ChatPersonaId, boolean>> = {};
    for (const p of CHAT_PERSONAS) {
      const saved = loadPersonaMessages(walletId, p.id);
      flags[p.id] = saved.length > 1;
    }
    setPersonaHistoryMap(flags);
  };

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      if (initialPersonaId) {
        setSelectedPersonaId(initialPersonaId);
      }
      // 주문 연계 1:1 상담에서 서버 대화 기록이 있으면 바로 채팅 화면으로 복원
      if (orderCode && initialServerMessages && initialServerMessages.length > 0) {
        setStep("chat");
      } else if (initialPersonaId) {
        setStep("select-topic");
      } else {
        setStep("select-model");
      }
      setIntakeStepIdx(0);
      setSelectedSubTopics([]);
      setIntakeAnswers({});
      setRefundNotice(null);
      setNoCarrotModalOpen(false);
      setCountdownLabel(getNext23KstCountdown());
      setCustomDetail(initialContext ? initialContext : "");
      setInput("");
      refreshPersonaHistoryFlags();
    });
    const timer = setInterval(() => {
      setCountdownLabel(getNext23KstCountdown());
    }, 60000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, walletId, initialContext, initialPersonaId, orderCode]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const loadMessages = async () => {
      // 주문 번호가 연결된 경우 서버 DB(saju_chat_messages)에서 영구 대화 내역 우선 로드
      if (orderCode) {
        try {
          const res = await fetch(
            `/api/orders/${encodeURIComponent(orderCode)}/chat?personaId=${encodeURIComponent(selectedPersonaId)}`,
            {
              headers: buildOrderAuthHeaders(orderCode),
              credentials: "include",
              cache: "no-store",
            }
          );
          if (res.status === 401) {
            if (!cancelled) onUnauthorized?.();
            return;
          }
          if (res.ok) {
            const data = (await res.json()) as {
              ok?: boolean;
              messages?: ChatMessage[];
            };
            if (!cancelled && data.ok && Array.isArray(data.messages)) {
              if (data.messages.length > 0) {
                const pendingIntro =
                  pendingReportIntroRef.current?.personaId === selectedPersonaId
                    ? pendingReportIntroRef.current.msg
                    : null;
                pendingReportIntroRef.current = null;
                const merged = pendingIntro
                  ? [...data.messages, pendingIntro]
                  : data.messages;
                setMessages(merged);
                onMessagesSynced?.(data.messages);
                return;
              }
            }
          }
        } catch {
          // fallback to initial/local messages
        }

        if (
          !cancelled &&
          selectedPersonaId === "fact" &&
          initialServerMessages &&
          initialServerMessages.length > 0
        ) {
          const pendingIntro =
            pendingReportIntroRef.current?.personaId === selectedPersonaId
              ? pendingReportIntroRef.current.msg
              : null;
          pendingReportIntroRef.current = null;
          setMessages(
            pendingIntro
              ? [...initialServerMessages, pendingIntro]
              : initialServerMessages
          );
          return;
        }
      }

      if (cancelled) return;
      const pendingIntro =
        pendingReportIntroRef.current?.personaId === selectedPersonaId
          ? pendingReportIntroRef.current.msg
          : null;
      pendingReportIntroRef.current = null;
      const saved = loadPersonaMessages(walletId, selectedPersonaId);
      if (saved.length > 0) {
        const hasIntro =
          pendingIntro && saved.some((m) => m.id === pendingIntro.id);
        setMessages(pendingIntro && !hasIntro ? [...saved, pendingIntro] : saved);
      } else {
        const persona = getChatPersona(selectedPersonaId);
        const welcome: ChatMessage = {
          id: `welcome-${selectedPersonaId}`,
          role: "assistant",
          content: persona.welcomeTemplate(profile.name, profile.birthDate),
          createdAt: new Date().toISOString(),
          suggestions: persona.defaultSuggestions,
        };
        setMessages(pendingIntro ? [welcome, pendingIntro] : [welcome]);
      }
    };

    void loadMessages();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderCode, walletId, selectedPersonaId, profile.name, profile.birthDate]);

  useEffect(() => {
    if (step === "chat") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isSending, step]);

  if (!open) return null;

  const persistMessages = (
    personaId: ChatPersonaId,
    next: ChatMessage[]
  ) => {
    try {
      localStorage.setItem(
        getStorageKey(walletId, personaId),
        JSON.stringify(next.slice(-30))
      );
      setPersonaHistoryMap((prev) => ({
        ...prev,
        [personaId]: next.length > 1,
      }));
    } catch {
      // ignore quota
    }
  };

  const handleToggleSubTopic = (sub: string) => {
    setSelectedSubTopics((prev) => {
      if (prev.includes(sub)) {
        return prev.filter((item) => item !== sub);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), sub];
      }
      return [...prev, sub];
    });
  };

  const handleSend = async (
    textToSend?: string,
    overrides?: {
      personaId?: ChatPersonaId;
      topicCategory?: string;
      topicDetail?: string;
      baseMessages?: ChatMessage[];
    }
  ) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || isSending) return;

    const receipt = onConsumeForChat();
    if (!receipt) {
      setNoCarrotModalOpen(true);
      return;
    }

    const targetPersonaId = overrides?.personaId ?? selectedPersonaId;
    const targetPersona = getChatPersona(targetPersonaId);
    const currentMsgs = overrides?.baseMessages ?? messages;

    const userMsg = createChatMessage("user", clean);
    const nextHistory = [...currentMsgs, userMsg];
    setMessages(nextHistory);
    persistMessages(targetPersonaId, nextHistory);
    if (!textToSend) setInput("");
    setRefundNotice(null);
    setIsSending(true);

    try {
      const endpoint = orderCode
        ? `/api/orders/${encodeURIComponent(orderCode)}/chat`
        : "/api/saju/chat";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: buildWalletAuthHeaders(
          buildOrderAuthHeaders(orderCode, {
            "Content-Type": "application/json",
          })
        ),
        credentials: "include",
        body: JSON.stringify({
          ...(orderCode ? { orderCode } : {}),
          message: clean,
          history: nextHistory.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          profile,
          reportContext: activeReport
            ? buildReportDbSummary(activeReport, isReportUnlocked)
            : initialContext,
          reportMenu: activeReport?.input.menu,
          personaId: targetPersonaId,
          topicCategory: overrides?.topicCategory ?? activeCategory.label,
          topicDetail: overrides?.topicDetail ?? selectedSubTopics.join(", "),
          chatTier: orderCode || receipt.kind !== "ticket" ? "paid" : "free",
        }),
      });
      if (res.status === 401) {
        onRefundForChat?.(receipt);
        const authErrMsg = createChatMessage(
          "assistant",
          "휴대폰 지갑 인증이 필요하거나 만료되었어요. 차감된 수다권/당근은 돌려드렸으니, 인증을 완료하신 뒤 다시 질문해 주세요! 🐇",
          []
        );
        setMessages([...nextHistory, authErrMsg]);
        onUnauthorized?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        suggestions?: string[];
        quotaExceeded?: boolean;
        insufficientCoins?: boolean;
        wallet?: SanitizedWallet;
        error?: string;
      };
      if (res.status === 402 || data.insufficientCoins) {
        onRefundForChat?.(receipt);
        setNoCarrotModalOpen(true);
        return;
      }
      if (res.status === 429 || data.quotaExceeded) {
        onRefundForChat?.(receipt);
        const limitMsg = createChatMessage(
          "assistant",
          data.error ||
            "이 결과지의 주문 전용 상담 횟수를 모두 사용했어요. 홈의 달토 1:1 상담실에서 이어서 상담하실 수 있어요! 🐇",
          []
        );
        const updated = [...nextHistory, limitMsg];
        setMessages(updated);
        persistMessages(targetPersonaId, updated);
        return;
      }
      if (!res.ok || !data.reply) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (data.wallet) {
        onWalletSynced?.(data.wallet);
      }
      const assistantMsg = createChatMessage(
        "assistant",
        data.reply,
        Array.isArray(data.suggestions)
          ? data.suggestions
          : targetPersona.defaultSuggestions
      );
      const updated = [...nextHistory, assistantMsg];
      setMessages(updated);
      persistMessages(targetPersonaId, updated);
      if (orderCode) {
        onMessagesSynced?.(updated);
      }
    } catch {
      onRefundForChat?.(receipt);
      setRefundNotice(
        `🔄 오류로 차감된 ${withParticle(receipt.label, "을/를")} 즉시 돌려드렸어요!`
      );
      setTimeout(() => setRefundNotice(null), 5000);
      const errMsg = createChatMessage(
        "assistant",
        `네트워크 연결이 잠깐 흔들렸어요. 차감된 **${withParticle(receipt.label, "은/는")}** 다시 돌려드렸으니 걱정 마시고 잠시 후 다시 질문 버튼을 눌러주세요! 🐇`
      );
      const updated = [...nextHistory, errMsg];
      setMessages(updated);
      persistMessages(targetPersonaId, updated);
    } finally {
      setIsSending(false);
    }
  };

  const handleStartTopicConsultation = () => {
    const subPart =
      selectedSubTopics.length > 0
        ? `세부 고민은 [${selectedSubTopics.join(", ")}]이에요.`
        : "";
    const intakeLines = activeCategory.intakeQuestions
      .map((q) => {
        const ans = intakeAnswers[q.id];
        return ans ? `${q.question} → ${ans}` : "";
      })
      .filter(Boolean);
    const intakePart =
      intakeLines.length > 0
        ? `사전 체크 답변: ${intakeLines.join(" / ")}.`
        : "";
    const detailPart = customDetail.trim();
    const promptLines = [
      `[${activeCategory.emoji} ${activeCategory.label}]`,
      subPart,
      intakePart,
      detailPart
        ? `추가 상황: ${detailPart}`
        : `${activeCategory.label}에 대해 위 내 상황과 2027년 흐름 기준으로 구체적으로 풀어주세요.`,
    ]
      .filter(Boolean)
      .join(" ");

    const baseMsgs = loadPersonaMessages(walletId, selectedPersonaId);
    const startingHistory =
      baseMsgs.length > 0
        ? baseMsgs
        : [
            {
              id: `welcome-${selectedPersonaId}`,
              role: "assistant" as const,
              content: activePersona.welcomeTemplate(
                profile.name,
                profile.birthDate
              ),
              createdAt: new Date().toISOString(),
              suggestions: activePersona.defaultSuggestions,
            },
          ];

    setMessages(startingHistory);
    setStep("chat");
    void handleSend(promptLines, {
      personaId: selectedPersonaId,
      topicCategory: activeCategory.label,
      topicDetail: [
        selectedSubTopics.join(", "),
        intakeLines.join(" | "),
        detailPart,
      ]
        .filter(Boolean)
        .join(" / "),
      baseMessages: startingHistory,
    });
  };

  const handleSkipToFreeChat = () => {
    const baseMsgs = loadPersonaMessages(walletId, selectedPersonaId);
    const startingHistory =
      baseMsgs.length > 0
        ? baseMsgs
        : [
            {
              id: `welcome-${selectedPersonaId}`,
              role: "assistant" as const,
              content: activePersona.welcomeTemplate(
                profile.name,
                profile.birthDate
              ),
              createdAt: new Date().toISOString(),
              suggestions: activePersona.defaultSuggestions,
            },
          ];
    setMessages(startingHistory);
    setStep("chat");
  };

  const currentIntakeQuestion =
    intakeStepIdx >= 2 &&
    intakeStepIdx < 2 + activeCategory.intakeQuestions.length
      ? activeCategory.intakeQuestions[intakeStepIdx - 2]
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="saju-chat-drawer-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1b1334]/40 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 36 }}
        animate={{ opacity: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[430px] h-[92vh] sm:h-[85vh] rounded-t-[30px] sm:rounded-[30px] bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] flex flex-col overflow-hidden shadow-2xl border border-white"
      >
        {/* 상단 헤더 */}
        <div className="bg-white/95 border-b border-violet-100 px-4 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === "select-topic" && (
              <button
                type="button"
                onClick={() => {
                  if (intakeStepIdx > 0) {
                    setIntakeStepIdx((prev) => Math.max(0, prev - 1));
                  } else {
                    setStep("select-model");
                  }
                }}
                aria-label="이전 단계"
                className="w-10 h-10 rounded-full hover:bg-violet-100/70 text-slate-600 flex items-center justify-center shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0 text-left">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 id="saju-chat-drawer-title" className="font-serif text-sm sm:text-base font-black text-[#261e3c] break-keep">
                  {step === "select-model"
                    ? "🐇 달토 1:1 상담실"
                    : activePersona.name}
                </h3>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${
                    step === "select-model"
                      ? "bg-violet-100 text-[#4e3a8f] border-violet-200"
                      : activePersona.pillClass
                  }`}
                >
                  {step === "select-model"
                    ? "상담사 선택"
                    : activePersona.badge}
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-snug break-keep">
                {profile.name}님 ({profile.birthDate})
                {countdownLabel ? ` · ${countdownLabel}` : " · 만세력 정밀 연동"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {step === "chat" && (
              <button
                type="button"
                onClick={() => {
                  setIntakeStepIdx(0);
                  setStep("select-model");
                }}
                className="min-h-[36px] rounded-full bg-violet-50 hover:bg-violet-100 border border-violet-200 px-3 py-1 text-xs font-extrabold text-[#4e3a8f] whitespace-nowrap transition"
              >
                상담사·주제
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="w-10 h-10 rounded-full hover:bg-violet-100/70 text-slate-500 flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 수다권 · 남은 수다 · 당근 상태바 */}
        {orderCode ? (
          <div className="bg-gradient-to-r from-[#fff6ef] via-[#fff3f8] to-[#f8f3ff] border-b border-violet-100 px-4 py-2 flex items-center justify-between gap-2 text-[11px] shrink-0">
            <span className="inline-flex items-center gap-1 font-extrabold px-2.5 py-1 rounded-full bg-violet-100 text-[#4e3a8f] border border-violet-200 shadow-2xs">
              📜 주문 전용 상담 · 남은 질문 {followUpCredits}/20회
            </span>
            <span className="text-[10.5px] font-bold text-[#6a5f7d] whitespace-nowrap">
              결과지 포함 무료 이용
            </span>
          </div>
        ) : (
          <>
            <div className="bg-gradient-to-r from-[#fff6ef] via-[#fff3f8] to-[#f8f3ff] border-b border-violet-100 px-4 py-2 flex items-center justify-between gap-2 text-[11px] shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1 font-extrabold px-2.5 py-1 rounded-full border shadow-2xs ${
                    freeChatTickets > 0
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : "bg-white/90 text-slate-500 border-slate-200"
                  }`}
                >
                  <Ticket className="w-3 h-3 shrink-0" />
                  무료 {freeChatTickets}/1
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-extrabold px-2.5 py-1 rounded-full border shadow-2xs ${
                    followUpCredits > 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-white/90 text-slate-500 border-slate-200"
                  }`}
                >
                  남은 수다 {followUpCredits}회
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenChargeModal}
                className="inline-flex items-center gap-1 rounded-full bg-white hover:bg-orange-50 text-orange-700 border border-orange-200 px-2.5 py-1 font-black transition whitespace-nowrap shadow-2xs shrink-0"
              >
                <span>🥕 당근 {coins}</span>
                <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-orange-500 text-white">
                  <Plus className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              </button>
            </div>

            {/* 수다권 & 당근 1개 → 수다 9회 교환 안내 칸 */}
            <div className="bg-white/90 border-b border-violet-100/80 px-4 py-1.5 text-[11px] font-bold text-[#4c3787] flex items-center justify-center gap-1.5 text-center break-keep shrink-0">
              <span>🎫 무료 수다권 1장(수다 3회)</span>
              <span className="text-slate-300">·</span>
              <span className="text-rose-600 font-extrabold">
                다 쓰면 🥕 당근 1개 → 수다 9회 교환
              </span>
            </div>
          </>
        )}

        {refundNotice && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-[11.5px] font-extrabold text-emerald-800 text-center break-keep shrink-0">
            {refundNotice}
          </div>
        )}

        {/* STEP 1: 수다 상담사 모델 선택 */}
        {step === "select-model" && (
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 text-left">
            {activeReport && (
              <div className="rounded-2xl bg-gradient-to-r from-violet-50 to-rose-50 border border-violet-200 px-3.5 py-2.5 text-[11.5px] font-bold text-[#3b2870] break-keep">
                📎 <span className="font-black">{REPORT_MENU_LABEL[activeReport.input.menu] ?? "정밀사주"}</span> 결과가 상담실 DB에 연동되었어요. 상담사를 고르면 바로 맞춤 질문으로 이어집니다!
              </div>
            )}

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-violet-200 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-700">
                {activeReport ? "상담사 선택 → 바로 질문" : "STEP 1 / 2 · 상담 스타일 선택"}
              </span>
              <h4 className="font-serif text-base sm:text-lg font-black text-slate-900 break-keep text-balance">
                오늘 어떤 달토 상담사에게 물어볼까요?
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed break-keep">
                선택한 상담사의 톤앤매너로 {profile.name}님의 만세력 원국을 풀어드려요.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CHAT_PERSONAS.map((persona) => {
                const hasPrev = Boolean(personaHistoryMap[persona.id]);
                const isSelected = selectedPersonaId === persona.id;
                return (
                  <motion.button
                    key={persona.id}
                    type="button"
                    whileHover={{ y: -2, scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setSelectedPersonaId(persona.id);
                      setIntakeStepIdx(0);
                      if (activeReport) {
                        const menuTitle =
                          REPORT_MENU_LABEL[activeReport.input.menu] ?? "정밀사주";
                        const saved = loadPersonaMessages(walletId, persona.id);
                        const base =
                          saved.length > 0
                            ? saved
                            : [
                                createChatMessage(
                                  "assistant",
                                  persona.welcomeTemplate(profile.name, profile.birthDate)
                                ),
                              ];
                        const reportIntro = createChatMessage(
                          "assistant",
                          `📎 **${menuTitle}** 결과 데이터를 모두 불러왔어요!\n\n“${activeReport.oneLineFact}”\n\n아래 **결과 맞춤 추천 질문**을 누르시거나, 궁금한 점을 자유롭게 입력해 주세요.`,
                          buildReportSuggestions(activeReport)
                        );
                        pendingReportIntroRef.current = {
                          personaId: persona.id,
                          msg: reportIntro,
                        };
                        const next = [...base, reportIntro];
                        setMessages(next);
                        persistMessages(persona.id, next);
                        setStep("chat");
                      } else {
                        setStep("select-topic");
                      }
                    }}
                    className={`rounded-3xl p-4 bg-white/95 border-2 text-left transition shadow-xs hover:shadow-md flex flex-col justify-between gap-3 ${
                      isSelected
                        ? "border-violet-400 ring-2 ring-violet-100"
                        : "border-white hover:border-violet-200"
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Image
                            src={withAssetVersion(persona.avatar)}
                            alt={persona.name}
                            width={48}
                            height={48}
                            className="w-12 h-12 rounded-2xl object-cover border-2 border-white shadow-sm shrink-0"
                          />
                          <div className="space-y-0.5">
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[9.5px] font-extrabold ${persona.pillClass}`}
                            >
                              {persona.badge}
                            </span>
                            <p className="text-sm font-black text-slate-900 leading-snug break-keep">
                              {persona.name}
                            </p>
                          </div>
                        </div>
                      </div>

                      <p className="text-xs font-extrabold text-[#4c3787] leading-snug break-keep text-balance">
                        “{persona.tagline}”
                      </p>
                      <p className="text-[11px] text-slate-600 leading-relaxed break-keep">
                        {persona.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      {hasPrev ? (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-emerald-600">
                          <MessageCircleHeart className="w-3.5 h-3.5" />
                          이전 대화 있음
                        </span>
                      ) : (
                        <span className="text-[10.5px] font-bold text-slate-400">
                          만세력 정밀 연동
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r ${persona.accentGradient} text-white px-2.5 py-1 text-[10.5px] font-black shadow-2xs`}
                      >
                        선택하기
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: 한 화면에 1문항씩 진행되는 상담 질문 위자드 */}
        {step === "select-topic" && (
          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 flex flex-col justify-between gap-4 text-left">
            <div className="space-y-4">
              {/* 선택 상담사 요약 바 */}
              <div className="rounded-2xl bg-white/95 border border-violet-100 p-3 flex items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Image
                    src={withAssetVersion(activePersona.avatar)}
                    alt={activePersona.name}
                    width={36}
                    height={36}
                    className="w-9 h-9 rounded-2xl object-cover border border-violet-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold text-violet-600 block">
                      선택한 상담사 · {activePersona.badge}
                    </span>
                    <p className="text-xs sm:text-sm font-black text-slate-900 break-keep">
                      {activePersona.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIntakeStepIdx(0);
                    setStep("select-model");
                  }}
                  className="shrink-0 rounded-full bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[10.5px] font-bold text-slate-600 transition"
                >
                  변경
                </button>
              </div>

              {/* 위자드 진행 바 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-extrabold">
                  <span className="text-violet-700">
                    {intakeStepIdx === 0
                      ? "1단계 · 큰 주제 선택"
                      : intakeStepIdx === 1
                      ? `${activeCategory.emoji} 세부 고민 고르기`
                      : currentIntakeQuestion
                      ? `${activeCategory.emoji} 상황 체크 Q${intakeStepIdx - 1}`
                      : "마지막 · 추가 이야기"}
                  </span>
                  <span className="text-slate-500">
                    질문 {intakeStepIdx + 1} / {totalWizardSteps}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-violet-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] transition-all duration-300"
                    style={{
                      width: `${Math.round(
                        ((intakeStepIdx + 1) / totalWizardSteps) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* 질문 1: 큰 주제 선택 */}
              {intakeStepIdx === 0 && (
                <motion.div
                  key="wizard-step-0"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <h4 className="font-serif text-base font-black text-[#261e3c] break-keep text-balance">
                        어떤 큰 주제가 가장 궁금하신가요?
                      </h4>
                      <p className="text-xs text-slate-500">
                        주제를 고르거나, 질문이 정해졌다면 바로 채팅을 시작할 수 있어요.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSkipToFreeChat}
                      className="shrink-0 min-h-[36px] rounded-full bg-[#f3edf8] hover:bg-[#e9dff2] px-3 py-1.5 text-xs font-extrabold text-[#4e3a8f] whitespace-nowrap transition"
                    >
                      바로 자유 질문 →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {CHAT_TOPIC_CATEGORIES.map((cat) => {
                      const active = selectedCategoryId === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setSelectedCategoryId(cat.id);
                            setSelectedSubTopics([]);
                            setIntakeAnswers({});
                          }}
                          className={`rounded-2xl p-3 border text-left transition space-y-1 ${
                            active
                              ? "bg-[#fff8ec] border-amber-400 shadow-xs ring-1 ring-amber-200"
                              : "bg-white/95 border-slate-200/80 hover:border-violet-300"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-lg">{cat.emoji}</span>
                            {active && (
                              <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            )}
                          </div>
                          <p className="text-xs font-black text-slate-900 leading-snug break-keep">
                            {cat.shortLabel}
                          </p>
                          <p className="text-[10.5px] text-slate-500 leading-snug break-keep">
                            {cat.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* 질문 2: 세부 고민 선택 */}
              {intakeStepIdx === 1 && (
                <motion.div
                  key="wizard-step-1"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="rounded-3xl bg-white/95 border border-violet-100 p-4 space-y-3 shadow-xs"
                >
                  <div className="space-y-1">
                    <span className="inline-block rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                      {activeCategory.emoji} {activeCategory.shortLabel}
                    </span>
                    <h4 className="font-serif text-base font-black text-slate-900 break-keep text-balance">
                      세부 고민을 골라보세요{" "}
                      <span className="text-xs font-bold text-slate-400 whitespace-nowrap">
                        (최대 3개)
                      </span>
                    </h4>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeCategory.subTopics.map((sub) => {
                      const picked = selectedSubTopics.includes(sub);
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => handleToggleSubTopic(sub)}
                          className={`rounded-full px-3.5 py-2 text-xs font-extrabold border transition break-keep ${
                            picked
                              ? "bg-gradient-to-r from-[#4e3a8f] to-[#b54872] text-white border-transparent shadow-2xs"
                              : "bg-[#fdfaff] text-slate-700 border-violet-200/80 hover:bg-violet-50"
                          }`}
                        >
                          {picked ? `✓ ${sub}` : sub}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* 질문 3 ~ N: 사전 체크 질문 1개씩 단독 노출 */}
              {currentIntakeQuestion && (
                <motion.div
                  key={`wizard-q-${currentIntakeQuestion.id}`}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="rounded-3xl bg-white/95 border border-violet-100 p-4 sm:p-5 space-y-3.5 shadow-xs"
                >
                  <span className="inline-block rounded-full bg-violet-100 text-violet-700 px-2.5 py-0.5 text-[10.5px] font-black">
                    Q{intakeStepIdx - 1} / {activeCategory.intakeQuestions.length}
                  </span>
                  <h4 className="font-serif text-base font-black text-slate-900 leading-snug break-keep text-balance">
                    {currentIntakeQuestion.question}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {currentIntakeQuestion.options.map((opt) => {
                      const selected =
                        intakeAnswers[currentIntakeQuestion.id] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setIntakeAnswers((prev) => ({
                              ...prev,
                              [currentIntakeQuestion.id]: opt,
                            }));
                          }}
                          className={`rounded-2xl px-3.5 py-3 text-xs font-extrabold border text-left transition break-keep ${
                            selected
                              ? "bg-gradient-to-r from-violet-600 to-rose-500 text-white border-transparent shadow-sm"
                              : "bg-[#fdf9ff] text-slate-800 border-violet-100 hover:border-violet-300 hover:bg-violet-50/70"
                          }`}
                        >
                          {selected ? `✓ ${opt}` : opt}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* 마지막 단계: 자유 상황 입력 & 상담 시작 */}
              {intakeStepIdx === totalWizardSteps - 1 && (
                <motion.div
                  key="wizard-step-final"
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="rounded-3xl bg-white/95 border border-violet-100 p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-800">
                      {activeCategory.emoji} {activeCategory.shortLabel}
                    </span>
                    <span className="rounded-full bg-violet-50 border border-violet-200 px-2.5 py-0.5 text-[10.5px] font-extrabold text-violet-700">
                      체크 {Object.keys(intakeAnswers).length}/
                      {activeCategory.intakeQuestions.length}개 완료
                    </span>
                  </div>
                  <label
                    htmlFor="saju-chat-custom-detail"
                    className="font-serif text-sm sm:text-base font-black text-slate-900 block break-keep text-balance"
                  >
                    추가로 전하고 싶은 상황이나 상대방 이야기가 있나요?{" "}
                    <span className="font-sans text-xs font-bold text-slate-400 whitespace-nowrap">
                      (선택)
                    </span>
                  </label>
                  <textarea
                    id="saju-chat-custom-detail"
                    rows={4}
                    value={customDetail}
                    onChange={(e) => setCustomDetail(e.target.value)}
                    placeholder="예: 3년 다닌 회사를 4월에 퇴사하고 이직을 준비 중인데, 상반기에 옮기는 게 좋을지 아니면 가을까지 버티는 게 좋을지 궁금해요."
                    className="w-full rounded-2xl bg-[#fdf9ff] border border-violet-200/90 px-3.5 py-2.5 text-xs sm:text-[13px] font-medium text-slate-900 leading-relaxed outline-none focus:border-violet-400 focus:bg-white resize-none"
                  />
                </motion.div>
              )}
            </div>

            {/* 하단 위자드 내비게이션 버튼 */}
            <div className="space-y-2 pt-1 shrink-0">
              {intakeStepIdx === 0 && (
                <button
                  type="button"
                  onClick={() => setIntakeStepIdx(1)}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#4e3a8f] to-[#b54872] hover:brightness-105 text-white text-xs font-black shadow-sm transition"
                >
                  다음 질문 →
                </button>
              )}

              {intakeStepIdx > 0 && intakeStepIdx < totalWizardSteps - 1 && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setIntakeStepIdx((prev) => Math.max(0, prev - 1))
                    }
                    className="py-3 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-extrabold text-slate-700 transition"
                  >
                    ← 이전 질문
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setIntakeStepIdx((prev) =>
                        Math.min(prev + 1, totalWizardSteps - 1)
                      )
                    }
                    className="py-3 rounded-2xl bg-gradient-to-r from-[#4e3a8f] to-[#b54872] hover:brightness-105 text-white text-xs font-black shadow-sm transition"
                  >
                    {(intakeStepIdx === 1 && selectedSubTopics.length > 0) ||
                    (currentIntakeQuestion &&
                      intakeAnswers[currentIntakeQuestion.id])
                      ? "다음 질문 →"
                      : "건너뛰기 →"}
                  </button>
                </div>
              )}

              {intakeStepIdx === totalWizardSteps - 1 && (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={handleStartTopicConsultation}
                    className={`w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r ${activePersona.accentGradient} hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-lg flex items-center justify-center gap-1.5 transition disabled:opacity-60`}
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>
                      {isSending
                        ? "상담 시작 중..."
                        : `${activePersona.shortName}에게 상담 시작하기 (${
                            orderCode
                              ? `주문 전용 남은 ${followUpCredits}회`
                              : followUpCredits > 0
                                ? `남은 수다 ${followUpCredits}회`
                                : freeChatTickets > 0
                                  ? "무료 수다권 1장 · 수다 3회"
                                  : coins > 0
                                    ? "당근 1개 → 수다 9회"
                                    : "당근 사러가기"
                          })`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setIntakeStepIdx((prev) => Math.max(0, prev - 1))
                    }
                    className="w-full py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-600 transition"
                  >
                    ← 이전 질문으로
                  </button>
                </div>
              )}

              {personaHistoryMap[selectedPersonaId] &&
                (intakeStepIdx === 0 ||
                  intakeStepIdx === totalWizardSteps - 1) && (
                  <button
                    type="button"
                    onClick={() => {
                      const saved = loadPersonaMessages(
                        walletId,
                        selectedPersonaId
                      );
                      if (saved.length > 0) setMessages(saved);
                      setStep("chat");
                    }}
                    className="w-full py-2.5 rounded-2xl bg-white hover:bg-violet-50 border border-violet-200 text-xs font-extrabold text-[#4c3787] transition"
                  >
                    이전 대화 이어보기 (무료)
                  </button>
                )}
            </div>
          </div>
        )}

        {/* STEP 3: 실시간 사주 수다 채팅 */}
        {step === "chat" && (
          <>
            <div className="bg-amber-50/85 border-b border-amber-200/70 px-4 py-1.5 text-[10.5px] font-semibold text-amber-900/90 leading-snug shrink-0 break-keep">
              ✨ {LEGAL_NOTICES.aiChatNotice}
            </div>
            {activeReport && (
              <div className="bg-violet-50/95 border-b border-violet-100 px-4 py-1.5 text-[11px] font-bold text-[#4c3787] flex items-center gap-1.5 shrink-0">
                <span>📎 연동된 사주 DB:</span>
                <span className="font-black truncate">
                  {REPORT_MENU_LABEL[activeReport.input.menu] ?? "정밀사주"}
                  {activeReport.compatibility
                    ? ` (${activeReport.compatibility.partnerName}님 · ${activeReport.compatibility.relationLabel ?? "상대방"})`
                    : ""}
                </span>
              </div>
            )}
            {/* 메시지 리스트 */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3.5">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isUser ? "items-end" : "items-start"
                    } gap-1.5`}
                  >
                    <div
                      className={`flex items-end gap-2 max-w-[88%] ${
                        isUser ? "flex-row-reverse" : "flex-row"
                      }`}
                    >
                      {!isUser && (
                        <Image
                          src={withAssetVersion(activePersona.avatar)}
                          alt={activePersona.shortName}
                          width={28}
                          height={28}
                          className="w-7 h-7 rounded-2xl object-cover border border-orange-200 shrink-0"
                        />
                      )}
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-keep shadow-xs ${
                          isUser
                            ? "bg-gradient-to-br from-[#6248a8] to-[#c96a8b] text-white rounded-br-sm"
                            : "bg-white/95 text-slate-800 border border-violet-100 rounded-bl-sm"
                        }`}
                      >
                        {isUser ? msg.content : renderFormattedContent(msg.content)}
                      </div>
                    </div>

                    {!isUser &&
                      msg.suggestions &&
                      msg.suggestions.length > 0 && (
                        <div className="pl-9 flex flex-wrap gap-1.5">
                          {msg.suggestions.map((sug) => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => void handleSend(sug)}
                              className="rounded-full bg-white hover:bg-orange-50 border border-orange-200/90 px-2.5 py-1 text-[11px] font-bold text-slate-800 text-left break-keep transition flex items-center gap-1"
                            >
                              <Sparkles className="w-3 h-3 text-orange-500 shrink-0" />
                              {sug}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                );
              })}

              {isSending && (
                <div className="flex items-center gap-2 text-xs text-violet-700 font-semibold pl-1">
                  <Image
                    src={withAssetVersion(activePersona.avatar)}
                    alt={activePersona.shortName}
                    width={28}
                    height={28}
                    className="w-7 h-7 rounded-xl object-cover motion-safe:animate-pulse border border-violet-200"
                  />
                  <span>
                    {activePersona.shortName}가 {profile.name}님 원국을 살피는 중... 🐇
                  </span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* 입력창 */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="bg-white/95 border-t border-violet-100 p-3 flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  followUpCredits > 0
                    ? `남은 수다 ${followUpCredits}회 · 더 구체적으로 물어보세요`
                    : freeChatTickets > 0
                    ? `무료 수다권 1장(수다 3회) · ${activePersona.shortName}에게 질문하기`
                    : coins > 0
                    ? `당근 1개 → 수다 9회 교환 · ${activePersona.shortName}에게 질문하기`
                    : "당근 1개면 9번 수다떨 수 있어요!"
                }
                className="flex-1 rounded-2xl bg-[#fdf6f0] border border-[#e9dff2] px-3.5 py-2.5 text-base sm:text-sm font-medium text-[#261e3c] focus:border-[#6d42c7] focus:bg-white"
              />
              <button
                type="submit"
                disabled={isSending || !input.trim()}
                className="h-10 px-4 rounded-2xl bg-gradient-to-r from-[#4e3a8f] to-[#b54872] hover:brightness-105 text-white text-xs font-extrabold flex items-center gap-1 shrink-0 disabled:opacity-50 transition shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                질문
              </button>
            </form>
          </>
        )}

        {/* 당근 소진 시 귀여운 달토 안내 모달 */}
        {noCarrotModalOpen && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-5">
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative w-full max-w-[320px] rounded-[28px] bg-white p-6 pt-12 text-center shadow-2xl border border-rose-100"
            >
              <div className="absolute -top-10 left-5 flex items-end gap-2">
                <Image
                  src={withAssetVersion("/mascot/dalto-rabbit-v3.webp")}
                  alt="달토 마스코트"
                  width={64}
                  height={64}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-white shadow-lg"
                />
                <span className="mb-3 rounded-full bg-white border border-slate-200 px-2.5 py-1 text-[10.5px] font-extrabold text-slate-700 shadow-sm whitespace-nowrap">
                  배고프토... 🥕
                </span>
              </div>

              <button
                type="button"
                onClick={() => setNoCarrotModalOpen(false)}
                aria-label="닫기"
                className="absolute top-3.5 right-3.5 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 transition"
              >
                <X className="w-4 h-4" />
              </button>

              <h4 className="text-lg font-black text-slate-900 mt-1">
                당근이 없어요!
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 break-keep text-balance">
                당근 1개면{" "}
                <strong className="text-rose-500 font-black">9번</strong> 수다떨&nbsp;수&nbsp;있어요
              </p>

              <button
                type="button"
                onClick={() => {
                  setNoCarrotModalOpen(false);
                  onOpenChargeModal();
                }}
                className="mt-5 w-full min-h-[48px] py-3.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-sm font-black shadow-md transition flex items-center justify-center gap-1.5"
              >
                <span>🥕</span>
                <span>당근 충전하러 가기</span>
              </button>
            </motion.div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
