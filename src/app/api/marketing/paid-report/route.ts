import { NextRequest, NextResponse } from "next/server";
import { isAdAccountRequest } from "@/lib/ad-account";
import { getLuckyRankByScore } from "@/lib/luckyRanks";
import { buildNatureStory } from "@/lib/nature-story";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";
import { calculateDetailedSaju } from "@/lib/sajuCalculator";
import type { SajuInput, SajuReport } from "@/lib/saju-types";
import { POST as analyzePost } from "@/app/api/analyze/route";

export const maxDuration = 90;

/**
 * POST /api/marketing/paid-report
 * - 광고 무료계정(dalto_ad_session / sajufact_phone_session(isAdAccount) / X-Ad-Id+X-Ad-Password) 전용
 * - 실제 달토사주 유료 분석 파이프라인(/api/analyze)을 실행해 전체 유료 리포트 + 물상 스토리 + 행운등급 반환
 * - 매출 DB(saju_payments)에 기록하지 않아 실제 매출 통계 오염을 방지
 */
export async function POST(req: NextRequest) {
  const adAuth = isAdAccountRequest(req);
  const phoneSession = getPhoneSessionFromRequest(req);
  const isAuthorized = adAuth.valid || Boolean(phoneSession?.isAdAccount);

  if (!isAuthorized) {
    return NextResponse.json(
      { ok: false, error: "광고 무료계정 인증이 필요합니다." },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as Partial<SajuInput>;
    const input: SajuInput = {
      name: (body.name || "김서윤").slice(0, 20),
      gender: body.gender === "male" ? "male" : "female",
      birthDate: body.birthDate || "1996-05-14",
      calendarType: body.calendarType === "lunar" ? "lunar" : "solar",
      birthHour: body.birthHour || "10",
      birthRegion: body.birthRegion || "서울",
      worry: body.worry || "wealth",
      menu: body.menu || "newyear2027",
      partnerName: body.partnerName?.slice(0, 20),
      partnerBirthDate: body.partnerBirthDate,
      partnerBirthHour: body.partnerBirthHour || "unknown",
      partnerGender: body.partnerGender,
      partnerRelation: body.partnerRelation?.slice(0, 20),
    };

    const forwardedHeaders = new Headers({
      "Content-Type": "application/json",
    });
    const cookieHeader = req.headers.get("cookie");
    if (cookieHeader) forwardedHeaders.set("cookie", cookieHeader);
    const adIdHeader = req.headers.get("x-ad-id");
    if (adIdHeader) forwardedHeaders.set("x-ad-id", adIdHeader);
    const adPwHeader = req.headers.get("x-ad-password");
    if (adPwHeader) forwardedHeaders.set("x-ad-password", adPwHeader);

    const internalReq = new NextRequest(new URL("/api/analyze", req.url), {
      method: "POST",
      headers: forwardedHeaders,
      body: JSON.stringify(input),
    });

    const analyzeRes = await analyzePost(internalReq);
    if (!analyzeRes.ok) {
      const errData = (await analyzeRes.json().catch(() => ({}))) as { error?: string };
      return NextResponse.json(
        { ok: false, error: errData.error || "유료 사주 분석 생성 실패" },
        { status: analyzeRes.status }
      );
    }

    const { report } = (await analyzeRes.json()) as { report: SajuReport };
    const nature = buildNatureStory(report);
    const luckyRank = report.todayReport
      ? getLuckyRankByScore(report.todayReport.score)
      : null;
    const detailed = calculateDetailedSaju({
      name: input.name,
      gender: input.gender,
      birthDate: input.birthDate,
      calendarType: input.calendarType,
      birthTime: input.birthHour,
      birthRegion: input.birthRegion,
      partnerName: input.partnerName,
      partnerBirthDate: input.partnerBirthDate,
      partnerBirthTime: input.partnerBirthHour,
      partnerGender: input.partnerGender,
    });

    return NextResponse.json({
      ok: true,
      adAccount: adAuth.id || "ad_session",
      paidPlan: "allinone",
      paidAmountKrw: 0,
      report,
      nature: {
        stemObjectName: nature.stemObjectName,
        stemShortName: nature.stemShortName,
        balanceStory: nature.balanceStory,
        carryAdviceLong: nature.carryAdviceLong,
      },
      luckyRank: luckyRank
        ? {
            rank: luckyRank.rank,
            id: luckyRank.id,
            titleKo: luckyRank.titleKo,
            subtitleKo: luckyRank.subtitleKo,
            moodHeadline: luckyRank.moodHeadline,
            moodDesc: luckyRank.moodDesc,
            score: report.todayReport?.score ?? luckyRank.minScore,
          }
        : null,
      detailedSummary: {
        pillars: detailed.saju_summary.pillars,
        dayMaster: detailed.saju_summary.day_master,
        strengthLabel: detailed.strengthLabel,
        yongsinSummary: detailed.yongsinSummary,
        seun2027Summary: detailed.seun2027Summary,
        fiveElementsRatio: detailed.saju_summary.five_elements_ratio,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "광고계정 유료 리포트 생성 오류",
      },
      { status: 500 }
    );
  }
}
