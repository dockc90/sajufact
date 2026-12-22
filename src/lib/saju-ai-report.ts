import { buildNatureStory } from "@/lib/nature-story";
import { calculateDetailedSaju } from "@/lib/sajuCalculator";
import {
  AI_PSEUDONYM_LABEL,
  callDeepSeekApi,
  callGeminiApi,
  extractJsonObject,
  getGeminiModelConfig,
  hasForeignLeakage,
  restorePseudonymName,
  sanitizeTextForOverseasAi,
  usdToKrw,
} from "@/lib/ai-utils";
import { scheduleAiUsageLog, type AiUsageOperation } from "@/lib/ai-usage-db";
import type { SajuInput, SajuReport } from "@/lib/saju-types";

interface AiReportFields {
  oneLineFact?: string;
  mistakeTitle?: string;
  dangerDetail?: string;
  dangerActionRule?: string;
  moneyDetail?: string;
  temperamentDetail?: string;
  moneyLeakDetail?: string;
  toxicRelationWarning?: string;
  healthDetail?: string;
  lovePrescription?: string;
  todayHeadline?: string;
}

interface AiCompatibilityFields {
  headline?: string;
  dynamicRole?: string;
  conflictPoint?: string;
  solutionTip?: string;
  mission1Title?: string;
  mission1Reason?: string;
  mission1Action?: string;
  mission2Title?: string;
  mission2Reason?: string;
  mission2Action?: string;
  mission3Title?: string;
  mission3Reason?: string;
  mission3Action?: string;
  charmLine?: string;
  reconcileSignal?: string;
}

const COMPAT_RESPONSE_SCHEMA = {
  type: "OBJECT",
  required: [
    "headline",
    "dynamicRole",
    "conflictPoint",
    "solutionTip",
    "mission1Title",
    "mission1Reason",
    "mission1Action",
    "mission2Title",
    "mission2Reason",
    "mission2Action",
    "mission3Title",
    "mission3Reason",
    "mission3Action",
    "charmLine",
    "reconcileSignal",
  ],
  properties: {
    headline: { type: "STRING" },
    dynamicRole: { type: "STRING" },
    conflictPoint: { type: "STRING" },
    solutionTip: { type: "STRING" },
    mission1Title: { type: "STRING" },
    mission1Reason: { type: "STRING" },
    mission1Action: { type: "STRING" },
    mission2Title: { type: "STRING" },
    mission2Reason: { type: "STRING" },
    mission2Action: { type: "STRING" },
    mission3Title: { type: "STRING" },
    mission3Reason: { type: "STRING" },
    mission3Action: { type: "STRING" },
    charmLine: { type: "STRING" },
    reconcileSignal: { type: "STRING" },
  },
};

const REPORT_RESPONSE_SCHEMA = {
  type: "OBJECT",
  required: [
    "oneLineFact",
    "mistakeTitle",
    "dangerDetail",
    "dangerActionRule",
    "moneyDetail",
    "temperamentDetail",
    "moneyLeakDetail",
    "healthDetail",
    "lovePrescription",
    "todayHeadline",
  ],
  properties: {
    oneLineFact: { type: "STRING" },
    mistakeTitle: { type: "STRING" },
    dangerDetail: { type: "STRING" },
    dangerActionRule: { type: "STRING" },
    moneyDetail: { type: "STRING" },
    temperamentDetail: { type: "STRING" },
    moneyLeakDetail: { type: "STRING" },
    healthDetail: { type: "STRING" },
    lovePrescription: { type: "STRING" },
    todayHeadline: { type: "STRING" },
  },
};

export interface EnhanceReportResult {
  report: SajuReport;
  enhanced: boolean;
  provider: string;
  model: string;
  attempts: number;
  estimatedCostKrw: number;
}

/**
 * 만세력 기본 리포트에 AI 정밀 해설을 입히고 모든 시도(성공·재시도·검증탈락·실패)를 saju_ai_usage_logs에 기록
 * - /api/analyze 및 /api/admin/orders/[orderCode]/regenerate 공용 엔진
 */
