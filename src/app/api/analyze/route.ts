import { NextRequest, NextResponse } from "next/server";
import { generateSajuReport } from "@/lib/saju-engine";
import { enhanceSajuReportWithAi } from "@/lib/saju-ai-report";
import type { SajuInput, SajuReport } from "@/lib/saju-types";

export const maxDuration = 90;

const REPORT_CACHE = new Map<string, SajuReport>();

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

    // 1단계: 만세력 0원 계산 + LRU 캐시 조회
    const baseReport = generateSajuReport(input);
    const cachedReport = REPORT_CACHE.get(baseReport.id);
    if (cachedReport) {
      REPORT_CACHE.delete(baseReport.id);
      REPORT_CACHE.set(baseReport.id, cachedReport);
      return NextResponse.json({
        report: cachedReport,
        savedToDb: supabaseConfigured,
      });
    }

    // 무료 오늘 일진 및 정밀 궁합은 만세력 엔진 즉시 응답 (LLM 네트워크 대기 제거)
    if (input.menu === "today" || input.menu === "compatibility") {
      if (REPORT_CACHE.size > 150) {
        const firstKey = REPORT_CACHE.keys().next().value;
        if (firstKey) REPORT_CACHE.delete(firstKey);
      }
      REPORT_CACHE.set(baseReport.id, baseReport);
      return NextResponse.json({
        report: baseReport,
        savedToDb: supabaseConfigured,
      });
    }

    // 2단계: AI 정밀 해설 생성 (헤더 인증 · Vertex Express 지원 · 오류 피드백 재시도 · 전용 원가 로깅)
    const { report } = await enhanceSajuReportWithAi(input, baseReport, {
      operation: "analyze",
    });

    if (REPORT_CACHE.size > 150) {
      const firstKey = REPORT_CACHE.keys().next().value;
      if (firstKey) REPORT_CACHE.delete(firstKey);
    }
    REPORT_CACHE.set(report.id, report);

    return NextResponse.json({ report, savedToDb: supabaseConfigured });
  } catch {
    return NextResponse.json(
      { error: "사주 분석 중 오류가 발생했습니다. 입력값을 확인해 주세요." },
      { status: 400 }
    );
  }
}
