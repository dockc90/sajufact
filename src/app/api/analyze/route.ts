import { after, NextRequest, NextResponse } from "next/server";
import { buildNatureStory } from "@/lib/nature-story";
import { generateSajuReport } from "@/lib/saju-engine";
import { calculateDetailedSaju } from "@/lib/sajuCalculator";
import type { SajuInput, SajuReport } from "@/lib/saju-types";

const REPORT_CACHE = new Map<string, SajuReport>();

async function saveReportToSupabase(
  report: ReturnType<typeof generateSajuReport>,
  input: SajuInput
): Promise<boolean> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) return false;

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/saju_reports`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "resolution=ignore-duplicates,return=minimal",
      },
      body: JSON.stringify({
        id: report.id,
        user_name: report.input.name,
        gender: input.gender,
        birth_date: input.birthDate,
        calendar_type: input.calendarType,
        birth_hour: input.birthHour,
        worry: input.worry,
        menu: input.menu,
        dominant_element: report.dominantElement,
        report_json: report,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<SajuInput>;

    const input: SajuInput = {
      name: (body.name || "익명").slice(0, 20),
      gender: body.gender === "male" ? "male" : "female",
      birthDate: body.birthDate || "1996-05-14",
      calendarType: body.calendarType === "lunar" ? "lunar" : "solar",
      birthHour: body.birthHour || "unknown",
      birthRegion: body.birthRegion || "서울",
      worry: body.worry || "wealth",
      menu: body.menu || "newyear2027",
      partnerName: body.partnerName?.slice(0, 20),
      partnerBirthDate: body.partnerBirthDate,
      partnerBirthHour: body.partnerBirthHour || "unknown",
      partnerGender: body.partnerGender,
      partnerRelation: body.partnerRelation?.slice(0, 20),
    };

    const supabaseConfigured = Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        (process.env.SUPABASE_SERVICE_ROLE_KEY ||
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    );

    // 1단계: 만세력 0원 계산 + 캐시 조회
    const baseReport = generateSajuReport(input);
    const cachedReport = REPORT_CACHE.get(baseReport.id);
    if (cachedReport) {
      return NextResponse.json({ report: cachedReport, savedToDb: supabaseConfigured });
    }

    // 무료 오늘 일진 및 정밀 궁합은 만세력 엔진 즉시 응답 (Gemini 네트워크 대기 제거)
    if (input.menu === "today" || input.menu === "compatibility") {
      if (REPORT_CACHE.size > 150) {
        const firstKey = REPORT_CACHE.keys().next().value;
        if (firstKey) REPORT_CACHE.delete(firstKey);
      }
      REPORT_CACHE.set(baseReport.id, baseReport);
      // 미결제 분석 결과는 DB에 저장하지 않고 클라이언트(localStorage)에만 보관합니다.
      return NextResponse.json({ report: baseReport, savedToDb: supabaseConfigured });
    }

    const detailedCalc = calculateDetailedSaju({
      name: input.name,
      gender: input.gender,
      birthDate: input.birthDate,
      calendarType: input.calendarType,
      birthTime: input.birthHour,
      partnerName: input.partnerName,
      partnerBirthDate: input.partnerBirthDate,
      partnerBirthTime: input.partnerBirthHour,
      partnerGender: input.partnerGender,
    });

    // 2단계: 상품별 모델 라우팅 (저비용: DeepSeek Flash 우선 / 프리미엄: Gemini 우선 + 타사 폴백)
    const geminiApiKey = process.env.GEMINI_API_KEY;
    const deepseekApiKey = process.env.DEEPSEEK_API_KEY;
    const deepseekModel = process.env.DEEPSEEK_MODEL || "deepseek-flash";

    if (geminiApiKey || deepseekApiKey) {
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

      const prompt = `달토사주(DaltoSaju) AI 명리학 마스터로서 뻔한 덕담 없이 원국·오행·십성·월별 점수 근거와 '${nature.stemObjectName}' 물상 비유를 녹여 밀도 높게 작성하라.
