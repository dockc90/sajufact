import type { StemHanjaKey } from "./elementVisuals";
import type { ElementKey, SajuReport } from "./saju-types";

export type LuckyFrameId = "aurora" | "letter" | "receipt" | "wishcore";
export type SajuFrameId = "personalColor" | "dreamCover" | "passport" | "opalHidden";

export interface CardFrameOption<T extends string> {
  id: T;
  shortLabel: string;
  titleKo: string;
  tagline: string;
  isHiddenBonus?: boolean;
}

export const LUCKY_FRAME_OPTIONS: readonly CardFrameOption<LuckyFrameId>[] = [
  {
    id: "aurora",
    shortLabel: "다꾸 스티커",
    titleKo: "다꾸 스티커 & 말풍선 포카",
    tagline: "칼선 스티커 · 손글씨 말풍선",
  },
  {
    id: "letter",
    shortLabel: "감성 포스터",
    titleKo: "달빛 동화 포스터 (박스 0)",
    tagline: "잠금화면 최적 · 시네마 자막",
  },
  {
    id: "receipt",
    shortLabel: "동양화 낙관",
    titleKo: "조선 주홍 낙관 & 한지 띠지",
    tagline: "수제 도장 · 세로 한지 책갈피",
  },
  {
    id: "wishcore",
    shortLabel: "투명 아크릴",
    titleKo: "투명 아크릴 키링 · 홀로그램",
    tagline: "히든(#9~#12) 전용 프레임",
    isHiddenBonus: true,
  },
] as const;

export const SAJU_FRAME_OPTIONS: readonly CardFrameOption<SajuFrameId>[] = [
  {
    id: "personalColor",
    shortLabel: "다꾸 스티커",
    titleKo: "다꾸 사주 스티커 & 말풍선",
    tagline: "칼선 물상 · 4기둥 미니 스티커",
  },
  {
    id: "dreamCover",
    shortLabel: "감성 포스터",
    titleKo: "물상 동화 포스터 (박스 0)",
    tagline: "잠금화면 최적 · 4기둥 캘리",
  },
  {
    id: "passport",
    shortLabel: "명리 낙관",
    titleKo: "명리 주홍 낙관 & 한지 띠지",
    tagline: "세로 한자 물상 · 한지 띠지",
  },
  {
    id: "opalHidden",
    shortLabel: "오팔 아크릴",
    titleKo: "오팔 투명 아크릴 키링 포카",
    tagline: "히든(#9~#12) 전용 프레임",
    isHiddenBonus: true,
  },
] as const;

export interface StemEditorialMeta {
  stemNo: string;
  elementHanja: string;
  engCode: string;
  editorialTitle: string;
}

export const STEM_EDITORIAL_META: Record<StemHanjaKey, StemEditorialMeta> = {
  甲: {
    stemNo: "01",
    elementHanja: "木",
    engCode: "GAPMOK",
    editorialTitle: "GAPMOK · THE GREAT PINE",
  },
  乙: {
    stemNo: "02",
    elementHanja: "木",
    engCode: "EULMOK",
    editorialTitle: "EULMOK · WILDFLOWER GARDEN",
  },
  丙: {
    stemNo: "03",
    elementHanja: "火",
    engCode: "BYEONGHWA",
    editorialTitle: "BYEONGHWA · RADIANT SUN",
  },
  丁: {
    stemNo: "04",
    elementHanja: "火",
    engCode: "JEONGHWA",
    editorialTitle: "JEONGHWA · WARM CANDLELIGHT",
  },
  戊: {
    stemNo: "05",
    elementHanja: "土",
    engCode: "MUTO",
    editorialTitle: "MUTO · SERENE MOUNTAIN",
  },
  己: {
    stemNo: "06",
    elementHanja: "土",
    engCode: "GITO",
    editorialTitle: "GITO · GOLDEN GARDEN",
  },
  庚: {
    stemNo: "07",
    elementHanja: "金",
    engCode: "GYEONGGEUM",
    editorialTitle: "GYEONGGEUM · PURE MINERAL",
  },
  辛: {
    stemNo: "08",
    elementHanja: "金",
    engCode: "SHINGEUM",
    editorialTitle: "SHINGEUM · REFINED GEMSTONE",
  },
  壬: {
    stemNo: "09",
    elementHanja: "水",
    engCode: "IMSU",
    editorialTitle: "IMSU · DEEP OCEAN MIST",
  },
  癸: {
    stemNo: "10",
    elementHanja: "水",
    engCode: "GYESU",
    editorialTitle: "GYESU · GENTLE SPRING RAIN",
  },
};

