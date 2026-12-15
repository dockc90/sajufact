import { MENU_ITEMS } from "@/lib/saju-constants";
import { stripRefundStepLabels } from "@/lib/refund-steps";
import { stripSnsControlLabels } from "@/lib/sns-event";
import type { MenuCategory, SajuInput, SajuReport } from "@/lib/saju-types";

export const LOCKED_PREVIEW_NOTICE =
  "잠금 해제 후 내 사주 원국·오행 기준 AI 정밀 해설 전문을 확인하실 수 있어요.";

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_HTTPS_URL_RE = /^https:\/\/[^\s<>"]+$/i;
const MAX_IMAGE_DATA_LENGTH = 2_000_000; // ~1.5MB base64

export function isPaidMenuCategory(menu?: string | null): boolean {
  return Boolean(menu && menu !== "today");
}

/**
 * 서버 단일 진실 원천(SSOT): 메뉴별 정밀 사주 당근 비용
 * - daeun(인생 10년 대운): 2당근
 * - today(오늘의 일진): 0당근(무료)
 * - 그 외 유료 정밀 메뉴: 1당근
 */
export function getMenuCarrotCost(menu?: MenuCategory | string | null): number {
  if (menu === "today") return 0;
  const found = MENU_ITEMS.find((item) => item.id === menu);
  if (found) {
    return Math.max(1, found.coinCost);
  }
  return menu === "daeun" ? 2 : 1;
}

export function getCanonicalReportUnlockKey(
  input: Pick<SajuInput, "menu">,
  canonicalReportId: string
): string {
  return input.menu === "today"
    ? `unlock_today_${canonicalReportId}`
    : canonicalReportId;
}

/**
 * 미결제 미리보기 응답용 유료 본문 마스킹:
 * - 사주 원국·오행 비율·한줄 팩트·오늘의 일진 등 무료 30% 프리뷰 UI 요소는 유지
 * - 70% 블러 영역의 유료 심층 해설·처방·궁합 본문은 서버에서 마스킹해 네트워크 탭 열람 차단
 */
export function redactReportForPreview(report: SajuReport): SajuReport {
  return {
    ...report,
    criticalMistake2027: {
      ...report.criticalMistake2027,
      detail: LOCKED_PREVIEW_NOTICE,
      actionRule: LOCKED_PREVIEW_NOTICE,
    },
    windfallTiming: {
      ...report.windfallTiming,
      detail: LOCKED_PREVIEW_NOTICE,
    },
    coreFactReport: {
      temperament: LOCKED_PREVIEW_NOTICE,
      moneyLeakHabit: LOCKED_PREVIEW_NOTICE,
      toxicRelationWarning: LOCKED_PREVIEW_NOTICE,
    },
    healthReport: {
      ...report.healthReport,
      burnoutPattern: LOCKED_PREVIEW_NOTICE,
      dailyPrescription: LOCKED_PREVIEW_NOTICE,
    },
    ...(report.daeunReport
      ? {
          daeunReport: {
            ...report.daeunReport,
            goldenAge: "🔒 잠금 해제 후 공개",
            headline: LOCKED_PREVIEW_NOTICE,
            decades: report.daeunReport.decades.map((d) => ({
              ...d,
              ganZhi: "🔒 ??",
              score: 0,
              keyword: "잠금",
              summary: LOCKED_PREVIEW_NOTICE,
            })),
          },
        }
      : {}),
    ...(report.yeonunReport
      ? {
          yeonunReport: {
            ...report.yeonunReport,
            years: report.yeonunReport.years.map((y) => ({
              ...y,
              summary: LOCKED_PREVIEW_NOTICE,
            })),
          },
        }
      : {}),
    ...(report.taekilReport
      ? {
          taekilReport: {
            ...report.taekilReport,
            avoidDatesNote: LOCKED_PREVIEW_NOTICE,
            recommendedDates: report.taekilReport.recommendedDates.map((d) => ({
              ...d,
              dateLabel: "🔒 잠금 해제 후 공개",
              ganZhi: "??일",
              reason: LOCKED_PREVIEW_NOTICE,
            })),
          },
        }
      : {}),
    ...(report.loveReport
      ? {
          loveReport: {
            ...report.loveReport,
            attractionTrigger: LOCKED_PREVIEW_NOTICE,
            goldenTiming: LOCKED_PREVIEW_NOTICE,
            lovePrescription: LOCKED_PREVIEW_NOTICE,
          },
        }
      : {}),
    ...(report.examReport
      ? {
          examReport: {
            ...report.examReport,
            passScore: 0,
            passGradeLabel: "🔒 잠금 해제 후 공개",
            headline: LOCKED_PREVIEW_NOTICE,
            strengthStudyStyle: LOCKED_PREVIEW_NOTICE,
            bestExamMonths: LOCKED_PREVIEW_NOTICE,
            cautionTrap: LOCKED_PREVIEW_NOTICE,
            luckyStudySetup: LOCKED_PREVIEW_NOTICE,
            dDayChecklist: [LOCKED_PREVIEW_NOTICE],
          },
        }
      : {}),
    monthlyFlow: report.monthlyFlow.map((m) => ({
      ...m,
      note: LOCKED_PREVIEW_NOTICE,
    })),
    ...(report.compatibility
      ? {
          compatibility: {
            ...report.compatibility,
            dynamicRole: LOCKED_PREVIEW_NOTICE,
            conflictPoint: LOCKED_PREVIEW_NOTICE,
            solutionTip: LOCKED_PREVIEW_NOTICE,
            ...(report.compatibility.actionMissions
              ? {
                  actionMissions: report.compatibility.actionMissions.map((m) => ({
                    ...m,
                    reason: LOCKED_PREVIEW_NOTICE,
                    action: LOCKED_PREVIEW_NOTICE,
                  })),
                }
              : {}),
            ...(report.compatibility.cheatKeys
              ? {
                  cheatKeys: {
                    charmLine: LOCKED_PREVIEW_NOTICE,
                    reconcileSignal: LOCKED_PREVIEW_NOTICE,
                  },
                }
              : {}),
            ...(report.compatibility.todayCompat
              ? {
                  todayCompat: {
                    ...report.compatibility.todayCompat,
                    tip: LOCKED_PREVIEW_NOTICE,
                  },
                }
              : {}),
            ...(report.compatibility.tomorrowCompat
              ? {
                  tomorrowCompat: {
                    ...report.compatibility.tomorrowCompat,
                    tip: LOCKED_PREVIEW_NOTICE,
                  },
                }
              : {}),
          },
        }
      : {}),
  };
}

/**
 * 고객 문의 접수 시 selected_report_labels에서 내부 제어 태그(refund_step:*, refund_reclaim:*, sns_reward_paid:*, sns_phone:*) 제거
 */
export function sanitizeInquiryLabels(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const strings = raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
  const withoutRefund = stripRefundStepLabels(strings) ?? [];
  const stripped = (stripSnsControlLabels(withoutRefund) ?? [])
    .map((s) => s.slice(0, 80))
    .slice(0, 10);
  return stripped.length > 0 ? stripped : null;
}

/**
 * 고객 문의 첨부 이미지 URL/Data URI 안전 검증 (javascript:, svg+xml, text/html 차단 + 용량 상한)
 */
export function sanitizeInquiryImages(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const cleaned: string[] = [];
  for (const item of raw) {
    if (cleaned.length >= 4) break;
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (
      SAFE_DATA_IMAGE_RE.test(trimmed) &&
      trimmed.length <= MAX_IMAGE_DATA_LENGTH
    ) {
      cleaned.push(trimmed);
      continue;
    }
    if (SAFE_HTTPS_URL_RE.test(trimmed) && trimmed.length <= 500) {
      cleaned.push(trimmed);
    }
  }
  return cleaned.length > 0 ? cleaned : null;
}
