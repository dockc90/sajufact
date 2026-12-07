import {
  applyTrueSolarTime,
  BIRTH_REGION_OPTIONS,
  REGION_CORRECTION_MINUTES,
} from "./solar-time";
import type {
  ElementKey,
  ElementTheme,
  MenuCategory,
  SajuInput,
  TodayFortuneReport,
  TodaySignalItem,
  WorryTopic,
} from "./saju-types";

export { BIRTH_REGION_OPTIONS, REGION_CORRECTION_MINUTES, applyTrueSolarTime };

export const MENU_ITEMS: Array<{
  id: MenuCategory;
  badge: string;
  badgeStyle: string;
  title: string;
  subtitle: string;
  emoji: string;
  coinCost: number;
  highlight?: boolean;
}> = [
  {
    id: "lifetime",
    badge: "기본 사주 · 1개",
    badgeStyle: "bg-slate-900 text-amber-200",
    title: "990원 사주",
    subtitle: "타고난 기질, 돈 새는 습관, 피해야 할 인연",
    emoji: "⚡",
    coinCost: 1,
  },
  {
    id: "newyear2027",
    badge: "HOT · 1개",
    badgeStyle: "bg-rose-500/90 text-white",
    title: "2027 정미년 신년운세",
    subtitle: "월별 재물·이직·피해야 할 시기 정밀 분석",
    emoji: "🔥",
    coinCost: 1,
    highlight: true,
  },
  {
    id: "love",
    badge: "솔로·연애 · 1개",
    badgeStyle: "bg-pink-500/90 text-white",
    title: "내 사주 연애운",
    subtitle: "끌리는 이성 유형, 도화살 시기, 연애 처방",
    emoji: "💘",
    coinCost: 1,
  },
  {
    id: "compatibility",
    badge: "바이럴 1위 · 1개",
    badgeStyle: "bg-rose-600/90 text-white",
    title: "연애·인간 궁합 스캔",
    subtitle: "썸·연인·직장상사 속마음 & 관계 역학 스캔",
    emoji: "💕",
    coinCost: 1,
  },
  {
    id: "daeun",
    badge: "인생 10년 · 2개",
    badgeStyle: "bg-amber-600/95 text-white",
    title: "인생 10년 대운 풀이",
    subtitle: "10년마다 바뀌는 황금 대운 & 인생 전성기",
    emoji: "🌌",
    coinCost: 2,
  },
  {
    id: "yeonun",
    badge: "3년 흐름 · 1개",
    badgeStyle: "bg-indigo-600/90 text-white",
    title: "2026~2028 연운 스캔",
    subtitle: "올해·내년·후년 3년간 커리어·재물 상승곡선",
    emoji: "📆",
    coinCost: 1,
  },
  {
    id: "taekil",
    badge: "길일 추천 · 1개",
    badgeStyle: "bg-emerald-700/90 text-white",
    title: "계약·이직·연애 택일",
    subtitle: "계약·면접·고백·이사하기 가장 좋은 대박 길일",
    emoji: "🗓️",
    coinCost: 1,
  },
  {
    id: "exam",
    badge: "합격 스캔 · 1개",
    badgeStyle: "bg-sky-600/90 text-white",
    title: "시험·합격운",
    subtitle: "수능·자격증·공무원·이직 면접 합격 타이밍과 공부법",
    emoji: "🎓",
    coinCost: 1,
  },
  {
    id: "wealth",
    badge: "재물·이직 · 1개",
    badgeStyle: "bg-amber-700/90 text-white",
    title: "재물·직업·천직운",
    subtitle: "월급 vs 사업 루트, 연봉 점프 타이밍",
    emoji: "💰",
    coinCost: 1,
  },
  {
    id: "health",
    badge: "체질·멘탈 · 1개",
    badgeStyle: "bg-teal-600/90 text-white",
    title: "건강·체력·번아웃",
    subtitle: "타고난 취약 장기, 멘탈 번아웃 신호, 개운 루틴",
    emoji: "💪",
    coinCost: 1,
  },
  {
    id: "today",
    badge: "무료 · 매일 리셋",
    badgeStyle: "bg-amber-500/95 text-white",
    title: "오늘의 일진 운세",
    subtitle: "오늘 일진 간지와 시간대별 흐름·행동 지침",
    emoji: "☀️",
    coinCost: 0,
  },
];

