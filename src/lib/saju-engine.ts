import { Solar } from "lunar-javascript";
import { withParticle } from "./korean";
import {
  applyTrueSolarTime,
  BIRTH_REGION_OPTIONS,
  REGION_CORRECTION_MINUTES,
  resolveEightCharFromBirth,
} from "./solar-time";
import {
  BENCHMARK_REVIEWS,
  BIRTH_HOUR_OPTIONS,
  CLASH_PAIRS,
  CORE_SEVEN_MENUS,
  ELEMENT_THEMES,
  MENU_ITEMS,
  WORRY_OPTIONS,
  calculateTodayFortune,
  getKst23ResetCycleKey,
  getNext23KstCountdown,
  getTodayKstInfo,
  toShortCardFact,
} from "./saju-constants";
import type {
  CalendarType,
  CompatibilityReport,
  DaeunDecadeItem,
  DailyCatcherDraw,
  ElementKey,
  ElementStat,
  ExamReport,
  LoveReport,
  MenuCategory,
  MonthlyScore,
  PillarInfo,
  SajuInput,
  SajuReport,
  SavedSajuProfile,
  TaekilDateItem,
  WorryTopic,
  YeonunYearItem,
} from "./saju-types";

export {
  BIRTH_REGION_OPTIONS,
  REGION_CORRECTION_MINUTES,
  applyTrueSolarTime,
  MENU_ITEMS,
  CORE_SEVEN_MENUS,
  BENCHMARK_REVIEWS,
  getKst23ResetCycleKey,
  getNext23KstCountdown,
  BIRTH_HOUR_OPTIONS,
  WORRY_OPTIONS,
  toShortCardFact,
  ELEMENT_THEMES,
  calculateTodayFortune,
};

const HANJA_TO_HANGUL: Record<string, string> = {
  // 천간
  甲: "갑", 乙: "을", 丙: "병", 丁: "정", 戊: "무",
  己: "기", 庚: "경", 辛: "신", 壬: "임", 癸: "계",
  // 지지
  子: "자", 丑: "축", 寅: "인", 卯: "묘", 辰: "진", 巳: "사",
  午: "오", 未: "미", 申: "신", 酉: "유", 戌: "술", 亥: "해",
};

const CHAR_ELEMENT_MAP: Record<string, ElementKey> = {
  // 천간 오행
  甲: "wood", 乙: "wood",
  丙: "fire", 丁: "fire",
  戊: "earth", 己: "earth",
  庚: "metal", 辛: "metal",
  壬: "water", 癸: "water",
  // 지지 오행
  寅: "wood", 卯: "wood",
  巳: "fire", 午: "fire",
  辰: "earth", 戌: "earth", 丑: "earth", 未: "earth",
  申: "metal", 酉: "metal",
  亥: "water", 子: "water",
};

export function getDayMasterElement(
  dayMasterHanja?: string | null,
  fallback: ElementKey = "wood"
): ElementKey {
  if (dayMasterHanja && CHAR_ELEMENT_MAP[dayMasterHanja]) {
    return CHAR_ELEMENT_MAP[dayMasterHanja];
  }
  return fallback;
}

const ELEMENT_META: Record<ElementKey, { nameKo: string; hanja: string }> = {
  wood: { nameKo: "목", hanja: "木" },
  fire: { nameKo: "화", hanja: "火" },
  earth: { nameKo: "토", hanja: "土" },
  metal: { nameKo: "금", hanja: "金" },
  water: { nameKo: "수", hanja: "水" },
};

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

function calculatePillars(input: SajuInput): {
  ec: ReturnType<typeof resolveEightCharFromBirth>["ec"];
  pillars: PillarInfo[];
  dayMasterHanja: string;
  dayMasterHangul: string;
  dayBranchHanja: string;
  dayBranchHangul: string;
  elements: ElementStat[];
  dominantElement: ElementKey;
  weakestElement: ElementKey;
} {
  const { ec, isHourUnknown } = resolveEightCharFromBirth({
    birthDate: input.birthDate,
    calendarType: input.calendarType,
    birthTime: input.birthHour,
    birthRegion: input.birthRegion,
  });

  const rawPillars = [
    { label: "시주", hanja: isHourUnknown ? "미상" : ec.getTime() },
    { label: "일주", hanja: ec.getDay() },
    { label: "월주", hanja: ec.getMonth() },
    { label: "연주", hanja: ec.getYear() },
  ];

  const counts: Record<ElementKey, number> = {
    wood: 0,
    fire: 0,
    earth: 0,
    metal: 0,
    water: 0,
  };

  const pillars: PillarInfo[] = rawPillars.map((p) => {
    if (p.hanja === "미상") {
      return {
        label: p.label,
        hanja: "未詳",
        hangul: "미상",
        stemElement: "earth",
        branchElement: "earth",
      };
    }
    const stem = p.hanja[0];
    const branch = p.hanja[1];
    const stemEl = CHAR_ELEMENT_MAP[stem] ?? "earth";
    const branchEl = CHAR_ELEMENT_MAP[branch] ?? "earth";
    // 일간(본원)에 가중치 1.4, 월지(계절 기운)에 가중치 1.3 부여해 실전 사주 강약과 유사하게 반영
    counts[stemEl] += p.label === "일주" ? 1.4 : 1;
    counts[branchEl] += p.label === "월주" ? 1.3 : 1;

    return {
      label: p.label,
      hanja: p.hanja,
      hangul: toHangul(p.hanja),
      stemElement: stemEl,
      branchElement: branchEl,
    };
  });

  const total = Object.values(counts).reduce((acc, v) => acc + v, 0) || 1;
  const keys: ElementKey[] = ["wood", "fire", "earth", "metal", "water"];

  const rawPercentages = keys.map((k) => ({
    key: k,
    exact: (counts[k] / total) * 100,
    count: Math.round(counts[k] * 10) / 10,
  }));

  // 합계 100% 보정
  let sumFloor = 0;
  const floored = rawPercentages.map((item) => {
    const f = Math.floor(item.exact);
    sumFloor += f;
    return { ...item, floor: f, rem: item.exact - f };
  });
  const remainder = 100 - sumFloor;
  const sortedByRem = [...floored].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remainder; i++) {
    sortedByRem[i].floor += 1;
  }

  const elements: ElementStat[] = keys.map((k) => {
    const found = sortedByRem.find((x) => x.key === k)!;
    return {
      key: k,
      nameKo: ELEMENT_META[k].nameKo,
      hanja: ELEMENT_META[k].hanja,
      percentage: found.floor,
      count: found.count,
    };
  });

  const sortedByStrength = [...elements].sort((a, b) => b.percentage - a.percentage);
  const dominantElement = sortedByStrength[0].key;
  const weakestElement = sortedByStrength[sortedByStrength.length - 1].key;

  const dayHanja = ec.getDay()[0] || "丙";
  const dayBranchHanja = ec.getDay()[1] || "午";

  return {
    ec,
    pillars,
    dayMasterHanja: dayHanja,
    dayMasterHangul: HANJA_TO_HANGUL[dayHanja] ?? "병",
    dayBranchHanja,
    dayBranchHangul: HANJA_TO_HANGUL[dayBranchHanja] ?? "오",
    elements,
    dominantElement,
    weakestElement,
  };
}

const ONE_LINE_FACTS: Record<ElementKey, Record<WorryTopic, string[]>> = {
  wood: {
    wealth: [
      "아이디어는 대박인데 실행 직전에 남 좋은 일만 시키는 팔자",
      "돈은 잘 버는데 '가치 소비'라는 명분으로 통장이 텅 비는 타입",
    ],
    love: [
      "상대방 성장시켜주다 정작 본인은 지쳐서 손절 치는 연애 패턴",
      "다정한 척하지만 선 넘으면 0.1초 만에 마음의 문 닫는 철벽러",
    ],
    career: [
      "남 밑에서 시키는 일만 하면 3년 안에 번아웃 와서 사표 쓰는 기질",
      "기획력·추진력은 상위 5%인데 정치질에 휘말려 손해 보는 타입",
    ],
    relationship: [
      "속으로 다 참다가 한 번 터지면 상대가 꼼짝 못 하게 정곡을 찌르는 스타일",
      "만만한 호구로 보이기 싫어서 괜히 센 척하다 피곤해지는 팔자",
    ],
    health: [
      "체력은 이미 방전인데 오기와 카페인으로 버티다 한 번에 눕는 팔자",
      "화병과 눈·어깨 뭉침을 달고 살면서 '아직 괜찮아'로 버티는 고집불통",
    ],
  },
  fire: {
    wealth: [
      "기분 좋으면 지갑부터 열고, 스트레스 받으면 결제부터 누르는 팔자",
      "한 방 크게 벌 운은 넘치는데 현금으로 묶어두지 않으면 다 새는 구조",
    ],
    love: [
      "금사빠에 올인하다가 상대가 식는 순간 혼자 화상 입는 연애 스타일",
      "매력은 넘쳐서 꼬이는 사람은 많은데 정작 내 속을 채워줄 사람은 1%",
    ],
    career: [
      "주목받는 무대 체질이라 묵묵한 실무만 시키면 재능 썩는 타입",
      "시작할 땐 불도저인데 6개월만 지나면 흥미 떨어져서 이직 고민하는 팔자",
    ],
    relationship: [
      "표정 관리가 0%라 싫은 사람 앞에서도 얼굴에 다 티 나서 손해 보는 타입",
      "화려한 인맥은 넓은데 막상 새벽 2시에 전화할 진짜 내 편은 두 명뿐",
    ],
    health: [
      "낮엔 텐션 폭발하다가 밤 12시만 넘으면 불면증·과열로 뇌가 안 꺼지는 타입",
      "심박수·혈압부터 수면 리듬까지 감정 기복에 몸이 그대로 망가지는 체질",
    ],
  },
  earth: {
    wealth: [
      "남들 코인·주식 쫓을 때 묵묵히 부동산·현금 흐름으로 결국 이기는 팔자",
      "안정 추구하다 대박 타이밍 두 번 놓칠 뻔한 신중파, 2027년엔 질러야 산다",
    ],
    love: [
      "연애를 사업 검토하듯 재다가 괜찮은 사람 다 놓치는 고집불통 타입",
      "한 번 내 사람이다 싶으면 끝까지 책임지다 오히려 상대가 당연하게 여기는 팔자",
    ],
    career: [
      "조직에서 '없으면 안 되는 핵심 실세'인데 막상 승진·보상은 남이 챙기는 구조",
      "버티는 힘은 최고지만 이미 썩은 동아줄도 의리 때문에 못 놓는 게 독",
    ],
    relationship: [
      "모든 사람 고민 다 들어주는 감정 쓰레기통 역할을 자처해서 병나는 타입",
      "겉으론 온화해 보여도 속으론 이미 손절 리스트 10명쯤 작성해 둔 냉혈한",
    ],
    health: [
      "스트레스 받으면 바로 위장·식도염·폭식으로 보복당하는 전형적 소화기 취약형",
      "생각이 너무 많아 밤에 야식 땡기고, 붓기와 만성 피로가 몸에 쌓이는 사주",
    ],
  },
  metal: {
    wealth: [
      "손익 계산은 귀신같은데 결정적인 순간에 자존심 때문에 돈 되는 제안을 차는 팔자",
      "소소한 지출은 칼같이 막으면서 체면 치레에 한 번에 크게 쓰는 타입",
    ],
    love: [
      "기준치가 너무 높아서 '저 정도면 괜찮지'가 절대 안 되는 깐깐한 연애관",
      "차도남·차도녀 포스 때문에 다가오는 사람이 쫄아서 도망가는 팔자",
    ],
    career: [
      "일은 제일 깔끔하게 잘하는데 직설적인 말투 때문에 상사 눈 밖에 나기 쉬운 타입",
      "전문직·프리랜서·독립 구조로 가야 몸값이 최소 2배 뛰는 칼잡이 사주",
    ],
    relationship: [
      "맞는 말만 골라 하는데 톤이 너무 차가워서 차도남·차도녀 소리 듣는 스타일",
      "앞뒤 다른 인간 극혐해서 스스로 인간관계 80%를 쳐내는 고독한 완벽주의자",
    ],
    health: [
      "예민함 MAX라 환절기 비염·피부 트러블·기관지염이 제일 먼저 찾아오는 체질",
      "긴장을 놓지 못해 목·승모근이 돌처럼 굳고 두통·대장 예민증으로 고생하는 타입",
    ],
  },
  water: {
    wealth: [
      "머리는 천재급인데 생각이 너무 많아 실행이 늦어 남이 먼저 돈 버는 걸 구경하는 타입",
      "정보력·눈치로 돈 버는 팔자라 2027년 흐름만 타면 횡재수 터지는 구조",
    ],
    love: [
      "상대방 속마음 다 읽고도 모른 척 맞춰주다 혼자 지쳐 잠수 이별하는 타입",
      "묘한 분위기와 섹시함이 무기인데 정작 본인은 속을 절대 안 보여주는 미스터리",
    ],
    career: [
      "단순 반복 업무는 질색, 전략·콘텐츠·기획·IT 쪽에서 판 깔아주면 날아다니는 뇌섹 기질",
      "겉으론 순응하는 척하지만 이미 머릿속엔 플랜 B·C·이직 시나리오까지 완비",
    ],
    relationship: [
      "적은 안 만드는데 그렇다고 속마음을 100% 여는 상대도 없는 외로운 전략가",
      "사람 마음을 꿰뚫어 봐서 오히려 인간관계에 환멸을 빨리 느끼는 팔자",
    ],
    health: [
      "물·햇빛 부족에 야행성 패턴이 겹쳐 부종·수족냉증·멘탈 방전이 반복되는 체질",
      "겉은 멀쩡해 보여도 호르몬·신장·생식기 피로가 조용히 누적되는 유리 체력",
    ],
  },
};

const TIER_LIST = [
  { tier: "TIER: SSR · 상위 3%", desc: "2027 정미년 대운 정중앙 적중" },
  { tier: "TIER: SR · 상위 8%", desc: "한 번 터지면 판을 뒤집는 기질" },
  { tier: "TIER: S · 상위 18%", desc: "실리와 타이밍만 잡으면 급상승" },
  { tier: "TIER: A · 상위 32%", desc: "든든한 내실과 대기만성 잠재력" },
];

const TALISMAN_MAP: Record<ElementKey, Omit<SajuReport["talisman"], "missingElement" | "missingElementKo">> = {
  wood: {
    luckyColor: "에메랄드 그린 & 올리브",
    luckyItem: "원목 액세서리, 관엽식물, 그린 계열 카드지갑",
    luckyDirection: "동쪽(東)",
    luckyNumber: 3,
    talismanTitle: "청룡 생기(生氣) 발아부",
    talismanMantra: "막힌 운을 뚫고 새로운 기회와 귀인을 불러들이는 성장의 기운",
  },
  fire: {
    luckyColor: "코랄 피치 & 샴페인 로즈",
    luckyItem: "캔들, 선글라스, 골드 포인트 주얼리",
    luckyDirection: "남쪽(南)",
    luckyNumber: 7,
    talismanTitle: "주작 명예(名譽) 점화부",
    talismanMantra: "식어가는 열정과 매력을 되살려 존재감과 인기를 끌어올리는 기운",
  },
  earth: {
    luckyColor: "웜 베이지 & 테라코타 골드",
    luckyItem: "도자기 머그컵, 가죽 벨트, 호박(Amber) 원석",
    luckyDirection: "중앙 · 남서쪽",
    luckyNumber: 5,
    talismanTitle: "황룡 재고(財庫) 수호부",
    talismanMantra: "새는 돈을 틀어막고 부동산·현금 자산을 단단히 고정하는 기운",
  },
  metal: {
    luckyColor: "실버 펄 & 아이스 화이트",
    luckyItem: "메탈 워치, 실버 링, 만년필",
    luckyDirection: "서쪽(西)",
    luckyNumber: 4,
    talismanTitle: "백호 결단(決斷) 파쇄부",
    talismanMantra: "우유부단함과 악연을 단칼에 끊어내고 승부수를 완성하는 기운",
  },
  water: {
    luckyColor: "미드나잇 네이비 & 바이올렛",
    luckyItem: "아쿠아마린 원석, 향수, 유리 물병",
    luckyDirection: "북쪽(北)",
    luckyNumber: 1,
    talismanTitle: "현무 지혜(智慧) 횡재부",
    talismanMantra: "구설수를 잠재우고 남보다 한 발 앞선 정보와 횡재수를 잡는 기운",
  },
};

