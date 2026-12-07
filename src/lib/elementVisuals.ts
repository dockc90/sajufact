import type { ElementKey } from "./saju-types";

export interface ElementBadgeStyle {
  soft: string;
  solid: string;
  pillar: string;
  barColor: string;
  accentHex: string;
  softBgHex: string;
  inkHex: string;
}

/**
 * 오행(木·火·土·金·水) 통일 컬러 팔레트 (전 구간 WCAG 2.1 AA~AAA 검증)
 * - Soft Pill: 파스텔 바탕 + 딥 잉크 (만세력 기둥, 칩, 카드 태그)
 * - Solid Badge: 진한 단색 + 화이트 텍스트 (강조 배지, 비율 필)
 */
export const ELEMENT_BADGE_STYLES: Record<ElementKey, ElementBadgeStyle> = {
  wood: {
    soft: "bg-[#dcfce7] text-[#14532d] border border-[#86efac]",
    solid: "bg-[#15803d] text-white",
    pillar: "bg-[#dcfce7] text-[#14532d]",
    barColor: "from-[#15803d] to-[#10b981]",
    accentHex: "#15803d",
    softBgHex: "#dcfce7",
    inkHex: "#14532d",
  },
  fire: {
    soft: "bg-[#ffe4e6] text-[#9f1239] border border-[#fda4af]",
    solid: "bg-[#be123c] text-white",
    pillar: "bg-[#ffe4e6] text-[#9f1239]",
    barColor: "from-[#be123c] to-[#e11d48]",
    accentHex: "#be123c",
    softBgHex: "#ffe4e6",
    inkHex: "#9f1239",
  },
  earth: {
    soft: "bg-[#fef3c7] text-[#78350f] border border-[#fcd34d]",
    solid: "bg-[#a16207] text-white",
    pillar: "bg-[#fef3c7] text-[#78350f]",
    barColor: "from-[#a16207] to-[#d97706]",
    accentHex: "#a16207",
    softBgHex: "#fef3c7",
    inkHex: "#78350f",
  },
  metal: {
    soft: "bg-[#eef2f7] text-[#334155] border border-[#cbd5e1]",
    solid: "bg-[#475569] text-white",
    pillar: "bg-[#eef2f7] text-[#334155]",
    barColor: "from-[#475569] to-[#64748b]",
    accentHex: "#475569",
    softBgHex: "#eef2f7",
    inkHex: "#334155",
  },
  water: {
    soft: "bg-[#e0eaff] text-[#1e3a8a] border border-[#93c5fd]",
    solid: "bg-[#1d4ed8] text-white",
    pillar: "bg-[#e0eaff] text-[#1e3a8a]",
    barColor: "from-[#1d4ed8] to-[#3b82f6]",
    accentHex: "#1d4ed8",
    softBgHex: "#e0eaff",
    inkHex: "#1e3a8a",
  },
};

export type StemHanjaKey =
  | "甲"
  | "乙"
  | "丙"
  | "丁"
  | "戊"
  | "己"
  | "庚"
  | "辛"
  | "壬"
  | "癸";

export interface StemBgTheme {
  stemHanja: StemHanjaKey;
  stemHangul: string;
  stemLabelKo: string;
  themeKey: string;
  themeLabel: string;
  element: ElementKey;
  bgImage: string;
  emoji: string;
  fallbackGradient: string;
}