export const CORE_SEVEN_MENUS: MenuCategory[] = [
  "lifetime",
  "newyear2027",
  "love",
  "compatibility",
  "daeun",
  "yeonun",
  "taekil",
];

export const BENCHMARK_REVIEWS = [
  {
    user: "김*연 · 28세 직장인",
    tag: "2027 신년운세 + 오늘의 행운카드",
    text: "큰 소나무 사주인데 오늘 수(水)의 날이라 쑥쑥 자란다고 스토리텔링된 오늘의 행운카드 보고 기분 좋게 출근했어요 🐇",
  },
  {
    user: "박*준 · 32세 마케터",
    tag: "달토 사주 카드 9:16",
    text: "부족한 물 기운 채우는 네이비 컬러랑 유리 물병까지 사주 카드 한 장에 다 정리돼서 배경화면으로 저장했어요.",
  },
  {
    user: "이*은 · 26세 프리랜서",
    tag: "연애·궁합 + 달토 1:1 상담실",
    text: "오행 상생·상극 궁합이 직관적이고, 매일 무료 수다권 1장 쓰고도 당근 1개로 수다 9번이나 이어서 물어볼 수 있어 좋아요.",
  },
  {
    user: "최*훈 · 34세 개발자",
    tag: "계약·이직 길일 택일",
    text: "기계적인 복붙 답장이 아니라 내 원국과 오행 비율 짚어가면서 연봉 협상 날짜까지 딱 찍어주니까 신뢰도가 다릅니다.",
  },
  {
    user: "정*아 · 30세 디자이너",
    tag: "내 사주 원국 + 4:5 사주 카드",
    text: "내 오행 5가지 지수랑 행운 사물이 깔끔한 카드에 담겨 나와서 4:5 피드용 PNG로 바로 저장해 친구들이랑 공유했어요 🥕✨",
  },
];

// 매일 밤 11시(23:00 KST, 새로운 일진의 자시 시작) 기준 리셋 사이클 키 반환
export function getKst23ResetCycleKey(now = new Date()): string {
  // +9h(KST) + 1h 시프트: 23:00 KST가 되는 순간 다음 날 00:00으로 넘어가 새 사이클 키 생성
  const shiftedMs = now.getTime() + 10 * 60 * 60 * 1000;
  const shifted = new Date(shiftedMs);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}-23h`;
}

export function getNext23KstCountdown(now = new Date()): string {
  const kstNowMs = now.getTime() + 9 * 60 * 60 * 1000;
  const next = new Date(kstNowMs);
  next.setUTCHours(23, 0, 0, 0);
  if (next.getTime() <= kstNowMs) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  const diffMin = Math.max(1, Math.ceil((next.getTime() - kstNowMs) / 60000));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return h > 0 ? `${h}시간 ${m}분 후 밤 11시 충전` : `${m}분 후 밤 11시 충전`;
}

export const BIRTH_HOUR_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "unknown", label: "시간 모름 (삼주 분석)" },
  { value: "0", label: "자시 (23:30 ~ 01:29)" },
  { value: "2", label: "축시 (01:30 ~ 03:29)" },
  { value: "4", label: "인시 (03:30 ~ 05:29)" },
  { value: "6", label: "묘시 (05:30 ~ 07:29)" },
  { value: "8", label: "진시 (07:30 ~ 09:29)" },
  { value: "10", label: "사시 (09:30 ~ 11:29)" },
  { value: "12", label: "오시 (11:30 ~ 13:29)" },
  { value: "14", label: "미시 (13:30 ~ 15:29)" },
  { value: "16", label: "신시 (15:30 ~ 17:29)" },
  { value: "18", label: "유시 (17:30 ~ 19:29)" },
  { value: "20", label: "술시 (19:30 ~ 21:29)" },
  { value: "22", label: "해시 (21:30 ~ 23:29)" },
];

export const WORRY_OPTIONS: Array<{ value: WorryTopic; label: string; emoji: string }> = [
  { value: "wealth", label: "재물·횡재", emoji: "💸" },
  { value: "love", label: "연애·결혼", emoji: "💘" },
  { value: "career", label: "이직·커리어", emoji: "🚀" },
  { value: "relationship", label: "인간관계·구설", emoji: "🗡️" },
  { value: "health", label: "건강·번아웃", emoji: "🏥" },
];

export function toShortCardFact(fact: string, maxLen = 40): string {
  const cleaned = fact
    .replace(/^\[[^\]]+\]\s*/, "")
    .replace(/^[^—]+—\s*/, "")
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trim()}…`;
}