interface StemTrait {
  symbol: string;
  polarity: "yang" | "yin";
  outerMask: string;
  innerDrive: string;
  moneyHabitAngle: string;
  relationTrigger: string;
  jeongMi2027Note: string;
}

const STEM_TRAITS: Record<string, StemTrait> = {
  甲: {
    symbol: "거목(巨木)",
    polarity: "yang",
    outerMask: "직진 본능을 숨긴 묵직한 개척자",
    innerDrive: "한 번 꽂히면 끝까지 자기 방식대로 밀어붙여야 직성이 풀리는 성격",
    moneyHabitAngle: "명분과 자존심이 걸리면 가격표를 안 보고 시원하게 긁어버리는 패턴",
    relationTrigger: "뒤에서 꼼수 부리거나 약속을 슬쩍 바꾸는 사람",
    jeongMi2027Note: "목생화(木生火) 상관 기운이 강해져 아이디어·표현력이 폭발하지만 말실수 경계",
  },
  乙: {
    symbol: "덩굴·화초",
    polarity: "yin",
    outerMask: "유연한 미소 뒤에 계산을 마친 전략가",
    innerDrive: "겉으론 져주는 척하지만 끝까지 살아남아 판을 먹는 끈기파",
    moneyHabitAngle: "푼돈은 꼼꼼히 아끼다가 분위기·감정에 취해 고가 소비로 한 방에 털리는 습관",
    relationTrigger: "은근히 자기 말만 맞다고 가르치려 드는 꼰대 성향",
    jeongMi2027Note: "정화(丁火) 식신이 살아나 브랜딩·부업·인맥 수익이 열리는 해",
  },
  丙: {
    symbol: "태양",
    polarity: "yang",
    outerMask: "숨겨도 티가 나는 에너지 센터",
    innerDrive: "주목받지 못하는 자리에선 10분도 못 버티고 시들어버리는 열정 체질",
    moneyHabitAngle: "기분 좋으면 한턱 쏘고 우울하면 플렉스로 기분 전환하는 감정 결제 루프",
    relationTrigger: "내 열정에 찬물 끼얹거나 매사에 부정적으로 깎아내리는 사람",
    jeongMi2027Note: "겁재·화기 과열 구간이라 동업·보증·충동 투자만 막아도 절반은 성공",
  },
  丁: {
    symbol: "촛불·등불",
    polarity: "yin",
    outerMask: "조용해 보이지만 속내는 불타는 디테일 장인",
    innerDrive: "작은 뉘앙스 하나도 다 읽고 혼자 밤새 곱씹는 초고감도 레이더",
    moneyHabitAngle: "특정 취향·디바이스·자기계발에 꽂히면 한도 없이 몰빵하는 소비",
    relationTrigger: "예의 없이 선 넘으면서 '장난인데 왜 예민해?'라고 하는 타입",
    jeongMi2027Note: "정미년 천간과 동일 기운이 겹쳐 라이벌 경쟁·몸값 재평가 승부수 발생",
  },
  戊: {
    symbol: "태산(泰山)",
    polarity: "yang",
    outerMask: "웬만한 변수엔 꿈쩍도 안 하는 바위 가면",
    innerDrive: "속으론 불안해도 절대 약한 모습 안 보이고 혼자 짊어지는 대장 기질",
    moneyHabitAngle: "평소엔 굳게 닫혀 있다가 '가족·내 사람' 명분 앞엔 통장 비밀번호까지 여는 스타일",
    relationTrigger: "책임감 없이 일 벌려놓고 나한테 뒷수습 떠넘기는 무임승차러",
    jeongMi2027Note: "화생토(火生土) 인성이 밀어주니 부동산·자격증·문서 계약에서 큰 결실",
  },
  己: {
    symbol: "옥토·정원",
    polarity: "yin",
    outerMask: "만만해 보이지만 속셈이 가장 치밀한 실리파",
    innerDrive: "모든 변수를 엑셀처럼 정리한 뒤에야 겨우 발을 떼는 신중파",
    moneyHabitAngle: "잔잔한 배달·구독·소소한 생활 누수가 눈덩이처럼 불어나 현금을 갉아먹는 구조",
    relationTrigger: "내 배려를 권리로 착각하고 점점 무리한 부탁을 늘리는 사람",
    jeongMi2027Note: "문서·학업·자격·전문성 인증 운이 열려 커리어 껍질을 깨기 좋은 흐름",
  },
  庚: {
    symbol: "원석·강철",
    polarity: "yang",
    outerMask: "타협 없는 기준을 세워둔 차가운 승부사",
    innerDrive: "내가 옳다고 믿는 원칙이 무너지면 인간관계도 당장 잘라내는 결단력",
    moneyHabitAngle: "가성비 따지다 정작 큰 판에서 자존심 때문에 실속 있는 제안을 거절하는 경향",
    relationTrigger: "핑계 대며 본질을 흐리고 결론을 미루는 우유부단한 상대",
    jeongMi2027Note: "화극금(火克金) 정관 압박이 강해 조직 내 승진·책임 확대 또는 이직 갈림길",
  },
  辛: {
    symbol: "보석·세공 칼날",
    polarity: "yin",
    outerMask: "세련된 취향 뒤에 1mm의 흠집도 못 참는 완벽주의",
    innerDrive: "남들 기준엔 충분해도 내 기준에 안 차면 스스로를 깎아먹는 예민함",
    moneyHabitAngle: "스트레스 풀이용 미용·패션·인테리어·감성 소비에서 월급의 25%가 증발",
    relationTrigger: "무신경하고 촌스러운 태도로 내 자존심을 은근히 긁는 사람",
    jeongMi2027Note: "정미년 불길이 보석을 단련하는 해라 실력 검증·브랜드 가치 급상승",
  },
  壬: {
    symbol: "대하·바다",
    polarity: "yang",
    outerMask: "어디로 튈지 모르는 유쾌한 속물 천재",
    innerDrive: "고여 있으면 썩는 체질이라 끊임없이 새 판·새 정보·이직 기회를 탐색",
    moneyHabitAngle: "수익원 하나에 만족 못 하고 레버리지·신사업·투자에 흩뿌리다 현금 동맥경화",
    relationTrigger: "작은 규칙으로 나를 가두고 통제하려 드는 마이크로매니저",
    jeongMi2027Note: "수극화(水克火) 재물성이 정면으로 들어와 큰돈이 오가는 대형 프로젝트 승부",
  },
  癸: {
    symbol: "봄비·이슬",
    polarity: "yin",
    outerMask: "순해 보이지만 사람 속을 다 꿰뚫어 보는 관찰자",
    innerDrive: "상황 파악은 1등인데 머릿속 시뮬레이션이 너무 길어 타이밍을 놓치기 쉬움",
    moneyHabitAngle: "미래 불안에 저축하면서도 정작 검증 안 된 지인 추천에 흔들려 목돈 유출",
    relationTrigger: "앞에선 웃고 뒤에선 계산기 두드리는 이중적인 인간",
    jeongMi2027Note: "정재·편재 기운과 만나 현금 흐름이 다각화되는 대신 체력 안배가 핵심",
  },
};

interface BranchTrait {
  nameKo: string;
  innerEngine: string;
  jeongMiRelationBadge: string;
  jeongMiImpact: string;
  dangerMonthOffset: number;
  windfallStyle: string;
}

const BRANCH_TRAITS: Record<string, BranchTrait> = {
  子: {
    nameKo: "자수(子)",
    innerEngine: "속내를 절대 쉽게 안 열고 밤에 혼자 작전을 짜는 치밀함",
    jeongMiRelationBadge: "자미 원진(子未怨嗔)",
    jeongMiImpact: "믿었던 지인·연인·동료와 감정의 앙금이 폭발해 인간관계 재편이 일어납니다.",
    dangerMonthOffset: 7,
    windfallStyle: "비공개 정보·데이터·혼자 묵묵히 쌓은 세컨드 파이프라인",
  },
  丑: {
    nameKo: "축토(丑)",
    innerEngine: "한 번 버티기로 마음먹으면 몇 년이고 참고 때를 기다리는 뚝심",
    jeongMiRelationBadge: "축미충(丑未沖)",
    jeongMiImpact: "직장·주거·계약에서 정면 충돌이 걸려 판을 갈아엎어야 직성이 풀립니다.",
    dangerMonthOffset: 4,
    windfallStyle: "이사·이직·포지션 전환 등 환경 리셋 직후 들어오는 보상금",
  },
  寅: {
    nameKo: "인목(寅)",
    innerEngine: "가만히 있으면 병나는 추진력, 새 판을 깔아야 살아나는 승부욕",
    jeongMiRelationBadge: "목화 통명(木火通明)",
    jeongMiImpact: "아이디어가 바로 돈과 스카우트 제안으로 연결되지만 과속 리스크가 큽니다.",
    dangerMonthOffset: 8,
    windfallStyle: "신규 런칭·기획 주도권 확보·팀 리딩 성과급",
  },
  卯: {
    nameKo: "묘목(卯)",
    innerEngine: "눈치와 감각이 9단이라 트렌드·사람 마음을 먼저 읽는 센스",
    jeongMiRelationBadge: "묘미 반합(卯未半合)",
    jeongMiImpact: "외부 귀인과 손잡고 판이 커지지만 조건을 문서화 안 하면 뒷탈이 납니다.",
    dangerMonthOffset: 9,
    windfallStyle: "콜라보·커뮤니티·브랜드 협업 수익",
  },
  辰: {
    nameKo: "진토(辰)",
    innerEngine: "겉으론 쿨해 보여도 스케일 큰 야망을 품고 타이밍을 노리는 배포",
    jeongMiRelationBadge: "화개 재고(華蓋財庫)",
    jeongMiImpact: "오래 묵힌 자산·경력 창고가 열리지만 쓸데없는 자존심 싸움을 조심해야 합니다.",
    dangerMonthOffset: 10,
    windfallStyle: "기존 포트폴리오 재평가·자산 리밸런싱 차익",
  },
  巳: {
    nameKo: "사화(巳)",
    innerEngine: "계산이 빠르고 표정 변화 없이 손익을 정확히 가르는 승부사 본능",
    jeongMiRelationBadge: "사오미 방합(巳午未)",
    jeongMiImpact: "활동 반경과 인맥이 폭발적으로 팽창하는 대신 돈·체력 소모가 극심해집니다.",
    dangerMonthOffset: 5,
    windfallStyle: "영업·협상·빠른 실행력으로 낚아채는 단기 고수익 딜",
  },
  午: {
    nameKo: "오화(午)",
    innerEngine: "체면과 자존심이 꺾이면 손해를 보더라도 판을 뒤집는 화끈함",
    jeongMiRelationBadge: "오미육합(午未六合)",
    jeongMiImpact: "모든 시선과 기회가 집중되는 중심운이지만 감정 기복이 곧 지갑 손실로 이어집니다.",
    dangerMonthOffset: 6,
    windfallStyle: "퍼스널 브랜딩·주목도 상승에 따른 스카우트 및 인세",
  },
  未: {
    nameKo: "미토(未)",
    innerEngine: "겉으론 온화하고 수용적이지만 속엔 절대 안 꺾이는 고집의 핵",
    jeongMiRelationBadge: "복음·병존(未未)",
    jeongMiImpact: "내 주관이 두 배로 강해져 주변과 마찰이 생기고 건강·소화기 과부하가 옵니다.",
    dangerMonthOffset: 7,
    windfallStyle: "한 우물 전문성 심화·단골/기존 고객 기반 반복 수익",
  },
  申: {
    nameKo: "신금(申)",
    innerEngine: "상황 전환이 빠르고 꼼수·빈틈을 1초 만에 잡아내는 예리함",
    jeongMiRelationBadge: "화금 단련(火金鍛鍊)",
    jeongMiImpact: "압박이 거세질수록 실력이 검증돼 몸값이 뛰는 반면 번아웃 경계선이 아슬아슬합니다.",
    dangerMonthOffset: 3,
    windfallStyle: "기술·자격·솔루션 제공 기반 고단가 프리랜스·이직",
  },
  酉: {
    nameKo: "유금(酉)",
    innerEngine: "디테일 집착과 선 긋기 능력, 아닌 건 죽어도 아니라고 말하는 칼날",
    jeongMiRelationBadge: "조열 단련(燥熱鍛鍊)",
    jeongMiImpact: "감정적 말 한마디가 구설로 번지기 쉽지만, 일 처리 퀄리티 하나로 압승하는 해입니다.",
    dangerMonthOffset: 9,
    windfallStyle: "검증된 전문 영역·프리미엄 단가 인상",
  },
  戌: {
    nameKo: "술토(戌)",
    innerEngine: "한 번 내 사람이라 여기면 끝까지 의리를 지키는 묵직한 신의",
    jeongMiRelationBadge: "술미형(戌未刑)",
    jeongMiImpact: "계약서·세금·법적 문서나 믿었던 사람과의 시비가 걸리기 쉬워 확인이 필수입니다.",
    dangerMonthOffset: 10,
    windfallStyle: "계약 조건 재협상·지분·로열티 구조 설계",
  },
  亥: {
    nameKo: "해수(亥)",
    innerEngine: "속마음을 안 들키면서도 필요한 정보·사람은 귀신같이 끌어오는 흡입력",
    jeongMiRelationBadge: "해미 암합(亥未暗合)",
    jeongMiImpact: "남모르게 진행하던 사이드 프로젝트나 물밑 제안이 생각보다 크게 터집니다.",
    dangerMonthOffset: 11,
    windfallStyle: "조용히 키운 N잡·해외/온라인 채널·비대면 수익",
  },
};

