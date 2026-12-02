import type { ElementKey } from "./saju-types";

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
    bgImage: "/images/bg/wood-tree-m.webp",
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
    bgImage: "/images/bg/wood-flower-f.webp",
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
    bgImage: "/images/bg/fire-sun-f.webp",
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
    bgImage: "/images/bg/fire-candle-m.webp",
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
    bgImage: "/images/bg/earth-mountain-m.webp",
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
    bgImage: "/images/bg/earth-field-m.webp",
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
    bgImage: "/images/bg/metal-rock-m.webp",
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
    bgImage: "/images/bg/metal-gem-f.webp",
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
    bgImage: "/images/bg/water-ocean-m.webp",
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
    bgImage: "/images/bg/water-rain-f.webp",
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

export function getStemBgImage(
  themeKey: string,
  gender?: string,
  variant: 1 | 2 | 3 | 4 = 1
): string {
  const g = gender === "female" ? "f" : "m";
  const suffix = variant > 1 ? `-${variant}` : "";
  return `/images/bg/${themeKey}-${g}${suffix}.webp`;
}

export function resolveStemVisual(
  dayMasterHanja: string,
  gender?: string,
  variant: 1 | 2 | 3 | 4 = 1
): StemBgTheme & { badgeLabel: string } {
  const theme = getStemBgTheme(dayMasterHanja);
  const bgImage = gender
    ? getStemBgImage(theme.themeKey, gender, variant)
    : variant > 1
      ? theme.bgImage.replace(/\.webp$/, `-${variant}.webp`)
      : theme.bgImage;
  return {
    ...theme,
    bgImage,
    badgeLabel: `${theme.emoji} ${theme.themeLabel}(${theme.stemLabelKo})`,
  };
}