export const ELEMENT_THEMES: Record<ElementKey, ElementTheme> = {
  wood: {
    key: "wood",
    nameKo: "목(木)",
    hanja: "木",
    auraLabel: "에메랄드 민트 · 골드 오라",
    guardianName: "청룡(靑龍)의 성장 기운",
    gradientBg: "from-emerald-200/85 via-teal-100/75 to-amber-100/85",
    cardBgStyle:
      "linear-gradient(145deg, #d7f5e8 0%, #c6eee4 42%, #f4ebd0 100%)",
    accentColor: "#15803d",
    badgeBg: "bg-[#15803d] text-white",
    barColor: "from-[#15803d] to-[#10b981]",
    goldPrimary: "#c59b38",
    goldSecondary: "#8c681c",
    textOnCard: "#0f2e28",
    subTextOnCard: "#2b594e",
    isDarkCard: false,
  },
  fire: {
    key: "fire",
    nameKo: "화(火)",
    hanja: "火",
    auraLabel: "피치 로즈 · 라벤더 오라",
    guardianName: "주작(朱雀)의 발산 기운",
    gradientBg: "from-rose-200/85 via-orange-100/80 to-purple-200/85",
    cardBgStyle:
      "linear-gradient(145deg, #ffd8d2 0%, #ffe6d5 44%, #e8d7ff 100%)",
    accentColor: "#be123c",
    badgeBg: "bg-[#be123c] text-white",
    barColor: "from-[#be123c] to-[#e11d48]",
    goldPrimary: "#c4943a",
    goldSecondary: "#966524",
    textOnCard: "#38121f",
    subTextOnCard: "#6f3347",
    isDarkCard: false,
  },
  earth: {
    key: "earth",
    nameKo: "토(土)",
    hanja: "土",
    auraLabel: "웜 베이지 · 샴페인 골드 오라",
    guardianName: "황룡(黃龍)의 중심 기운",
    gradientBg: "from-amber-200/85 via-stone-100/80 to-yellow-100/85",
    cardBgStyle:
      "linear-gradient(145deg, #f3e4cd 0%, #f7f0e4 46%, #ebd29d 100%)",
    accentColor: "#a16207",
    badgeBg: "bg-[#a16207] text-white",
    barColor: "from-[#a16207] to-[#d97706]",
    goldPrimary: "#b38328",
    goldSecondary: "#7d5714",
    textOnCard: "#2f2213",
    subTextOnCard: "#664e32",
    isDarkCard: false,
  },
  metal: {
    key: "metal",
    nameKo: "금(金)",
    hanja: "金",
    auraLabel: "실버 펄 · 아이스블루 오라",
    guardianName: "백호(白虎)의 결단 기운",
    gradientBg: "from-slate-200/90 via-sky-100/80 to-indigo-100/85",
    cardBgStyle:
      "linear-gradient(145deg, #e7edf5 0%, #f5f7fb 45%, #d6e7fa 100%)",
    accentColor: "#475569",
    badgeBg: "bg-[#475569] text-white",
    barColor: "from-[#475569] to-[#64748b]",
    goldPrimary: "#b59449",
    goldSecondary: "#7a6636",
    textOnCard: "#111b2e",
    subTextOnCard: "#3d4d6b",
    isDarkCard: false,
  },
  water: {
    key: "water",
    nameKo: "수(水)",
    hanja: "水",
    auraLabel: "미드나잇 인디고 · 바이올렛 오라",
    guardianName: "현무(玄武)의 지혜 기운",
    gradientBg: "from-indigo-300/85 via-purple-200/80 to-slate-300/85",
    cardBgStyle:
      "linear-gradient(145deg, #1b1f44 0%, #2d255b 48%, #472d6e 100%)",
    accentColor: "#1d4ed8",
    badgeBg: "bg-[#1d4ed8] text-white",
    barColor: "from-[#1d4ed8] to-[#3b82f6]",
    goldPrimary: "#f0d285",
    goldSecondary: "#c49c42",
    textOnCard: "#f8f5ff",
    subTextOnCard: "#cbc3e8",
    isDarkCard: true,
  },
};