const MISTAKE_ARCHETYPES: Array<{
  id: string;
  titleTemplate: (b: BranchTrait, domKo: string) => string;
  detailTemplate: (ctx: {
    name: string;
    dayIlju: string;
    domKo: string;
    weakKo: string;
    stemTrait: StemTrait;
    branchTrait: BranchTrait;
    month: number;
    worryLabel: string;
  }) => string;
  ruleTemplate: (month: number, branchTrait: BranchTrait) => string;
}> = [
  {
    id: "impulse_deal",
    titleTemplate: (b) => `${b.jeongMiRelationBadge} 발동 · 지인발 달콤한 제안 & 계약 오판`,
    detailTemplate: ({ name, dayIlju, domKo, stemTrait, branchTrait, month }) =>
      `${name}님(${dayIlju} 일주)은 평소엔 ${stemTrait.outerMask} 면모로 실수를 안 하지만, 2027년 ${month}월 전후 ${branchTrait.jeongMiRelationBadge} 압력이 걸리면 판단 브레이크가 순간 풀립니다. 특히 ${domKo} 기운이 과열되며 '이번만 예외로 믿어보자'고 넘긴 동업·투자·금전 거래가 연말까지 발목을 잡을 위험이 큽니다.`,
    ruleTemplate: (month) =>
      `2027년 ${month}월에는 '지인 추천·단독 특가·마감 임박' 3가지 키워드가 붙은 제안은 무조건 72시간 숙려 후 서명하세요.`,
  },
  {
    id: "pride_burn",
    titleTemplate: (b, domKo) => `${domKo} 과부하 · 자존심 때문에 먼저 던지는 이별·사표`,
    detailTemplate: ({ name, dayIlju, stemTrait, branchTrait, month, worryLabel }) =>
      `${dayIlju} 일주를 타고난 ${name}님은 겉으론 차분해도 ${stemTrait.innerDrive}. 2027년 ${month}월엔 ${branchTrait.jeongMiImpact} 특히 ${worryLabel} 영역에서 상대방의 무례한 한마디에 홧김으로 판을 엎으면, 유리했던 협상 카드까지 내 손으로 버리는 꼴이 됩니다.`,
    ruleTemplate: (month) =>
      `${month}월 한 달 동안은 밤 10시 이후 카톡 장문 답장, 즉시 퇴사 통보, 감정적 손절 선언을 절대 금지하세요.`,
  },
  {
    id: "mouth_rumor",
    titleTemplate: () => `구설·말실수 주의보 · 무심코 내뱉은 솔직함이 독이 되는 달`,
    detailTemplate: ({ name, dayIlju, domKo, weakKo, branchTrait, month }) =>
      `${name}님의 ${dayIlju} 원국은 ${domKo} 비중이 높고 ${weakKo} 기운이 상대적으로 비어 있어, 에너지가 떨어지면 필터링 없이 팩트를 직격하는 경향이 있습니다. 2027년 ${month}월(${branchTrait.jeongMiRelationBadge})엔 농담이나 뒷담화가 부메랑으로 돌아와 핵심 귀인 한 명을 잃을 수 있습니다.`,
    ruleTemplate: (month) =>
      `${month}월 모임·단톡방에선 남 이야기 평가를 0%로 줄이고, 중요한 보고·갈등은 구두 대신 한 줄 메신저로만 남기세요.`,
  },
  {
    id: "money_leak",
    titleTemplate: (_, domKo) => `${domKo} 편중 리스크 · 체면·보상 소비로 목돈이 증발하는 함정`,
    detailTemplate: ({ name, dayIlju, stemTrait, branchTrait, month }) =>
      `${name}님(${dayIlju} 일주)은 ${stemTrait.moneyHabitAngle} 경향이 짙습니다. 2027년 ${month}월엔 ${branchTrait.jeongMiImpact} 스트레스를 풀겠다고 긁은 할부·선물·과시 지출이 하반기 진짜 큰 기회(횡재수)에서 쓸 종잣돈을 갉아먹게 됩니다.`,
    ruleTemplate: (month) =>
      `${month}월 첫날 바로 여유 자금의 30%를 해지 불가 예·적금이나 별도 파킹 계좌로 격리해 결제 한도를 잠그세요.`,
  },
  {
    id: "burnout_drop",
    titleTemplate: (b) => `체력·멘탈 방전 경보 · ${b.nameKo} 리듬 붕괴로 인한 연쇄 실수`,
    detailTemplate: ({ name, dayIlju, weakKo, stemTrait, month }) =>
      `2027년 정미년의 화기(火氣)가 강하게 들어오면 ${name}님(${dayIlju} 일주)에게 부족한 ${weakKo} 기운부터 바닥납니다. '${stemTrait.innerDrive}' 기질 탓에 무리하다 ${month}월 전후 한 번에 집중력이 무너지면 다 잡은 계약·썸·평가에서 어이없는 실수를 저지릅니다.`,
    ruleTemplate: (month) =>
      `${month}월엔 신규 일정 수락을 평소 대비 30% 줄이고, 주 2회 이상 밤 11시 반 이전 취침으로 판단력을 사수하세요.`,
  },
  {
    id: "doc_oversight",
    titleTemplate: () => `문서·약속 누락 · '대충 괜찮겠지' 하고 넘긴 조항의 역습`,
    detailTemplate: ({ name, dayIlju, branchTrait, stemTrait, month }) =>
      `${name}님(${dayIlju})에게 2027년 ${month}월은 ${branchTrait.jeongMiRelationBadge} 영향권이라 세금·연봉·전월세·업무 R&R 같은 문서 이슈가 터지기 쉽습니다. 특히 '${withParticle(stemTrait.relationTrigger, "과/와")}'의 구두 약속만 믿고 서류를 대충 훑으면 뒤늦게 손해를 떠안게 됩니다.`,
    ruleTemplate: (month, b) =>
      `${month}월(${b.jeongMiRelationBadge})의 모든 돈·일 약속은 크기가 작아도 '금액·기한·책임 범위' 3줄 메모를 카톡으로 남겨 증빙하세요.`,
  },
];

const CORE_TEMPERAMENT_ENDINGS: string[] = [
  "남들 눈엔 여유 있어 보여도 실은 손해 보는 계산만큼은 0.1초 만에 끝내고 선을 긋는 실속파입니다.",
  "겉으로는 잘 웃고 맞춰주지만 속에서는 이미 상대의 급과 진정성을 냉정하게 채점하고 있습니다.",
  "한번 믿으면 끝까지 의리를 지키지만, 내 기준에서 '선의'를 악용하는 순간 뒤도 안 돌아보고 셔터를 내립니다.",
  "위기 상황일수록 오히려 머리가 차가워지며 남들이 못 보는 돌파구를 제일 먼저 찾아내는 타입입니다.",
];

const TOXIC_ACTION_ADVICE: string[] = [
  "첫 만남부터 과하게 친한 척하며 내 시간과 인맥을 공짜로 쓰려는 사람은 두 번째 약속 없이 바로 정리하세요.",
  "내 고민엔 무관심하면서 본인 힘든 일만 1시간씩 쏟아내는 '감정 쓰레기통 제조기'와 거리를 두는 게 최고의 개운법입니다.",
  "조언을 가장해 은근히 내 자존감을 깎아내리는 말엔 웃어넘기지 말고 그 자리에서 정색하며 선을 긋는 훈련이 필요합니다.",
  "공짜 호의를 당연하게 여기고 고마움조차 표시 안 하는 상대에겐 2027년 상반기 안에 연락 빈도를 절반으로 줄이세요.",
];

// getTodayKstInfo, CLASH_PAIRS, HARMONY_PAIRS, calculateTodayFortune are imported from ./saju-constants

function buildMonthlyFlow(
  seed: number,
  dominant: ElementKey,
  dayBranchHanja: string,
  worry: WorryTopic
): MonthlyScore[] {
  const monthVariants: Array<{
    tags: [string, string];
    notes: [string, string];
  }> = [
    {
      tags: ["신년 시동", "판짜기 시작"],
      notes: [
        "묵은 인간관계·구독 지출을 정리하고 연초 예산 룰을 새로 깔아야 하는 달",
        "작년에 질질 끌던 일을 1월 안에 끊어내야 2027년 상반기 자리가 비는 시동 구간",
      ],
    },
    {
      tags: ["귀인 출현", "정보 포착"],
      notes: [
        "생각지 못한 지인·선배의 짧은 안부 속에 돈과 이직으로 이어지는 힌트가 숨어 있음",
        "사람 만나는 자리에서 우연히 주운 정보 하나가 상반기 승부수로 바뀌는 달",
      ],
    },
    {
      tags: ["지출 경보", "속도 조절"],
      notes: [
        "감정적 소비와 충동 결제 경보! 계약서·견적서 도장은 최소 하루 묵혔다 찍을 것",
        "기분 풀려고 긁은 카드값이 발목을 잡기 쉬운 달. 고정비 다이어트 필수",
      ],
    },
    {
      tags: ["언행 주의", "고비 돌파"],
      notes: [
        "솔직한 한마디가 오해로 번지기 쉬운 달. 4월은 무조건 입 무겁게 관망이 최선",
        "남의 편 들어주다 나만 욕먹기 딱 좋은 구간. 중립 기어 넣고 내 실속만 챙기세요",
      ],
    },
    {
      tags: ["반등 시작", "기류 전환"],
      notes: [
        "답답하게 막혔던 프로젝트와 연락 기류가 풀리며 숨통이 확 트이는 전환점",
        "묵혀뒀던 기획이나 지원서가 예상보다 좋은 반응으로 돌아오기 시작하는 달",
      ],
    },
    {
      tags: ["커리어 피크", "몸값 점프"],
      notes: [
        "이직·연봉 협상·사이드 프로젝트 런칭에 최적의 추진력과 주목도가 붙는 시기",
        "그동안 뒤에서 갈아넣은 실력이 윗선 눈에 띄며 주도권을 쥐게 되는 승부 달",
      ],
    },
    {
      tags: ["과열 경계", "컨디션 사수"],
      notes: [
        "한여름 화기 과열로 체력·집중력이 급감할 수 있음. 무리한 투자·밤샘 작업 금지",
        "예민함이 올라와 가까운 사람에게 날 선 말을 던지기 쉬우니 휴가·휴식이 보약",
      ],
    },
    {
      tags: ["횡재수 도래", "현금 유입"],
      notes: [
        "올해 금전 흐름이 가장 뜨겁게 도는 달! 성과급·보너스·추가 수익 정산 기대",
        "예상 못 한 루트에서 목돈이나 고단가 제안이 들어오니 절대 값 깎아주지 말 것",
      ],
    },
    {
      tags: ["인연 정리", "옥석 가리기"],
      notes: [
        "내 에너지를 야금야금 갉아먹던 인연과 자연스럽게 거리 두기에 성공하는 달",
        "거절 못 해 떠안았던 일거리를 쳐내고 진짜 내 편 2~3명만 남기는 정돈기",
      ],
    },
    {
      tags: ["결실 수확", "숫자 확정"],
      notes: [
        "상반기에 뿌려둔 씨앗이 매출·승진·통장 잔고라는 확실한 숫자로 찍히는 시기",
        "문서·자격·계약 마무리에 최적인 달. 유리한 조항 하나라도 더 얹어 도장 찍기",
      ],
    },
    {
      tags: ["이동운 상승", "판 확장"],
      notes: [
        "이사·부서 이동·해외·여행 등 물리적 환경에 변화를 주면 막혔던 운이 뻥 뚫림",
        "같은 자리에 고여 있지 말고 새로운 커뮤니티·시장으로 발을 넓힐수록 수익 확대",
      ],
    },
    {
      tags: ["연말 정산", "자산 굳히기"],
      notes: [
        "1년간 굴려온 결과물을 현금성 자산으로 잠그고 다음 해 대운을 준비하는 안정기",
        "무리한 막판 베팅만 피하면 올 한 해 최고 등급 성적표로 기분 좋게 마감하는 달",
      ],
    },
  ];

  const branchTrait = BRANCH_TRAITS[dayBranchHanja] ?? BRANCH_TRAITS["午"];
  const dominantBias: Record<ElementKey, number[]> = {
    wood: [68, 76, 61, 52, 82, 88, 64, 84, 72, 86, 78, 82],
    fire: [72, 74, 58, 49, 85, 91, 59, 89, 70, 81, 75, 84],
    earth: [70, 72, 65, 55, 76, 82, 69, 88, 79, 91, 80, 87],
    metal: [74, 79, 60, 51, 78, 86, 66, 92, 73, 88, 82, 85],
    water: [69, 82, 61, 54, 80, 84, 65, 91, 77, 85, 86, 89],
  };

  const worryBonusMonth: Record<WorryTopic, number> = {
    wealth: 7, // 8월
    love: 4, // 5월
    career: 5, // 6월
    relationship: 8, // 9월
    health: 9, // 10월
  };

  return Array.from({ length: 12 }, (_, idx) => {
    const jitter = ((seed >> (idx % 10)) % 11) - 5;
    let rawScore = dominantBias[dominant][idx] + jitter;
    // 일지 기반 정미년 주의월에 실제 점수 하향 반영해 개인별 최저점 월이 다르게 나타나도록 설계
    if (idx + 1 === branchTrait.dangerMonthOffset) rawScore -= 14;
    if (idx === worryBonusMonth[worry]) rawScore += 6;

    const score = Math.min(97, Math.max(38, rawScore));
    const variantIdx = (seed + idx) % 2;
    const isDangerMonth = idx + 1 === branchTrait.dangerMonthOffset;
    const tag =
      isDangerMonth || score <= 58
        ? isDangerMonth
          ? "최대 주의 · 방어기"
          : "템포 조절 · 주의"
        : monthVariants[idx].tags[variantIdx];
    const note =
      isDangerMonth
        ? `${branchTrait.jeongMiRelationBadge} 압력이 가장 크게 작용하는 달입니다. 무리한 계약·지출·감정적 결정을 피하고 한 박자 쉬어가며 리스크를 방어하세요.`
        : score <= 58
        ? "에너지 소모가 커지고 판단이 흐려지기 쉬운 구간입니다. 새로운 확장보다는 기존 일정과 현금을 지키는 데 집중하세요."
        : monthVariants[idx].notes[variantIdx];
    return {
      month: idx + 1,
      label: `${idx + 1}월`,
      score,
      tag,
      note,
    };
  });
}

const COMPAT_GENERATES: Record<ElementKey, ElementKey> = {
  wood: "fire",
  fire: "earth",
  earth: "metal",
  metal: "water",
  water: "wood",
};

const COMPAT_CONTROLS: Record<ElementKey, ElementKey> = {
  wood: "earth",
  earth: "water",
  water: "fire",
  fire: "metal",
  metal: "wood",
};

const COMPAT_BRANCH_HARMONY = new Set([
  "子丑", "丑子", "寅亥", "亥寅", "卯戌", "戌卯",
  "辰酉", "酉辰", "巳申", "申巳", "午未", "未午",
]);

const COMPAT_BRANCH_SAMHAP = new Set([
  "申子", "子申", "子辰", "辰子", "申辰", "辰申",
  "寅午", "午寅", "午戌", "戌午", "寅戌", "戌寅",
  "巳酉", "酉巳", "酉丑", "丑酉", "巳丑", "丑巳",
  "亥卯", "卯亥", "卯未", "未卯", "亥未", "未亥",
]);

const COMPAT_BRANCH_WONJIN = new Set([
  "子未", "未子", "丑午", "午丑", "寅酉", "酉寅",
  "卯申", "申卯", "辰亥", "亥辰", "巳戌", "戌巳",
]);

type CompatDirection =
  | "user_generates_partner"
  | "partner_generates_user"
  | "user_controls_partner"
  | "partner_controls_user"
  | "same_element";

const COMPAT_ELEMENT_PROFILE: Record<
  ElementKey,
  {
    style: string;
    pace: string;
    hurtTrigger: string;
    charmLine: string;
    reconcileSignal: string;
    sharedActivity: string;
  }
