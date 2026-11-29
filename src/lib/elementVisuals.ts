import type { ElementKey, ElementStat } from "./saju-types";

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

export type SynergyParticleType =
  | "petals"
  | "sunbeams"
  | "earthglow"
  | "stardust"
  | "droplets";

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

export interface SynergyAuraTheme {
  key: ElementKey;
  nameKo: string;
  shortKo: string;
  auraNameKo: string;
  emoji: string;
  particleType: SynergyParticleType;
  auraGradientCss: string;
  radialGlowCss: string;
  canvasTintStops: [string, string, string];
  canvasGlowColor: string;
  pillAccentBg: string;
  pillAccentBorder: string;
}

export interface ElementVisualComposition {
  mainTheme: StemBgTheme;
  userElement: ElementKey;
  todayElement: ElementKey;
  synergy_element: ElementKey;
  synergyMeta: SynergyAuraTheme;
  reasonKo: string;
  pillText: string;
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
    themeLabel: "화초",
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

const BRANCH_TO_ELEMENT: Record<string, ElementKey> = {
  寅: "wood",
  卯: "wood",
  巳: "fire",
  午: "fire",
  辰: "earth",
  戌: "earth",
  丑: "earth",
  未: "earth",
  申: "metal",
  酉: "metal",
  亥: "water",
  子: "water",
};

export const SYNERGY_AURA_THEMES: Record<ElementKey, SynergyAuraTheme> = {
  wood: {
    key: "wood",
    nameKo: "목(木)",
    shortKo: "목",
    auraNameKo: "싱그러운 꽃잎",
    emoji: "🌸",
    particleType: "petals",
    auraGradientCss:
      "linear-gradient(145deg, rgba(167,243,208,0.34) 0%, rgba(251,207,232,0.30) 52%, rgba(255,247,237,0.18) 100%)",
    radialGlowCss:
      "radial-gradient(circle at 75% 24%, rgba(249,168,212,0.44) 0%, rgba(167,243,208,0.22) 45%, rgba(255,255,255,0) 78%)",
    canvasTintStops: [
      "rgba(167,243,208,0.28)",
      "rgba(251,207,232,0.26)",
      "rgba(255,250,240,0.12)",
    ],
    canvasGlowColor: "rgba(249,168,212,0.34)",
    pillAccentBg: "rgba(253,242,248,0.92)",
    pillAccentBorder: "rgba(249,168,212,0.65)",
  },
  fire: {
    key: "fire",
    nameKo: "화(火)",
    shortKo: "화",
    auraNameKo: "따뜻한 햇살",
    emoji: "☀️",
    particleType: "sunbeams",
    auraGradientCss:
      "linear-gradient(145deg, rgba(254,240,138,0.36) 0%, rgba(254,205,211,0.30) 54%, rgba(253,186,116,0.24) 100%)",
    radialGlowCss:
      "radial-gradient(circle at 26% 22%, rgba(254,240,138,0.52) 0%, rgba(253,186,116,0.24) 45%, rgba(255,255,255,0) 78%)",
    canvasTintStops: [
      "rgba(254,240,138,0.30)",
      "rgba(254,205,211,0.24)",
      "rgba(253,186,116,0.16)",
    ],
    canvasGlowColor: "rgba(254,240,138,0.38)",
    pillAccentBg: "rgba(255,247,237,0.92)",
    pillAccentBorder: "rgba(253,186,116,0.68)",
  },
  earth: {
    key: "earth",
    nameKo: "토(土)",
    shortKo: "토",
    auraNameKo: "포근한 대지빛",
    emoji: "✨",
    particleType: "earthglow",
    auraGradientCss:
      "linear-gradient(145deg, rgba(253,230,138,0.34) 0%, rgba(245,208,254,0.22) 55%, rgba(254,243,199,0.26) 100%)",
    radialGlowCss:
      "radial-gradient(circle at 72% 28%, rgba(253,224,71,0.38) 0%, rgba(254,215,170,0.25) 48%, rgba(255,255,255,0) 78%)",
    canvasTintStops: [
      "rgba(253,230,138,0.28)",
      "rgba(254,215,170,0.24)",
      "rgba(255,250,240,0.14)",
    ],
    canvasGlowColor: "rgba(253,224,71,0.32)",
    pillAccentBg: "rgba(255,251,235,0.92)",
    pillAccentBorder: "rgba(252,211,77,0.68)",
  },
  metal: {
    key: "metal",
    nameKo: "금(金)",
    shortKo: "금",
    auraNameKo: "금빛 별가루",
    emoji: "⭐",
    particleType: "stardust",
    auraGradientCss:
      "linear-gradient(145deg, rgba(224,231,255,0.36) 0%, rgba(254,243,199,0.28) 50%, rgba(237,233,254,0.34) 100%)",
    radialGlowCss:
      "radial-gradient(circle at 28% 24%, rgba(255,251,235,0.52) 0%, rgba(196,181,253,0.26) 46%, rgba(255,255,255,0) 78%)",
    canvasTintStops: [
      "rgba(224,231,255,0.30)",
      "rgba(254,243,199,0.26)",
      "rgba(233,213,255,0.24)",
    ],
    canvasGlowColor: "rgba(254,243,199,0.38)",
    pillAccentBg: "rgba(248,250,255,0.92)",
    pillAccentBorder: "rgba(196,181,253,0.7)",
  },
  water: {
    key: "water",
    nameKo: "수(水)",
    shortKo: "수",
    auraNameKo: "촉촉한 물방울",
    emoji: "💧",
    particleType: "droplets",
    auraGradientCss:
      "linear-gradient(145deg, rgba(165,243,252,0.34) 0%, rgba(196,181,253,0.28) 54%, rgba(219,234,254,0.28) 100%)",
    radialGlowCss:
      "radial-gradient(circle at 74% 24%, rgba(165,243,252,0.48) 0%, rgba(196,181,253,0.24) 46%, rgba(255,255,255,0) 78%)",
    canvasTintStops: [
      "rgba(165,243,252,0.28)",
      "rgba(196,181,253,0.24)",
      "rgba(219,234,254,0.18)",
    ],
    canvasGlowColor: "rgba(165,243,252,0.36)",
    pillAccentBg: "rgba(240,249,255,0.92)",
    pillAccentBorder: "rgba(147,197,253,0.7)",
  },
};

const GENERATES: Record<ElementKey, ElementKey> = {
  wood: "fire",
  fire: "earth",
  earth: "metal",
  metal: "water",
  water: "wood",
};

const GENERATED_BY: Record<ElementKey, ElementKey> = {
  wood: "water",
  fire: "wood",
  earth: "fire",
  metal: "earth",
  water: "metal",
};

const CONTROLS: Record<ElementKey, ElementKey> = {
  wood: "earth",
  earth: "water",
  water: "fire",
  fire: "metal",
  metal: "wood",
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

export function getTodayStrongElement(todayGanZhiHanja?: string): ElementKey {
  const clean = (todayGanZhiHanja || "").trim();
  const stemChar = clean.charAt(0);
  if (stemChar in TEN_STEM_BG_THEMES) {
    return TEN_STEM_BG_THEMES[stemChar as StemHanjaKey].element;
  }
  const branchChar = clean.charAt(1);
  if (branchChar in BRANCH_TO_ELEMENT) {
    return BRANCH_TO_ELEMENT[branchChar];
  }
  return "wood";
}

/**
 * 유저의 사주 오행 비율(elements)과 오늘의 일진 오행(todayElement)을 비교하여
 * 통관(상극 중재) · 부족 오행 보완 · 상생 조화 순서로 오늘의 `synergy_element`를 산출한다.
 */
export function calculateSynergyElement(
  userDayMasterElement: ElementKey,
  elements: ElementStat[],
  todayElement: ElementKey
): { synergy_element: ElementKey; reasonKo: string } {
  const sortedAsc = [...(elements || [])].sort(
    (a, b) => a.percentage - b.percentage || a.count - b.count
  );
  const weakest = sortedAsc[0];
  const dominant = sortedAsc[sortedAsc.length - 1]?.key ?? userDayMasterElement;

  // 1. 오늘 일진이 내 일간 또는 핵심 오행을 극하는 날 -> 중간에서 기운을 부드럽게 이어주는 상생 통관 오행 선택
  if (
    CONTROLS[todayElement] === userDayMasterElement ||
    CONTROLS[todayElement] === dominant
  ) {
    const mediator = GENERATES[todayElement];
    return {
      synergy_element: mediator,
      reasonKo: "오늘 일진과의 긴장을 부드럽게 이어주는 상생 통관 오라",
    };
  }

  // 2. 원국에 부족한 오행이 뚜렷할 때(15% 이하) -> 부족 오행 우선 보완
  if (weakest && weakest.percentage <= 15) {
    if (weakest.key !== todayElement) {
      return {
        synergy_element: weakest.key,
        reasonKo: "사주 원국에서 부족한 오행을 균형 있게 채워주는 보완 오라",
      };
    }
    return {
      synergy_element: GENERATES[todayElement],
      reasonKo: "오늘 들어온 부족 오행을 재능·행운으로 흐르게 하는 상생 오라",
    };
  }

  // 3. 비견일(같은 기운) -> 식상으로 발산 / 재성 제어일 -> 인성으로 중심 보충
  if (todayElement === userDayMasterElement) {
    return {
      synergy_element: GENERATES[userDayMasterElement],
      reasonKo: "나의 기운과 일진이 만나 시너지를 꽃피우는 상생 발산 오라",
    };
  }

  if (CONTROLS[userDayMasterElement] === todayElement) {
    return {
      synergy_element: GENERATED_BY[userDayMasterElement],
      reasonKo: "내 에너지를 든든히 뒷받침해 결실을 높여주는 인성 보완 오라",
    };
  }

  // 4. 기본 조화: 가장 낮은 오행(단, 오늘과 겹치면 오늘을 생조받는/설기하는 다음 오행) 선택
  const fallbackEl =
    weakest && weakest.key !== todayElement
      ? weakest.key
      : GENERATES[todayElement];

  return {
    synergy_element: fallbackEl,
    reasonKo: "사주 오행 비율과 오늘 일진의 균형을 맞추는 맞춤형 보완 오라",
  };
}

export function resolveElementVisuals(params: {
  dayMasterHanja: string;
  elements: ElementStat[];
  todayGanZhiHanja?: string;
  kind?: "today" | "saju";
}): ElementVisualComposition {
  const { dayMasterHanja, elements, todayGanZhiHanja, kind = "today" } = params;
  const mainTheme = getStemBgTheme(dayMasterHanja);
  const todayElement = getTodayStrongElement(todayGanZhiHanja);
  const { synergy_element, reasonKo } = calculateSynergyElement(
    mainTheme.element,
    elements,
    todayElement
  );
  const synergyMeta = SYNERGY_AURA_THEMES[synergy_element];
  const prefix = kind === "saju" ? "나의 기운" : "오늘의 기운";
  const pillText = `${prefix}: ${mainTheme.themeLabel}(${mainTheme.stemLabelKo}) × 보완 오라: ${synergyMeta.auraNameKo}(${synergyMeta.shortKo})`;

  return {
    mainTheme,
    userElement: mainTheme.element,
    todayElement,
    synergy_element,
    synergyMeta,
    reasonKo,
    pillText,
  };
}