const STEMS_ORDER = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
const BRANCHES_ORDER = [
  "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
] as const;

// 2000-01-01 (Gregorian) = 戊午 (stem 4, branch 6); continuous 60-day cycle
const GANZHI_EPOCH_UTC_MS = Date.UTC(2000, 0, 1);
const GANZHI_EPOCH_STEM_IDX = 4;
const GANZHI_EPOCH_BRANCH_IDX = 6;

const HANJA_TO_HANGUL: Record<string, string> = {
  甲: "갑", 乙: "을", 丙: "병", 丁: "정", 戊: "무",
  己: "기", 庚: "경", 辛: "신", 壬: "임", 癸: "계",
  子: "자", 丑: "축", 寅: "인", 卯: "묘", 辰: "진", 巳: "사",
  午: "오", 未: "미", 申: "신", 酉: "유", 戌: "술", 亥: "해",
};

const CHAR_ELEMENT_MAP: Record<string, ElementKey> = {
  甲: "wood", 乙: "wood",
  丙: "fire", 丁: "fire",
  戊: "earth", 己: "earth",
  庚: "metal", 辛: "metal",
  壬: "water", 癸: "water",
  寅: "wood", 卯: "wood",
  巳: "fire", 午: "fire",
  辰: "earth", 戌: "earth", 丑: "earth", 未: "earth",
  申: "metal", 酉: "metal",
  亥: "water", 子: "water",
};

const STEM_POLARITY: Record<string, "yang" | "yin"> = {
  甲: "yang", 乙: "yin",
  丙: "yang", 丁: "yin",
  戊: "yang", 己: "yin",
  庚: "yang", 辛: "yin",
  壬: "yang", 癸: "yin",
};

const LUCKY_DIRECTION_BY_ELEMENT: Record<ElementKey, string> = {
  wood: "동쪽(東)",
  fire: "남쪽(南)",
  earth: "중앙 · 남서쪽",
  metal: "서쪽(西)",
  water: "북쪽(北)",
};

const GENERATES: Record<ElementKey, ElementKey> = {
  wood: "fire",
  fire: "earth",
  earth: "metal",
  metal: "water",
  water: "wood",
};

const CONTROLS: Record<ElementKey, ElementKey> = {
  wood: "earth",
  earth: "water",
  water: "fire",
  fire: "metal",
  metal: "wood",
};

export const CLASH_PAIRS = new Set([
  "子午", "午子", "丑未", "未丑", "寅申", "申寅",
  "卯酉", "酉卯", "辰戌", "戌辰", "巳亥", "亥巳",
]);

export const HARMONY_PAIRS = new Set([
  "子丑", "丑子", "寅亥", "亥寅", "卯戌", "戌卯",
  "辰酉", "酉辰", "巳申", "申巳", "午未", "未午",
]);

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pick<T>(arr: T[], seed: number, offset = 0): T {
  return arr[(seed + offset) % arr.length];
}

function toHangul(hanja: string): string {
  return hanja
    .split("")
    .map((ch) => HANJA_TO_HANGUL[ch] ?? ch)
    .join("");
}

/**
 * 순수 60갑자 일진 산술 계산 (lunar-javascript 의존성 제거, 1950~2050 전 일자 100% 일치)
 */