> = {
  wood: {
    style: "목표와 방향을 세우고 묵묵히 앞장서는 추진형",
    pace: "한번 정한 계획을 곧게 밀고 가는 직진 템포",
    hurtTrigger: "자신의 노력이나 방향성을 무시당하거나 꺾이는 말투",
    charmLine:
      '목(木) 기운은 자신의 고민과 추진력을 인정받을 때 마음이 확 열립니다. "네가 먼저 방향 잡고 챙겨준 덕분에 든든해"처럼 주도한 과정을 꼭 짚어 말해보세요.',
    reconcileSignal:
      '자존심이 상하면 입을 닫는 편이니 따지기보다 "아까 내가 말투가 세었어, 네가 생각한 의도는 알았어"라고 체면을 먼저 세워주며 손을 내밀어 보세요.',
    sharedActivity: "숲길·공원 산책이나 함께 새 계획을 세우는 브런치 데이트",
  },
  fire: {
    style: "감정이 솔직하고 리액션과 온도가 빠른 직진형",
    pace: "느낀 감정을 바로 표현하고 즉각 답을 원하는 속도감",
    hurtTrigger: "진심 어린 표현에 무반응이거나 차갑게 넘기는 태도",
    charmLine:
      '화(火) 기운은 즉각적이고 따뜻한 리액션에 가장 크게 감동합니다. 속으로만 고마워하지 말고 "오늘 너 덕분에 기분 진짜 좋아졌어!"라고 바로 표현해 주세요.',
    reconcileSignal:
      '화가 금방 올라왔다가도 진심이 닿으면 빠르게 풀립니다. 침묵으로 방치하기보다 1시간 안에 먼저 연락해 좋아하는 간식이나 짧은 유머로 공기를 바꿔보세요.',
    sharedActivity: "전시회·공연·분위기 좋은 야경 맛집처럼 생동감 있는 코스",
  },
  earth: {
    style: "한번 마음을 주면 묵직하게 버티고 지켜주는 안정형",
    pace: "신중하게 고민한 뒤 천천히 신뢰를 쌓는 꾸준한 리듬",
    hurtTrigger: "갑자기 약속을 뒤집거나 묵묵한 헌신을 당연하게 여길 때",
    charmLine:
      '토(土) 기운은 화려한 말보다 한결같은 신뢰와 배려에 마음을 엽니다. "항상 내 편 되어줘서 고마워, 네가 있어서 마음이 놓여"처럼 안정감을 전해 주세요.',
    reconcileSignal:
      '서운함을 속에 쌓아두는 스타일이라 대충 넘기면 오래 갑니다. 조용한 식사 자리에서 "아까 그 일은 내가 미안해, 다음엔 이렇게 맞출게"라고 차분히 정리해 주세요.',
    sharedActivity: "단골 맛집 식사·조용한 카페·집에서 함께 요리하는 편안한 시간",
  },
  metal: {
    style: "기준과 선이 분명하고 핵심을 깔끔하게 짚는 원칙형",
    pace: "감정보다 사실과 결론을 먼저 정리하는 명쾌한 리듬",
    hurtTrigger: "두루뭉술한 변명, 약속 불이행, 감정적으로 몰아붙이는 말투",
    charmLine:
      '금(金) 기운은 빈말보다 핵심을 짚는 진심과 센스 있는 존중에 반응합니다. "네 판단이 역시 정확하더라, 믿고 맡길 수 있어"처럼 기준과 실력을 인정해 주세요.',
    reconcileSignal:
      '감정적 호소보다 깔끔한 인정과 해결책이 훨씬 잘 통합니다. "내가 이 부분은 실수했어, 다음부턴 이렇게 할게"라고 군더더기 없이 말하면 금세 표정이 풀립니다.',
    sharedActivity: "취향이 분명한 편집숍·갤러리·깔끔한 다이닝 코스",
  },
  water: {
    style: "속내를 한 번 걸러 말하고 분위기를 섬세하게 읽는 관찰형",
    pace: "혼자 생각을 정리할 여백이 필요한 깊고 유연한 템포",
    hurtTrigger: "즉답을 재촉하며 윽박지르거나 속마음을 함부로 재단할 때",
    charmLine:
      '수(水) 기운은 조용히 자기 마음을 알아봐 주는 깊은 공감에 무장해제됩니다. "네가 말 안 해도 신경 많이 쓴 거 다 알아"처럼 섬세하게 눈치챈 한마디를 건네보세요.',
    reconcileSignal:
      '몰아붙일수록 더 깊이 숨어버립니다. 바로 해명을 요구하기보다 따뜻한 음료 한 잔을 건네며 "기분 좀 풀리면 천천히 얘기하자, 난 네 편이야"라고 여백을 주세요.',
    sharedActivity: "밤 산책·드라이브·조용한 재즈바나 찻집에서의 깊은 대화",
  },
};

function getCompatDirection(
  userEl: ElementKey,
  partnerEl: ElementKey
): CompatDirection {
  if (userEl === partnerEl) return "same_element";
  if (COMPAT_GENERATES[userEl] === partnerEl) return "user_generates_partner";
  if (COMPAT_GENERATES[partnerEl] === userEl) return "partner_generates_user";
  if (COMPAT_CONTROLS[userEl] === partnerEl) return "user_controls_partner";
  return "partner_controls_user";
}

function buildDailyCompatItem(
  date: Date,
  userName: string,
  partnerName: string,
  relationLabel: string,
  userEl: ElementKey,
  partnerEl: ElementKey,
  offsetSeed: number,
  pairKeyForScore?: string
) {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  const month = kst.getUTCMonth() + 1;
  const day = kst.getUTCDate();
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  const weekday = weekdays[kst.getUTCDay()];
  const dateLabel = `${month}월 ${day}일 (${weekday})`;

  const sortedEls = [userEl, partnerEl].sort().join("-");
  const symmetricKey =
    pairKeyForScore || [userName, partnerName].sort().join("|");
  // 날짜 자체가 오늘/내일을 구분하므로 offsetSeed를 제외해 '내일(D+1)' 점수가 다음날 '오늘(D+1)' 점수와 100% 일치하도록 보장
  void offsetSeed;
  const daySeed = hashSeed(
    `${kst.getUTCFullYear()}-${month}-${day}|${symmetricKey}|${relationLabel}|${sortedEls}`
  );
  const score = 62 + (daySeed % 37); // 62~98

  const keywords = [
    "✨ 텐션 최고조",
    "💌 먼저 연락할 타이밍",
    "☕ 잔잔한 힐링 케미",
    "⚡ 말 한마디 조심",
    "🎯 한마음 시너지",
  ];
  const keyword =
    score >= 88
      ? keywords[0]
      : score >= 80
      ? keywords[4]
      : score >= 74
      ? keywords[1]
      : score >= 68
      ? keywords[2]
      : keywords[3];

  const isWorkOrBiz = relationLabel === "직장·동료" || relationLabel === "비즈니스";
  const isFriend = relationLabel === "친구";
  const isFamily = ["가족", "배우자", "아빠", "엄마", "형제", "자매", "자녀"].includes(
    relationLabel
  );
  const direction = getCompatDirection(userEl, partnerEl);
  const partnerElKo = `${ELEMENT_META[partnerEl].nameKo}(${ELEMENT_META[partnerEl].hanja})`;

  let tip: string;
  if (score >= 86) {
    tip = isWorkOrBiz
      ? `${partnerName}님과 호흡이 찰떡같이 맞아요. 오늘 제안이나 공동 작업을 먼저 밀어붙이면 성과가 빠릅니다.`
      : isFriend
      ? `가볍게 먼저 연락해 보세요. ${partnerElKo} 기운의 ${partnerName}님과 수다 한 번으로 웃음이 터지는 날입니다.`
      : isFamily
      ? direction === "user_generates_partner"
        ? `내가 먼저 건넨 작은 배려가 ${partnerName}님의 기분을 확 띄워주는 날이에요. 함께 움직이는 약속이 잘 맞습니다.`
        : `${partnerName}님의 응원·배려가 크게 들어오는 날이에요. 고마움을 말로 바로 표현하면 집안 공기가 한층 따뜻해집니다.`
      : direction === "user_generates_partner"
      ? `${userName}님이 먼저 제안하면 ${partnerName}님이 반갑게 따라오는 날이에요. 짧은 칭찬이나 데이트 제안을 먼저 건네보세요!`
      : `${partnerName}님 쪽에서 먼저 다가오기 좋은 날이에요. 상대의 작은 표현을 크게 반겨주면 설렘 지수가 급상승합니다!`;
  } else if (score >= 73) {
    tip = isWorkOrBiz
      ? `핵심 용건만 깔끔하게 공유하면 불필요한 오해 없이 매끄럽게 흘러갑니다.`
      : isFriend
      ? `가벼운 커피나 점심 한 끼가 서로의 기분을 환기시켜 줍니다.`
      : isFamily
      ? `${partnerElKo} 기운의 ${partnerName}님에게 작은 칭찬이나 고맙다는 한마디를 먼저 건네면 하루 분위기가 부드러워집니다.`
      : direction === "user_controls_partner"
      ? `조언이나 평가보다 가벼운 공감 한마디가 ${partnerName}님의 마음을 훨씬 빨리 열어주는 날입니다.`
      : `길고 무거운 이야기보다 가벼운 일상 공유와 ${partnerName}님 취향에 맞는 작은 센스가 통하는 날입니다.`;
  } else {
    tip = isWorkOrBiz
      ? `오늘은 결론을 재촉하기보다 메신저·문서로 차분히 정리해 두는 편이 안전합니다.`
      : isFriend
      ? `서로 컨디션이 다를 수 있으니 농담도 한 번 더 생각하고 건네는 게 좋아요.`
      : isFamily
      ? `사소한 잔소리나 충고는 하루만 아껴두고, ${partnerName}님의 페이스를 존중해 주세요.`
      : direction === "partner_controls_user"
      ? `${partnerName}님의 말투가 유독 예민하게 들릴 수 있는 날이에요. 바로 속상해하기보다 한 박자 쉬고 의도를 물어보세요.`
      : `감정 템포가 살짝 엇갈리기 쉬운 날이에요. 서운한 점이 있어도 바로 따지기보다 1시간 뒤에 부드럽게 말해보세요.`;
  }

  return {
    dateLabel,
    score,
    keyword,
    tip,
  };
}