export const TEN_STEM_BG_THEMES: Record<StemHanjaKey, StemBgTheme> = {
  甲: {
    stemHanja: "甲",
    stemHangul: "갑",
    stemLabelKo: "갑목",
    themeKey: "wood-tree",
    themeLabel: "큰나무",
    element: "wood",
    bgImage: "/images/bg/wood-tree.webp",
    emoji: "🌲",
    fallbackGradient: "from-[#d4f4e2] via-[#e8fbf0] to-[#c7ebd9]",
  },
  乙: {
    stemHanja: "乙",
    stemHangul: "을",
    stemLabelKo: "을목",
    themeKey: "wood-flower",
    themeLabel: "화초 정원",
    element: "wood",
    bgImage: "/images/bg/wood-flower.webp",
    emoji: "🌿",
    fallbackGradient: "from-[#fde7f3] via-[#eafbf0] to-[#f4ecff]",
  },
  丙: {
    stemHanja: "丙",
    stemHangul: "병",
    stemLabelKo: "병화",
    themeKey: "fire-sun",
    themeLabel: "태양",
    element: "fire",
    bgImage: "/images/bg/fire-sun.webp",
    emoji: "☀️",
    fallbackGradient: "from-[#ffe4cc] via-[#ffd7dc] to-[#fff4d4]",
  },
  丁: {
    stemHanja: "丁",
    stemHangul: "정",
    stemLabelKo: "정화",
    themeKey: "fire-candle",
    themeLabel: "촛불",
    element: "fire",
    bgImage: "/images/bg/fire-candle.webp",
    emoji: "🕯️",
    fallbackGradient: "from-[#e9dcff] via-[#ffe2d8] to-[#fdf0d5]",
  },
  戊: {
    stemHanja: "戊",
    stemHangul: "무",
    stemLabelKo: "무토",
    themeKey: "earth-mountain",
    themeLabel: "큰산",
    element: "earth",
    bgImage: "/images/bg/earth-mountain.webp",
    emoji: "⛰️",
    fallbackGradient: "from-[#f6e8d5] via-[#efe5f8] to-[#fff3db]",
  },
  己: {
    stemHanja: "己",
    stemHangul: "기",
    stemLabelKo: "기토",
    themeKey: "earth-field",
    themeLabel: "논밭",
    element: "earth",
    bgImage: "/images/bg/earth-field.webp",
    emoji: "🌾",
    fallbackGradient: "from-[#fdf2d0] via-[#edf7dc] to-[#fcead7]",
  },
  庚: {
    stemHanja: "庚",
    stemHangul: "경",
    stemLabelKo: "경금",
    themeKey: "metal-rock",
    themeLabel: "바위",
    element: "metal",
    bgImage: "/images/bg/metal-rock.webp",
    emoji: "🪨",
    fallbackGradient: "from-[#e0e8f8] via-[#edf2fc] to-[#e9e4f8]",
  },
  辛: {
    stemHanja: "辛",
    stemHangul: "신",
    stemLabelKo: "신금",
    themeKey: "metal-gem",
    themeLabel: "보석",
    element: "metal",
    bgImage: "/images/bg/metal-gem.webp",
    emoji: "💎",
    fallbackGradient: "from-[#eae6ff] via-[#e4f3ff] to-[#fdebf7]",
  },
  壬: {
    stemHanja: "壬",
    stemHangul: "임",
    stemLabelKo: "임수",
    themeKey: "water-ocean",
    themeLabel: "바다",
    element: "water",
    bgImage: "/images/bg/water-ocean.webp",
    emoji: "🌊",
    fallbackGradient: "from-[#d8e6ff] via-[#e4ddff] to-[#d9f1ff]",
  },
  癸: {
    stemHanja: "癸",
    stemHangul: "계",
    stemLabelKo: "계수",
    themeKey: "water-rain",
    themeLabel: "빗물",
    element: "water",
    bgImage: "/images/bg/water-rain.webp",
    emoji: "🌧️",
    fallbackGradient: "from-[#e0ecff] via-[#e8e3ff] to-[#d9f5f5]",
  },
};

const HANGUL_TO_HANJA: Record<string, StemHanjaKey> = {
  갑: "甲",
  을: "乙",
  병: "丙",
  정: "丁",
  무: "戊",
  기: "己",
  경: "庚",
  신: "辛",
  임: "壬",
  계: "癸",
};

export function getStemBgTheme(stemInput?: string): StemBgTheme {
  const firstChar = (stemInput || "").trim().charAt(0);
  if (firstChar in TEN_STEM_BG_THEMES) {
    return TEN_STEM_BG_THEMES[firstChar as StemHanjaKey];
  }
  const mapped = HANGUL_TO_HANJA[firstChar];
  if (mapped) {
    return TEN_STEM_BG_THEMES[mapped];
  }
  return TEN_STEM_BG_THEMES["甲"];
}

export const STEM_BG_VARIANTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export type StemBgVariant = (typeof STEM_BG_VARIANTS)[number];

export type StemBgVariantTier = "free" | "special" | "hidden";

export interface StemBgVariantMeta {
  id: StemBgVariant;
  tier: StemBgVariantTier;
  label: string;
  shortTag: string;
}

export const STEM_BG_VARIANT_META: Record<StemBgVariant, StemBgVariantMeta> = {
  1: { id: 1, tier: "free", label: "기본 정석", shortTag: "무료" },
  2: { id: 2, tier: "special", label: "파스텔 새벽", shortTag: "스페셜" },
  3: { id: 3, tier: "special", label: "황금 노을", shortTag: "스페셜" },
  4: { id: 4, tier: "special", label: "한옥 툇마루", shortTag: "스페셜" },
  5: { id: 5, tier: "special", label: "포근한 꽃잠", shortTag: "스페셜" },
  6: { id: 6, tier: "special", label: "달빛 여정", shortTag: "스페셜" },
  7: { id: 7, tier: "special", label: "소원 연등제", shortTag: "스페셜" },
  8: { id: 8, tier: "special", label: "계절 눈보라", shortTag: "스페셜" },
  9: { id: 9, tier: "hidden", label: "초승달 그네", shortTag: "✨ 히든" },
  10: { id: 10, tier: "hidden", label: "은하수 오로라", shortTag: "✨ 히든" },
  11: { id: 11, tier: "hidden", label: "진주 프리즘", shortTag: "✨ 히든" },
  12: { id: 12, tier: "hidden", label: "만월 마스터피스", shortTag: "✨ 히든" },
};

export function getStemBgImage(
  themeKey: string,
  _gender?: string,
  variant: StemBgVariant = 1
): string {
  const suffix = variant > 1 ? `-${variant}` : "";
  return `/images/bg/${themeKey}${suffix}.webp`;
}

export function resolveStemVisual(
  dayMasterHanja: string,
  gender?: string,
  variant: StemBgVariant = 1
): StemBgTheme & { badgeLabel: string } {
  const theme = getStemBgTheme(dayMasterHanja);
  const bgImage = getStemBgImage(theme.themeKey, gender, variant);
  return {
    ...theme,
    bgImage,
    badgeLabel: `${theme.emoji} ${theme.themeLabel}(${theme.stemLabelKo})`,
  };
}