export function getDayGanZhiHanja(year: number, month: number, day: number): string {
  const days = Math.round((Date.UTC(year, month - 1, day) - GANZHI_EPOCH_UTC_MS) / 86400000);
  const stemIdx = (((GANZHI_EPOCH_STEM_IDX + days) % 10) + 10) % 10;
  const branchIdx = (((GANZHI_EPOCH_BRANCH_IDX + days) % 12) + 12) % 12;
  return `${STEMS_ORDER[stemIdx]}${BRANCHES_ORDER[branchIdx]}`;
}

export function getTodayKstInfo(targetDate?: Date) {
  const kstMs = (targetDate ? targetDate.getTime() : Date.now()) + 9 * 60 * 60 * 1000;
  const kst = new Date(kstMs);
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  const day = kst.getUTCDate();
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  const weekday = weekdays[kst.getUTCDay()];
  const ganZhiHanja = getDayGanZhiHanja(year, month, day);
  return {
    dateLabel: `${year}년 ${month}월 ${day}일 (${weekday})`,
    dateKey: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    ganZhiHanja,
    ganZhiHangul: toHangul(ganZhiHanja),
  };
}

function getTenGodRelation(dayStem: string, otherStem: string): {
  name: string;
  badge: string;
  biasScore: number;
  summaryTone: "push" | "wealth" | "pressure" | "support" | "peer";
} {
  const myEl = CHAR_ELEMENT_MAP[dayStem] ?? "fire";
  const otherEl = CHAR_ELEMENT_MAP[otherStem] ?? "earth";
  const myPol = STEM_POLARITY[dayStem] ?? "yang";
  const otherPol = STEM_POLARITY[otherStem] ?? "yang";
  const samePol = myPol === otherPol;

  if (myEl === otherEl) {
    return samePol
      ? { name: "비견(比肩)", badge: "비견 · 마이웨이 승부", biasScore: 3, summaryTone: "peer" }
      : { name: "겁재(劫財)", badge: "겁재 · 지갑 방어 필수", biasScore: -4, summaryTone: "peer" };
  }
  if (GENERATES[myEl] === otherEl) {
    return samePol
      ? { name: "식신(食神)", badge: "식신 · 실행력·복록 상승", biasScore: 10, summaryTone: "push" }
      : { name: "상관(傷官)", badge: "상관 · 사이다 직언주의", biasScore: 4, summaryTone: "push" };
  }
  if (CONTROLS[myEl] === otherEl) {
    return samePol
      ? { name: "편재(偏財)", badge: "편재 · 뜻밖의 횡재·기회", biasScore: 11, summaryTone: "wealth" }
      : { name: "정재(正財)", badge: "정재 · 실속·결제운 상승", biasScore: 9, summaryTone: "wealth" };
  }
  if (CONTROLS[otherEl] === myEl) {
    return samePol
      ? { name: "편관(偏官)", badge: "편관 · 압박 돌파 미션", biasScore: -5, summaryTone: "pressure" }
      : { name: "정관(正官)", badge: "정관 · 인정·신뢰 획득", biasScore: 7, summaryTone: "pressure" };
  }
  return samePol
    ? { name: "편인(偏印)", badge: "편인 · 직감·예지력 만렙", biasScore: 5, summaryTone: "support" }
    : { name: "정인(正印)", badge: "정인 · 귀인·문서 합격운", biasScore: 10, summaryTone: "support" };
}