export function buildCompatibilityReport(
  userName: string,
  userBirth: string,
  partnerName: string,
  partnerBirth: string,
  userDayMasterEl: ElementKey,
  partnerRelation = "연인",
  targetDate = new Date(),
  partnerBirthHour = "unknown",
  userDayBranchHanja?: string,
  partnerCalendarType: CalendarType = "solar"
): CompatibilityReport {
  const partnerCleanName = partnerName.trim() || "상대방";
  const relationLabel = partnerRelation.trim() || "연인";
  const normalizedPartnerHour = partnerBirthHour || "unknown";
  const normalizedPartnerCal: CalendarType =
    partnerCalendarType === "lunar" ? "lunar" : "solar";
  const partnerInput: SajuInput = {
    name: partnerCleanName,
    gender: "male",
    birthDate: partnerBirth || "1995-08-20",
    calendarType: normalizedPartnerCal,
    birthHour: normalizedPartnerHour,
    worry: "love",
    menu: "compatibility",
  };
  const partnerCalc = calculatePillars(partnerInput);
  const partnerDayMasterEl = getDayMasterElement(
    partnerCalc.dayMasterHanja,
    partnerCalc.dominantElement
  );

  // 두 사람의 궁합 점수는 A→B와 B→A가 일관되도록 대칭 시드 + 오행 상생/상극 + 일지 합충 기반으로 산출
  const sortedBirthPair = [
    userBirth || "1996-05-14",
    partnerBirth || "1995-08-20",
  ]
    .sort()
    .join("|");
  const symmetricSeed = hashSeed(`${sortedBirthPair}|${relationLabel}`);

  const direction = getCompatDirection(userDayMasterEl, partnerDayMasterEl);
  const pairBranch =
    userDayBranchHanja && partnerCalc.dayBranchHanja
      ? `${userDayBranchHanja}${partnerCalc.dayBranchHanja}`
      : "";
  const isBranchHarmony = pairBranch ? COMPAT_BRANCH_HARMONY.has(pairBranch) : false;
  const isBranchSamhap = pairBranch ? COMPAT_BRANCH_SAMHAP.has(pairBranch) : false;
  const isBranchClash = pairBranch ? CLASH_PAIRS.has(pairBranch) : false;
  const isBranchWonjin = pairBranch ? COMPAT_BRANCH_WONJIN.has(pairBranch) : false;

  const isGeneratingPair =
    direction === "user_generates_partner" ||
    direction === "partner_generates_user";
  let baseScore = isGeneratingPair
    ? 88
    : direction === "same_element"
    ? 81
    : 74;
  if (isBranchHarmony) baseScore += 6;
  else if (isBranchSamhap) baseScore += 4;
  if (isBranchClash) baseScore -= 6;
  else if (isBranchWonjin) baseScore -= 4;

  const score = Math.min(98, Math.max(58, baseScore + (symmetricSeed % 7) - 3));

  const userElKo = `${ELEMENT_META[userDayMasterEl].nameKo}(${ELEMENT_META[userDayMasterEl].hanja})`;
  const partnerElKo = `${ELEMENT_META[partnerDayMasterEl].nameKo}(${ELEMENT_META[partnerDayMasterEl].hanja})`;
  const partnerWeakKo = ELEMENT_META[partnerCalc.weakestElement].nameKo;
  const partnerNatureLabel: Record<ElementKey, string> = {
    wood: "성장형 나무 사주",
    fire: "열정 넘치는 불꽃 사주",
    earth: "든든한 대지 사주",
    metal: "단단한 보석 사주",
    water: "지혜로운 물결 사주",
  };
  const partnerSummary = `${partnerWeakKo}기운 채우면 매력 터지는 ${partnerNatureLabel[partnerDayMasterEl]}`;

  const userProfile = COMPAT_ELEMENT_PROFILE[userDayMasterEl];
  const partnerProfile = COMPAT_ELEMENT_PROFILE[partnerDayMasterEl];

  const isWorkOrBiz = relationLabel === "직장·동료" || relationLabel === "비즈니스";
  const isFriend = relationLabel === "친구";
  const isFamily = ["가족", "배우자", "아빠", "엄마", "형제", "자매", "자녀"].includes(
    relationLabel
  );
  const isSome = relationLabel === "썸·짝사랑";

  const gradeLabel = isWorkOrBiz
    ? score >= 90
      ? "실적·성과 폭발 · 최고의 파트너십"
      : score >= 80
      ? "티격태격해도 일은 끝내주게 맞추는 콤비"
      : "역할 분담만 명확하면 시너지가 나는 관계"
    : isFriend
    ? score >= 90
      ? "눈빛만 봐도 통하는 평생 찐친 케미"
      : score >= 80
      ? "만날 때마다 웃음 터지는 유쾌한 단짝"
      : "적당한 거리감일 때 가장 오래가는 친구"
    : isFamily
    ? score >= 90
      ? "서로의 빈틈을 채워주는 든든한 울타리"
      : score >= 80
      ? "투닥거려도 결정적일 때 내 편이 되어주는 사이"
      : "표현 방식만 맞추면 훨씬 편안해지는 가족"
    : isSome
    ? score >= 90
      ? "도화살 폭발 · 금방 연인으로 발전할 케미"
      : score >= 80
      ? "은근히 자꾸 신경 쓰이는 자석 같은 끌림"
      : "밀당보다 솔직한 한 마디가 필요한 타이밍"
    : score >= 90
    ? "도화살 폭발 · 전생 인연급 케미"
    : score >= 80
    ? "티격태격해도 결국 붙어 있는 자석 궁합"
    : "매력은 강하지만 룰을 안 정하면 부딪히는 관계";

  const branchNote = isBranchHarmony
    ? " 속궁합·생활 리듬을 뜻하는 일지가 육합으로 묶여 있어 곁에 있을수록 묘하게 마음이 놓입니다."
    : isBranchSamhap
    ? " 일지가 삼합 흐름을 이뤄 함께 목표를 세우고 움직일수록 사이가 단단해집니다."
    : isBranchClash
    ? " 다만 일지가 충(沖) 구조라 생활 습관이나 감정 표현 타이밍에서 갑자기 불꽃이 튈 수 있습니다."
    : isBranchWonjin
    ? " 다만 일지에 원진 기운이 스쳐 사소한 말투나 표정을 예민하게 넘겨짚기 쉽습니다."
    : "";

  const sangsaengPairLabel = `${ELEMENT_META[userDayMasterEl].nameKo}생${ELEMENT_META[partnerDayMasterEl].nameKo}`;
  const reverseSangsaengLabel = `${ELEMENT_META[partnerDayMasterEl].nameKo}생${ELEMENT_META[userDayMasterEl].nameKo}`;

  // 방향성(내가 생함 / 상대가 나를 생함 / 내가 극함 / 상대가 나를 극함 / 비견)에 따라 완전히 다른 시점·해설 생성
  let headline: string;
  let dynamicRole: string;
  let conflictPoint: string;
  let solutionTip: string;

  if (direction === "user_generates_partner") {
    headline = isWorkOrBiz
      ? `${userName}님(${userElKo})이 판을 열어주고 ${partnerCleanName}님(${partnerElKo})이 결과로 터뜨리는 상생 콤비`
      : `${userName}님(${userElKo})이 에너지를 건네며 ${partnerCleanName}님(${partnerElKo})을 빛나게 하는 ${sangsaengPairLabel} 상생 인연`;
    dynamicRole = `${userName}님은 ${userElKo} 기운의 '${userProfile.style}'이고, ${partnerCleanName}님은 ${partnerElKo} 기운의 '${partnerProfile.style}'입니다. 오행상 ${userName}님이 ${partnerCleanName}님을 자연스럽게 생(生)해 주는 구도라, ${userName}님이 챙기고 받쳐줄수록 ${partnerCleanName}님의 매력과 활력이 크게 살아납니다.${branchNote}`;
    conflictPoint = isWorkOrBiz
      ? `${userName}님이 뒤에서 너무 많은 실무를 떠안다 보면 '나는 이렇게 챙기는데 왜 몰라주지?'라는 피로가 쌓이기 쉽습니다.`
      : `${userName}님이 먼저 양보하고 챙기는 비율이 자연스럽게 높아지다 보니, ${partnerCleanName}님이 그 마음을 당연하게 여기거나 반응이 무뎌질 때 혼자 속으로 지치기 쉽습니다. 특히 ${partnerCleanName}님은 '${partnerProfile.hurtTrigger}'에 민감하니 서운함이 폭발하기 전에 신호를 보내야 합니다.`;
    solutionTip = isWorkOrBiz
      ? `기여한 역할과 기대치를 초반에 짧게 공유하고, ${partnerCleanName}님에게도 명확한 오너십을 넘겨 균형을 맞추세요.`
      : `혼자 참으며 다 해주는 대신 "${userName}도 이런 부분이 고마워·이건 같이 해줘"라고 원하는 바를 가볍게 말로 꺼내세요. ${partnerCleanName}님은 의외로 요청받았을 때 더 기쁘게 움직이는 타입입니다.`;
  } else if (direction === "partner_generates_user") {
    headline = isWorkOrBiz
      ? `${partnerCleanName}님(${partnerElKo})의 든든한 서포트 위에서 ${userName}님(${userElKo})이 성과를 끌어올리는 구조`
      : `${partnerCleanName}님(${partnerElKo})의 지지가 ${userName}님(${userElKo})을 가장 빛나게 만드는 ${reverseSangsaengLabel} 상생 케미`;
    dynamicRole = `${userName}님은 ${userElKo} 기운의 '${userProfile.style}'이고, ${partnerCleanName}님은 ${partnerElKo} 기운의 '${partnerProfile.style}'입니다. 오행상 ${partnerCleanName}님이 ${userName}님을 생(生)해 주는 구도라, ${partnerCleanName}님의 묵묵한 지지와 배려가 ${userName}님의 자신감과 페이스를 살려주는 든든한 원동력이 됩니다.${branchNote}`;
    conflictPoint = isWorkOrBiz
      ? `${userName}님의 속도가 빨라질수록 뒤를 받쳐주는 ${partnerCleanName}님의 피로도를 놓치기 쉽습니다. 감사 표현이 빠지면 협업 텐션이 급격히 식을 수 있어요.`
      : `${partnerCleanName}님이 은근히 참고 맞춰주는 면이 있다 보니, ${userName}님이 무심코 던진 한마디나 빠른 템포에 상대가 속으로 상처받고 입을 닫을 수 있습니다. 특히 ${partnerCleanName}님은 '${partnerProfile.hurtTrigger}'를 겪으면 마음이 한 번에 굳어집니다.`;
    solutionTip = isWorkOrBiz
      ? `중간중간 "${partnerCleanName}님 덕분에 이 부분이 매끄러웠어요"처럼 구체적인 인정을 먼저 건네면 팀워크가 배로 단단해집니다.`
      : `${partnerCleanName}님의 배려를 당연한 일상으로 넘기지 말고, 작은 수고에도 바로 고마움을 표현해 주세요. ${userName}님이 한 박자 숨을 고르고 상대의 리듬을 물어봐 주는 순간 관계 만족도가 확 올라갑니다.`;
  } else if (direction === "user_controls_partner") {
    headline = isWorkOrBiz
      ? `${userName}님(${userElKo})이 기준을 세우고 ${partnerCleanName}님(${partnerElKo})이 디테일을 다듬는 긴장감 있는 조합`
      : `${userName}님(${userElKo})이 주도권을 쥐고 ${partnerCleanName}님(${partnerElKo})을 이끌기 쉬운 강렬한 끌림`;
    dynamicRole = `${userName}님은 ${userElKo} 기운의 '${userProfile.style}'이고, ${partnerCleanName}님은 ${partnerElKo} 기운의 '${partnerProfile.style}'입니다. 오행상 ${userName}님이 기준을 정하고 방향을 리드하기 쉬운 구도라, 결정이 빠르고 추진력이 생기는 반면 ${partnerCleanName}님 입장에선 은근한 압박감을 느낄 수 있습니다.${branchNote}`;
    conflictPoint = isWorkOrBiz
      ? `${userName}님의 피드백이 직설적으로 꽂히면 ${partnerCleanName}님이 위축되거나 방어적으로 돌아서 소통이 막히기 쉽습니다.`
      : `${userName}님은 '잘되라고 하는 말'인데, ${partnerCleanName}님에겐 지적이나 통제로 들려 마음이 닫히기 쉽습니다. 특히 ${partnerCleanName}님은 '${partnerProfile.hurtTrigger}' 상황에서 거리감을 확 두는 경향이 있습니다.`;
    solutionTip = isWorkOrBiz
      ? `결론을 바로 지시하기보다 "${partnerCleanName}님 생각은 어때요?"라고 선택지를 먼저 열어두면 실행력이 2배 올라갑니다.`
      : `고쳐주고 싶은 점이 보여도 바로 짚기보다 먼저 장점 1가지를 인정한 뒤 부드럽게 제안하세요. ${userName}님이 여유를 보일수록 ${partnerCleanName}님이 스스로 마음을 엽니다.`;
  } else if (direction === "partner_controls_user") {
    headline = isWorkOrBiz
      ? `${partnerCleanName}님(${partnerElKo})의 기준이 ${userName}님(${userElKo})의 완성도를 끌어올리는 자극형 파트너십`
      : `${partnerCleanName}님(${partnerElKo})의 카리스마에 끌리면서도 눈치를 보기 쉬운 밀당 케미`;
    dynamicRole = `${userName}님은 ${userElKo} 기운의 '${userProfile.style}'이고, ${partnerCleanName}님은 ${partnerElKo} 기운의 '${partnerProfile.style}'입니다. 오행상 ${partnerCleanName}님의 기준과 표현이 ${userName}님에게 강하게 영향을 미치는 구도라, 처음엔 든든하고 멋져 보이지만 시간이 갈수록 ${userName}님이 상대 리듬에 맞추느라 긴장하기 쉽습니다.${branchNote}`;
    conflictPoint = isWorkOrBiz
      ? `${partnerCleanName}님의 기준에 맞추느라 내 의견을 숨기다 보면 뒤늦게 스트레스가 터지거나 주도권을 잃기 쉽습니다.`
      : `${partnerCleanName}님의 말투가 조금만 단호해져도 ${userName}님이 '내가 잘못했나?' 하고 위축되거나, 반대로 쌓였던 서운함이 한 번에 폭발할 수 있습니다. '${userProfile.hurtTrigger}' 상황이 반복되지 않도록 경계를 부드럽게 세워야 합니다.`;
    solutionTip = isWorkOrBiz
      ? `상대 기준에 무조건 맞추기보다 내 근거를 2줄로 깔끔히 정리해 먼저 제시하면 오히려 깊은 신뢰를 얻습니다.`
      : `눈치 보며 참다가 터뜨리지 말고, 작은 불편함일 때 차분한 톤으로 "나는 이렇게 해주면 더 편해"라고 기준을 알려주세요. ${partnerCleanName}님은 자기 생각을 또렷하게 말할 때 오히려 더 존중합니다.`;
  } else {
    headline = isWorkOrBiz
      ? `같은 ${userElKo} 기운끼리 척하면 척 통하지만, 결정권 정리가 필수인 쌍둥이 콤비`
      : `같은 ${userElKo} 기운으로 누구보다 빠르게 통하는 닮은꼴 자석 궁합`;
    dynamicRole = `${userName}님과 ${partnerCleanName}님 모두 ${userElKo} 기운의 '${userProfile.style}'을 지녔습니다. 가치관과 감정 결이 비슷해 설명을 길게 하지 않아도 금방 통하는 동질감이 큰 장점인 반면, 두 사람 다 ${withParticle(`'${userProfile.pace}'`, "을/를")} 고수해 한 번 엇갈리면 서로 물러서지 않으려는 특성이 있습니다.${branchNote}`;
    conflictPoint = isWorkOrBiz
      ? `두 사람 다 잘하는 영역과 고집 포인트가 겹쳐 '누가 최종 결정할 것인가'에서 은근한 신경전이 붙기 쉽습니다.`
      : `너무 닮았기 때문에 '나처럼 해주겠지' 하는 기대가 크고, 사소한 자존심 대결이 길어지기 쉽습니다. 둘 다 '${userProfile.hurtTrigger}'에 약해 한쪽이 차가워지면 똑같이 벽을 세우는 패턴을 조심해야 합니다.`;
    solutionTip = isWorkOrBiz
      ? `업무 영역을 반으로 깔끔히 나누고, 서로의 영역에는 중간 개입 대신 결과만 응원하는 룰을 세우세요.`
      : `누가 먼저 굽히느냐 싸움으로 가지 않도록 '서운하면 24시간 안에 먼저 웃으며 풀기' 같은 둘만의 유쾌한 화해 룰을 미리 정해두면 평생 든든한 내 편이 됩니다.`;
  }

  const actionMissions = isWorkOrBiz
    ? [
        {
          title: `1. ${partnerCleanName}님(${partnerElKo}) 페이스로 핵심 3줄 공유하기`,
          reason: `${userElKo}의 ${withParticle(`'${userProfile.pace}'`, "과/와")} ${partnerElKo}의 '${partnerProfile.pace}' 차이를 줄여 오해를 막아줍니다.`,
          action: "구두 설명보다 핵심 안건 3줄을 먼저 메신저로 보내고, 상대 의견을 먼저 물어보세요.",
        },
        {
          title: "2. 역할 경계선 딱 한 번만 명확히 정하기",
          reason:
            direction === "same_element"
              ? "같은 오행끼리 책임 영역이 겹치면 불필요한 기싸움이 생기기 쉽습니다."
              : "누가 기획하고 누가 마감할지 분명할수록 두 사람의 오행 시너지가 극대화됩니다.",
          action: "이번 프로젝트에서 각자 최종 책임질 영역 1가지만 깔끔하게 나눠보세요.",
        },
        {
          title: `3. ${partnerElKo} 상대가 반기는 포인트로 피드백 건네기`,
          reason: `일적인 신뢰는 성과뿐 아니라 '${partnerProfile.hurtTrigger}'를 피해 주는 작은 배려에서 갈립니다.`,
          action: `고생한 날 커피 한 잔과 함께 "${partnerCleanName}님 덕분에 핵심이 정리됐다"고 구체적으로 짚어주세요.`,
        },
      ]
    : isFriend
    ? [
        {
          title: `1. ${partnerCleanName}님 취향 저격 일상 링크 먼저 던지기`,
          reason: `${withParticle(userElKo, "과/와")} ${partnerElKo} 조합은 거창한 약속보다 서로의 리듬에 맞춘 가벼운 소통에서 텐션이 살아납니다.`,
          action: `오늘 생각난 맛집이나 웃긴 짤 1개와 함께 ${partnerCleanName}님 안부를 가볍게 물어보세요.`,
        },
        {
          title: `2. 함께 즐기는 '${partnerProfile.sharedActivity}' 잡기`,
          reason: `${partnerElKo} 기운의 ${partnerCleanName}님이 가장 편안하게 마음을 여는 환경에서 우정이 깊어집니다.`,
          action: `다음 약속은 억지 술자리보다 ${partnerProfile.sharedActivity} 코스로 제안해 보세요.`,
        },
        {
          title: "3. 조언보다 '그랬구나' 공감 리액션 먼저",
          reason: `${partnerCleanName}님은 '${partnerProfile.hurtTrigger}'에 민감해 해결책을 바로 던지면 서운해질 수 있어요.`,
          action: "고민을 털어놓을 땐 3분만 먼저 편들어 준 뒤, 필요할 때만 의견을 보태보세요.",
        },
      ]
    : direction === "user_generates_partner"
    ? [
        {
          title: `1. ${partnerCleanName}님(${partnerElKo})에게 즉각적 공감 + 내 부탁 1가지 전하기`,
          reason: `내가 상대를 생(生)해 주는 구도라 챙기기만 하다 혼자 지치기 쉽습니다. 주고받는 균형을 맞추는 게 핵심이에요.`,
          action: isSome
            ? `상대의 이야기에 크게 호응해 준 뒤, "다음엔 ${partnerCleanName}님이 고른 곳으로 가보자"며 가볍게 공을 넘겨보세요.`
            : `오늘 ${partnerCleanName}님이 잘해준 점 1가지를 칭찬하고, "${userName}도 이건 도와주면 좋겠어"라고 가볍게 부탁해 보세요.`,
        },
        {
          title: `2. ${partnerElKo} 상대를 웃게 하는 '${partnerProfile.sharedActivity}'`,
          reason: `${partnerCleanName}님의 ${partnerElKo} 기운이 기분 좋게 순환할 때 ${userName}님(${userElKo})에게 돌아오는 애정 표현도 배가 됩니다.`,
          action: `이번 주엔 ${withParticle(partnerProfile.sharedActivity, "으로/로")} 두 사람만의 리프레시 시간을 잡아보세요.`,
        },
        {
          title: "3. 혼자 삭히지 말고 10% 서운할 때 부드럽게 말하기",
          reason: `${userElKo} 기운의 ${userName}님이 참다가 한 번에 터뜨리면 ${partnerCleanName}님은 갑작스럽게 느껴 당황할 수 있어요.`,
          action: `"별일 아닌데 아까 이 말에 조금 서운했어"처럼 가벼운 톤으로 그날 바로 풀어보세요.`,
        },
      ]
    : direction === "partner_generates_user"
    ? [
        {
          title: `1. ${partnerCleanName}님(${partnerElKo})의 묵묵한 배려 1가지 콕 집어 칭찬하기`,
          reason: `상대가 나를 생(生)해 주는 구도에서는 '고맙다'는 인정 한마디가 ${partnerCleanName}님을 계속 움직이게 하는 최고의 연료입니다.`,
          action: isSome
            ? `"${partnerCleanName}님이 신경 써준 거 다 티 나더라, 진짜 고마워"라고 오늘 안에 톡을 보내보세요.`
            : `당연하게 넘겼던 ${partnerCleanName}님의 작은 수고 1가지를 오늘 저녁 꼭 짚어서 고맙다고 말해보세요.`,
        },
        {
          title: `2. ${partnerCleanName}님(${partnerElKo}) 템포에 맞춘 '${partnerProfile.sharedActivity}'`,
          reason: `${userName}님의 속도가 빨라질수록 상대가 은근히 지칠 수 있어, 상대가 편한 리듬으로 쉬어가는 시간이 필요합니다.`,
          action: `이번 주엔 재촉 없는 ${withParticle(partnerProfile.sharedActivity, "을/를")} ${userName}님이 먼저 제안해 보세요.`,
        },
        {
          title: `3. '${partnerProfile.hurtTrigger}' 피하는 쿠션 화법 쓰기`,
          reason: `${partnerCleanName}님은 서운해도 바로 티 내지 않고 안으로 삭이다 마음이 굳는 편이라 말투의 온도가 중요합니다.`,
          action: `불만이나 요청을 말할 때 앞에 "네가 애써주는 거 알지만~" 한 마디를 붙여 부드럽게 전달해 보세요.`,
        },
      ]
    : direction === "user_controls_partner"
    ? [
        {
          title: `1. 하루 한 번 ${partnerCleanName}님(${partnerElKo})의 선택에 무조건 찬성하기`,
          reason: `내가 주도권을 쥐기 쉬운 구도라, 의식적으로 결정권을 넘겨줄 때 ${partnerCleanName}님의 애정과 자존감이 확 살아납니다.`,
          action: "오늘 메뉴나 주말 일정은 수정·평가 없이 상대가 고른 대로 기분 좋게 따라가 보세요.",
        },
        {
          title: `2. 지적 대신 ${withParticle(`'${partnerProfile.sharedActivity}'`, "으로/로")} 분위기 풀기`,
          reason: `정면으로 마주 앉아 따지면 ${partnerElKo} 상대가 압박감을 느끼기 쉬워, 편안한 분위기에서 대화하는 게 훨씬 효과적입니다.`,
          action: `하고 싶은 이야기가 있다면 ${withParticle(partnerProfile.sharedActivity, "을/를")} 즐기며 부드럽게 꺼내보세요.`,
        },
        {
          title: "3. '왜 그렇게 했어?' 대신 '어떻게 하고 싶어?'로 질문 바꾸기",
          reason: `${partnerCleanName}님은 '${partnerProfile.hurtTrigger}'를 겪으면 방어적으로 입을 닫기 쉽습니다.`,
          action: "평가처럼 들리는 말투를 멈추고 상대의 생각부터 물어봐 주는 연습을 해보세요.",
        },
      ]
    : direction === "partner_controls_user"
    ? [
        {
          title: `1. 눈치 보지 말고 ${userName}님(${userElKo})의 취향 1가지 먼저 말하기`,
          reason: `상대 기준에 맞추다 보면 관계의 즐거움이 줄어듭니다. 내 생각을 또렷이 말할수록 ${partnerCleanName}님이 더 존중해요.`,
          action: `"나는 오늘 이게 먹고 싶어 / 이렇게 쉬고 싶어"처럼 내 취향을 당당하고 밝게 먼저 제안해 보세요.`,
        },
        {
          title: `2. 둘 다 편해지는 '${partnerProfile.sharedActivity}' 함께하기`,
          reason: `긴장감을 풀고 같은 편이라는 감각을 되살릴 때 ${partnerElKo} 상대의 날카로움도 따뜻한 보호본능으로 바뀝니다.`,
          action: `이번 주엔 ${withParticle(partnerProfile.sharedActivity, "으로/로")} 부담 없는 데이트를 잡아보세요.`,
        },
        {
          title: "3. 단호한 말투에 위축되지 말고 '의도 확인 질문' 던지기",
          reason: `${partnerCleanName}님의 표현이 직설적이어도 악의가 없는 경우가 많아, 혼자 넘겨짚으면 억울함만 쌓입니다.`,
          action: `기분이 상할 땐 속으로 삼키지 말고 "지금 화난 거야, 아니면 그냥 피곤한 거야?"라고 담백하게 물어보세요.`,
        },
      ]
    : [
        {
          title: `1. 같은 ${userElKo} 기운끼리 '먼저 웃으며 풀기' 암호 정하기`,
          reason: `성향이 닮아 한 번 자존심이 붙으면 둘 다 먼저 연락하지 않으려 버티기 쉽습니다.`,
          action: `오늘 편한 분위기에서 "우리 삐지면 이모티콘 하나로 먼저 휴전하자"고 귀여운 룰을 정해보세요.`,
        },
        {
          title: `2. 서로의 취향이 통하는 '${partnerProfile.sharedActivity}'`,
          reason: `같은 ${userElKo} 오행은 취향과 에너지 충전 방식이 비슷해 함께 즐기는 시간이 최고의 시너지를 냅니다.`,
          action: `이번 주엔 둘 다 좋아할 ${withParticle(partnerProfile.sharedActivity, "으로/로")} 기분 전환을 해보세요.`,
        },
        {
          title: "3. '나도 그랬어' 경쟁 대신 상대 이야기 끝까지 듣기",
          reason: `비슷한 기질이라 공감하려다 내 이야기로 넘어가기 쉬워, 가끔은 온전히 들어주는 시간이 필요합니다.`,
          action: "오늘 대화에서는 상대가 말하는 동안 2분만 내 반론이나 경험담을 아끼고 끝까지 들어주세요.",
        },
      ];

  const cheatKeys = {
    charmLine: partnerProfile.charmLine,
    reconcileSignal: partnerProfile.reconcileSignal,
  };

  const todayCompat = buildDailyCompatItem(
    targetDate,
    userName,
    partnerCleanName,
    relationLabel,
    userDayMasterEl,
    partnerDayMasterEl,
    1,
    sortedBirthPair
  );
  const tomorrowDate = new Date(targetDate.getTime() + 24 * 60 * 60 * 1000);
  const tomorrowCompat = buildDailyCompatItem(
    tomorrowDate,
    userName,
    partnerCleanName,
    relationLabel,
    userDayMasterEl,
    partnerDayMasterEl,
    2,
    sortedBirthPair
  );

  return {
    partnerName: partnerCleanName,
    partnerBirthDate: partnerBirth || undefined,
    partnerCalendarType: normalizedPartnerCal,
    partnerBirthHour:
      normalizedPartnerHour !== "unknown" ? normalizedPartnerHour : undefined,
    relationLabel,
    userElementKo: userElKo,
    partnerElementKo: partnerElKo,
    partnerSummary,
    score,
    gradeLabel,
    headline,
    dynamicRole,
    conflictPoint,
    solutionTip,
    actionMissions,
    cheatKeys,
    todayCompat,
    tomorrowCompat,
  };
}