export async function enhanceSajuReportWithAi(
  input: SajuInput,
  baseReport: SajuReport,
  options?: {
    operation?: AiUsageOperation;
    orderCode?: string | null;
    /** 전체 멀티모델·재시도 합산 시간 예산 (기본: 프리미엄 75s / 경량 25s, maxDuration=90s 대비 여유 확보) */
    totalBudgetMs?: number;
  }
): Promise<EnhanceReportResult> {
  const operation: AiUsageOperation = options?.operation ?? "analyze";
  const orderCode = options?.orderCode ?? null;
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const deepseekApiKey = process.env.DEEPSEEK_API_KEY?.trim() || "";
  const deepseekModel = process.env.DEEPSEEK_MODEL || "deepseek-flash";

  if (!geminiApiKey && !deepseekApiKey) {
    return {
      report: baseReport,
      enhanced: false,
      provider: "fallback",
      model: "manseryeok-only",
      attempts: 0,
      estimatedCostKrw: 0,
    };
  }

  const detailedCalc = calculateDetailedSaju({
    name: input.name,
    gender: input.gender,
    birthDate: input.birthDate,
    calendarType: input.calendarType,
    birthTime: input.birthHour,
    birthRegion: input.birthRegion || "서울",
    partnerName: input.partnerName,
    partnerBirthDate: input.partnerBirthDate,
    partnerCalendarType: input.partnerCalendarType,
    partnerBirthTime: input.partnerBirthHour,
    partnerGender: input.partnerGender,
  });

  const nature = buildNatureStory(baseReport);

  // 정밀 궁합 전용 AI 해설 파이프라인:
  // A→B 와 B→A 의 시점·역할·오행 상생/상극 방향·일지 합충을 반영해 완전히 개인화된 궁합 리포트 생성
  if (input.menu === "compatibility" && baseReport.compatibility) {
    const compat = baseReport.compatibility;
    const partnerName = compat.partnerName || input.partnerName || "상대방";
    const relationLabel = compat.relationLabel || input.partnerRelation || "연인";
    const userElKo = compat.userElementKo || detailedCalc.saju_summary.dominant_element;
    const partnerElKo =
      compat.partnerElementKo ||
      detailedCalc.partnerSummary?.dominant_element ||
      "화(火)";
    const partnerPillars = detailedCalc.partnerSummary?.pillars || "미상";
    const partnerDayMaster =
      detailedCalc.partnerSummary?.day_master || `${partnerElKo} 일간`;
    const interactionSummary =
      detailedCalc.partnerSummary?.interactionSummary || "오행 상호작용 분석";

    const compatPrompt = sanitizeTextForOverseasAi(
      `달토사주(DaltoSaju) AI 궁합 명리 마스터로서, 반드시 '${baseReport.input.name}님(${userElKo})이 ${partnerName}님(${partnerElKo})을 대하는 1인칭 내담자 시점'으로 정밀 궁합 해설을 작성하라.
관계 유형: ${relationLabel} | 궁합 점수: ${compat.score}점 (${compat.gradeLabel})
[내담자(본인)] ${baseReport.input.name}님(${input.gender === "male" ? "남" : "여"}) | 본원(일간) 기운: ${userElKo} | 물상: ${nature.stemObjectName} | 원국: ${detailedCalc.saju_summary.pillars} | 일간: ${detailedCalc.saju_summary.day_master}(${detailedCalc.strengthLabel}) | 십성: ${detailedCalc.tenGodsSummary}
[상대방] ${partnerName}님(${input.partnerGender === "male" ? "남" : input.partnerGender === "female" ? "여" : "미지정"}) | 본원(일간) 기운: ${partnerElKo} | 원국: ${partnerPillars} | 일간: ${partnerDayMaster}
[두 사람 핵심 역학] ${interactionSummary}
[중요 작성 규칙]
1. ${baseReport.input.name}님의 기운은 반드시 '${userElKo}'로, ${partnerName}님의 기운은 반드시 '${partnerElKo}'로 일관되게 표기하라(사주 8글자 최다 오행과 혼동 금지).
2. 상대방이 자기 프로필로 나를 조회했을 때와 내용·역할·미션·대화법이 절대 겹치지 않도록, 철저히 '${baseReport.input.name}님(${userElKo}) 입장에서 ${partnerName}님(${partnerElKo})을 다루고 이해하는 시점'으로 서술하라.
3. "밤 11시 전 연락", "나란히 걷는 산책", "간식 건네며 바람 쐬기" 같은 뻔한 상투어 복붙을 금지하고, 두 사람의 실제 일간(${detailedCalc.saju_summary.day_master} × ${partnerDayMaster})과 일지 합충·관계(${relationLabel})에 딱 맞는 구체적 상황·행동·대사를 작성하라.
4. mission1Title, mission2Title, mission3Title은 반드시 "1. ...", "2. ...", "3. ..." 번호로 시작하게 작성하라.`
    );

    const deepseekCompatPrompt = sanitizeTextForOverseasAi(
      `달토사주(DaltoSaju) AI 궁합 명리 마스터로서, 반드시 '${AI_PSEUDONYM_LABEL}님(${userElKo})이 상대방님(${partnerElKo})을 대하는 시점'으로 정밀 궁합 해설을 작성하라. (본인 호칭은 '${AI_PSEUDONYM_LABEL}님', 파트너 호칭은 '상대방님'만 사용)
관계 유형: ${relationLabel} | 궁합 점수: ${compat.score}점 (${compat.gradeLabel})
[본인] ${AI_PSEUDONYM_LABEL}님(${input.gender === "male" ? "남" : "여"}) | 본원(일간) 기운: ${userElKo} | 물상: ${nature.stemObjectName} | 원국: ${detailedCalc.saju_summary.pillars} | 일간: ${detailedCalc.saju_summary.day_master}(${detailedCalc.strengthLabel})
[상대방] 상대방님 | 본원(일간) 기운: ${partnerElKo} | 원국: ${partnerPillars} | 일간: ${partnerDayMaster}
[두 사람 핵심 역학] ${interactionSummary}
[작성 규칙]
1. 본인 기운은 '${userElKo}', 상대방 기운은 '${partnerElKo}'로 일관 표기하라.
2. '${AI_PSEUDONYM_LABEL}님' 시점에서 '상대방님'을 대하는 구체적 역학·갈등·솔루션·실천미션 3개(1. / 2. / 3.)·대화 치트키 2가지를 작성하라.`,
      {
        namesToMask: [baseReport.input.name, partnerName],
        replaceNames: true,
      }
    );

    const compatGeminiModels = getGeminiModelConfig();
    type CompatCandidate = { provider: "deepseek" | "gemini"; model: string };
    const compatRawCandidates: CompatCandidate[] = [
      ...(geminiApiKey
        ? [
            { provider: "gemini" as const, model: compatGeminiModels.standard },
            { provider: "gemini" as const, model: compatGeminiModels.lite },
          ]
        : []),
      ...(deepseekApiKey
        ? [{ provider: "deepseek" as const, model: deepseekModel }]
        : []),
    ];
    const compatSeen = new Set<string>();
    const compatCandidates = compatRawCandidates.filter((c) => {
      const k = `${c.provider}:${c.model}`;
      if (compatSeen.has(k)) return false;
      compatSeen.add(k);
      return true;
    });

    const compatSystemPrompt =
      "모든 답변은 반드시 자연스러운 한국어로 작성하라. 두 사람의 사주 일간 오행·일지 합충·관계 유형을 근거로, 뻔한 덕담이나 일반론 없이 현실적이고 콕 집는 정밀 궁합 리포트를 JSON 스키마에 맞춰 생성하라. 이별·불행을 단정하거나 공포를 조장하지 말라.";
    const deepseekCompatSystemPrompt = `${compatSystemPrompt}
반드시 유효한 JSON 객체만 출력하라(마크다운 코드블록 금지). 중국어·일본어·영어 문장을 절대 섞지 말라.
필수 JSON 키: headline, dynamicRole, conflictPoint, solutionTip, mission1Title, mission1Reason, mission1Action, mission2Title, mission2Reason, mission2Action, mission3Title, mission3Reason, mission3Action, charmLine, reconcileSignal (모두 문자열).`;

    const validateCompatParsed = (
      parsed: AiCompatibilityFields | null
    ): string | null => {
      if (!parsed) return "JSON 파싱 실패";
      if (!parsed.headline?.trim() || parsed.headline.trim().length < 12) {
        return "headline 누락/부족";
      }
      if (!parsed.dynamicRole?.trim() || parsed.dynamicRole.trim().length < 45) {
        return "dynamicRole 분량 부족";
      }
      if (!parsed.conflictPoint?.trim() || parsed.conflictPoint.trim().length < 35) {
        return "conflictPoint 분량 부족";
      }
      if (!parsed.solutionTip?.trim() || parsed.solutionTip.trim().length < 30) {
        return "solutionTip 분량 부족";
      }
      if (
        !parsed.mission1Title?.trim() ||
        !parsed.mission1Reason?.trim() ||
        !parsed.mission1Action?.trim() ||
        !parsed.mission2Title?.trim() ||
        !parsed.mission2Reason?.trim() ||
        !parsed.mission2Action?.trim() ||
        !parsed.mission3Title?.trim() ||
        !parsed.mission3Reason?.trim() ||
        !parsed.mission3Action?.trim()
      ) {
        return "추천 행동 미션 3종 누락";
      }
      if (
        !parsed.charmLine?.trim() ||
        parsed.charmLine.trim().length < 20 ||
        !parsed.reconcileSignal?.trim() ||
        parsed.reconcileSignal.trim().length < 20
      ) {
        return "대화 치트키 누락/부족";
      }
      const combined = [
        parsed.headline,
        parsed.dynamicRole,
        parsed.conflictPoint,
        parsed.solutionTip,
        parsed.mission1Title,
        parsed.mission1Action,
        parsed.charmLine,
        parsed.reconcileSignal,
      ]
        .filter(Boolean)
        .join(" ");
      if (hasForeignLeakage(combined)) {
        return "외국어/한자 문장 누수 감지";
      }
      return null;
    };

    let compatAttempts = 0;
    let compatCostUsd = 0;
    let compatPrimaryRetried = false;
    const compatBudgetMs = options?.totalBudgetMs ?? 45_000;
    const compatDeadline = Date.now() + compatBudgetMs;
    let compatBudgetOut = false;

    for (let idx = 0; idx < compatCandidates.length && !compatBudgetOut; idx++) {
      const { provider, model: modelName } = compatCandidates[idx];
      const maxSubTries = idx === 0 && !compatPrimaryRetried ? 2 : 1;
      let lastReason: string | null = null;

      for (let subTry = 0; subTry < maxSubTries; subTry++) {
        const remainingMs = compatDeadline - Date.now();
        if (remainingMs < 4_000) {
          compatBudgetOut = true;
          break;
        }
        if (subTry === 1) compatPrimaryRetried = true;
        compatAttempts += 1;

        const promptBase =
          provider === "deepseek" ? deepseekCompatPrompt : compatPrompt;
        const effectivePrompt =
          subTry === 1 && lastReason
            ? `${promptBase}\n\n[이전 시도 오류 수정: ${lastReason}. 모든 필수 키를 자연스러운 순수 한국어로 충분히 채워 JSON만 출력하라.]`
            : promptBase;
        const effectiveTemp = subTry === 1 ? 0.55 : 0.8;
        const perCallTimeoutMs = Math.min(22_000, remainingMs);

        const callRes =
          provider === "deepseek"
            ? await callDeepSeekApi({
                apiKey: deepseekApiKey,
                model: modelName,
                systemInstruction: deepseekCompatSystemPrompt,
                userPrompt: effectivePrompt,
                temperature: effectiveTemp,
                maxTokens: 3200,
                timeoutMs: perCallTimeoutMs,
              })
            : await callGeminiApi({
                apiKey: geminiApiKey,
                model: modelName,
                systemInstruction: compatSystemPrompt,
                userPrompt: effectivePrompt,
                temperature: effectiveTemp,
                maxOutputTokens: 4096,
                responseSchema: COMPAT_RESPONSE_SCHEMA,
                thinkingLevel: "LOW",
                timeoutMs: perCallTimeoutMs,
              });

        compatCostUsd += callRes.costUsd;

        if (!callRes.ok || !callRes.rawText) {
          scheduleAiUsageLog({
            operation,
            provider,
            model: modelName,
            menu: input.menu,
            orderCode,
            userName: input.name,
            attempt: compatAttempts,
            status: "error",
            ...callRes.usage,
            estimatedCostUsd: callRes.costUsd,
            latencyMs: callRes.latencyMs,
            errorMessage: callRes.errorMessage || "Compat provider call failed",
          });
          break;
        }

        const parsed = extractJsonObject<AiCompatibilityFields>(callRes.rawText);
        const validationError = validateCompatParsed(parsed);
        if (validationError || !parsed) {
          lastReason = validationError || "JSON 구조 오류";
          scheduleAiUsageLog({
            operation,
            provider,
            model: modelName,
            menu: input.menu,
            orderCode,
            userName: input.name,
            attempt: compatAttempts,
            status: "validation_failed",
            ...callRes.usage,
            estimatedCostUsd: callRes.costUsd,
            latencyMs: callRes.latencyMs,
            errorMessage: lastReason,
          });
          continue;
        }

        const restoreCompat = (val?: string) => {
          if (!val) return "";
          if (provider !== "deepseek") return val.trim();
          const withUser =
            restorePseudonymName(val, baseReport.input.name) ?? val;
          return withUser.replace(/상대방(?=님)/g, partnerName).trim();
        };

        const ensureNumberedTitle = (raw: string, num: number) => {
          const clean = raw.trim();
          return /^\d+\./.test(clean) ? clean : `${num}. ${clean}`;
        };

        baseReport.compatibility = {
          ...compat,
          headline: restoreCompat(parsed.headline) || compat.headline,
          dynamicRole: restoreCompat(parsed.dynamicRole) || compat.dynamicRole,
          conflictPoint:
            restoreCompat(parsed.conflictPoint) || compat.conflictPoint,
          solutionTip: restoreCompat(parsed.solutionTip) || compat.solutionTip,
          actionMissions: [
            {
              title: ensureNumberedTitle(restoreCompat(parsed.mission1Title), 1),
              reason: restoreCompat(parsed.mission1Reason),
              action: restoreCompat(parsed.mission1Action),
            },
            {
              title: ensureNumberedTitle(restoreCompat(parsed.mission2Title), 2),
              reason: restoreCompat(parsed.mission2Reason),
              action: restoreCompat(parsed.mission2Action),
            },
            {
              title: ensureNumberedTitle(restoreCompat(parsed.mission3Title), 3),
              reason: restoreCompat(parsed.mission3Reason),
              action: restoreCompat(parsed.mission3Action),
            },
          ],
          cheatKeys: {
            charmLine:
              restoreCompat(parsed.charmLine) || compat.cheatKeys?.charmLine || "",
            reconcileSignal:
              restoreCompat(parsed.reconcileSignal) ||
              compat.cheatKeys?.reconcileSignal ||
              "",
          },
        };

        const estimatedCostUsd = Number(compatCostUsd.toFixed(6));
        const estimatedCostKrw = usdToKrw(estimatedCostUsd);

        (baseReport as SajuReport & { aiUsage?: Record<string, unknown> }).aiUsage =
          {
            provider,
            model: modelName,
            menu: input.menu,
            promptTokens: callRes.usage.promptTokens,
            outputTokens: callRes.usage.outputTokens,
            thinkingTokens: callRes.usage.thinkingTokens,
            cachedTokens: callRes.usage.cachedTokens,
            totalTokens: callRes.usage.totalTokens,
            estimatedCostUsd,
            estimatedCostKrw,
            attempts: compatAttempts,
            loggedAt: new Date().toISOString(),
          };

        scheduleAiUsageLog({
          operation,
          provider,
          model: modelName,
          menu: input.menu,
          orderCode,
          userName: input.name,
          attempt: compatAttempts,
          status: "success",
          ...callRes.usage,
          estimatedCostUsd: callRes.costUsd,
          latencyMs: callRes.latencyMs,
        });

        console.info(
          `[Analyze Compat Usage] op=${operation} provider=${provider} model=${modelName} attempts=${compatAttempts} in=${callRes.usage.promptTokens} out=${callRes.usage.outputTokens} cost=$${estimatedCostUsd} (₩${estimatedCostKrw})`
        );

        return {
          report: baseReport,
          enhanced: true,
          provider,
          model: modelName,
          attempts: compatAttempts,
          estimatedCostKrw,
        };
      }
    }

    return {
      report: baseReport,
      enhanced: false,
      provider: "fallback",
      model: "manseryeok-compat-fallback",
      attempts: compatAttempts,
      estimatedCostKrw: usdToKrw(compatCostUsd),
    };
  }

  // 특화 유료 메뉴 6종(daeun·yeonun·taekil·exam·love·health) 전용 AI 정밀 해설 파이프라인:
  // 각 메뉴의 실제 화면 필드에 맞춰 전용 JSON 스키마로 고밀도 해설을 직접 주입한다.
  type SpecializedMenuSpec = {
    keys: string[];
    detailPrompt: string;
    systemNote: string;
    apply: (parsed: Record<string, string>, restore: (v?: string) => string) => void;
    minCombinedLen: number;
  };

  const buildSpecializedSpec = (): SpecializedMenuSpec | null => {
    const summaryHeader = `원국: ${detailedCalc.saju_summary.pillars} | 일간: ${detailedCalc.saju_summary.day_master}(${detailedCalc.strengthLabel}) | 물상: ${nature.stemObjectName}
오행(%): 목${detailedCalc.saju_summary.five_elements_ratio.wood} 화${detailedCalc.saju_summary.five_elements_ratio.fire} 토${detailedCalc.saju_summary.five_elements_ratio.earth} 금${detailedCalc.saju_summary.five_elements_ratio.metal} 수${detailedCalc.saju_summary.five_elements_ratio.water}
십성: ${detailedCalc.tenGodsSummary} | 용신: ${detailedCalc.yongsinSummary} | 2027세운: ${detailedCalc.seun2027Summary}`;

    if (input.menu === "daeun" && baseReport.daeunReport) {
      const decList = baseReport.daeunReport.decades
        .slice(0, 5)
        .map((d, i) => `대운${i + 1}: ${d.ageRange} ${d.ganZhi} (${d.elementKo}, 기본점수 ${d.score}점)`)
        .join(" / ");
      return {
        keys: [
          "oneLineFact", "headline",
          "d1Keyword", "d1Summary", "d2Keyword", "d2Summary",
          "d3Keyword", "d3Summary", "d4Keyword", "d4Summary",
          "d5Keyword", "d5Summary",
        ],
        detailPrompt: `${summaryHeader}\n실제 만세력 10년 대운 5구간: ${decList}\n황금기 후보: ${baseReport.daeunReport.goldenAge}\n각 10년 대운(d1~d5)의 실제 간지·오행·일지 합충을 근거로 서로 겹치지 않게 생생한 시기별 변화(직업·재물·인연·주의점)를 2~3문장씩 작성하고, d1Keyword~d5Keyword는 6~12자 핵심 키워드로 작성하라.`,
        systemNote: "인생 10년 대운 정밀 마스터로서 각 10년 구간의 문장이 절대 중복되지 않게 실제 대운 간지별로 깊이 있게 작성하라.",
        minCombinedLen: 180,
        apply: (p, restore) => {
          if (p.oneLineFact) baseReport.oneLineFact = restore(p.oneLineFact);
          if (p.headline && baseReport.daeunReport) baseReport.daeunReport.headline = restore(p.headline);
          baseReport.daeunReport?.decades.slice(0, 5).forEach((dec, i) => {
            const kw = p[`d${i + 1}Keyword`];
            const sm = p[`d${i + 1}Summary`];
            if (kw) dec.keyword = restore(kw);
            if (sm) dec.summary = restore(sm);
          });
        },
      };
    }

    if (input.menu === "yeonun" && baseReport.yeonunReport) {
      const yrList = baseReport.yeonunReport.years
        .map((y) => `${y.year}년 ${y.ganZhi} (${y.score}점, ${y.badge})`)
        .join(" / ");
      return {
        keys: [
          "oneLineFact", "headline",
          "y2026Badge", "y2026Summary",
          "y2027Badge", "y2027Summary",
          "y2028Badge", "y2028Summary",
        ],
        detailPrompt: `${summaryHeader}\n3개년 세운: ${yrList}\n2026 병오·2027 정미·2028 무신 각 해의 천간·지지가 원국과 일으키는 합·충·오행 변화를 근거로 3개년 각각 2~3문장의 구체적 커리어·재물·인간관계 전략을 작성하라.`,
        systemNote: "3개년 연운 정밀 마스터로서 해마다 완전히 다른 세운 흐름과 실행 전략을 작성하라.",
        minCombinedLen: 140,
        apply: (p, restore) => {
          if (p.oneLineFact) baseReport.oneLineFact = restore(p.oneLineFact);
          if (p.headline && baseReport.yeonunReport) baseReport.yeonunReport.headline = restore(p.headline);
          const keys: Array<[string, string]> = [
            ["y2026Badge", "y2026Summary"],
            ["y2027Badge", "y2027Summary"],
            ["y2028Badge", "y2028Summary"],
          ];
          baseReport.yeonunReport?.years.slice(0, 3).forEach((yr, i) => {
            const [bk, sk] = keys[i];
            if (p[bk]) yr.badge = restore(p[bk]);
            if (p[sk]) yr.summary = restore(p[sk]);
          });
        },
      };
    }

    if (input.menu === "taekil" && baseReport.taekilReport) {
      const dtList = baseReport.taekilReport.recommendedDates
        .slice(0, 3)
        .map((d, i) => `길일${i + 1}: ${d.dateLabel} ${d.ganZhi} (용도: ${d.purpose})`)
        .join(" / ");
      return {
        keys: [
          "oneLineFact", "headline", "avoidDatesNote",
          "date1Reason", "date2Reason", "date3Reason",
        ],
        detailPrompt: `${summaryHeader}\n선별된 만세력 길일 3선: ${dtList}\n각 길일(date1~3)의 실제 일진 간지가 내담자 일주와 어떻게 작용해 해당 용도(계약·만남·이사/정산)에 유리한지 구체적으로 풀이하고, avoidDatesNote에는 꼭 피해야 할 일진·시기를 명확히 적어라.`,
        systemNote: "택일 명리 전문가로서 3개 날짜 각각의 고유한 길일 이유와 활용 팁을 서로 다르게 작성하라.",
        minCombinedLen: 120,
        apply: (p, restore) => {
          if (p.oneLineFact) baseReport.oneLineFact = restore(p.oneLineFact);
          if (p.headline && baseReport.taekilReport) baseReport.taekilReport.headline = restore(p.headline);
          if (p.avoidDatesNote && baseReport.taekilReport) baseReport.taekilReport.avoidDatesNote = restore(p.avoidDatesNote);
          baseReport.taekilReport?.recommendedDates.slice(0, 3).forEach((dt, i) => {
            const r = p[`date${i + 1}Reason`];
            if (r) dt.reason = restore(r);
          });
        },
      };
    }

    if (input.menu === "exam" && baseReport.examReport) {
      return {
        keys: [
          "oneLineFact", "headline", "strengthStudyStyle",
          "bestExamMonths", "cautionTrap", "luckyStudySetup",
          "checklist1", "checklist2", "checklist3",
        ],
        detailPrompt: `${summaryHeader}\n합격 지수: ${baseReport.examReport.passScore}점 | 피크 월: ${baseReport.windfallTiming.bestMonth} | 주의 월: ${baseReport.criticalMistake2027.dangerMonth}\n내담자의 일간·십성(인성·식상·관성)·오행 편중을 바탕으로 맞춤 공부법(strengthStudyStyle), 시험/면접 최적 월 전략(bestExamMonths), 시험 당일 실수 함정(cautionTrap), 집중력 높이는 공부 환경(luckyStudySetup), D-7/D-1/당일 체크리스트 3개(checklist1~3)를 구체적으로 작성하라.`,
        systemNote: "합격·시험운 명리 전문가로서 합격 당락을 가르는 현실적이고 개인화된 학습·면접 전략을 작성하라.",
        minCombinedLen: 160,
        apply: (p, restore) => {
          if (p.oneLineFact) baseReport.oneLineFact = restore(p.oneLineFact);
          if (!baseReport.examReport) return;
          if (p.headline) baseReport.examReport.headline = restore(p.headline);
          if (p.strengthStudyStyle) baseReport.examReport.strengthStudyStyle = restore(p.strengthStudyStyle);
          if (p.bestExamMonths) baseReport.examReport.bestExamMonths = restore(p.bestExamMonths);
          if (p.cautionTrap) baseReport.examReport.cautionTrap = restore(p.cautionTrap);
          if (p.luckyStudySetup) baseReport.examReport.luckyStudySetup = restore(p.luckyStudySetup);
          const checks = [p.checklist1, p.checklist2, p.checklist3].filter(Boolean).map((c) => restore(c));
          if (checks.length === 3) baseReport.examReport.dDayChecklist = checks;
        },
      };
    }

    if (input.menu === "love" && baseReport.loveReport) {
      return {
        keys: [
          "oneLineFact", "patternTitle", "attractionTrigger",
          "goldenTiming", "lovePrescription",
        ],
        detailPrompt: `${summaryHeader}\n도화·인연 피크 참고: ${baseReport.windfallTiming.bestMonth}\n내담자의 일주·십성(관성/재성·식상)·오행 균형을 바탕으로 연애 본성 타이틀(patternTitle), 무장해제되는 끌림 포인트(attractionTrigger), 2027년 도화·인연 골든타임(goldenTiming — 완결된 문장으로 작성), 반복되는 연애 실수를 끊는 현실 처방(lovePrescription)을 깊이 있게 작성하라.`,
        systemNote: "연애·도화살 명리 전문가로서 뻔한 덕담 없이 내담자 일주 특유의 연애 심리와 실전 행동을 콕 집어 작성하라.",
        minCombinedLen: 140,
        apply: (p, restore) => {
          if (p.oneLineFact) baseReport.oneLineFact = restore(p.oneLineFact);
          if (!baseReport.loveReport) return;
          if (p.patternTitle) baseReport.loveReport.patternTitle = restore(p.patternTitle);
          if (p.attractionTrigger) baseReport.loveReport.attractionTrigger = restore(p.attractionTrigger);
          if (p.goldenTiming) baseReport.loveReport.goldenTiming = restore(p.goldenTiming);
          if (p.lovePrescription) baseReport.loveReport.lovePrescription = restore(p.lovePrescription);
        },
      };
    }

    if (input.menu === "health") {
      return {
        keys: [
          "oneLineFact", "burnoutPattern", "cautionSeason2027", "dailyPrescription",
        ],
        detailPrompt: `${summaryHeader}\n취약 경향 참고: ${baseReport.healthReport.vulnerableOrgans} | 주의 시기: ${baseReport.criticalMistake2027.dangerMonth}\n오행 과다·결핍 기반 일상 컨디션·멘탈 번아웃 신호(burnoutPattern), 2027년 컨디션 저하 주의 시기(cautionSeason2027), 수면·휴식·식습관·운동 중심 일상 회복 루틴(dailyPrescription)을 작성하라. 특정 질병 진단이나 의학적 치료·약물 처방은 절대 금지한다.`,
        systemNote: "오행 체질·일상 웰니스 관점으로만 작성하며 의학적 진단·처방 표현을 절대 사용하지 마라.",
        minCombinedLen: 120,
        apply: (p, restore) => {
          if (p.oneLineFact) baseReport.oneLineFact = restore(p.oneLineFact);
          if (p.burnoutPattern) baseReport.healthReport.burnoutPattern = restore(p.burnoutPattern);
          if (p.cautionSeason2027) baseReport.healthReport.cautionSeason2027 = restore(p.cautionSeason2027);
          if (p.dailyPrescription) baseReport.healthReport.dailyPrescription = restore(p.dailyPrescription);
        },
      };
    }

    return null;
  };

  const specializedSpec = buildSpecializedSpec();
  if (specializedSpec) {
    const specSchema = {
      type: "OBJECT",
      required: specializedSpec.keys,
      properties: Object.fromEntries(
        specializedSpec.keys.map((k) => [k, { type: "STRING" }])
      ),
    };
    const specPrompt = sanitizeTextForOverseasAi(
      `달토사주(DaltoSaju) AI 명리학 마스터로서 ${baseReport.input.name}님(${input.gender === "male" ? "남" : "여"}) 전용 정밀 해설을 작성하라. oneLineFact는 공백 포함 22자 이내.\n${specializedSpec.detailPrompt}`
    );
    const deepseekSpecPrompt = sanitizeTextForOverseasAi(
      `달토사주(DaltoSaju) AI 명리학 마스터로서 ${AI_PSEUDONYM_LABEL}님(${input.gender === "male" ? "남" : "여"}) 전용 정밀 해설을 작성하라. (호칭은 '${AI_PSEUDONYM_LABEL}님' 사용, oneLineFact는 공백 포함 22자 이내)\n${specializedSpec.detailPrompt}`,
      { namesToMask: [baseReport.input.name], replaceNames: true }
    );
    const specSystem = `모든 답변은 반드시 자연스러운 순수 한국어로 작성하라. ${specializedSpec.systemNote} 불행을 단정하거나 공포를 조장하지 말라.`;
    const deepseekSpecSystem = `${specSystem}\n반드시 유효한 JSON 객체만 출력하라(마크다운 코드블록 금지). 필수 JSON 키: ${specializedSpec.keys.join(", ")} (모두 문자열).`;

    const specGeminiModels = getGeminiModelConfig();
    type SpecCandidate = { provider: "deepseek" | "gemini"; model: string };
    const specCandidatesRaw: SpecCandidate[] = [
      ...(geminiApiKey
        ? [
            { provider: "gemini" as const, model: specGeminiModels.standard },
            { provider: "gemini" as const, model: specGeminiModels.lite },
          ]
        : []),
      ...(deepseekApiKey
        ? [{ provider: "deepseek" as const, model: deepseekModel }]
        : []),
    ];
    const specSeen = new Set<string>();
    const specCandidates = specCandidatesRaw.filter((c) => {
      const k = `${c.provider}:${c.model}`;
      if (specSeen.has(k)) return false;
      specSeen.add(k);
      return true;
    });

    let specAttempts = 0;
    let specCostUsd = 0;
    let specPrimaryRetried = false;
    const specDeadline = Date.now() + (options?.totalBudgetMs ?? 55_000);

    for (let idx = 0; idx < specCandidates.length; idx++) {
      const { provider, model: modelName } = specCandidates[idx];
      const maxSubTries = idx === 0 && !specPrimaryRetried ? 2 : 1;
      let lastReason: string | null = null;

      for (let subTry = 0; subTry < maxSubTries; subTry++) {
        const remainingMs = specDeadline - Date.now();
        if (remainingMs < 4_000) break;
        if (subTry === 1) specPrimaryRetried = true;
        specAttempts += 1;

        const baseP: string =
          provider === "deepseek" ? deepseekSpecPrompt : specPrompt;
        const effectiveP: string =
          subTry === 1 && lastReason
            ? `${baseP}\n\n[이전 시도 오류 수정: ${lastReason}. 모든 필수 키를 자연스러운 한국어 JSON으로 충분히 채워 출력하라.]`
            : baseP;
        const temp = subTry === 1 ? 0.55 : 0.8;
        const perTimeout = Math.min(24_000, remainingMs);

        const callRes =
          provider === "deepseek"
            ? await callDeepSeekApi({
                apiKey: deepseekApiKey,
                model: modelName,
                systemInstruction: deepseekSpecSystem,
                userPrompt: effectiveP,
                temperature: temp,
                maxTokens: 4096,
                timeoutMs: perTimeout,
              })
            : await callGeminiApi({
                apiKey: geminiApiKey,
                model: modelName,
                systemInstruction: specSystem,
                userPrompt: effectiveP,
                temperature: temp,
                maxOutputTokens: 6144,
                responseSchema: specSchema,
                thinkingLevel: "LOW",
                timeoutMs: perTimeout,
              });

        specCostUsd += callRes.costUsd;

        if (!callRes.ok || !callRes.rawText) {
          scheduleAiUsageLog({
            operation,
            provider,
            model: modelName,
            menu: input.menu,
            orderCode,
            userName: input.name,
            attempt: specAttempts,
            status: "error",
            ...callRes.usage,
            estimatedCostUsd: callRes.costUsd,
            latencyMs: callRes.latencyMs,
            errorMessage: callRes.errorMessage || "Specialized call failed",
          });
          break;
        }

        const parsed = extractJsonObject<Record<string, string>>(callRes.rawText);
        const missingKey = !parsed
          ? "JSON 파싱 실패"
          : specializedSpec.keys.find((k) => !parsed[k]?.trim());
        const combinedText = parsed
          ? specializedSpec.keys.map((k) => parsed[k] || "").join(" ")
          : "";
        const valErr = missingKey
          ? `${missingKey} 누락`
          : combinedText.length < specializedSpec.minCombinedLen
          ? "응답 분량 부족"
          : hasForeignLeakage(combinedText)
          ? "외국어/한자 문장 누수 감지"
          : null;

        if (valErr || !parsed) {
          lastReason = valErr || "JSON 오류";
          scheduleAiUsageLog({
            operation,
            provider,
            model: modelName,
            menu: input.menu,
            orderCode,
            userName: input.name,
            attempt: specAttempts,
            status: "validation_failed",
            ...callRes.usage,
            estimatedCostUsd: callRes.costUsd,
            latencyMs: callRes.latencyMs,
            errorMessage: lastReason,
          });
          continue;
        }

        const restoreVal = (v?: string) =>
          (provider === "deepseek"
            ? restorePseudonymName(v, baseReport.input.name) ?? v ?? ""
            : v ?? ""
          ).trim();
        specializedSpec.apply(parsed, restoreVal);

        const estimatedCostUsd = Number(specCostUsd.toFixed(6));
        const estimatedCostKrw = usdToKrw(estimatedCostUsd);
        (baseReport as SajuReport & { aiUsage?: Record<string, unknown> }).aiUsage = {
          provider,
          model: modelName,
          menu: input.menu,
          promptTokens: callRes.usage.promptTokens,
          outputTokens: callRes.usage.outputTokens,
          thinkingTokens: callRes.usage.thinkingTokens,
          cachedTokens: callRes.usage.cachedTokens,
          totalTokens: callRes.usage.totalTokens,
          estimatedCostUsd,
          estimatedCostKrw,
          attempts: specAttempts,
          loggedAt: new Date().toISOString(),
        };

        scheduleAiUsageLog({
          operation,
          provider,
          model: modelName,
          menu: input.menu,
          orderCode,
          userName: input.name,
          attempt: specAttempts,
          status: "success",
          ...callRes.usage,
          estimatedCostUsd: callRes.costUsd,
          latencyMs: callRes.latencyMs,
        });

        console.info(
          `[Analyze Specialized Usage] op=${operation} menu=${input.menu} provider=${provider} model=${modelName} attempts=${specAttempts} in=${callRes.usage.promptTokens} out=${callRes.usage.outputTokens} cost=$${estimatedCostUsd} (₩${estimatedCostKrw})`
        );

        return {
          report: baseReport,
          enhanced: true,
          provider,
          model: modelName,
          attempts: specAttempts,
          estimatedCostKrw,
        };
      }
    }

    return {
      report: baseReport,
      enhanced: false,
      provider: "fallback",
      model: `manseryeok-${input.menu}-fallback`,
      attempts: specAttempts,
      estimatedCostKrw: usdToKrw(specCostUsd),
    };
  }

  const topMonths = [...baseReport.monthlyFlow]
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((m) => `${m.label}(${m.score}점)`)
    .join(", ");
  const lowMonths = [...baseReport.monthlyFlow]
    .sort((a, b) => a.score - b.score)
    .slice(0, 2)
    .map((m) => `${m.label}(${m.score}점)`)
    .join(", ");

  const basePrompt = sanitizeTextForOverseasAi(
    `달토사주(DaltoSaju) AI 명리학 마스터로서 뻔한 덕담 없이 원국·오행·십성·월별 점수 근거와 '${nature.stemObjectName}' 물상 비유를 녹여 밀도 높게 작성하라.
유저: ${baseReport.input.name}(${input.gender === "male" ? "남" : "여"}) | 출생지역: ${input.birthRegion || "서울"} | 테마: ${input.menu}, 포커스: ${input.worry}
물상: ${nature.stemObjectName}(${nature.balanceStory}) | 보완: ${nature.carryAdviceLong}
원국: ${detailedCalc.saju_summary.pillars} | 일간: ${detailedCalc.saju_summary.day_master}(${detailedCalc.strengthLabel})
오행(%): 목${detailedCalc.saju_summary.five_elements_ratio.wood} 화${detailedCalc.saju_summary.five_elements_ratio.fire} 토${detailedCalc.saju_summary.five_elements_ratio.earth} 금${detailedCalc.saju_summary.five_elements_ratio.metal} 수${detailedCalc.saju_summary.five_elements_ratio.water} (최강:${detailedCalc.saju_summary.dominant_element}, 결핍:${detailedCalc.saju_summary.missing_element})
십성: ${detailedCalc.tenGodsSummary}
용신·희신·기신: ${detailedCalc.yongsinSummary}
2027 세운: ${detailedCalc.seun2027Summary}
주의 달: ${baseReport.criticalMistake2027.dangerMonth}(최저: ${lowMonths}) | 횡재 달: ${baseReport.windfallTiming.bestMonth}(최고: ${topMonths})`
  );

  // 개인정보 국외 이전 최소화 (DeepSeek 비상 폴백 전용): 실명·출생지역·연락처 일체 제외, 사주 원국·오행만 가명 전송
  const deepseekBasePrompt = sanitizeTextForOverseasAi(
    `달토사주(DaltoSaju) AI 명리학 마스터로서 뻔한 덕담 없이 원국·오행·십성·월별 점수 근거와 '${nature.stemObjectName}' 물상 비유를 녹여 밀도 높게 작성하라. (호칭은 '${AI_PSEUDONYM_LABEL}님' 사용)
대상: ${AI_PSEUDONYM_LABEL}(${input.gender === "male" ? "남" : "여"}) | 테마: ${input.menu}, 포커스: ${input.worry}
물상: ${nature.stemObjectName}(${nature.balanceStory}) | 보완: ${nature.carryAdviceLong}
원국: ${detailedCalc.saju_summary.pillars} | 일간: ${detailedCalc.saju_summary.day_master}(${detailedCalc.strengthLabel})
오행(%): 목${detailedCalc.saju_summary.five_elements_ratio.wood} 화${detailedCalc.saju_summary.five_elements_ratio.fire} 토${detailedCalc.saju_summary.five_elements_ratio.earth} 금${detailedCalc.saju_summary.five_elements_ratio.metal} 수${detailedCalc.saju_summary.five_elements_ratio.water} (최강:${detailedCalc.saju_summary.dominant_element}, 결핍:${detailedCalc.saju_summary.missing_element})
십성: ${detailedCalc.tenGodsSummary}
용신·희신·기신: ${detailedCalc.yongsinSummary}
2027 세운: ${detailedCalc.seun2027Summary}
주의 달: ${baseReport.criticalMistake2027.dangerMonth}(최저: ${lowMonths}) | 횡재 달: ${baseReport.windfallTiming.bestMonth}(최고: ${topMonths})`,
    {
      namesToMask: [baseReport.input.name, input.partnerName],
      replaceNames: true,
    }
  );

  const geminiModels = getGeminiModelConfig();
  const isPremiumMenu = String(input.menu) !== "today";

  // 유료 리포트(990원 사주·프리미엄 등)는 gemini-helium(low) 주력 → gemini-3.5-flash-lite → DeepSeek 폴백,
  // 무료 오늘의 일진(today)은 gemini-3.5-flash-lite(LOW) 주력(원가 절감) → gemini-helium(low) → DeepSeek 폴백
  type ModelCandidate = { provider: "deepseek" | "gemini"; model: string };
  const rawCandidates: ModelCandidate[] = [
    ...(geminiApiKey
      ? isPremiumMenu
        ? [
            { provider: "gemini" as const, model: geminiModels.standard },
            { provider: "gemini" as const, model: geminiModels.lite },
          ]
        : [
            { provider: "gemini" as const, model: geminiModels.lite },
            { provider: "gemini" as const, model: geminiModels.standard },
          ]
      : []),
    ...(deepseekApiKey
      ? [{ provider: "deepseek" as const, model: deepseekModel }]
      : []),
  ];

  const seen = new Set<string>();
  const candidateModels = rawCandidates.filter((c) => {
    const key = `${c.provider}:${c.model}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const legalGuardrail =
    " [안전·법적 가드레일] 건강(healthDetail)은 일상 컨디션·휴식 관리 관점으로만 작성하며 특정 질병 진단·의학적 처방·치료 지시를 절대 금지한다. 재물(moneyDetail/moneyLeakDetail)은 소비·리스크 습관 조언으로만 작성하며 특정 주식·코인·금융상품 매수·투자 추천이나 법률 판정을 절대 금지한다. 불행을 단정하거나 공포를 조장하지 말라.";

  const baseSystemPrompt = isPremiumMenu
    ? `모든 답변은 반드시 한국어로, 사주 원국의 오행분포, 십성, 용신(희신·기신)을 근거로 작성하라. oneLineFact는 공백 포함 18자 이내로 간결하게 쓰고, 나머지 상세 필드(dangerDetail, dangerActionRule, moneyDetail, temperamentDetail, moneyLeakDetail, healthDetail, lovePrescription, todayHeadline)는 결제 즉시 제공되는 정밀사주·사주카드 구성에 걸맞게 각 필드를 매우 상세하고 깊이 있는 다문단으로 구체적인 월(Month)·오행·십성·용신 개운법·실전 행동 지침을 담아 정성껏 작성하라.${legalGuardrail}`
    : `모든 답변은 반드시 한국어로, 사주 원국의 오행분포, 십성, 용신(희신·기신)을 근거로 작성하라. oneLineFact는 공백 포함 18자 이내로 간결하게 쓰고, 나머지 상세 필드(dangerDetail, moneyDetail, temperamentDetail, moneyLeakDetail, healthDetail)는 각 2~4문장(160~280자)으로 구체적인 월(Month)·원국·실전 행동 지침을 담아 정성껏 작성하라.${legalGuardrail}`;

  const deepseekJsonInstruction = `${baseSystemPrompt}
반드시 유효한 JSON 객체만 출력하라(마크다운 코드블록 금지). 중국어·일본어·영어 문장을 절대 섞지 말고 자연스러운 한국어만 사용하라.
필수 JSON 키: oneLineFact, mistakeTitle, dangerDetail, dangerActionRule, moneyDetail, temperamentDetail, moneyLeakDetail, healthDetail, lovePrescription, todayHeadline (모두 문자열).`;

  const validateParsed = (parsed: AiReportFields | null): string | null => {
    if (!parsed) return "JSON 파싱 실패";
    const minLen = isPremiumMenu ? 50 : 20;
    const coreFields = [
      parsed.dangerDetail,
      parsed.moneyDetail,
      parsed.temperamentDetail,
    ];
    if (!parsed.oneLineFact?.trim()) return "oneLineFact 누락";
    if (coreFields.some((f) => !f || f.trim().length < minLen)) {
      return `핵심 필드 분량 부족 (최소 ${minLen}자)`;
    }
    const combined = [
      parsed.oneLineFact,
      ...coreFields,
      parsed.moneyLeakDetail,
      parsed.healthDetail,
    ]
      .filter(Boolean)
      .join(" ");
    if (hasForeignLeakage(combined)) {
      return "외국어/한자 문장 누수 감지";
    }
    return null;
  };

  let attempts = 0;
  let cumulativeCostUsd = 0;
  let primaryRetried = false;
  const totalBudgetMs =
    options?.totalBudgetMs ?? (isPremiumMenu ? 75_000 : 35_000);
  const deadlineAt = Date.now() + totalBudgetMs;
  const MIN_REMAINING_MS = 4_000;
  let budgetExhausted = false;

  for (let idx = 0; idx < candidateModels.length && !budgetExhausted; idx++) {
    const candidate = candidateModels[idx];
    const { provider, model: modelName } = candidate;

    // 1차 후보가 JSON/품질 검증 탈락 시, 오류 피드백을 주입해 temperature 0.58로 1회 재시도
    const maxSubTries = idx === 0 && !primaryRetried ? 2 : 1;
    let lastValidationReason: string | null = null;

    for (let subTry = 0; subTry < maxSubTries; subTry++) {
      const remainingMs = deadlineAt - Date.now();
      if (remainingMs < MIN_REMAINING_MS) {
        console.warn(
          `[Analyze Budget] Remaining budget (${remainingMs}ms) too low before ${provider}:${modelName}; returning manseryeok fallback`
        );
        budgetExhausted = true;
        break;
      }

      if (subTry === 1) primaryRetried = true;
      attempts += 1;

      const providerPromptBase =
        provider === "deepseek" ? deepseekBasePrompt : basePrompt;
      const effectivePrompt =
        subTry === 1 && lastValidationReason
          ? `${providerPromptBase}\n\n[이전 시도 오류 수정 요청: ${lastValidationReason}. 반드시 유효한 순수 한국어 JSON으로 모든 필수 필드를 충분히 채워 출력하라.]`
          : providerPromptBase;
      const effectiveTemp = subTry === 1 ? 0.58 : 0.85;
      const perCallTimeoutMs = Math.min(
        isPremiumMenu ? 25_000 : 18_000,
        remainingMs
      );

      const callRes =
        provider === "deepseek"
          ? await callDeepSeekApi({
              apiKey: deepseekApiKey,
              model: modelName,
              systemInstruction: deepseekJsonInstruction,
              userPrompt: effectivePrompt,
              temperature: effectiveTemp,
              maxTokens: isPremiumMenu ? 8192 : 1500,
              timeoutMs: perCallTimeoutMs,
            })
          : await callGeminiApi({
              apiKey: geminiApiKey,
              model: modelName,
              systemInstruction: baseSystemPrompt,
              userPrompt: effectivePrompt,
              temperature: effectiveTemp,
              maxOutputTokens: isPremiumMenu ? 16384 : 1500,
              responseSchema: REPORT_RESPONSE_SCHEMA,
              thinkingLevel: "LOW",
              timeoutMs: perCallTimeoutMs,
            });

      cumulativeCostUsd += callRes.costUsd;

      if (!callRes.ok || !callRes.rawText) {
        console.warn(
          `[Analyze] ${provider}:${modelName} failed (${callRes.errorMessage || "unknown"})`
        );
        scheduleAiUsageLog({
          operation,
          provider,
          model: modelName,
          menu: input.menu,
          orderCode,
          userName: input.name,
          attempt: attempts,
          status: "error",
          ...callRes.usage,
          estimatedCostUsd: callRes.costUsd,
          latencyMs: callRes.latencyMs,
          errorMessage: callRes.errorMessage || "Provider call failed",
        });
        break; // HTTP/타임아웃 오류는 즉시 다음 모델로 폴백
      }

      const parsed = extractJsonObject<AiReportFields>(callRes.rawText);
      const validationError = validateParsed(parsed);
      if (validationError || !parsed) {
        lastValidationReason = validationError || "JSON 구조 오류";
        console.warn(
          `[Analyze Quality] ${provider}:${modelName} rejected (try ${subTry + 1}): ${lastValidationReason}`
        );
        scheduleAiUsageLog({
          operation,
          provider,
          model: modelName,
          menu: input.menu,
          orderCode,
          userName: input.name,
          attempt: attempts,
          status: "validation_failed",
          ...callRes.usage,
          estimatedCostUsd: callRes.costUsd,
          latencyMs: callRes.latencyMs,
          errorMessage: lastValidationReason,
        });
        continue;
      }

      const restore = (val?: string) =>
        provider === "deepseek"
          ? restorePseudonymName(val, baseReport.input.name)
          : val;

      if (parsed.oneLineFact) baseReport.oneLineFact = restore(parsed.oneLineFact) || parsed.oneLineFact;
      if (parsed.mistakeTitle)
        baseReport.criticalMistake2027.title = restore(parsed.mistakeTitle) || parsed.mistakeTitle;
      if (parsed.dangerDetail)
        baseReport.criticalMistake2027.detail = restore(parsed.dangerDetail) || parsed.dangerDetail;
      if (parsed.dangerActionRule)
        baseReport.criticalMistake2027.actionRule =
          restore(parsed.dangerActionRule) || parsed.dangerActionRule;
      if (parsed.moneyDetail)
        baseReport.windfallTiming.detail = restore(parsed.moneyDetail) || parsed.moneyDetail;
      if (parsed.temperamentDetail)
        baseReport.coreFactReport.temperament =
          restore(parsed.temperamentDetail) || parsed.temperamentDetail;
      if (parsed.moneyLeakDetail)
        baseReport.coreFactReport.moneyLeakHabit =
          restore(parsed.moneyLeakDetail) || parsed.moneyLeakDetail;
      if (parsed.toxicRelationWarning)
        baseReport.coreFactReport.toxicRelationWarning =
          restore(parsed.toxicRelationWarning) || parsed.toxicRelationWarning;
      if (parsed.healthDetail)
        baseReport.healthReport.burnoutPattern =
          restore(parsed.healthDetail) || parsed.healthDetail;
      if (parsed.lovePrescription && baseReport.loveReport) {
        baseReport.loveReport.lovePrescription =
          restore(parsed.lovePrescription) || parsed.lovePrescription;
      }
      if (parsed.todayHeadline && baseReport.todayReport) {
        baseReport.todayReport.headline =
          restore(parsed.todayHeadline) || parsed.todayHeadline;
      }

      const estimatedCostUsd = Number(cumulativeCostUsd.toFixed(6));
      const estimatedCostKrw = usdToKrw(estimatedCostUsd);

      (baseReport as SajuReport & { aiUsage?: Record<string, unknown> }).aiUsage =
        {
          provider,
          model: modelName,
          menu: input.menu,
          promptTokens: callRes.usage.promptTokens,
          outputTokens: callRes.usage.outputTokens,
          thinkingTokens: callRes.usage.thinkingTokens,
          cachedTokens: callRes.usage.cachedTokens,
          totalTokens: callRes.usage.totalTokens,
          estimatedCostUsd,
          estimatedCostKrw,
          attempts,
          loggedAt: new Date().toISOString(),
        };

      scheduleAiUsageLog({
        operation,
        provider,
        model: modelName,
        menu: input.menu,
        orderCode,
        userName: input.name,
        attempt: attempts,
        status: "success",
        ...callRes.usage,
        estimatedCostUsd: callRes.costUsd,
        latencyMs: callRes.latencyMs,
      });

      console.info(
        `[Analyze Usage] op=${operation} menu=${input.menu} provider=${provider} model=${modelName} attempts=${attempts} in=${callRes.usage.promptTokens} out=${callRes.usage.outputTokens} cache=${callRes.usage.cachedTokens} think=${callRes.usage.thinkingTokens} cost=$${estimatedCostUsd} (₩${estimatedCostKrw})`
      );

      return {
        report: baseReport,
        enhanced: true,
        provider,
        model: modelName,
        attempts,
        estimatedCostKrw,
      };
    }
  }

  return {
    report: baseReport,
    enhanced: false,
    provider: "fallback",
    model: "manseryeok-fallback",
    attempts,
    estimatedCostKrw: usdToKrw(cumulativeCostUsd),
  };
}
