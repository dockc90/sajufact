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

  // 전 메뉴(990원 사주·오늘의 일진·프리미엄 리포트 모두) gemini-4-hydrogen 주력,
  // 장애·지연 시 gemini-3.5-flash-lite → DeepSeek 순으로 자동 폴백
  type ModelCandidate = { provider: "deepseek" | "gemini"; model: string };
  const rawCandidates: ModelCandidate[] = [
    ...(geminiApiKey
      ? [
          { provider: "gemini" as const, model: geminiModels.standard },
          { provider: "gemini" as const, model: geminiModels.lite },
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