export function generateSajuReport(input: SajuInput, targetDate?: Date): SajuReport {
  const cleanName = input.name.trim() || "익명";
  const calc = calculatePillars(input);
  const partnerSeedPart =
    input.menu === "compatibility" || input.partnerBirthDate
      ? `|${(input.partnerName || "").trim()}|${input.partnerBirthDate || ""}|${(input.partnerRelation || "").trim()}${input.partnerBirthHour && input.partnerBirthHour !== "unknown" ? `|${input.partnerBirthHour}` : ""}`
      : "";
  const seed = hashSeed(
    `${cleanName}|${input.birthDate}|${input.birthHour}|${input.calendarType}|${input.worry}|${input.menu}|${calc.dayMasterHanja}${calc.dayBranchHanja}${partnerSeedPart}`
  );

  const domTheme = ELEMENT_THEMES[calc.dominantElement];
  const weakTheme = ELEMENT_THEMES[calc.weakestElement];
  const stemTrait = STEM_TRAITS[calc.dayMasterHanja] ?? STEM_TRAITS["丙"];
  const branchTrait = BRANCH_TRAITS[calc.dayBranchHanja] ?? BRANCH_TRAITS["午"];
  const dayIlju = `${calc.dayMasterHangul}${calc.dayBranchHangul}(${calc.dayMasterHanja}${calc.dayBranchHanja})`;
  const worryLabel = WORRY_OPTIONS.find((w) => w.value === input.worry)?.label ?? "핵심 운세";

  const tierObj = pick(TIER_LIST, seed, 2);
  const baseOneLine = pick(ONE_LINE_FACTS[calc.dominantElement][input.worry], seed, 1);

  const HEALTH_PROFILE_MAP: Record<
    ElementKey,
    {
      vulnerableOrgans: string;
      burnoutPattern: string;
      cautionSeason2027: string;
      dailyPrescription: string;
    }
  > = {
    wood: {
      vulnerableOrgans: "간·담낭 · 눈 피로 · 목/어깨 근육 · 자율신경계",
      burnoutPattern:
        "할 일을 머릿속에 10개씩 쌓아두고 완벽하게 해내려다 뇌 과부하가 옵니다. 참을성이 바닥나면 갑자기 무기력해지고 시력 저하·편두통·어깨 결림이 한꺼번에 터집니다.",
      cautionSeason2027: "2027년 3~4월 봄 환절기 & 7월 한여름(화기 과열로 간·신경 피로 급증)",
      dailyPrescription:
        "오후 4시 이후 카페인 컷, 하루 20분 초록 숲길 걷기·스트레칭, 녹황색 채소와 충분한 수면(최소 6.5시간)이 보약입니다.",
    },
    fire: {
      vulnerableOrgans: "심혈관 · 수면 리듬 · 두피 열감 · 감정성 화병",
      burnoutPattern:
        "텐션이 오를 땐 밥 안 먹고도 밤새 달리지만, 한 번 식으면 침대 밖으로 못 나오는 극단적 에너지 소모형입니다. 억울한 일을 겪으면 가슴이 답답하고 잠을 설치는 증상이 바로 옵니다.",
      cautionSeason2027: "2027년 5~7월 정미년 화기(火氣) 절정기(심박 항진·수면 부족 주의)",
      dailyPrescription:
        "자기 전 1시간 스마트폰 블루라이트 차단, 4-7-8 호흡법 3분, 찬 음료 대신 미지근한 허브티(캐모마일·국화차)로 심열을 식히세요.",
    },
    earth: {
      vulnerableOrgans: "위장·십이지장 · 역류성 식도염 · 비장 · 하체 부종",
      burnoutPattern:
        "남들 기분 맞추고 고민 들어주느라 속으로 삭히다 위장부터 탈이 납니다. 스트레스를 매운 음식·단 음식·야식으로 풀려는 습관만 끊어도 체력의 40%가 살아납니다.",
      cautionSeason2027: "2027년 4월·7월·10월 환절기(소화기 정체 및 급격한 피로 누적)",
      dailyPrescription:
        "취침 3시간 전 금식, 식사 시간 20분 이상 천천히 씹기, 점심 식후 15분 햇볕 산책으로 묵직한 습담(濕痰)을 털어내세요.",
    },
    metal: {
      vulnerableOrgans: "호흡기·폐·기관지 · 피부 장벽 · 대장(과민성 장)",
      burnoutPattern:
        "스스로 기준이 높고 예민해 작은 변수에도 신경이 날카로워집니다. 겉으로 티를 안 내도 속으로 긴장이 풀리지 않아 건조성 피부 트러블·비염·장 트러블로 신호가 옵니다.",
      cautionSeason2027: "2027년 6~8월 여름 과열기 & 10~11월 건조한 가을(기관지·피부 주의)",
      dailyPrescription:
        "실내 습도 50% 유지, 유산소 호흡 운동(수영·러닝·요가), 도라지·배 등 흰색(백색) 식재료와 유산균 루틴이 필수입니다.",
    },
    water: {
      vulnerableOrgans: "신장·방광 · 수족냉증 · 호르몬 밸런스 · 허리/관절",
      burnoutPattern:
        "밤늦게까지 생각이 꼬리를 물고 이어져 낮밤이 바뀌기 쉽습니다. 움직임이 줄어들면 혈액순환이 급격히 막히면서 아침 부종·만성 저체온·멘탈 다운이 연쇄적으로 찾아옵니다.",
      cautionSeason2027: "2027년 1~2월 한겨울 & 11~12월 연말(면역력 저하 및 냉증 주의)",
      dailyPrescription:
        "기상 직후 따뜻한 물 1잔, 주 3회 반신욕 또는 하체 근력 운동(스쿼트), 하루 물 1.5L 수분 섭취로 순환을 강제로 돌려야 합니다.",
    },
  };

  const todayReport = calculateTodayFortune(
    { ...input, name: cleanName },
    calc.dayMasterHanja,
    calc.dayBranchHanja,
    calc.weakestElement,
    targetDate
  );

  const menuSubHooks: Record<MenuCategory, string> = {
    newyear2027: `2027 정미년(丁未年)과 ${cleanName}님의 ${dayIlju} 일주가 만나 '${branchTrait.jeongMiRelationBadge}' 흐름을 만듭니다.`,
    today: `${todayReport.dateLabel} 오늘의 ${todayReport.todayGanZhiHangul}(${todayReport.todayGanZhiHanja}) 일진과 ${cleanName}님 원국의 정밀 스캔 결과입니다.`,
    lifetime: `${cleanName}님의 타고난 ${dayIlju} 일주와 ${stemTrait.symbol} 기질을 뼈대까지 분해한 정밀 리포트입니다.`,
    wealth: `${cleanName}님(${dayIlju})에게 맞는 돈 버는 루트(${branchTrait.windfallStyle})를 돈 되는 기준 100%로 스캔했습니다.`,
    love: `${cleanName}님의 ${dayIlju} 일주 도화살 시기와 끌리는 인연 패턴을 정밀 분석했습니다.`,
    compatibility: `${cleanName}님과 ${input.partnerName?.trim() || "상대방"}(${input.partnerRelation?.trim() || "연인"})님의 오행 케미와 오늘·내일 궁합을 정밀 분석했습니다.`,
    daeun: `${cleanName}님의 10년 단위 대운 흐름과 인생 최고의 황금 전성기 나이대를 산출했습니다.`,
    yeonun: `${cleanName}님의 2026~2028년 3개년 세운 상승·주의 곡선을 대조했습니다.`,
    taekil: `${cleanName}님의 ${dayIlju} 일주와 가장 잘 맞는 계약·이직·연애 대박 길일을 선별했습니다.`,
    exam: `${cleanName}님의 ${dayIlju} 일주 문창·학당 기운과 2027년 시험·면접 합격 타이밍을 정밀 스캔했습니다.`,
    health: `${cleanName}님의 오행 과다(${domTheme.nameKo})·결핍(${weakTheme.nameKo}) 데이터로 취약 장기와 멘탈 번아웃 신호를 정밀 스캔했습니다.`,
  };

  const hashtagsByEl: Record<ElementKey, string[]> = {
    wood: ["#기획력천재", "#호구조심", "#청룡오라"],
    fire: ["#매력부자", "#금사빠주의", "#주작오라"],
    earth: ["#묵직한실세", "#후반역전", "#황룡오라"],
    metal: ["#예리한직관", "#독립체질", "#백호수호"],
    water: ["#뇌섹전략가", "#직감만렙", "#현무오라"],
  };

  const monthlyFlow = buildMonthlyFlow(seed, calc.dominantElement, calc.dayBranchHanja, input.worry);
  const worstMonth = [...monthlyFlow].sort((a, b) => a.score - b.score)[0];
  const bestMonth = [...monthlyFlow].sort((a, b) => b.score - a.score)[0];

  // 사람마다 서로 다른 6종 아키타입 중 선택해 제목·본문·방어룰이 겹치지 않게 생성
  const mistakeArchetype = pick(MISTAKE_ARCHETYPES, seed, Math.floor(seed / 7));
  const criticalMistake2027 = {
    dangerMonth: `2027년 ${worstMonth.month}월 (${branchTrait.jeongMiRelationBadge})`,
    title: mistakeArchetype.titleTemplate(branchTrait, domTheme.nameKo),
    detail: mistakeArchetype.detailTemplate({
      name: cleanName,
      dayIlju,
      domKo: domTheme.nameKo,
      weakKo: weakTheme.nameKo,
      stemTrait,
      branchTrait,
      month: worstMonth.month,
      worryLabel,
    }),
    actionRule: mistakeArchetype.ruleTemplate(worstMonth.month, branchTrait),
  };

  const windfallDetails: Record<WorryTopic, string> = {
    wealth: `${cleanName}님(${dayIlju})은 ${stemTrait.jeongMi2027Note}. 특히 ${bestMonth.month}월엔 '${branchTrait.windfallStyle}' 루트에서 기대 이상의 현금 흐름이 열리니, 평소 다져둔 인맥·포트폴리오의 단가를 과감히 올리세요.`,
    career: `직무·포지션 전환운이 가장 강한 ${bestMonth.month}월은 ${cleanName}님의 ${domTheme.nameKo} 강점이 시장에서 최고 대우를 받는 시점입니다. ${withParticle(`'${branchTrait.windfallStyle}'`, "을/를")} 앞세워 연봉·직급 레버리지를 당기세요.`,
    love: `${bestMonth.month}월엔 관계운이 돈과 연결되는 흐름입니다. ${dayIlju} 특유의 매력이 정점을 찍으면서 귀인형 파트너나 협업 제안이 동시에 들어오는 시너지 구간입니다.`,
    relationship: `사람으로 돈이 들어오는 ${bestMonth.month}월! 단, 쓸데없는 인맥 정리가 먼저 끝나야 '${branchTrait.windfallStyle}' 기회를 쥔 핵심 인물이 ${cleanName}님 쪽으로 붙습니다.`,
    health: `컨디션과 집중력이 최고치를 찍는 ${bestMonth.month}월엔 일 처리 효율이 2배로 뛰며 보너스·부가 수입까지 따라붙습니다. 상반기 체력 관리가 곧 하반기 잔고입니다.`,
  };

  const windfallRouteByMatrix: Record<ElementKey, string[]> = {
    wood: ["콘텐츠·기획 IP & 사이드 프로젝트(N잡)", "스카우트 이직 & 신규 팀 리딩 수익"],
    fire: ["퍼스널 브랜딩·세일즈 & 주목도 수익", "콜라보·커머스 & 단기 고수익 딜"],
    earth: ["본업 핵심 실세 포지션 & 우량 자산 축적", "자격·문서 계약 & 부동산/장기 현금흐름"],
    metal: ["고단가 전문 기술·컨설팅 & 연봉 점프", "프리랜서 독립 & 검증 기반 프리미엄 수주"],
    water: ["정보 차익·데이터 분석 & 비대면 파이프라인", "해외/온라인 채널 & 조용한 다중 수익원"],
  };

  const talismanBase = TALISMAN_MAP[calc.weakestElement];

  const userDayMasterEl = getDayMasterElement(
    calc.dayMasterHanja,
    calc.dominantElement
  );
  const compatibility =
    input.menu === "compatibility" || (input.partnerBirthDate && input.partnerName)
      ? buildCompatibilityReport(
          cleanName,
          input.birthDate,
          input.partnerName || "그 사람",
          input.partnerBirthDate || "1995-08-20",
          userDayMasterEl,
          input.partnerRelation || "연인",
          targetDate,
          input.partnerBirthHour || "unknown",
          calc.dayBranchHanja,
          input.partnerCalendarType || "solar"
        )
      : undefined;

  const todayFocusLineByWorry: Record<WorryTopic, string> = {
    wealth: todayReport.signals.wealth.summary,
    love: todayReport.signals.love.summary,
    career: todayReport.signals.work.summary,
    relationship: todayReport.signals.love.summary,
    health: todayReport.signals.condition.summary,
  };

  // ① 실제 만세력 기반 10년 대운(大運) 산출: lunar-javascript getYun(성별) → 5개 대운
  const evaluateGanZhiFlow = (gzHanja: string) => {
    const stem = gzHanja[0] || "甲";
    const branch = gzHanja[1] || "子";
    const stemEl = CHAR_ELEMENT_MAP[stem] ?? "wood";
    const branchEl = CHAR_ELEMENT_MAP[branch] ?? "earth";
    const pairBr = `${calc.dayBranchHanja}${branch}`;
    const isHarmony = COMPAT_BRANCH_HARMONY.has(pairBr);
    const isSamhap = COMPAT_BRANCH_SAMHAP.has(pairBr);
    const isClash = CLASH_PAIRS.has(pairBr);
    const isWonjin = COMPAT_BRANCH_WONJIN.has(pairBr);

    let flowScore = 74;
    if (stemEl === calc.weakestElement) flowScore += 8;
    if (branchEl === calc.weakestElement) flowScore += 9;
    if (stemEl === calc.dominantElement && branchEl === calc.dominantElement) flowScore -= 6;
    if (COMPAT_GENERATES[branchEl] === userDayMasterEl || COMPAT_GENERATES[stemEl] === userDayMasterEl) {
      flowScore += 5;
    }
    if (COMPAT_GENERATES[userDayMasterEl] === stemEl) flowScore += 3;
    if (COMPAT_CONTROLS[userDayMasterEl] === branchEl) flowScore += 4;
    if (isHarmony) flowScore += 9;
    else if (isSamhap) flowScore += 6;
    if (isClash) flowScore -= 11;
    else if (isWonjin) flowScore -= 7;

    const clampedScore = Math.min(97, Math.max(52, flowScore));
    const relationTag = isHarmony
      ? "일지 육합 · 귀인 상승"
      : isSamhap
      ? "삼합 확장 · 기회 집중"
      : isClash
      ? "일지 충 · 변화와 리셋"
      : isWonjin
      ? "원진 주의 · 관계 정비"
      : stemEl === calc.weakestElement || branchEl === calc.weakestElement
      ? `부족한 ${weakTheme.nameKo} 보완`
      : COMPAT_GENERATES[userDayMasterEl] === stemEl
      ? "식상 발산 · 재능 수익화"
      : COMPAT_CONTROLS[userDayMasterEl] === branchEl
      ? "재성 진입 · 현금 확장"
      : COMPAT_CONTROLS[stemEl] === userDayMasterEl
      ? "관성 단련 · 지위 도약"
      : "내공 축적 · 기반 다지기";

    const elementLabel = `${ELEMENT_META[stemEl].nameKo}·${ELEMENT_META[branchEl].nameKo}`;
    return {
      stem,
      branch,
      stemEl,
      branchEl,
      elementLabel,
      score: clampedScore,
      relationTag,
      isHarmony,
      isSamhap,
      isClash,
      isWonjin,
    };
  };

  const daeunDecades: DaeunDecadeItem[] = [];
  try {
    const yun = calc.ec.getYun(input.gender === "male" ? 1 : 0);
    const rawDaYuns = yun.getDaYun(8);
    for (const dy of rawDaYuns) {
      const gz = dy.getGanZhi();
      if (!gz || gz.length < 2) continue;
      if (daeunDecades.length >= 5) break;
      const startAge = dy.getStartAge();
      const endAge = dy.getEndAge();
      const decadeBucket = Math.max(10, Math.floor(startAge / 10) * 10);
      const ageRange = `${decadeBucket}대 (${startAge}~${endAge}세)`;
      const evalRes = evaluateGanZhiFlow(gz);
      const ganZhiLabel = `${toHangul(gz)}(${gz})`;
      const keyword =
        evalRes.score >= 86
          ? "황금 전성기"
          : evalRes.score >= 78
          ? "상승·확장기"
          : evalRes.score >= 68
          ? "기반·도약기"
          : "변화·정비기";
      const summary = evalRes.isClash
        ? `${ganZhiLabel} 대운은 일지(${calc.dayBranchHanja})와 충돌이 걸려 직장·주거·인간관계의 판이 크게 바뀌는 전환기입니다. 기존 틀을 붙잡기보다 과감히 환경을 리셋할수록 새 수익 루트가 열립니다.`
        : evalRes.isHarmony || evalRes.isSamhap
        ? `${ganZhiLabel} 대운이 ${dayIlju} 일주와 합을 이루어 귀인과 결정적 기회가 한꺼번에 들어오는 10년입니다. ${withParticle(`'${branchTrait.windfallStyle}'`, "을/를")} 중심으로 몸값과 자산 규모를 확실히 키우세요.`
        : evalRes.stemEl === calc.weakestElement || evalRes.branchEl === calc.weakestElement
        ? `원국에 부족하던 ${weakTheme.nameKo} 기운이 ${ganZhiLabel} 대운에서 채워지며 막혀 있던 흐름이 시원하게 트입니다. 재물·건강·관계 균형이 안정되면서 장기 자산이 쌓이는 시기입니다.`
        : `${ganZhiLabel}(${evalRes.elementLabel}) 대운은 '${evalRes.relationTag}' 흐름이 주도하는 10년입니다. ${stemTrait.symbol} 기질의 전문성을 한 분야에 깊게 쌓을수록 후반부로 갈수록 성과가 커집니다.`;

      daeunDecades.push({
        ageRange,
        ganZhi: ganZhiLabel,
        elementKo: `${ELEMENT_META[evalRes.branchEl].nameKo}(${ELEMENT_META[evalRes.branchEl].hanja})`,
        score: evalRes.score,
        keyword,
        summary,
      });
    }
  } catch {
    // fallback handled below if empty
  }

  if (daeunDecades.length === 0) {
    const fallbackGzs = ["甲午", "乙未", "丙申", "丁酉", "戊戌"];
    fallbackGzs.forEach((gz, idx) => {
      const startAge = 10 + idx * 10;
      const evalRes = evaluateGanZhiFlow(gz);
      const ganZhiLabel = `${toHangul(gz)}(${gz})`;
      daeunDecades.push({
        ageRange: `${startAge}대 (${startAge}~${startAge + 9}세)`,
        ganZhi: ganZhiLabel,
        elementKo: `${ELEMENT_META[evalRes.branchEl].nameKo}(${ELEMENT_META[evalRes.branchEl].hanja})`,
        score: evalRes.score,
        keyword: evalRes.score >= 85 ? "황금 전성기" : evalRes.score >= 75 ? "상승 기반" : "내공 축적",
        summary: `${ganZhiLabel} 대운은 '${evalRes.relationTag}' 기운이 강해 ${dayIlju} 일주의 잠재력을 끌어올리는 10년입니다.`,
      });
    });
  }
  const bestDecade = [...daeunDecades].sort((a, b) => b.score - a.score)[0];

  // ② 실제 3개년 세운(2026 병오 · 2027 정미 · 2028 무신) 간지 상호작용 기반 연운 산출
  const yeonunDefs: Array<{ year: number; gz: string; label: string }> = [
    { year: 2026, gz: "丙午", label: "병오(丙午)" },
    { year: 2027, gz: "丁未", label: "정미(丁未)" },
    { year: 2028, gz: "戊申", label: "무신(戊申)" },
  ];
  const yeonunYears: YeonunYearItem[] = yeonunDefs.map(({ year, gz, label }) => {
    const ev = evaluateGanZhiFlow(gz);
    const badge = year === 2027 ? branchTrait.jeongMiRelationBadge : ev.relationTag;
    const summary =
      year === 2027
        ? `${stemTrait.jeongMi2027Note}. 특히 ${bestMonth.month}월(${bestMonth.score}점) 전후에 결정적 제안과 수익 기회가 집중되고, ${worstMonth.month}월엔 리스크 방어가 핵심입니다.`
        : ev.isClash
        ? `${year}년 ${label}년은 일지(${calc.dayBranchHanja})와 정면 충이 걸려 이직·이사·관계 재편 등 환경 변화 폭이 큰 해입니다. 무리한 투자보다 기존 비효율을 정리하고 새 판을 여는 데 유리합니다.`
        : ev.isHarmony || ev.isSamhap
        ? `${year}년 ${label}년은 ${dayIlju} 일주와 합을 이루어 협업·귀인·성과가 매끄럽게 이어지는 상승기입니다. 평소 준비한 프로젝트나 승부수를 과감하게 띄우기 좋습니다.`
        : ev.stemEl === calc.weakestElement || ev.branchEl === calc.weakestElement
        ? `${year}년 ${label}년은 원국에 부족한 ${weakTheme.nameKo} 기운이 보충되며 막혀 있던 일과 컨디션이 풀리는 안정·확장기입니다.`
        : `${year}년 ${label}년은 '${ev.relationTag}' 흐름이 중심이 되어 ${cleanName}님의 실속과 전문성을 차근차근 자산으로 굳히는 해입니다.`;
    return {
      year,
      ganZhi: label,
      score: year === 2027 ? Math.round((ev.score + bestMonth.score) / 2) : ev.score,
      badge,
      summary,
    };
  });
  const bestYeonun = [...yeonunYears].sort((a, b) => b.score - a.score)[0];

  // ③ 향후 60일 만세력 전수 스캔 → 합·보완오행 점수 기반 길일 3선 (충/원진 제외, 최소 6일 간격)
  const kstNowMs = (targetDate ? targetDate.getTime() : Date.now()) + 9 * 60 * 60 * 1000;
  const purposes = [
    "계약 · 연봉 협상 · 이직 지원",
    "고백 · 소개팅 · 중요한 만남",
    "목돈 정산 · 이사 · 새 프로젝트 시작",
  ];
  const taekilCandidates: Array<{
    offsetDays: number;
    dateLabel: string;
    ganZhi: string;
    score: number;
    reason: string;
  }> = [];
  for (let offsetDays = 2; offsetDays <= 60; offsetDays += 1) {
    const dObj = new Date(kstNowMs + offsetDays * 86400000);
    const y = dObj.getUTCFullYear();
    const m = dObj.getUTCMonth() + 1;
    const d = dObj.getUTCDate();
    const gz = Solar.fromYmdHms(y, m, d, 12, 0, 0).getLunar().getEightChar().getDay() || "丙寅";
    const ev = evaluateGanZhiFlow(gz);
    if (ev.isClash || ev.isWonjin) continue;
    const gzLabel = `${toHangul(gz)}(${gz})일`;
    const reason = ev.isHarmony
      ? `${gzLabel}은 ${cleanName}님의 일지(${calc.dayBranchHanja})와 육합을 이루어 협상·만남의 체결력이 최고조에 달하는 날입니다.`
      : ev.isSamhap
      ? `${gzLabel}은 일주(${dayIlju})와 삼합 흐름을 만들어 새로운 시작·계약·귀인 연결에 강한 추진력을 보태줍니다.`
      : ev.stemEl === calc.weakestElement || ev.branchEl === calc.weakestElement
      ? `${gzLabel}은 원국에 부족한 ${weakTheme.nameKo} 기운을 직접 채워주어 판단이 또렷하고 실수 없는 결정을 내리기 좋습니다.`
      : `${gzLabel}은 일주(${dayIlju})와 충돌 없이 '${ev.relationTag}' 흐름이 안정적으로 흐르는 실속 길일입니다.`;
    taekilCandidates.push({
      offsetDays,
      dateLabel: `${y}년 ${m}월 ${d}일`,
      ganZhi: gzLabel,
      score: ev.score,
      reason,
    });
  }
  taekilCandidates.sort((a, b) => b.score - a.score || a.offsetDays - b.offsetDays);
  const pickedTaekil: typeof taekilCandidates = [];
  for (const cand of taekilCandidates) {
    if (pickedTaekil.length >= 3) break;
    if (pickedTaekil.every((p) => Math.abs(p.offsetDays - cand.offsetDays) >= 6)) {
      pickedTaekil.push(cand);
    }
  }
  pickedTaekil.sort((a, b) => a.offsetDays - b.offsetDays);
  const recommendedDates: TaekilDateItem[] = pickedTaekil.map((item, idx) => ({
    dateLabel: item.dateLabel,
    ganZhi: item.ganZhi,
    purpose: purposes[idx] ?? purposes[0],
    reason: item.reason,
  }));

  const oneLineByMenu: Record<MenuCategory, string> = {
    today: `[오늘 ${todayReport.todayGanZhiHangul}일진 ${todayReport.score}점] ${todayReport.relationBadge} — ${todayFocusLineByWorry[input.worry]}`,
    newyear2027: `[2027 ${branchTrait.jeongMiRelationBadge}] ${bestMonth.month}월 대운 상승 · ${worstMonth.month}월 주의 — ${baseOneLine}`,
    lifetime: `${dayIlju} 타고난 ${stemTrait.symbol} 팔자 — ${stemTrait.outerMask}, ${baseOneLine}`,
    wealth: `${dayIlju} 재물·천직 스캔 — ${withParticle(`'${branchTrait.windfallStyle}'`, "으로/로")} ${bestMonth.month}월 몸값 터지는 구조`,
    love: `${dayIlju} 연애 사주 — 겉으론 쿨해도 내 사람에겐 올인하다 상처받기 쉬운 팔자`,
    compatibility: `${cleanName} × ${compatibility?.partnerName || "상대방"} 궁합 ${compatibility?.score ?? 84}점 — ${compatibility?.gradeLabel || "끌림과 긴장이 공존하는 케미"}`,
    daeun: `${cleanName}님의 황금 대운은 ${bestDecade.ageRange} ${bestDecade.ganZhi} 구간에 정점을 찍습니다`,
    yeonun: `2026~2028년 3년 운세 — ${bestYeonun.year}년 ${bestYeonun.ganZhi}(${bestYeonun.score}점)이 가장 강한 상승 피크`,
    taekil: `${dayIlju} 맞춤 길일 스캔 완료 — 중요 계약·이직·고백에 딱 맞는 대박 날짜 3선`,
    exam: `${dayIlju} 합격운 스캔 — ${bestMonth.month}월 전후 문창·관운 집중, 실전 적중력 급상승 구간`,
    health: `${domTheme.nameKo} 과열·${weakTheme.nameKo} 결핍 체질 — ${pick(ONE_LINE_FACTS[calc.dominantElement].health, seed, 1)}`,
  };
  const oneLineFact = oneLineByMenu[input.menu] || `${stemTrait.symbol} 기질의 ${baseOneLine}`;

  const loveReport: LoveReport = {
    patternTitle: `${dayIlju} 일주의 연애 본성: '${stemTrait.outerMask}'`,
    attractionTrigger: `겉으로는 무덤덤해 보여도, '${stemTrait.innerDrive}' 기질을 알아봐 주고 말 한마디를 섬세하게 기억해 주는 상대에게 무장해제됩니다.`,
    goldenTiming: `2027년 ${bestMonth.month}월과 ${((bestMonth.month + 4) % 12) + 1}월에 도화·인연운이 가장 강하게 열립니다.`,
    lovePrescription: `상대방 비위를 맞추다 지쳐 혼자 잠수 타는 습관만 버리세요. 서운함은 다음 날 낮 1시 전에 담백한 1문장으로 말해야 오래 갑니다.`,
  };

  const sortedExamMonths = [...monthlyFlow].sort((a, b) => b.score - a.score);
  const secondBestMonth = sortedExamMonths[1] ?? bestMonth;
  const passScore = Math.min(
    97,
    Math.max(74, Math.round(bestMonth.score * 0.65 + 32 + ((seed % 7) - 3)))
  );
  const passGradeLabel =
    passScore >= 90
      ? "문창·관운 최상위 · 단기 합격권"
      : passScore >= 82
      ? "실전 집중형 · 안정 합격권"
      : "꾸준한 축적형 · 후반 역전 합격권";
  const studyStyleByEl: Record<ElementKey, string> = {
    wood: "목(木) 기운이 강해 큰 목차·개념 트리부터 뼈대를 세우고 가지를 치듯 암기할 때 기억력이 2배로 뜁니다. 백지 복습법이 가장 잘 맞아요.",
    fire: "화(火) 기운이 강해 남에게 설명하듯 입으로 읊거나 스터디 피드백을 받을 때 뇌가 즉시 각성됩니다. 25분 몰입 + 5분 환기 리듬을 추천합니다.",
    earth: "토(土) 기운이 강해 단권화 노트 한 권을 끝까지 다회독하며 기출 오답을 묵직하게 쌓는 방식에서 압도적인 실전 안정감을 발휘합니다.",
    metal: "금(金) 기운이 강해 불필요한 지엽 개념을 쳐내고 출제 빈도와 논리 구조·키워드만 예리하게 압축 정리할수록 점수가 수직 상승합니다.",
    water: "수(水) 기운이 강해 새벽·조용한 혼자만의 시간대에 흐름과 맥락을 연결해 통섭적으로 이해할 때 어려운 응용·서술형 문제까지 뚫어냅니다.",
  };
  const studySlotByEl: Record<ElementKey, string> = {
    wood: "오전 06:30~09:30 (청량한 아침 시간대)",
    fire: "오전 10:00~12:30 & 오후 14:00~16:30",
    earth: "오후 13:30~17:00 (안정적인 낮 집중 구간)",
    metal: "오후 16:00~19:00 & 저녁 복습 타임",
    water: "밤 21:00~23:30 또는 이른 새벽 05:30~08:00",
  };
  const examReport: ExamReport = {
    passScore,
    passGradeLabel,
    headline: `${cleanName}님(${dayIlju})은 ${domTheme.nameKo} 강점과 2027년 ${bestMonth.month}월(${bestMonth.score}점) 문창 기운이 맞물려, 막판 집중력으로 커트라인을 돌파하는 합격 구조입니다.`,
    strengthStudyStyle: studyStyleByEl[calc.dominantElement],
    bestExamMonths: `최적 응시·발표 골든타임은 2027년 ${bestMonth.month}월(${bestMonth.score}점) & ${secondBestMonth.month}월(${secondBestMonth.score}점)입니다. 최종 면접·실기·원서 접수 일정도 이 상승 구간에 맞추면 승률이 높습니다.`,
    cautionTrap: `${worstMonth.month}월 전후엔 ${weakTheme.nameKo} 기운 결핍으로 막판 컨디션 난조와 '알던 문제 고쳐 틀리기' 실수가 잦아집니다. 시험 2주 전부터 새 교재 추가를 멈추고 기출 오답만 반복하세요.`,
    luckyStudySetup: `최고 몰입 시간대는 ${studySlotByEl[calc.dominantElement]}입니다. 책상 배치나 좌석은 ${talismanBase.luckyDirection}을 바라보고, ${talismanBase.luckyColor} 필기구·${withParticle(talismanBase.luckyItem, "을/를")} 곁에 두면 긴장 완화와 문창운 상승에 좋습니다.`,
    dDayChecklist: [
      "D-7: 새로운 요약서나 모의고사 욕심을 끊고, 기존 오답 노트 1권만 3회독하며 감각 잠그기",
      "D-1: 평소 취침 루틴 그대로 밤 11시 전 소등하고, 낯선 보양식·고카페인 대신 미지근한 물 챙기기",
      `시험 당일: ${talismanBase.luckyColor} 포인트 소품을 지니고 1번으로 헷갈린 선지는 절대 마지막 3분에 고치지 않기`,
    ],
  };

  const elementDiagnosis = `${dayIlju} 일주 기준, 가장 강한 기운은 ${domTheme.nameKo}(${calc.elements.find((e) => e.key === calc.dominantElement)?.percentage}%)이며 보완할 기운은 ${weakTheme.nameKo}(${calc.elements.find((e) => e.key === calc.weakestElement)?.percentage}%)입니다.`;

  return {
    id: `sf-${seed.toString(36)}`,
    createdAt: new Date().toISOString(),
    input: { ...input, name: cleanName },
    pillars: calc.pillars,
    dayMasterHanja: calc.dayMasterHanja,
    dayMasterHangul: calc.dayMasterHangul,
    dayBranchHanja: calc.dayBranchHanja,
    dayBranchHangul: calc.dayBranchHangul,
    relation2027Label: branchTrait.jeongMiRelationBadge,
    elements: calc.elements,
    dominantElement: calc.dominantElement,
    weakestElement: calc.weakestElement,
    elementDiagnosis,
    tierBadge: tierObj.tier,
    percentileText: tierObj.desc,
    oneLineFact,
    subHook: menuSubHooks[input.menu],
    hashtags: hashtagsByEl[calc.dominantElement],
    todayReport,
    criticalMistake2027,
    windfallTiming: {
      bestMonth: `2027년 ${bestMonth.month}월 (운세 점수 ${bestMonth.score}점)`,
      moneyRoute: `${pick(windfallRouteByMatrix[calc.dominantElement], seed, 4)} · ${branchTrait.windfallStyle}`,
      detail: windfallDetails[input.worry],
    },
    coreFactReport: {
      temperament: `${cleanName}님은 ${dayIlju} 일주로 '${stemTrait.outerMask}' 성향과 ${branchTrait.nameKo} 특유의 ${withParticle(`'${branchTrait.innerEngine}'`, "이/가")} 결합된 타입입니다. ${pick(CORE_TEMPERAMENT_ENDINGS, seed, 3)}`,
      moneyLeakHabit: `${stemTrait.moneyHabitAngle} 패턴이 반복되는 가운데, 특히 ${weakTheme.nameKo} 기운이 허해지는 ${worstMonth.month}월 전후엔 기준 없이 결제 금액이 커집니다. 월급일 다음날 선저축 자동이체부터 잠가야 잔고가 쌓입니다.`,
      toxicRelationWarning: `${cleanName}님이 가장 피해야 할 상극 유형은 '${stemTrait.relationTrigger}'입니다. ${pick(TOXIC_ACTION_ADVICE, seed, 5)}`,
    },
    healthReport: {
      vulnerableOrgans: `${HEALTH_PROFILE_MAP[calc.weakestElement].vulnerableOrgans} (보완 필요: ${weakTheme.nameKo})`,
      burnoutPattern: `${cleanName}님(${dayIlju})은 ${HEALTH_PROFILE_MAP[calc.dominantElement].burnoutPattern}`,
      cautionSeason2027: `${HEALTH_PROFILE_MAP[calc.weakestElement].cautionSeason2027} · ${branchTrait.jeongMiRelationBadge} 시기`,
      dailyPrescription: HEALTH_PROFILE_MAP[calc.weakestElement].dailyPrescription,
    },
    daeunReport: {
      goldenAge: bestDecade.ageRange,
      headline: `${cleanName}님의 10년 대운 중 '${bestDecade.ageRange} ${bestDecade.ganZhi}' 구간이 가장 강한 황금기입니다.`,
      decades: daeunDecades,
    },
    yeonunReport: {
      headline: `${cleanName}님의 2026~2028 3년 세운 중 ${bestYeonun.year}년 ${bestYeonun.ganZhi}(${bestYeonun.score}점)이 가장 강한 상승 구간입니다.`,
      years: yeonunYears,
    },
    taekilReport: {
      headline: `${cleanName}님의 일주(${dayIlju})와 상충 없이 합을 이루는 향후 60일 내 최적의 길일 3선입니다.`,
      avoidDatesNote: `일지(${calc.dayBranchHanja})와 정면 충돌(충)하는 날과 2027년 ${worstMonth.month}월 큰돈 계약은 피하세요.`,
      recommendedDates,
    },
    loveReport,
    examReport,
    monthlyFlow,
    talisman: {
      missingElement: calc.weakestElement,
      missingElementKo: weakTheme.nameKo,
      ...talismanBase,
    },
    compatibility,
  };
}

