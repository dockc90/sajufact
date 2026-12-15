import { Lunar, LunarMonth, Solar } from "lunar-javascript";

/**
 * 한국 표준시(KST, 동경 135도) → 출생 지역 진태양시(True Solar Time) 보정 단일 모듈
 * saju-engine.ts와 sajuCalculator.ts가 동일한 사주 4기둥을 산출하도록 공유한다.
 */

export const REGION_CORRECTION_MINUTES: Record<string, number> = {
  서울: -32,
  경기: -32,
  인천: -33,
  강원: -29,
  충북: -30,
  충남: -31,
  대전: -30,
  세종: -30,
  전북: -32,
  전남: -33,
  광주: -32,
  경북: -26,
  대구: -26,
  경남: -25,
  부산: -24,
  울산: -24,
  제주: -34,
  "해외/기타": 0,
};

export const BIRTH_REGION_OPTIONS: Array<{
  value: string;
  label: string;
  offsetMin: number;
}> = [
  { value: "서울", label: "서울 (-32분)", offsetMin: -32 },
  { value: "경기", label: "경기 (-32분)", offsetMin: -32 },
  { value: "인천", label: "인천 (-33분)", offsetMin: -33 },
  { value: "부산", label: "부산 (-24분)", offsetMin: -24 },
  { value: "대구", label: "대구 (-26분)", offsetMin: -26 },
  { value: "대전", label: "대전 (-30분)", offsetMin: -30 },
  { value: "광주", label: "광주 (-32분)", offsetMin: -32 },
  { value: "울산", label: "울산 (-24분)", offsetMin: -24 },
  { value: "세종", label: "세종 (-30분)", offsetMin: -30 },
  { value: "강원", label: "강원 (-29분)", offsetMin: -29 },
  { value: "충북", label: "충북 (-30분)", offsetMin: -30 },
  { value: "충남", label: "충남 (-31분)", offsetMin: -31 },
  { value: "전북", label: "전북 (-32분)", offsetMin: -32 },
  { value: "전남", label: "전남 (-33분)", offsetMin: -33 },
  { value: "경북", label: "경북 (-26분)", offsetMin: -26 },
  { value: "경남", label: "경남 (-25분)", offsetMin: -25 },
  { value: "제주", label: "제주 (-34분)", offsetMin: -34 },
  { value: "해외/기타", label: "해외/기타 (보정 없음)", offsetMin: 0 },
];

export function parseBirthTimeParts(
  birthTime?: string | null
): { hour: number; minute: number } | "unknown" {
  const trimmed = (birthTime || "").trim().toLowerCase();
  if (!trimmed || trimmed === "unknown" || trimmed === "모름") return "unknown";

  if (trimmed.includes(":")) {
    const [hStr, mStr] = trimmed.split(":");
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isNaN(h)) {
      return {
        hour: Math.min(23, Math.max(0, Math.floor(h))),
        minute: Number.isNaN(m) ? 0 : Math.min(59, Math.max(0, Math.floor(m))),
      };
    }
  }

  const num = Number(trimmed);
  if (!Number.isNaN(num)) {
    // 12시진 대표 시만 들어온 경우 중앙값(30분) 기준
    return {
      hour: Math.min(23, Math.max(0, Math.floor(num))),
      minute: 30,
    };
  }

  return "unknown";
}

export function applyTrueSolarTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  birthRegion?: string,
  minute = 30
): { year: number; month: number; day: number; hour: number; minute: number } {
  const normalizedRegion = birthRegion?.trim() || "서울";
  const offsetMin = REGION_CORRECTION_MINUTES[normalizedRegion] ?? -32;
  if (offsetMin === 0) {
    return { year, month, day, hour, minute };
  }
  const dt = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  dt.setUTCMinutes(dt.getUTCMinutes() + offsetMin);
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
    hour: dt.getUTCHours(),
    minute: dt.getUTCMinutes(),
  };
}

/**
 * 12시진 대표 시("0", "2", ... "22" — 이미 한국 진태양시 구간으로 안내된 선택값)인지 판별.
 * 정확한 시:분("HH:mm") 입력일 때만 지역별 진태양시 오프셋을 추가 적용해
 * 서울·경기·제주 자시("0": 23:30~01:29) 선택 시 전날 일주로 밀리는 오류를 방지한다.
 */
