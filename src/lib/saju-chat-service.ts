import { getChatPersona } from "@/lib/chat-personas";
import {
  buildCrisisSupportReply,
  buildFallbackFollowUpQuestions,
  isCrisisUserMessage,
  mergeFollowUpQuestions,
} from "@/lib/chat-followups";
import {
  AI_PSEUDONYM_LABEL,
  callDeepSeekApi,
  callGeminiApi,
  getGeminiModelConfig,
  hasForeignLeakage,
  parseChatReplyPayload,
  restorePseudonymName,
  sanitizeTextForOverseasAi,
} from "@/lib/ai-utils";
import { scheduleAiUsageLog } from "@/lib/ai-usage-db";
import { withParticle } from "@/lib/korean";
import { buildNatureStory } from "@/lib/nature-story";
import { getTodayKstInfo } from "@/lib/saju-constants";
import { generateSajuReport } from "@/lib/saju-engine";
import type { ChatPersonaId, SajuReport } from "@/lib/saju-types";
import {
  calculateDetailedSaju,
  type DetailedSajuResult,
} from "@/lib/sajuCalculator";

export interface SajuChatInput {
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  profile?: {
    name?: string;
    gender?: "female" | "male";
    birthDate?: string;
    calendarType?: "solar" | "lunar";
    birthHour?: string;
    birthRegion?: string;
  };
  orderCode?: string;
  reportContext?: string;
  reportMenu?: string;
  personaId?: ChatPersonaId;
  topicCategory?: string;
  topicDetail?: string;
  /** 상담 티어 구분: "free"(무료 수다권: gemini-3.5-flash-lite 주력) / "paid"(당근·주문 연동: gemini-helium(low) 주력) */
  chatTier?: "free" | "paid";
  /** 멀티모델 합산 시간 예산 (기본 48s, maxDuration=60s 대비 DB·로깅 여유 12s 확보) */
  totalBudgetMs?: number;
}

export interface SajuChatReplyResult {
  reply: string;
  suggestions: string[];
  engine: string;
  personaId: ChatPersonaId;
  dayIlju: string;
}

interface GeminiChatOutput {
  reply: string;
  suggestions: string[];
}

const CHAT_RESPONSE_SCHEMA = {
  type: "OBJECT",
  required: ["reply", "suggestions"],
  properties: {
    reply: { type: "STRING" },
    suggestions: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
  },
};

type ChatIntent =
  | "avoid_month"
  | "lucky_month"
  | "love"
  | "wealth"
  | "career"
  | "relationship"
  | "health"
  | "daeun"
  | "today_talisman"
  | "general";

function detectIntent(
  message: string,
  historyText: string,
  combinedTopic: string
): ChatIntent {
  const msg = message.toLowerCase();
  const ctx = `${msg} ${combinedTopic} ${historyText.slice(-260)}`.toLowerCase();

  if (
    /피해야|피할|조심|주의|나쁜\s*달|안\s*좋|최악|흉한|합충|충돌|망하는|손해/.test(
      msg
    ) ||
    (/몇\s*월|어느\s*달|무슨\s*달/.test(msg) &&
      /피해야|피할|조심|주의|나쁜|안\s*좋|흉/.test(ctx))
  ) {
    return "avoid_month";
  }

  if (
    /좋은\s*달|대박|횡재|길일|택일|계약|날짜|언제.*좋|타이밍|승률|몇\s*월|어느\s*달/.test(
      msg
    )
  ) {
    return "lucky_month";
  }

  if (/연애|썸|재회|전\s*남|전\s*여|결혼|배우자|애인|사랑|이별|고백|도화|속마음/.test(ctx)) {
    return "love";
  }
  if (/돈|재물|투자|주식|코인|부업|저축|소비|지출|통장|연봉|재테크|금전|부동산/.test(ctx)) {
    return "wealth";
  }
  if (/이직|퇴사|직장|회사|승진|진로|적성|창업|사업|시험|합격|취업|천직/.test(ctx)) {
    return "career";
  }
  if (/사람|인간관계|상사|동료|친구|가족|부모|귀인|상극|구설|갈등|인복/.test(ctx)) {
    return "relationship";
  }
  if (/건강|번아웃|피곤|우울|불안|멘탈|스트레스|수면|체질|몸|아프|에너지/.test(ctx)) {
    return "health";
  }
  if (/대운|평생|그릇|본성|성향|성격|강점|단점|황금기|전성기|원국/.test(ctx)) {
    return "daeun";
  }
  if (/개운|행운|루틴|부적|컬러|색깔|아이템|오늘|일진/.test(ctx)) {
    return "today_talisman";
  }
  return "general";
}