export function previewFourPillars(
  birthDate: string,
  calendarType: CalendarType,
  birthHour: string,
  birthRegion?: string
): PillarInfo[] {
  const calc = calculatePillars({
    name: "미리보기",
    gender: "female",
    birthDate: birthDate || "1996-05-14",
    calendarType,
    birthHour: birthHour || "unknown",
    birthRegion: birthRegion || "서울",
    worry: "wealth",
    menu: "lifetime",
  });
  return calc.pillars;
}

const CATCHER_POETIC_QUOTES: Array<{ quote: string; sub: string }> = [
  { quote: "고요한 물이 깊다.", sub: "덴마크 속담" },
  { quote: "작은 친절이 큰 운을 데려온다.", sub: "오늘의 길운 문장" },
  { quote: "서두르지 않는 발걸음이 가장 멀리 간다.", sub: "달토의 한 줄" },
  { quote: "오늘 웃은 만큼 내일의 복이 자란다.", sub: "동양 명리 격언" },
  { quote: "같은 마음이 아닐 땐 내 편부터 챙기자.", sub: "달토의 따뜻한 직언" },
  { quote: "빈 손에 쥔 당근 하나가 내일 황금이 된다.", sub: "달빛 격언" },
];

export function generateDailyCatcherDraw(
  profile: SavedSajuProfile,
  targetDate?: Date
): DailyCatcherDraw {
  const report = generateSajuReport(
    {
      name: profile.name,
      gender: profile.gender,
      birthDate: profile.birthDate,
      calendarType: profile.calendarType,
      birthHour: profile.exactTime || profile.birthHour,
      birthRegion: profile.birthCity || "서울",
      worry: "wealth",
      menu: "today",
    },
    targetDate
  );

  const todayInfo = getTodayKstInfo(targetDate);
  const shortMonthDay = todayInfo.dateLabel.replace(/^\d{4}년\s*/, "");
  const score = report.todayReport?.score ?? 78;
  const seed = hashSeed(`${profile.id}|${profile.birthDate}|${todayInfo.dateKey}`);
  const poetic = CATCHER_POETIC_QUOTES[seed % CATCHER_POETIC_QUOTES.length];

  return {
    dateKey: todayInfo.dateKey,
    dateDisplay: shortMonthDay,
    profileId: profile.id,
    profileName: profile.name,
    score,
    quote: poetic.quote,
    quoteSub: poetic.sub,
    luckyNumber: report.talisman.luckyNumber,
    luckyColor: report.talisman.luckyColor.split(/[·&,]/)[0].trim(),
    luckyItem: report.talisman.luckyItem.split(/[·&,]/)[0].trim(),
  };
}
