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
  const isLowCostMenu =
    String(input.menu) === "today" || String(input.menu) === "lifetime";
  const isPremiumMenu = String(input.menu) !== "today";

  // Ultra 월 크레딧 우선 활용: Gemini 3-Tier(lite ↔ standard) 주력, DeepSeek은 장애 비상 폴백
  type ModelCandidate = { provider: "deepseek" | "gemini"; model: string };
  const rawCandidates: ModelCandidate[] = isLowCostMenu
    ? [
        ...(geminiApiKey
          ? [
              { provider: "gemini" as const, model: geminiModels.lite },
              { provider: "gemini" as const, model: geminiModels.standard },
            ]
          : []),
        ...(deepseekApiKey
          ? [{ provider: "deepseek" as const, model: deepseekModel }]
          : []),
      ]
    : [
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
    options?.totalBudgetMs ?? (isPremiumMenu ? 75_000 : 25_000);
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
        isPremiumMenu ? 25_000 : 10_000,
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