유저: ${baseReport.input.name}(${input.gender === "male" ? "남" : "여"}) | 테마: ${input.menu}, 포커스: ${input.worry}
물상: ${nature.stemObjectName}(${nature.balanceStory}) | 보완: ${nature.carryAdviceLong}
원국: ${detailedCalc.saju_summary.pillars} | 일간: ${detailedCalc.saju_summary.day_master}(${detailedCalc.strengthLabel})
오행(%): 목${detailedCalc.saju_summary.five_elements_ratio.wood} 화${detailedCalc.saju_summary.five_elements_ratio.fire} 토${detailedCalc.saju_summary.five_elements_ratio.earth} 금${detailedCalc.saju_summary.five_elements_ratio.metal} 수${detailedCalc.saju_summary.five_elements_ratio.water} (최강:${detailedCalc.saju_summary.dominant_element}, 결핍:${detailedCalc.saju_summary.missing_element})
십성: ${detailedCalc.tenGodsSummary}
용신·희신·기신: ${detailedCalc.yongsinSummary}
2027 세운: ${detailedCalc.seun2027Summary}
주의 달: ${baseReport.criticalMistake2027.dangerMonth}(최저: ${lowMonths}) | 횡재 달: ${baseReport.windfallTiming.bestMonth}(최고: ${topMonths})`;

      const schema = {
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

      const envModel = process.env.GEMINI_MODEL;
      const isLowCostMenu =
        String(input.menu) === "today" || String(input.menu) === "lifetime";
      const isPremiumMenu = String(input.menu) !== "today";

      type ModelCandidate = { provider: "deepseek" | "gemini"; model: string };
      const rawCandidates: ModelCandidate[] = isLowCostMenu
        ? [
            ...(deepseekApiKey ? [{ provider: "deepseek" as const, model: deepseekModel }] : []),
            ...(geminiApiKey
              ? [
                  { provider: "gemini" as const, model: "gemini-3.5-flash-lite" },
                  { provider: "gemini" as const, model: "gemini-3.8-flash" },
                  { provider: "gemini" as const, model: "gemini-4-hydrogen" },
                ]
              : []),
          ]
        : [
            ...(geminiApiKey
              ? [
                  ...(envModel ? [{ provider: "gemini" as const, model: envModel }] : []),
                  { provider: "gemini" as const, model: "gemini-4-hydrogen" },
                  { provider: "gemini" as const, model: "gemini-3.5-flash-lite" },
                  { provider: "gemini" as const, model: "gemini-3.8-flash" },
                ]
              : []),
            ...(deepseekApiKey ? [{ provider: "deepseek" as const, model: deepseekModel }] : []),
          ];

      const seen = new Set<string>();
      const candidateModels = rawCandidates.filter((c) => {
        const key = `${c.provider}:${c.model}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      const baseSystemPrompt = isPremiumMenu
        ? "모든 답변은 반드시 한국어로, 사주 원국의 오행분포, 십성, 용신(희신·기신)을 근거로 작성하라. oneLineFact는 공백 포함 18자 이내로 간결하게 쓰고, 나머지 상세 필드(dangerDetail, dangerActionRule, moneyDetail, temperamentDetail, moneyLeakDetail, healthDetail, lovePrescription, todayHeadline)는 결제 즉시 제공되는 정밀사주·사주카드 구성에 걸맞게 각 필드를 매우 상세하고 깊이 있는 다문단으로 구체적인 월(Month)·오행·십성·용신 개운법·실전 행동 지침을 담아 정성껏 작성하라."
        : "모든 답변은 반드시 한국어로, 사주 원국의 오행분포, 십성, 용신(희신·기신)을 근거로 작성하라. oneLineFact는 공백 포함 18자 이내로 간결하게 쓰고, 나머지 상세 필드(dangerDetail, moneyDetail, temperamentDetail, moneyLeakDetail, healthDetail)는 각 2~4문장(160~280자)으로 구체적인 월(Month)·원국·실전 행동 지침을 담아 정성껏 작성하라.";

      const deepseekJsonInstruction = `${baseSystemPrompt}
반드시 유효한 JSON 객체만 출력하라(마크다운 코드블록 금지). 중국어·일본어 문장을 절대 섞지 말고 자연스러운 한국어만 사용하라.
필수 JSON 키: oneLineFact, mistakeTitle, dangerDetail, dangerActionRule, moneyDetail, temperamentDetail, moneyLeakDetail, healthDetail, lovePrescription, todayHeadline (모두 문자열).`;

      const calcDeepSeekCostUsd = (
        model: string,
        cacheHit: number,
        cacheMiss: number,
        output: number
      ): number => {
        const nowUtc = new Date();
        const dayUtc = nowUtc.getUTCDay(); // 1..5 Mon-Fri
        const hourUtc = nowUtc.getUTCHours();
        const isPeak =
          dayUtc >= 1 &&
          dayUtc <= 5 &&
          ((hourUtc >= 1 && hourUtc < 4) || (hourUtc >= 6 && hourUtc < 10));
        const isPro = model.includes("pro");
        const hitRate = isPro ? (isPeak ? 0.044 : 0.022) : isPeak ? 0.006 : 0.003;
        const missRate = isPro ? (isPeak ? 1.32 : 0.66) : isPeak ? 0.3 : 0.15;
        const outRate = isPro ? (isPeak ? 3.96 : 1.98) : isPeak ? 1.2 : 0.6;
        return (
          (cacheHit / 1_000_000) * hitRate +
          (cacheMiss / 1_000_000) * missRate +
          (output / 1_000_000) * outRate
        );
      };

      const calcGeminiCostUsd = (
        model: string,
        promptTok: number,
        outTok: number,
        thinkTok: number
      ): number => {
        const isLite = model.includes("lite");
        const isHydrogen = model.includes("hydrogen");
        const inputRatePerM = isLite ? 0.075 : isHydrogen ? 0.5 : 0.15;
        const outputRatePerM = isLite ? 0.3 : isHydrogen ? 2.0 : 0.6;
        return (
          (promptTok / 1_000_000) * inputRatePerM +
          ((outTok + thinkTok) / 1_000_000) * outputRatePerM
        );
      };

      let attempts = 0;
      let cumulativeCostUsd = 0;

      for (const candidate of candidateModels) {
        const { provider, model: modelName } = candidate;
        attempts += 1;
        let succeeded = false;
        try {
          const controller = new AbortController();
          const tid = setTimeout(
            () => controller.abort(),
            isPremiumMenu ? 25000 : 10000
          );

          let rawText: string | undefined;
          let promptTokens = 0;
          let outputTokens = 0;
          let thinkingTokens = 0;
          let cachedTokens = 0;
          let totalTokens = 0;
          let attemptCostUsd = 0;

          if (provider === "deepseek" && deepseekApiKey) {
            const dsRes = await fetch("https://api.deepseek.com/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${deepseekApiKey}`,
              },
              signal: controller.signal,
              body: JSON.stringify({
                model: modelName,
                messages: [
                  { role: "system", content: deepseekJsonInstruction },
                  { role: "user", content: prompt },
                ],
                temperature: 0.85,
                max_tokens: isPremiumMenu ? 8192 : 1500,
                response_format: { type: "json_object" },
                thinking: { type: "disabled" },
              }),
            });
            clearTimeout(tid);

            if (dsRes.ok) {
              const data = await dsRes.json();
              rawText = data?.choices?.[0]?.message?.content;
              const usage = (data?.usage ?? {}) as {
                prompt_tokens?: number;
                completion_tokens?: number;
                total_tokens?: number;
                prompt_cache_hit_tokens?: number;
                prompt_cache_miss_tokens?: number;
                prompt_tokens_details?: { cached_tokens?: number };
              };
              promptTokens = usage.prompt_tokens ?? 0;
              outputTokens = usage.completion_tokens ?? 0;
              cachedTokens =
                usage.prompt_cache_hit_tokens ??
                usage.prompt_tokens_details?.cached_tokens ??
                0;
              const cacheMissTokens =
                usage.prompt_cache_miss_tokens ?? Math.max(0, promptTokens - cachedTokens);
              totalTokens = usage.total_tokens ?? promptTokens + outputTokens;
              attemptCostUsd = calcDeepSeekCostUsd(
                modelName,
                cachedTokens,
                cacheMissTokens,
                outputTokens
              );
              cumulativeCostUsd += attemptCostUsd;
            } else {
              const errBody = await dsRes.text().catch(() => "");
              console.warn(
                `[Analyze] deepseek:${modelName} HTTP ${dsRes.status}: ${errBody.slice(0, 200)}`
              );
            }
          } else if (provider === "gemini" && geminiApiKey) {
            const geminiRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${geminiApiKey}`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: controller.signal,
                body: JSON.stringify({
                  systemInstruction: {
                    parts: [{ text: baseSystemPrompt }],
                  },
                  contents: [{ parts: [{ text: prompt }] }],
                  generationConfig: {
                    temperature: 0.85,
                    maxOutputTokens: isPremiumMenu ? 16384 : 1500,
                    responseMimeType: "application/json",
                    responseSchema: schema,
                    ...(modelName.includes("hydrogen")
                      ? { thinkingConfig: { thinkingLevel: "low" } }
                      : {}),
                  },
                }),
              }
            );
            clearTimeout(tid);

            if (geminiRes.ok) {
              const data = await geminiRes.json();
              const parts = (data?.candidates?.[0]?.content?.parts ?? []) as Array<{
                text?: string;
                thought?: boolean;
              }>;
              rawText =
                parts.find((p) => !p.thought && typeof p.text === "string")?.text ??
                parts[parts.length - 1]?.text;
              const usage = (data?.usageMetadata ?? {}) as {
                promptTokenCount?: number;
                candidatesTokenCount?: number;
                thoughtsTokenCount?: number;
                cachedContentTokenCount?: number;
                totalTokenCount?: number;
              };
              promptTokens = usage.promptTokenCount ?? 0;
              outputTokens = usage.candidatesTokenCount ?? 0;
              thinkingTokens = usage.thoughtsTokenCount ?? 0;
              cachedTokens = usage.cachedContentTokenCount ?? 0;
              totalTokens =
                usage.totalTokenCount ?? promptTokens + outputTokens + thinkingTokens;
              attemptCostUsd = calcGeminiCostUsd(
                modelName,
                promptTokens,
                outputTokens,
                thinkingTokens
              );
              cumulativeCostUsd += attemptCostUsd;
            } else {
              const errBody = await geminiRes.text().catch(() => "");
              console.warn(
                `[Analyze] gemini:${modelName} HTTP ${geminiRes.status}: ${errBody.slice(0, 200)}`
              );
            }
          } else {
            clearTimeout(tid);
          }

          if (rawText) {
            const parsed = JSON.parse(rawText) as {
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
            };

            const minLen = isPremiumMenu ? 50 : 20;
            const coreFields = [
              parsed.dangerDetail,
              parsed.moneyDetail,
              parsed.temperamentDetail,
            ];
            const hasMissingOrTooShort =
              !parsed.oneLineFact?.trim() ||
              coreFields.some((f) => !f || f.trim().length < minLen);
            const combinedText = coreFields.filter(Boolean).join(" ");
            const hasForeignScript =
              /[\u3040-\u30ff]/.test(combinedText) ||
              /[\u4e00-\u9fff]{6,}/.test(combinedText);

            if (hasMissingOrTooShort || hasForeignScript) {
              console.warn(
                `[Analyze Quality] ${provider}:${modelName} rejected: missingOrShort=${hasMissingOrTooShort}, foreignScript=${hasForeignScript}`
              );
              continue;
            }

            if (parsed.oneLineFact) baseReport.oneLineFact = parsed.oneLineFact;
            if (parsed.mistakeTitle) baseReport.criticalMistake2027.title = parsed.mistakeTitle;
            if (parsed.dangerDetail) baseReport.criticalMistake2027.detail = parsed.dangerDetail;
            if (parsed.dangerActionRule) baseReport.criticalMistake2027.actionRule = parsed.dangerActionRule;
            if (parsed.moneyDetail) baseReport.windfallTiming.detail = parsed.moneyDetail;
            if (parsed.temperamentDetail) baseReport.coreFactReport.temperament = parsed.temperamentDetail;
            if (parsed.moneyLeakDetail) baseReport.coreFactReport.moneyLeakHabit = parsed.moneyLeakDetail;
            if (parsed.healthDetail) baseReport.healthReport.burnoutPattern = parsed.healthDetail;
            if (parsed.lovePrescription && baseReport.loveReport) {
              baseReport.loveReport.lovePrescription = parsed.lovePrescription;
            }
            if (parsed.todayHeadline && baseReport.todayReport) {
              baseReport.todayReport.headline = parsed.todayHeadline;
            }

            const estimatedCostUsd = Number(cumulativeCostUsd.toFixed(6));
            const estimatedCostKrw = Math.round(estimatedCostUsd * 1400 * 100) / 100;

            (baseReport as SajuReport & { aiUsage?: Record<string, unknown> }).aiUsage = {
              provider,
              model: modelName,
              menu: input.menu,
              promptTokens,
              outputTokens,
              thinkingTokens,
              cachedTokens,
              totalTokens,
              estimatedCostUsd,
              estimatedCostKrw,
              attempts,
              loggedAt: new Date().toISOString(),
            };

            console.info(
              `[Analyze Usage] menu=${input.menu} provider=${provider} model=${modelName} attempts=${attempts} in=${promptTokens} out=${outputTokens} cache=${cachedTokens} think=${thinkingTokens} cost=$${estimatedCostUsd} (₩${estimatedCostKrw})`
            );

            succeeded = true;
          }
        } catch (err) {
          console.warn(`[Analyze] ${provider}:${modelName} failed:`, err);
        }
        if (succeeded) break;
      }
    }

    if (REPORT_CACHE.size > 150) {
      const firstKey = REPORT_CACHE.keys().next().value;
      if (firstKey) REPORT_CACHE.delete(firstKey);
    }
    REPORT_CACHE.set(baseReport.id, baseReport);

    // 3단계: Supabase DB 비동기 백그라운드 저장 (응답 지연 방지)
    // 미결제 분석 결과는 DB에 저장하지 않고 클라이언트(localStorage)에만 보관합니다.

    return NextResponse.json({ report: baseReport, savedToDb: supabaseConfigured });
  } catch {
    return NextResponse.json(
      { error: "사주 분석 중 오류가 발생했습니다. 입력값을 확인해 주세요." },
      { status: 400 }
    );
  }
}
