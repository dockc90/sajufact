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

    // 2단계: 고속 Flash 모델 + 5초 타임아웃으로 문구 고도화
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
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

      const prompt = `당신은 '달토사주(DaltoSaju)'의 예리하고 성심성의껏 깊이 상담하는 AI 명리학 마스터입니다.
"노력하면 잘 될 것이다", "건강 조심하라" 같은 뻔하고 추상적인 덕담은 100% 금지하며, 계산된 원국·오행·십성·월별 점수 근거와 자연 물상(예: '${nature.stemObjectName}') 스토리텔링을 자연스럽게 녹여 사용자가 '돈이 전혀 아깝지 않다'고 느낄 만큼 밀도 높게 작성하세요.
유저: ${baseReport.input.name} (${input.gender === "male" ? "남성" : "여성"})
자연 물상 비유: ${nature.stemObjectName} (${nature.balanceStory})
부족 기운 보완 처방: ${nature.carryAdviceLong}
원국: ${detailedCalc.saju_summary.pillars}
일간: ${detailedCalc.saju_summary.day_master} (${detailedCalc.strengthLabel})
오행 비율: 목 ${detailedCalc.saju_summary.five_elements_ratio.wood}%, 화 ${detailedCalc.saju_summary.five_elements_ratio.fire}%, 토 ${detailedCalc.saju_summary.five_elements_ratio.earth}%, 금 ${detailedCalc.saju_summary.five_elements_ratio.metal}%, 수 ${detailedCalc.saju_summary.five_elements_ratio.water}%
최강/결핍 오행: ${detailedCalc.saju_summary.dominant_element} 최강 / ${detailedCalc.saju_summary.missing_element} 결핍
십성 요약: ${detailedCalc.tenGodsSummary}
용신·희신·기신: ${detailedCalc.yongsinSummary}
2027 정미년 세운: ${detailedCalc.seun2027Summary}
주의 달: ${baseReport.criticalMistake2027.dangerMonth} (최저 점수 월: ${lowMonths})
횡재수 달: ${baseReport.windfallTiming.bestMonth} (최고 점수 월: ${topMonths})
선택 테마: ${input.menu}, 세부 포커스: ${input.worry}`;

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
      const candidateModels = Array.from(
        new Set([
          ...(envModel ? [envModel] : []),
          "gemini-4-hydrogen",
          "gemini-3.5-flash-lite",
          "gemini-3.8-flash",
        ])
      );

      const isPremiumMenu = String(input.menu) !== "today";

      for (const modelName of candidateModels) {
        let succeeded = false;
        try {
          const controller = new AbortController();
          const tid = setTimeout(() => controller.abort(), isPremiumMenu ? 22000 : 8000);
          const geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                systemInstruction: {
                  parts: [
                    {
                      text: isPremiumMenu
                        ? "모든 답변은 반드시 사주 원국의 오행분포, 십성, 용신(희신·기신)을 근거로 작성하라. oneLineFact는 공백 포함 18자 이내로 간결하게 쓰고, 나머지 상세 필드(dangerDetail, dangerActionRule, moneyDetail, temperamentDetail, moneyLeakDetail, healthDetail, lovePrescription, todayHeadline)는 결제 즉시 제공되는 2만자 분량의 프리미엄 정밀사주·사주카드 구성에 걸맞게 각 필드를 매우 상세하고 깊이 있는 다문단(총합 최대 2만자 분량)으로 구체적인 월(Month)·오행·십성·용신 개운법·실전 행동 지침을 담아 정성껏 작성하라."
                        : "모든 답변은 반드시 사주 원국의 오행분포, 십성, 용신(희신·기신)을 근거로 작성하라. oneLineFact는 공백 포함 18자 이내로 간결하게 쓰고, 나머지 상세 필드(dangerDetail, moneyDetail, temperamentDetail, moneyLeakDetail, healthDetail)는 각 2~4문장(160~280자)으로 구체적인 월(Month)·원국·실전 행동 지침을 담아 정성껏 작성하라.",
                    },
                  ],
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
            const text =
              parts.find((p) => !p.thought && typeof p.text === "string")?.text ??
              parts[parts.length - 1]?.text;
            if (text) {
              const parsed = JSON.parse(text) as {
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
              succeeded = true;
            }
          } else {
            const errBody = await geminiRes.text().catch(() => "");
            console.warn(`[Analyze] ${modelName} HTTP ${geminiRes.status}: ${errBody.slice(0, 200)}`);
          }
        } catch (err) {
          console.warn(`[Analyze] ${modelName} failed:`, err);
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
