import { NextRequest, NextResponse } from "next/server";
import { isAdAccountRequest } from "@/lib/ad-account";
import { refreshReportDaily } from "@/lib/order-db";
import { isAdminSession } from "@/lib/order-security";
import { getTodayKstInfo } from "@/lib/saju-constants";
import {
  getCanonicalReportUnlockKey,
  isPaidMenuCategory,
  redactReportForPreview,
} from "@/lib/paywall-policy";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/rate-limit";
import { enhanceSajuReportWithAi } from "@/lib/saju-ai-report";
import { generateSajuReport } from "@/lib/saju-engine";
import type { SajuInput, SajuReport } from "@/lib/saju-types";
import { findWalletById, findWalletByPhoneDigits } from "@/lib/wallet-db";
import {
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

export const maxDuration = 90;

const REPORT_CACHE = new Map<string, SajuReport>();

async function isAuthorizedForPaidReport(
  req: NextRequest,
  input: SajuInput,
  canonicalReportId: string
): Promise<boolean> {
  if (!isPaidMenuCategory(input.menu)) return true;
  if (isAdminSession(req)) return true;
  if (isAdAccountRequest(req).valid) return true;

  const phoneSession = getPhoneSessionFromRequest(req);
  if (phoneSession?.isAdAccount) return true;

  const expectedUnlockKey = getCanonicalReportUnlockKey(
    input,
    canonicalReportId
  );

  if (phoneSession) {
    const wallet = await findWalletByPhoneDigits(phoneSession.phoneDigits).catch(
      () => null
    );
    const unlocked = Array.isArray(wallet?.unlocked_themes)
      ? wallet.unlocked_themes
      : [];
    if (
      unlocked.includes(canonicalReportId) ||
      unlocked.includes(expectedUnlockKey)
    ) {
      return true;
    }
  }

  const walletToken = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
  if (walletToken) {
    const walletId = parseWalletTokenSubject(walletToken);
    if (walletId) {
      const candidate = await findWalletById(walletId).catch(() => null);
      if (
        candidate &&
        verifyWalletAccessToken(
          walletToken,
          candidate.wallet_id,
          candidate.pin_hash
        )
      ) {
        const unlocked = Array.isArray(candidate.unlocked_themes)
          ? candidate.unlocked_themes
          : [];
        if (
          unlocked.includes(canonicalReportId) ||
          unlocked.includes(expectedUnlockKey)
        ) {
          return true;
        }
      }
    }
  }

  return false;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIpFromRequest(req);
    const rateCheck = checkRateLimit(`analyze:${ip}`, {
      max: 40,
      windowMs: 10 * 60 * 1000,
    });
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
        }
      );
    }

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

    // 1단계: 만세력 0원 기본 계산
    const baseReport = generateSajuReport(input);

    // 무료 오늘 일진은 만세력 엔진 즉시 응답 (LLM 네트워크 대기 없음)
    if (input.menu === "today") {
      return NextResponse.json({
        report: baseReport,
        locked: false,
        aiEnhanced: false,
        savedToDb: supabaseConfigured,
      });
    }

    // 2단계: 유료 메뉴 해금/권한 검증
    // 미해제 미리보기 요청은 AI를 호출하지 않고 유료 본문을 마스킹해 반환 (AI 비용 폭탄 및 페이월 우회 차단)
    const authorized = await isAuthorizedForPaidReport(
      req,
      input,
      baseReport.id
    );
    if (!authorized) {
      return NextResponse.json({
        report: redactReportForPreview(baseReport),
        locked: true,
        aiEnhanced: false,
        savedToDb: supabaseConfigured,
      });
    }

    // 3단계: 해금된 유료 리포트(정밀 궁합 포함) LRU 캐시 조회 (성별·지역·상대성별·KST 날짜 포함 키)
    const cacheKey = `${baseReport.id}|${input.gender}|${input.birthRegion || "서울"}|${input.partnerGender || ""}|${getTodayKstInfo().dateKey}`;
    const cachedReport = REPORT_CACHE.get(cacheKey);
    if (cachedReport) {
      REPORT_CACHE.delete(cacheKey);
      REPORT_CACHE.set(cacheKey, cachedReport);
      return NextResponse.json({
        report: refreshReportDaily(cachedReport),
        locked: false,
        aiEnhanced: true,
        savedToDb: supabaseConfigured,
      });
    }

    // 4단계: 해금 검증 완료된 유료 리포트만 AI 정밀 해설 생성
    const { report, enhanced } = await enhanceSajuReportWithAi(
      input,
      baseReport,
      { operation: "analyze" }
    );

    // AI 해설 생성에 성공한 경우에만 LRU 캐시에 저장 (비AI 폴백 캐싱 오염 방지)
    if (enhanced) {
      if (REPORT_CACHE.size > 150) {
        const firstKey = REPORT_CACHE.keys().next().value;
        if (firstKey) REPORT_CACHE.delete(firstKey);
      }
      REPORT_CACHE.set(cacheKey, report);
    }

    return NextResponse.json({
      report,
      locked: false,
      aiEnhanced: enhanced,
      savedToDb: supabaseConfigured,
    });
  } catch {
    return NextResponse.json(
      { error: "사주 분석 중 오류가 발생했습니다. 입력값을 확인해 주세요." },
      { status: 400 }
    );
  }
}