function wrapByPersonaTone(
  personaId: ChatPersonaId,
  name: string,
  dayIlju: string,
  sections: {
    factLead: string;
    masterLead: string;
    warmLead: string;
    strategistLead: string;
    coreBody: string;
    actionTail: string;
    luckyNote?: string;
  }
): string {
  const luckyBlock = sections.luckyNote
    ? `\n\n🍀 **나만의 개운 포인트**\n${sections.luckyNote}`
    : "";
  switch (personaId) {
    case "master":
      return `🎯 **한줄 핵심 결론**\n${sections.masterLead}\n\n🔍 **명식 근거 & 심층 풀이**\n${sections.coreBody}\n\n✅ **달도사의 실전 처방 (${name}님 ${dayIlju})**\n${sections.actionTail} 🌕${luckyBlock}`;
    case "warm":
      return `🎯 **한줄 핵심 결론**\n${sections.warmLead}\n\n🔍 **내 사주 근거 & 마음 읽기**\n${sections.coreBody}\n\n✅ **지금 바로 해볼 맞춤 액션**\n${sections.actionTail} 🌙🥕${luckyBlock}`;
    case "strategist":
      return `🎯 **한줄 핵심 결론**\n${sections.strategistLead}\n\n🔍 **데이터·만세력 근거 분석**\n${sections.coreBody}\n\n✅ **바로 실행할 승부 전략**\n${sections.actionTail} 🥕✨${luckyBlock}`;
    case "fact":
    default:
      return `🎯 **한줄 핵심 결론**\n${sections.factLead}\n\n🔍 **내 사주 근거 & 핵심 팩트**\n${sections.coreBody}\n\n✅ **지금 당장 실행할 현실 처방**\n${sections.actionTail} 🐇🥕${luckyBlock}`;
  }
}