export function calculateTodayFortune(
  input: SajuInput,
  dayMasterHanja: string,
  dayBranchHanja: string,
  weakestElement: ElementKey,
  targetDate?: Date
): TodayFortuneReport {
  const cleanName = input.name.trim() || "익명";
  const today = getTodayKstInfo(targetDate);
  const tStem = today.ganZhiHanja[0] || "戊";
  const tBranch = today.ganZhiHanja[1] || "申";
  const tenGod = getTenGodRelation(dayMasterHanja, tStem);

  const pair = `${dayBranchHanja}${tBranch}`;
  const isClash = CLASH_PAIRS.has(pair);
  const isHarmony = HARMONY_PAIRS.has(pair);

  const dailySeed = hashSeed(`${cleanName}|${input.birthDate}|${today.dateKey}|${today.ganZhiHanja}`);
  const branchBonus = isHarmony ? 14 : isClash ? -20 : 0;
  const dailyJitter = (dailySeed % 41) - 20;
  const score = Math.min(
    100,
    Math.max(1, Math.round(56 + tenGod.biasScore * 2 + branchBonus + dailyJitter))
  );

  const branchTag = isHarmony ? "일지 합(合)" : isClash ? "일지 충(沖)" : "안정 흐름";
  const relationBadge = `${tenGod.badge} · ${branchTag}`;

  const headlinesByTone: Record<typeof tenGod.summaryTone, string[]> = {
    wealth: [
      `오늘 ${today.ganZhiHangul}일진은 ${cleanName}님에게 돈과 기회가 먼저 줄 서는 실속형 데이입니다.`,
      `움직이는 만큼 바로 숫자로 돌아오는 날! 망설이던 결제·협상을 오늘 끝내는 게 이득입니다.`,
    ],
    push: [
      `아이디어와 말발이 칼날처럼 서는 날. 단, 지나치게 직설적으로 말하면 분위기가 얼 수 있으니 완급 조절하세요.`,
      `미뤄둔 일 처리 속도가 평소 2배로 붙는 날! 오전 안에 핵심 메일·제안을 먼저 던지세요.`,
    ],
    support: [
      `혼자 끙끙대던 문제에 의외의 귀인이나 딱 맞는 해결 힌트가 톡 떨어지는 날입니다.`,
      `서두르기보다 판을 정리하고 문서·조건을 챙길수록 내 편이 늘어나는 하루입니다.`,
    ],
    pressure: [
      `주변 요구나 돌발 변수로 신경 쓰일 수 있지만, 정공법으로 깔끔히 처리하면 평판이 수직 상승합니다.`,
      `감정적으로 맞서기보다 데이터·팩트 1장 들고 조용히 누르면 상대를 100% 제압하는 날입니다.`,
    ],
    peer: [
      `내 페이스를 지키면 90점, 남과 비교하며 조급해지면 지출만 늘어나는 호불호 명확한 하루입니다.`,
      `비슷한 사람들과 경쟁·부딪힘이 생길 수 있으니 내 패는 마지막까지 숨기는 게 상책입니다.`,
    ],
  };

  const headline = isClash
    ? `오늘은 ${today.ganZhiHangul}일진과 일지가 부딪히는 날! 급발진 답장·충동 결제만 피하면 오히려 반전이 터집니다.`
    : pick(headlinesByTone[tenGod.summaryTone], dailySeed, 1);

  const morningPool = [
    "오전엔 톡·메일 답장을 바로 하지 말고 10분 템포를 늦추세요. 먼저 움직이는 쪽이 패를 들킵니다.",
    "출근/기상 직후 할 일 3개만 우선순위로 묶어두면 오전 컨디션과 일 처리 효율이 최상으로 올라갑니다.",
    "오전 중 예상치 못한 연락이나 일정 변경이 들어올 수 있으나 오히려 유리한 방향으로 꺾입니다.",
  ];
  const afternoonPool = [
    "오후 1~4시가 오늘의 골든타임. 미뤄뒀던 제안·요청·금전 정산은 이 시간대에 밀어붙이세요.",
    "점심 이후 집중력이 잠시 흔들릴 수 있으니 15분 산책이나 따뜻한 차 한 잔으로 과열을 식히세요.",
    "오후엔 남 부탁 들어주느라 내 일 밀리기 딱 좋습니다. 정중하지만 단호하게 일정 선을 그으세요.",
  ];
  const eveningPool = [
    "저녁엔 기분 풀기용 충동 쇼핑·배달 폭식을 조심! 내일 쓸 체력을 아껴두는 게 돈 버는 길입니다.",
    "퇴근 후 지인과의 가벼운 대화나 우연한 정보 속에서 꽤 쓸만한 꿀팁 하나를 건지게 됩니다.",
    "밤 10시 이후엔 감정 스위치가 예민해지니 연애·관계 관련 중대 대화는 내일로 미루세요.",
  ];

  const makeSignal = (
    offset: number,
    goodLabels: string[],
    cautionLabels: string[],
    goodText: string,
    cautionText: string,
    warnText: string
  ): TodaySignalItem => {
    const val = score + ((dailySeed >> offset) % 17) - 8;
    if (val >= 78) return { label: pick(goodLabels, dailySeed, offset), tone: "good", summary: goodText };
    if (val >= 62) return { label: pick(cautionLabels, dailySeed, offset), tone: "caution", summary: cautionText };
    return { label: "방어 모드", tone: "warn", summary: warnText };
  };

  const luckyTimes = ["오전 10:30 ~ 12:00", "오후 13:30 ~ 15:30", "오후 16:00 ~ 17:30", "저녁 19:30 ~ 21:00"];
  const avoidPool = [
    "기분 탓에 장바구니 결제 버튼 바로 누르기",
    "단톡방·회의에서 남 실수 즉석 지적하기",
    "확인 안 된 정보만 믿고 바로 약속·계약 잡기",
    "새벽까지 스마트폰 보며 과거 후회 곱씹기",
  ];

  return {
    dateLabel: today.dateLabel,
    todayGanZhiHangul: today.ganZhiHangul,
    todayGanZhiHanja: today.ganZhiHanja,
    relationBadge,
    score,
    headline,
    timeFlow: {
      morning: pick(morningPool, dailySeed, 2),
      afternoon: pick(afternoonPool, dailySeed, 3),
      evening: pick(eveningPool, dailySeed, 4),
    },
    signals: {
      wealth: makeSignal(
        2,
        ["횡재·실속", "수익 청신호"],
        ["현상 유지", "소지출 주의"],
        "작은 보너스·할인·정산 이득이 따르는 날. 필요한 실속 소비는 OK.",
        "큰 돈 나갈 일은 없으나 커피·택시·구독 누수가 은근히 큽니다.",
        "충동 지출·보증·투자 입금은 오늘 하루 무조건 일시 정지하세요."
      ),
      love: makeSignal(
        4,
        ["매력 UP", "호감 상승"],
        ["밀당 온도차", "눈치게임"],
        "자연스러운 한마디가 상대 마음을 훅 당기는 날. 먼저 가볍게 톡 보내보세요.",
        "내 기분이 말투에 묻어 오해를 살 수 있으니 이모티콘 하나 더 붙이세요.",
        "자존심 싸움으로 말꼬리 잡기 쉬운 날. 오늘은 한 발 물러서는 게 승자입니다."
      ),
      work: makeSignal(
        6,
        ["일잘러 각성", "인정 획득"],
        ["무난한 루틴", "꼼꼼 체크"],
        "막혔던 일의 핵심을 짚어내 상사·클라이언트 호평을 끌어내는 흐름입니다.",
        "속도보다 실수 방지가 우선! 보낸 파일·숫자 한 번 더 검수하세요.",
        "남의 업무 덤터기 쓰기 딱 좋은 날. 안 되는 건 일찍 불가능하다고 말하세요."
      ),
      condition: makeSignal(
        8,
        ["텐션 최상", "회복 탄력"],
        ["수분·휴식", "눈·어깨 주의"],
        "몸과 머리가 가볍고 직감이 잘 맞아떨어집니다. 가벼운 유산소 강추.",
        "카페인 과다로 오후 후반 급격히 방전될 수 있으니 물 챙겨 마시세요.",
        "수면 부족·예민함 경보. 오늘 밤은 무조건 디지털 디톡스 후 일찍 눕기!"
      ),
    },
    luckyTime: pick(luckyTimes, dailySeed, 5),
    luckyDirection: LUCKY_DIRECTION_BY_ELEMENT[weakestElement],
    avoidAction: pick(avoidPool, dailySeed, 7),
  };
}