export function getStemEditorialMeta(stemHanja?: string): StemEditorialMeta {
  const ch = (stemHanja || "甲").trim().charAt(0) as StemHanjaKey;
  return STEM_EDITORIAL_META[ch] ?? STEM_EDITORIAL_META["甲"];
}

export const PERSONAL_SWATCH_HEX: Record<ElementKey, string> = {
  wood: "#2f9e66",
  fire: "#e56b8c",
  earth: "#e4b25c",
  metal: "#94a3b8",
  water: "#5a7ee0",
};

const ELEMENT_SHORT_KO: Record<ElementKey, string> = {
  wood: "목",
  fire: "화",
  earth: "토",
  metal: "금",
  water: "수",
};

const ELEMENT_MRZ_LETTER: Record<ElementKey, string> = {
  wood: "W",
  fire: "F",
  earth: "E",
  metal: "M",
  water: "A",
};

export interface PersonalColorSwatch {
  key: ElementKey;
  hex: string;
  label: string;
  isMissing: boolean;
}

export function buildPersonalColorSwatches(
  report: SajuReport
): PersonalColorSwatch[] {
  const order: ElementKey[] = ["wood", "fire", "earth", "metal", "water"];
  return order.map((key) => {
    const stat = report.elements.find((e) => e.key === key);
    const pct = stat?.percentage ?? 0;
    const isMissing = key === report.weakestElement;
    return {
      key,
      hex: PERSONAL_SWATCH_HEX[key],
      label: isMissing
        ? `보완 ${ELEMENT_SHORT_KO[key]}`
        : `${ELEMENT_SHORT_KO[key]} ${pct}%`,
      isMissing,
    };
  });
}

export function buildPassportMrz(report: SajuReport): string {
  const meta = getStemEditorialMeta(report.dayMasterHanja);
  const domPct =
    report.elements.find((e) => e.key === report.dominantElement)?.percentage ??
    35;
  const weakPct =
    report.elements.find((e) => e.key === report.weakestElement)?.percentage ??
    0;
  const dCode = `${ELEMENT_MRZ_LETTER[report.dominantElement]}${String(domPct).padStart(2, "0")}`;
  const wCode = `${ELEMENT_MRZ_LETTER[report.weakestElement]}${String(weakPct).padStart(2, "0")}`;
  return `P<DALTO<<${meta.engCode}<<${dCode}${wCode}`;
}

export function formatShortLuckyTime(luckyTime: string): string {
  // e.g. "오후 1시 ~ 3시 (미시)" -> "오후 1~3시" or compact token
  const cleaned = luckyTime.replace(/\([^)]*\)/g, "").trim();
  const compact = cleaned
    .replace(/\s*~\s*/g, "~")
    .replace(/오전\s*(\d+)시~오전\s*(\d+)시/g, "오전 $1~$2시")
    .replace(/오후\s*(\d+)시~오후\s*(\d+)시/g, "오후 $1~$2시")
    .replace(/(\d+)시~(\d+)시/g, "$1~$2시");
  return compact.length > 14 ? compact.slice(0, 14) : compact;
}

export function formatShortLuckyColor(rawColor: string): string {
  return rawColor.split("·")[0].split(",")[0].trim() || "로즈골드";
}