export function isTwelveShijinChoice(birthTime?: string | null): boolean {
  const trimmed = (birthTime || "").trim();
  return /^\d{1,2}$/.test(trimmed);
}

/**
 * 양력/음력 + 출생시각 + 출생지역을 통일된 만세력 EightChar로 변환 (saju-engine & sajuCalculator 공용 SSOT).
 * - 음력(lunar)은 LunarMonth.getDayCount()로 29일/30일(대월) 정확 검증 후 양력(Solar)으로 먼저 변환한 뒤 진태양시 보정 적용
 * - 1900~2030년 범위 지원 (ProfileManagerModal 입력 범위와 일치)
 */
export function resolveEightCharFromBirth(params: {
  birthDate?: string | null;
  calendarType?: "solar" | "lunar";
  birthTime?: string | null;
  birthRegion?: string | null;
}) {
  const [yStr, mStr, dStr] = (params.birthDate || "1996-05-14").split("-");
  const rawYear = Math.min(2030, Math.max(1900, Number(yStr) || 1996));
  const rawMonth = Math.min(12, Math.max(1, Number(mStr) || 5));
  const rawDay = Math.min(31, Math.max(1, Number(dStr) || 14));
  const parsed = parseBirthTimeParts(params.birthTime);
  const isUnknown = parsed === "unknown";
  const skipRegionalShift = isUnknown || isTwelveShijinChoice(params.birthTime);

  const baseHour = isUnknown ? 12 : parsed.hour;
  const baseMinute = isUnknown ? 0 : parsed.minute;

  // 1) 음력인 경우: 해당 음력 월의 실제 일수(29일 또는 30일)를 반영해 먼저 양력(Solar)으로 변환
  let solarYear = rawYear;
  let solarMonth = rawMonth;
  let solarDay = rawDay;

  if (params.calendarType === "lunar") {
    let maxLunarDay = 29;
    try {
      const lm = LunarMonth.fromYm(rawYear, rawMonth);
      if (lm) {
        maxLunarDay = Math.max(29, Math.min(30, lm.getDayCount()));
      }
    } catch {
      maxLunarDay = 29;
    }
    const clampedLunarDay = Math.min(maxLunarDay, Math.max(1, rawDay));
    try {
      const solarFromLunar = Lunar.fromYmdHms(
        rawYear,
        rawMonth,
        clampedLunarDay,
        baseHour,
        baseMinute,
        0
      ).getSolar();
      solarYear = solarFromLunar.getYear();
      solarMonth = solarFromLunar.getMonth();
      solarDay = solarFromLunar.getDay();
    } catch {
      // 드문 음력 경계 예외 시 29일로 안전 재시도 (양력 오변환 방지)
      const safeSolar = Lunar.fromYmdHms(
        rawYear,
        rawMonth,
        Math.min(29, clampedLunarDay),
        baseHour,
        baseMinute,
        0
      ).getSolar();
      solarYear = safeSolar.getYear();
      solarMonth = safeSolar.getMonth();
      solarDay = safeSolar.getDay();
    }
  } else {
    // 양력 월말 일수 보정 (예: 2월 30일 등 비정상 입력 방어)
    const maxSolarDay = new Date(Date.UTC(rawYear, rawMonth, 0)).getUTCDate();
    solarDay = Math.min(maxSolarDay, Math.max(1, rawDay));
  }

  // 2) 양력 기준 진태양시 보정 적용
  const corrected = skipRegionalShift
    ? {
        year: solarYear,
        month: solarMonth,
        day: solarDay,
        hour: baseHour,
        minute: baseMinute,
      }
    : applyTrueSolarTime(
        solarYear,
        solarMonth,
        solarDay,
        baseHour,
        params.birthRegion || "서울",
        baseMinute
      );

  const ec = Solar.fromYmdHms(
    corrected.year,
    corrected.month,
    corrected.day,
    corrected.hour,
    corrected.minute,
    0
  )
    .getLunar()
    .getEightChar();

  return {
    ec,
    isHourUnknown: isUnknown,
    corrected,
  };
}