function buildIntentAwareFallbackReply(
  personaId: ChatPersonaId,
  name: string,
  calc: DetailedSajuResult,
  report: SajuReport,
  message: string,
  historyText: string,
  combinedTopic: string,
  reportContext?: string,
  reportMenu?: string
): { reply: string; suggestions: string[] } {
  const intent = detectIntent(message, historyText, combinedTopic);
  const nature = buildNatureStory(report);
  const dom = calc.saju_summary.dominant_element;
  const domPct = calc.saju_summary.five_elements_ratio[calc.dominantKey];
  const miss = calc.saju_summary.missing_element;
  const seunRel = calc.seun2027Relations[0] || "기운 교차";

  if (reportMenu === "compatibility" && reportContext) {
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님, 방금 보신 궁합 리포트 데이터를 기준으로 두 분의 핵심 케미와 당장 쓸 수 있는 행동 전략을 짚어드릴게요.`,
        masterLead: `${name}님과 상대방의 연동된 궁합 명식 데이터를 바탕으로 두 분의 기운 조화를 살폈소.`,
        warmLead: `${name}님, 방금 확인하신 궁합 결과를 보니 두 분만의 특별한 매력과 조심할 지점이 분명히 보이네요.`,
        strategistLead: `${name}님 연동 궁합 리포트 기반 실전 관계 전략입니다.`,
        coreBody:
          `[연동된 궁합 리포트 요약]\n${reportContext.slice(0, 420)}\n\n` +
          `특히 ${name}님의 ${nature.stemObjectName}(${dom} ${domPct}%) 기운은 상대방과 리듬 차이가 생길 때 서운함을 혼자 삭이기 쉽습니다. 감정이 올라올 땐 "왜 그랬어?" 대신 "나는 이럴 때 서운했어"라고 1문장으로 표현해 보세요.`,
        actionTail:
          "오늘·내일 중 짧은 안부나 가벼운 산책·티타임을 먼저 제안해 두 분의 기운 순환을 부드럽게 열어주세요.",
        luckyNote: `${nature.missingColorShort} 컬러 포인트 · 행운 숫자 ${nature.missingNumbers} · ${nature.missingCarryShort}`,
      }),
      suggestions: [
        "상대방과 절대 피해야 할 말투는?",
        "이번 주 데이트·대화 추천 팁은?",
        "우리 궁합 점수를 올리는 습관은?",
      ],
    };
  }

  const sortedLow = [...report.monthlyFlow].sort((a, b) => a.score - b.score);
  const sortedHigh = [...report.monthlyFlow].sort((a, b) => b.score - a.score);
  const worst1 = sortedLow[0];
  const worst2 = sortedLow[1];
  const best1 = sortedHigh[0];
  const best2 = sortedHigh[1];

  const taekilList =
    report.taekilReport?.recommendedDates
      .map((d) => `${d.dateLabel}(${d.purpose})`)
      .join(", ") || `${best1.label}, ${best2.label}`;

  if (intent === "avoid_month") {
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님(${calc.dayIlju})! 애매하게 돌리지 않고 딱 몇 월을 피해야 하는지부터 짚어드릴게요.`,
        masterLead: `${name}님의 명식(${calc.dayIlju})과 2027 정미년 월운을 대조해 보니, 반드시 삼가야 할 달이 명확히 드러났소.`,
        warmLead: `${name}님(${calc.dayIlju}), 미리 조심할 달을 정확히 알아두면 불필요한 마음 고생을 크게 줄일 수 있어요.`,
        strategistLead: `${name}님(${calc.dayIlju}) 2027년 리스크 방어 월별 브리핑입니다.`,
        coreBody:
          `1순위 주의할 달은 **${report.criticalMistake2027.dangerMonth}** (운세 ${worst1.score}점 · '${worst1.tag}')이고, 2순위는 **${worst2.label}** (${worst2.score}점 · '${worst2.tag}')입니다.\n` +
          `원국에서 ${dom}(${domPct}%) 기운이 강하고 ${withParticle(miss, "이/가")} 비어 있는 상태에서 [${seunRel}] 압력이 겹쳐, 이 시기에는 '${report.criticalMistake2027.title}' 위험이 커집니다. (${worst1.note})\n` +
          `반대로 **${best1.label}(${best1.score}점)**과 **${best2.label}(${best2.score}점)**에는 운기가 크게 반등하니, 이직·계약·큰 지출은 꼭 이 달로 넘기세요.`,
        actionTail: report.criticalMistake2027.actionRule,
      }),
      suggestions: [
        `${best1.label}에 잡아야 할 횡재·기회는?`,
        `${worst1.label}에 특히 조심할 인간관계는?`,
      ],
    };
  }

  if (intent === "lucky_month") {
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님(${calc.dayIlju}), 2027년에 돈·기회가 실제로 터지는 핵심 달만 딱 집어드릴게요.`,
        masterLead: `${name}님(${calc.dayIlju}) 명식에서 재성과 관성이 살아나는 길운의 달을 짚어드리겠소.`,
        warmLead: `${name}님(${calc.dayIlju}), 반짝이고 기분 좋은 소식이 찾아올 달을 먼저 알려드릴게요.`,
        strategistLead: `${name}님(${calc.dayIlju}) 2027년 승부수 타이밍 리포트입니다.`,
        coreBody:
          `가장 흐름이 좋은 달은 **${best1.label}(${best1.score}점 · ${best1.tag})**과 **${best2.label}(${best2.score}점 · ${best2.tag})**이며, 횡재 피크는 **${report.windfallTiming.bestMonth}**입니다.\n` +
          `핵심 수익·성취 경로는 '${report.windfallTiming.moneyRoute}' 쪽으로 열립니다. 추천 길일은 **${taekilList}**입니다.\n` +
          `단, **${worst1.label}(${worst1.score}점)**에는 성급한 계약·지출을 반드시 피해야 좋은 달의 수익을 온전히 지킬 수 있습니다.`,
        actionTail: `${best1.label} 2주 전부터 포트폴리오·협상안·프로필을 미리 완성해 두고 제안이 오면 바로 잡으세요.`,
      }),
      suggestions: [
        `${worst1.label}에 조심할 점 더 자세히`,
        "내 사주에 맞는 수익 루트는?",
      ],
    };
  }

  if (intent === "love") {
    const love = report.loveReport;
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님(${calc.dayIlju}) 연애 패턴, 겉과 속이 달라서 자꾸 손해 보는 포인트부터 짚어볼게요.`,
        masterLead: `${name}님(${calc.dayIlju})의 일지와 도화·배우자궁 흐름을 살펴보니 연애의 결이 뚜렷하오.`,
        warmLead: `${name}님(${calc.dayIlju}), 사랑 앞에서는 유독 마음이 여려지고 혼자 애태우기 쉬운 사주예요.`,
        strategistLead: `${name}님(${calc.dayIlju}) 연애·관계 주도권 전략입니다.`,
        coreBody:
          `타고난 연애 패턴은 **'${love?.patternTitle || "밀당보다 진심에 약한 타입"}'**입니다.\n` +
          `• 끌리는 포인트: ${love?.attractionTrigger || `${dom} 기운이 강해 첫인상 카리스마가 뚜렷함`}\n` +
          `• 도화·인연 피크: **${love?.goldenTiming || `${best1.label} · ${best2.label}`}** (가장 조심할 갈등 달은 **${worst1.label}**)\n` +
          `감정이 올라오는 날 밤늦게 서운함을 한꺼번에 터뜨리기보다, 원하는 기준 1가지만 차분히 말하는 편이 관계 유지에 훨씬 유리합니다.`,
        actionTail:
          love?.lovePrescription ||
          "이번 주엔 먼저 연락을 재촉하기보다 상대의 반응 속도와 행동을 3일만 관찰해 보세요.",
      }),
      suggestions: [
        `${best1.label} 인연운 자세히 알려줘`,
        "나랑 잘 맞는 상대 특징은?",
      ],
    };
  }

  if (intent === "wealth") {
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님(${calc.dayIlju}), 돈을 못 버는 사주가 아니라 새는 구멍이 딱 정해져 있는 사주예요.`,
        masterLead: `${name}님(${calc.dayIlju})의 재성(${calc.tenGodsSummary})과 월별 재물운을 짚어드리겠소.`,
        warmLead: `${name}님(${calc.dayIlju}), 열심히 살아온 만큼 통장이 든든하게 채워지길 바라는 마음이 느껴져요.`,
        strategistLead: `${name}님(${calc.dayIlju}) 재물 누수 차단 & 수익 극대화 전략입니다.`,
        coreBody:
          `• 돈 새는 습관: ${report.coreFactReport.moneyLeakHabit}\n` +
          `• 재물·횡재 피크: **${report.windfallTiming.bestMonth}** (${best1.label} ${best1.score}점 · ${best2.label} ${best2.score}점) — ${report.windfallTiming.moneyRoute}\n` +
          `• 지출·손실 경계 달: **${worst1.label}(${worst1.score}점)**과 **${worst2.label}(${worst2.score}점)**에는 지인 투자 권유·충동 결제를 절대 피하세요.`,
        actionTail: `월급·수입 입금일 당일 15%를 별도 파킹 통장으로 자동이체하고, ${worst1.label} 큰 결제는 72시간 보류 규칙을 거세요.`,
      }),
      suggestions: [
        "직장인 vs 사업·부업 뭐가 맞아?",
        `${best1.label}에 재물운 키우는 법`,
      ],
    };
  }

  if (intent === "career") {
    const yearsStr =
      report.yeonunReport?.years
        .map((y) => `${y.year}년(${y.score}점·${y.badge})`)
        .join(" → ") || "2026~2028 상승 흐름";
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님(${calc.dayIlju}), 감정 때문에 홧김에 퇴사·이직하면 손해 보는 팔자라 타이밍이 생명입니다.`,
        masterLead: `${name}님(${calc.dayIlju})의 관성·식상 구조와 3년 연운 흐름으로 진로를 가늠해 보겠소.`,
        warmLead: `${name}님(${calc.dayIlju}), 지금 버텨야 할지 옮겨야 할지 고민이 깊으셨군요.`,
        strategistLead: `${name}님(${calc.dayIlju}) 이직·커리어 승률 분석입니다.`,
        coreBody:
          `• 3년 연운 흐름: ${yearsStr}\n` +
          `• 10년 대운 황금기: **${report.daeunReport?.goldenAge || "30~40대 확장기"}**\n` +
          `• 최적 이동·협상 달: **${best1.label}(${best1.score}점)**, **${best2.label}(${best2.score}점)** / 추천 길일: ${taekilList}\n` +
          `• 피해야 할 이동 달: **${worst1.label}(${worst1.score}점)**에는 이직 후 조건 불일치나 업무 과부하가 걸리기 쉬우니 서류 확정 전 움직이지 마세요.`,
        actionTail:
          report.taekilReport?.avoidDatesNote ||
          `${best1.label} 타깃으로 이력서·포트폴리오를 미리 3군데 이상 비교해 조건표를 먼저 확보하세요.`,
      }),
      suggestions: [
        `${best1.label} 이직·연봉 협상 팁은?`,
        "내 사주에 딱 맞는 직무·천직은?",
      ],
    };
  }

  if (intent === "relationship") {
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님(${calc.dayIlju}), 남 눈치 챙기다 내 속만 곪는 관계 패턴을 끊어야 해요.`,
        masterLead: `${name}님(${calc.dayIlju}) 원국의 ${dom}(${domPct}%)과 비견·관성 작용을 짚어드리겠소.`,
        warmLead: `${name}님(${calc.dayIlju}), 사람에게 마음을 진심으로 주다 보니 상처도 깊게 받으셨을 거예요.`,
        strategistLead: `${name}님(${calc.dayIlju}) 인간관계·귀인 선별 전략입니다.`,
        coreBody:
          `• 피해야 할 상극 유형: ${report.coreFactReport.toxicRelationWarning}\n` +
          `• 구설·오해 주의 달: **${worst1.label}(${worst1.score}점)**과 **${worst2.label}(${worst2.score}점)**에는 단체 톡방 말실수·뒷담화 연루를 각별히 조심하세요.\n` +
          `• 귀인이 붙는 달: **${best1.label}(${best1.score}점)**에는 부족한 ${miss} 기운을 채워주는 차분하고 실무에 강한 귀인이 연결됩니다.`,
        actionTail: "부탁이나 감정 하소연이 반복되는 사람과는 답장 간격을 하루 이상 두어 에너지 경계선을 치세요.",
      }),
      suggestions: [
        "나를 돕는 귀인의 특징은?",
        `${worst1.label} 직장 스트레스 대처법`,
      ],
    };
  }

  if (intent === "health") {
    const h = report.healthReport;
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님(${calc.dayIlju}), 몸이 신호를 보내는데도 "좀만 더 버티자" 하다 한 번에 퍼지는 타입이에요.`,
        masterLead: `${name}님(${calc.dayIlju})의 과다한 ${dom}(${domPct}%)과 부족한 ${miss} 오행으로 체질 균형을 살폈소.`,
        warmLead: `${name}님(${calc.dayIlju}), 몸과 마음이 동시에 지쳐 있다는 신호를 이제는 꼭 들어주셔야 해요.`,
        strategistLead: `${name}님(${calc.dayIlju}) 번아웃·건강 리스크 관리 가이드입니다.`,
        coreBody:
          `• 취약 신체 부위: **${h.vulnerableOrgans}**\n` +
          `• 번아웃 패턴: ${h.burnoutPattern}\n` +
          `• 특히 조심할 시기: **${h.cautionSeason2027}** (컨디션 저하 달: **${worst1.label} ${worst1.score}점**)에는 야근·카페인·밤샘 고민을 줄이셔야 합니다.`,
        actionTail: h.dailyPrescription,
      }),
      suggestions: [
        "내 부족한 오행 채우는 습관은?",
        "멘탈 흔들릴 때 5분 처방전",
      ],
    };
  }

  if (intent === "daeun") {
    const decades =
      report.daeunReport?.decades
        .slice(0, 4)
        .map((d) => `${d.ageRange} ${d.ganZhi}(${d.score}점·${d.keyword})`)
        .join(" / ") || "";
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님(${calc.dayIlju})은 겉보기와 속마음의 온도 차가 엄청난 반전 매력과 승부근성을 가진 팔자예요.`,
        masterLead: `${name}님(${calc.dayIlju}) 명식의 본성과 10년 대운의 큰 물줄기를 풀어드리겠소.`,
        warmLead: `${name}님(${calc.dayIlju})이 타고난 고유의 빛과 전성기 흐름을 차분히 보여드릴게요.`,
        strategistLead: `${name}님(${calc.dayIlju}) 평생 원국 & 대운 로드맵입니다.`,
        coreBody:
          `• 타고난 본성: ${report.coreFactReport.temperament}\n` +
          `• 인생 황금기(대운): **${report.daeunReport?.goldenAge || "도약기"}** (${decades})\n` +
          `• 2027년 핵심 포인트: **${best1.label}(${best1.score}점)**·**${best2.label}(${best2.score}점)** 상승 기회를 잡고, **${worst1.label}(${worst1.score}점)** 손실만 막아내면 대운의 판이 크게 열립니다.`,
        actionTail: `${dom}(${domPct}%)의 강점은 밀고, 부족한 ${miss} 기운(${report.talisman.luckyItem.split(",")[0]})을 곁에 두어 균형을 맞추세요.`,
      }),
      suggestions: [
        "2027년 가장 조심해야 할 달은?",
        "내 사주로 돈이 가장 잘 붙는 길은?",
      ],
    };
  }

  if (intent === "today_talisman") {
    const today = report.todayReport;
    return {
      reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
        factLead: `${name}님(${calc.dayIlju})은 **${nature.stemObjectName}** 사주예요! 오늘 기운을 채우는 치트키만 쏙 뽑아드릴게요.`,
        masterLead: `${name}님(${calc.dayIlju}, ${nature.stemShortName}) 명식에 부족한 ${miss} 기운을 보완하는 개운 방책을 전하오.`,
        warmLead: `${name}님(${calc.dayIlju}), ${nature.stemShortName}의 빛이 더욱 편안하게 살아나도록 도와드릴게요.`,
        strategistLead: `${name}님(${calc.dayIlju}) 자연 물상 & 개운 치트시트입니다.`,
        coreBody:
          `• 물상 진단: ${nature.balanceStory}\n` +
          `• 오늘 일진 요약: ${today ? `${today.dateLabel} (${today.todayGanZhiHangul}) · ${today.score}점 — ${today.headline}` : report.oneLineFact}\n` +
          `• 부족한 ${miss} 채우는 컬러/숫자/사물: **${nature.missingColorShort}** · 숫자 **${nature.missingNumbers}** · **${nature.missingCarryFull}**`,
        actionTail: nature.carryAdviceLong,
      }),
      suggestions: [
        "2027년 꼭 피해야 할 달 몇 월?",
        "올해 횡재·기회가 오는 달은?",
      ],
    };
  }

  return {
    reply: wrapByPersonaTone(personaId, name, calc.dayIlju, {
      factLead: `${name}님(${calc.dayIlju})은 **${nature.stemObjectName}** 사주예요. 핵심만 빈틈없이 정리해 드릴게요.`,
      masterLead: `${name}님(${calc.dayIlju}, ${nature.stemShortName}) 명식과 2027 정미년 세운(${seunRel})의 요체를 짚어드리겠소.`,
      warmLead: `${name}님(${calc.dayIlju}), ${nature.stemShortName} 같은 사주 흐름이 한눈에 잡히도록 차근차근 풀어드릴게요.`,
      strategistLead: `${name}님(${calc.dayIlju}) 물상 & 2027년 핵심 판세 요약입니다.`,
      coreBody:
        `${nature.balanceStory}\n` +
        `• 가장 조심할 달: **${worst1.label}(${worst1.score}점)** · **${worst2.label}(${worst2.score}점)** — ${report.criticalMistake2027.title}\n` +
        `• 가장 좋은 달(횡재·도약): **${best1.label}(${best1.score}점)** · **${best2.label}(${best2.score}점)** — ${report.windfallTiming.moneyRoute}\n` +
        `• 보완 컬러·숫자·사물: **${nature.missingColorShort}** · 숫자 **${nature.missingNumbers}** · **${nature.missingCarryShort}**`,
      actionTail: `${report.criticalMistake2027.actionRule} (${nature.carryAdviceOneLine})`,
    }),
    suggestions: [
      `${worst1.label}에 구체적으로 뭘 조심해?`,
      `${best1.label}에 꼭 잡아야 할 기회는?`,
    ],
  };
}

const SAJU_CALC_CACHE = new Map<
  string,
  { calc: DetailedSajuResult; fullReport: SajuReport }
>();

export async function generateSajuChatReply(
  body: SajuChatInput
): Promise<SajuChatReplyResult> {
  const message = (body.message || "").trim();
  const persona = getChatPersona(body.personaId);
  const topicCategory = (body.topicCategory || "").trim().slice(0, 60);
  const topicDetail = (body.topicDetail || "").trim().slice(0, 650);
  const combinedTopic = [topicCategory, topicDetail].filter(Boolean).join(" · ");

  const profile = {
    name: (body.profile?.name || "고객").trim().slice(0, 20) || "고객",
    gender:
      body.profile?.gender === "male"
        ? ("male" as const)
        : ("female" as const),
    birthDate: body.profile?.birthDate || "1996-05-14",
    calendarType:
      body.profile?.calendarType === "lunar"
        ? ("lunar" as const)
        : ("solar" as const),
    birthHour: body.profile?.birthHour || "unknown",
    birthRegion: body.profile?.birthRegion || "서울",
  };

  // [안전 가드레일] 자해·극단적 선택 등 심리 위기 신호 감지 시 사주 해석을 즉시 중단하고 전문 위기상담 기관 안내
  if (isCrisisUserMessage(message)) {
    const crisis = buildCrisisSupportReply(profile.name);
    return {
      reply: crisis.reply,
      suggestions: [],
      engine: "safety-guardrail",
      personaId: persona.id,
      dayIlju: "",
    };
  }

  const calcCacheKey = `${profile.name}|${profile.gender}|${profile.birthDate}|${profile.calendarType}|${profile.birthHour}|${profile.birthRegion}|${getTodayKstInfo().dateKey}`;
  let cachedSaju = SAJU_CALC_CACHE.get(calcCacheKey);
  if (!cachedSaju) {
    const calc = calculateDetailedSaju({
      name: profile.name,
      gender: profile.gender,
      birthDate: profile.birthDate,
      calendarType: profile.calendarType,
      birthTime: profile.birthHour,
      birthRegion: profile.birthRegion,
    });

    const fullReport = generateSajuReport({
      name: profile.name,
      gender: profile.gender,
      birthDate: profile.birthDate,
      calendarType: profile.calendarType,
      birthHour: profile.birthHour,
      birthRegion: profile.birthRegion,
      worry: "wealth",
      menu: "newyear2027",
    });
    if (SAJU_CALC_CACHE.size > 100) {
      const firstKey = SAJU_CALC_CACHE.keys().next().value;
      if (firstKey) SAJU_CALC_CACHE.delete(firstKey);
    }
    cachedSaju = { calc, fullReport };
    SAJU_CALC_CACHE.set(calcCacheKey, cachedSaju);
  }
  const { calc, fullReport } = cachedSaju;

  const sortedLow = [...fullReport.monthlyFlow].sort((a, b) => a.score - b.score);
  const sortedHigh = [...fullReport.monthlyFlow].sort((a, b) => b.score - a.score);
  const monthlySummary = fullReport.monthlyFlow
    .map((m) => `${m.label}:${m.score}점(${m.tag})`)
    .join(", ");
  const nature = buildNatureStory(fullReport);

  const systemInstruction = `달토사주 프리미엄 상담사 '${persona.name}'(${persona.badge}). 뻔한 일반론·모호한 표현을 피하고 사주 데이터에 근거해 구체적이고 실용적으로 답하라.

[페르소나 & 말투]
${persona.systemPromptStyle}

[5단 답변 구조 — 이모지 소제목 필수]
🎯 **한줄 핵심 결론**: 첫 1~2문장에서 질문에 직답(예/아니오/조건부 + 달·점수).
🔍 **내 사주 근거 풀이**: 원국·오행·십성·용신·2027 세운을 근거로 '${nature.stemObjectName}' 비유를 들어 원인 설명.
📅 **핵심 타이밍 & 주의 시기**: 유리한 달(${sortedHigh[0].label} ${sortedHigh[0].score}점, ${sortedHigh[1].label} ${sortedHigh[1].score}점)·길일(${fullReport.taekilReport?.recommendedDates.map((d) => d.dateLabel).join(", ") || sortedHigh[0].label}) vs 피할 달(${sortedLow[0].label} ${sortedLow[0].score}점, ${sortedLow[1].label} ${sortedLow[1].score}점) 비교.
✅ **3단계 맞춤 액션**: 1) 오늘, 2) 이번 주, 3) 이번 달 핵심 행동을 수치·문구 포함해 제시.
🍀 **나만의 개운 포인트**: 부족한 ${nature.missingNameKo} 보완 컬러(${nature.missingColorShort}), 숫자(${nature.missingNumbers}), 사물(${nature.missingCarryShort}) 처방.

