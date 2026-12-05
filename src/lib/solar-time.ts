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