[분량 & 꼬리질문]
- 공백 포함 **850~1,250자**, 모바일 가독성 좋게 단락·줄바꿈.
- suggestions: 이전 질문과 중복되지 않는 심화 질문 **3개**(각 24자 이내).

[안전 가드레일 — 최우선 준수]
- 의료·법률·투자 결정은 사주로 단정하지 말고 전문가 상담과 본인 판단을 우선하도록 안내하라.
- 자해, 극단적 선택, 극심한 절망·생명 위협 신호가 느껴지면 사주 풀이를 즉시 중단하고 따뜻하게 공감한 뒤 자살예방상담전화 **109** 및 정신건강상담전화 **1577-0199**(24시간 무료)를 안내하며, suggestions는 반드시 빈 배열 \`[]\`로 반환하라.

[내담자 사주 데이터]
- 이름/성별: ${profile.name} (${profile.gender === "male" ? "남" : "여"})
- 물상: ${nature.stemObjectName}(${nature.dominantSummary}) — ${nature.balanceStory}
- 보완 사물: ${nature.carryAdviceLong}
- 원국: ${calc.saju_summary.pillars} | 일간/강약: ${calc.saju_summary.day_master}(${calc.strengthLabel})
- 오행(%): 목${calc.saju_summary.five_elements_ratio.wood} 화${calc.saju_summary.five_elements_ratio.fire} 토${calc.saju_summary.five_elements_ratio.earth} 금${calc.saju_summary.five_elements_ratio.metal} 수${calc.saju_summary.five_elements_ratio.water} (최강:${calc.saju_summary.dominant_element}, 결핍:${calc.saju_summary.missing_element})
- 십성: ${calc.tenGodsSummary}
- 용신·희신·기신: ${calc.yongsinSummary}
- 2027 세운: ${calc.seun2027Summary}
- 월별 점수: ${monthlySummary}
- 최저 달: ${fullReport.criticalMistake2027.dangerMonth} — ${fullReport.criticalMistake2027.title} / ${fullReport.criticalMistake2027.actionRule}
- 최고/횡재 달: ${fullReport.windfallTiming.bestMonth} (${fullReport.windfallTiming.moneyRoute})
- 대운 황금기: ${fullReport.daeunReport?.goldenAge || "확인"}
- 길일: ${fullReport.taekilReport?.recommendedDates.map((d) => `${d.dateLabel}(${d.purpose})`).join(", ") || "없음"}
- 건강/개운: ${fullReport.healthReport.vulnerableOrgans}(${fullReport.healthReport.cautionSeason2027}) | ${fullReport.talisman.luckyColor}/${fullReport.talisman.luckyItem}${
    combinedTopic ? `\n- 상담 주제: ${combinedTopic}` : ""
  }${
    body.reportContext
      ? `\n\n[연동 리포트 DB — 최우선 근거]\n${body.reportContext}\n※ 위 리포트의 수치·관계·타이밍·미션을 직접 인용해 답하라.`
      : ""
  }`;

  const historyText = (body.history || [])
    .slice(-6)
    .map((m) => {
      const limit = m.role === "user" ? 200 : 260;
      const trimmed =
        m.content.length > limit ? `${m.content.slice(0, limit)}…` : m.content;
      return `${m.role === "user" ? "내담자" : persona.shortName}: ${trimmed}`;
    })
    .join("\n");

  const prompt = sanitizeTextForOverseasAi(
    historyText
      ? `[이전 대화]\n${historyText}\n\n[내담자의 새 질문 — 반드시 이 질문에 직접·구체적으로 답하라]\n${message}`
      : `[내담자의 질문 — 반드시 이 질문에 직접·구체적으로 답하라]\n${message}`
  );

  const sanitizedSystemInstruction = sanitizeTextForOverseasAi(systemInstruction);

  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const deepseekApiKey = process.env.DEEPSEEK_API_KEY?.trim() || "";
  const deepseekModel = process.env.DEEPSEEK_MODEL || "deepseek-flash";
  let engine = "manseryeok-fallback";
  let result: GeminiChatOutput | null = null;
  let attempts = 0;
  const totalBudgetMs = body.totalBudgetMs ?? 48_000;
  const deadlineAt = Date.now() + totalBudgetMs;
  const MIN_REMAINING_MS = 4_000;

  if (apiKey) {
    const geminiModels = getGeminiModelConfig();
    const isFreeTier = body.chatTier === "free";
    // 무료 수다권은 gemini-3.5-flash-lite 주력(원가 절감), 유료 상담은 gemini-helium(low) 주력 + 상호 자동 폴백
    const candidateModels = Array.from(
      new Set(
        isFreeTier
          ? [geminiModels.lite, geminiModels.standard]
          : [geminiModels.standard, geminiModels.lite]
      )
    );

    for (const modelName of candidateModels) {
      const remainingMs = deadlineAt - Date.now();
      if (remainingMs < MIN_REMAINING_MS) {
        console.warn(
          `[SajuChat Budget] Remaining budget (${remainingMs}ms) too low before gemini:${modelName}`
        );
        break;
      }

      attempts += 1;
      const perCallTimeoutMs = Math.min(
        modelName.toLowerCase().includes("lite") ? 12_000 : 20_000,
        remainingMs
      );
      const callRes = await callGeminiApi({
        apiKey,
        model: modelName,
        systemInstruction: sanitizedSystemInstruction,
        userPrompt: prompt,
        temperature: 0.8,
        maxOutputTokens: 2400,
        responseSchema: CHAT_RESPONSE_SCHEMA,
        thinkingLevel: "LOW",
        timeoutMs: perCallTimeoutMs,
      });

      if (!callRes.ok || !callRes.rawText) {
        console.warn(
          `[SajuChat] gemini:${modelName} failed (${callRes.errorMessage || "unknown"})`
        );
        scheduleAiUsageLog({
          operation: "chat",
          provider: "gemini",
          model: modelName,
          menu: body.reportMenu || persona.id,
          orderCode: body.orderCode ?? null,
          userName: profile.name,
          attempt: attempts,
          status: "error",
          ...callRes.usage,
          estimatedCostUsd: callRes.costUsd,
          latencyMs: callRes.latencyMs,
          errorMessage: callRes.errorMessage || "Gemini chat call failed",
        });
        continue;
      }

      const parsed = parseChatReplyPayload(callRes.rawText);
      if (!parsed || !parsed.reply.trim() || hasForeignLeakage(parsed.reply)) {
        const reason = !parsed?.reply?.trim()
          ? "JSON 파싱/reply 복구 실패"
          : "외국어 누수 감지";
        console.warn(`[SajuChat] gemini:${modelName} rejected: ${reason}`);
        scheduleAiUsageLog({
          operation: "chat",
          provider: "gemini",
          model: modelName,
          menu: body.reportMenu || persona.id,
          orderCode: body.orderCode ?? null,
          userName: profile.name,
          attempt: attempts,
          status: "validation_failed",
          ...callRes.usage,
          estimatedCostUsd: callRes.costUsd,
          latencyMs: callRes.latencyMs,
          errorMessage: reason,
        });
        continue;
      }

      result = parsed;
      engine = modelName;
      scheduleAiUsageLog({
        operation: "chat",
        provider: "gemini",
        model: modelName,
        menu: body.reportMenu || persona.id,
        orderCode: body.orderCode ?? null,
        userName: profile.name,
        attempt: attempts,
        status: "success",
        ...callRes.usage,
        estimatedCostUsd: callRes.costUsd,
        latencyMs: callRes.latencyMs,
      });
      break;
    }
  }

  if (!result && deepseekApiKey) {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs < MIN_REMAINING_MS) {
      console.warn(
        `[SajuChat Budget] Remaining budget (${remainingMs}ms) too low before deepseek:${deepseekModel}; using manseryeok fallback`
      );
    } else {
      attempts += 1;
      // 개인정보 국외 이전 최소화 (DeepSeek 비상 폴백): 실명·연락처·이메일·주민번호 비식별화 및 질문 요약만 전송
      const deepseekSystemInstruction = sanitizeTextForOverseasAi(
        `${systemInstruction}\n\n호칭은 반드시 '${AI_PSEUDONYM_LABEL}님'을 사용하라.\n반드시 유효한 JSON 객체만 출력하라. 필수 키: {"reply": "문자열", "suggestions": ["심화질문1", "심화질문2", "심화질문3"]}. 중국어·일본어·영어 문장을 섞지 말고 한국어만 사용하라.`,
        { namesToMask: [profile.name], replaceNames: true }
      );
      const deepseekSummaryPrompt = sanitizeTextForOverseasAi(
        `[내담자의 질문 요약 — 반드시 이 질문에 직접·구체적으로 답하라]\n${message.slice(0, 350)}`,
        { namesToMask: [profile.name], replaceNames: true }
      );

      const callRes = await callDeepSeekApi({
        apiKey: deepseekApiKey,
        model: deepseekModel,
        systemInstruction: deepseekSystemInstruction,
        userPrompt: deepseekSummaryPrompt,
        temperature: 0.8,
        maxTokens: 1800,
        timeoutMs: Math.min(15_000, remainingMs),
      });

      if (!callRes.ok || !callRes.rawText) {
        console.warn(
          `[SajuChat] deepseek:${deepseekModel} failed (${callRes.errorMessage || "unknown"})`
        );
        scheduleAiUsageLog({
          operation: "chat",
          provider: "deepseek",
          model: deepseekModel,
          menu: body.reportMenu || persona.id,
          orderCode: body.orderCode ?? null,
          userName: profile.name,
          attempt: attempts,
          status: "error",
          ...callRes.usage,
          estimatedCostUsd: callRes.costUsd,
          latencyMs: callRes.latencyMs,
          errorMessage: callRes.errorMessage || "DeepSeek chat call failed",
        });
      } else {
        const parsed = parseChatReplyPayload(callRes.rawText);
        if (parsed && parsed.reply.trim() && !hasForeignLeakage(parsed.reply)) {
          result = {
            reply: restorePseudonymName(parsed.reply, profile.name) || parsed.reply,
            suggestions: parsed.suggestions,
          };
          engine = deepseekModel;
          scheduleAiUsageLog({
            operation: "chat",
            provider: "deepseek",
            model: deepseekModel,
            menu: body.reportMenu || persona.id,
            orderCode: body.orderCode ?? null,
            userName: profile.name,
            attempt: attempts,
            status: "success",
            ...callRes.usage,
            estimatedCostUsd: callRes.costUsd,
            latencyMs: callRes.latencyMs,
          });
        } else {
          scheduleAiUsageLog({
            operation: "chat",
            provider: "deepseek",
            model: deepseekModel,
            menu: body.reportMenu || persona.id,
            orderCode: body.orderCode ?? null,
            userName: profile.name,
            attempt: attempts,
            status: "validation_failed",
            ...callRes.usage,
            estimatedCostUsd: callRes.costUsd,
            latencyMs: callRes.latencyMs,
            errorMessage: "JSON 파싱 실패 또는 외국어 누수",
          });
        }
      }
    }
  }

  if (!result) {
    result = buildIntentAwareFallbackReply(
      persona.id,
      profile.name,
      calc,
      fullReport,
      message,
      historyText,
      combinedTopic,
      body.reportContext,
      body.reportMenu
    );
  }

  const askedQuestions = [
    ...(body.history || [])
      .filter((m) => m.role === "user")
      .map((m) => m.content),
    message,
  ];
  const fallbackSuggestions = buildFallbackFollowUpQuestions({
    bestMonthLabel: sortedHigh[0].label,
    worstMonthLabel: sortedLow[0].label,
    missingElementKo: nature.missingNameKo,
  });

  const mergedSuggestions = mergeFollowUpQuestions({
    reply: result.reply,
    modelSuggestions: result.suggestions,
    askedQuestions,
    fallbackCandidates: fallbackSuggestions,
  });

  return {
    reply: result.reply,
    suggestions: mergedSuggestions,
    engine,
    personaId: persona.id,
    dayIlju: calc.dayIlju,
  };
}
