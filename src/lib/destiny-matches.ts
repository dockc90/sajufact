import type { ElementKey, SajuReport } from "@/lib/saju-types";

export interface DestinyMatchProfile {
  id: string;
  archetypeBadge: string;
  title: string;
  emoji: string;
  keywords: string[];
  firstImpression: string;
  meetingPlaces: string;
  chemiPoint: string;
  daltoNote: string;
  palette: {
    bgFrom: string;
    bgVia: string;
    bgTo: string;
    accent: string;
  };
}

export interface ResolvedDestinyMatch {
  profile: DestinyMatchProfile;
  chemistryScore: number;
  peakLoveMonths: string;
}

const DESTINY_PROFILES: DestinyMatchProfile[] = [
  {
    id: "warm-anchor",
    archetypeBadge: "따뜻한 닻형",
    title: "조용하지만 단단하게 내 편이 되어주는 사람",
    emoji: "🕯️",
    keywords: ["은근한 배려", "감정 기복 적음", "약속 칼같음"],
    firstImpression:
      "처음엔 과묵하고 단정해 보이지만, 내가 흘린 사소한 말까지 기억해 챙겨주는 깊은 눈빛의 타입이에요.",
    meetingPlaces: "북카페·전시회, 지인의 소규모 저녁 자리, 취미 클래스",
    chemiPoint:
      "내 생각이 복잡해질 때 한마디로 중심을 잡아주며, 억지 밀당 없이 편안한 속도로 가까워져요.",
    daltoNote:
      "첫눈에 불꽃이 튀지 않아도 세 번째 만남부터 '이 사람이다' 싶은 확신이 쌓이는 인연이에요.",
    palette: {
      bgFrom: "#fff7ed",
      bgVia: "#fdf2f8",
      bgTo: "#f3e8ff",
      accent: "#7c3aed",
    },
  },
  {
    id: "sunlit-spark",
    archetypeBadge: "햇살 직진형",
    title: "웃는 얼굴로 내 경계심을 단번에 녹이는 사람",
    emoji: "☀️",
    keywords: ["솔직한 표현", "유쾌한 에너지", "먼저 다가옴"],
    firstImpression:
      "말투가 밝고 리액션이 좋아 첫 대화부터 어색함이 사라지며, 주변 분위기를 환하게 만드는 타입이에요.",
    meetingPlaces: "여행·페스티벌, 운동·러닝 모임, 활발한 프로젝트 협업",
    chemiPoint:
      "내가 혼자 고민을 삭이기 전에 먼저 '무슨 일 있어?'라고 물어봐 주어 관계가 빠르게 깊어져요.",
    daltoNote:
      "상대가 먼저 호감을 표현할 때 괜히 튕기기보다 반 박자만 솔직하게 웃어주면 급진전해요.",
    palette: {
      bgFrom: "#fefce8",
      bgVia: "#fff1f2",
      bgTo: "#f5f3ff",
      accent: "#db2777",
    },
  },
  {
    id: "sharp-muse",
    archetypeBadge: "지적 뮤즈형",
    title: "대화가 끊기지 않고 시야를 넓혀주는 사람",
    emoji: "✨",
    keywords: ["센스 있는 유머", "자기 일에 프로", "깊은 대화"],
    firstImpression:
      "깔끔한 취향과 또렷한 눈빛이 돋보이고, 짧은 대화만 나눠도 '말이 정말 잘 통한다'고 느끼게 해요.",
    meetingPlaces: "직무 세미나·스터디, 브런치 카페, 취향이 겹치는 커뮤니티",
    chemiPoint:
      "서로의 커리어와 꿈을 응원하며 함께 성장하는 파트너십 케미가 폭발해요.",
    daltoNote:
      "감정적인 하소연보다 '요즘 내가 재밌어하는 것'을 나눌 때 상대의 호감도가 2배로 올라가요.",
    palette: {
      bgFrom: "#eef2ff",
      bgVia: "#fdf4ff",
      bgTo: "#fff7ed",
      accent: "#4f46e5",
    },
  },
  {
    id: "forest-healer",
    archetypeBadge: "숲속 힐러형",
    title: "함께 있으면 숨이 트이고 잠이 잘 오는 사람",
    emoji: "🌿",
    keywords: ["부드러운 목소리", "자연스러운 취향", "긴 호흡의 애정"],
    firstImpression:
      "꾸민 듯 안 꾸민 듯 깔끔한 스타일에 다정한 말투를 가져, 처음부터 오래 알고 지낸 듯 편안해요.",
    meetingPlaces: "산책길·공원 근처 카페, 반려동물·식물·요리 모임",
    chemiPoint:
      "내 사주에서 과열된 기운을 식혀주고, 사소한 일상을 가장 행복한 추억으로 바꿔줘요.",
    daltoNote:
      "화려한 데이트보다 조용한 동네 산책과 따뜻한 밥 한 끼에서 진짜 매력이 드러나요.",
    palette: {
      bgFrom: "#ecfdf5",
      bgVia: "#f5f3ff",
      bgTo: "#fffbeb",
      accent: "#059669",
    },
  },
  {
    id: "velvet-leader",
    archetypeBadge: "다정한 리드형",
    title: "결정 장애를 단숨에 해결해 주는 듬직한 사람",
    emoji: "🌙",
    keywords: ["책임감 강함", "실행력 만점", "은근한 애교"],
    firstImpression:
      "어디서든 중심을 잡는 여유로운 태도가 매력적이고, 동선·약속을 미리 챙겨주는 센스가 돋보여요.",
    meetingPlaces: "지인 소개, 직장·비즈니스 네트워킹, 단골 식당·바",
    chemiPoint:
      "내가 애써 주도하지 않아도 기대고 쉴 수 있는 공간을 만들어 주며, 단둘이 있을 땐 의외로 다정해요.",
    daltoNote:
      "고마운 점을 구체적으로 칭찬해 주면 나에게 평생 헌신하는 타입이에요.",
    palette: {
      bgFrom: "#f5f3ff",
      bgVia: "#fdf2f8",
      bgTo: "#fff7ed",
      accent: "#6d28d9",
    },
  },
  {
    id: "artistic-wave",
    archetypeBadge: "감성 파도형",
    title: "내 감정의 결을 말없이 알아차리는 섬세한 사람",
    emoji: "🫧",
    keywords: ["풍부한 공감력", "감각적인 스타일", "로맨틱 디테일"],
    firstImpression:
      "분위기가 묘하게 끌리고 음악·사진·향기 같은 디테일한 취향이 살아 있는 감성파 타입이에요.",
    meetingPlaces: "공연·영화관, 감성 편집숍, 밤 산책·여행지",
    chemiPoint:
      "말로 다 설명하지 않아도 내 표정 변화를 먼저 읽고 마음을 어루만져 주는 깊은 교감이 생겨요.",
    daltoNote:
      "감정이 예민해질 땐 숨기지 말고 솔직하게 안아주거나 짧은 다정한 문장을 건네세요.",
    palette: {
      bgFrom: "#fdf2f8",
      bgVia: "#eef2ff",
      bgTo: "#fffbeb",
      accent: "#be185d",
    },
  },
  {
    id: "golden-artisan",
    archetypeBadge: "실속 장인형",
    title: "허세 없이 진심으로 미래를 함께 그리는 사람",
    emoji: "💎",
    keywords: ["신뢰감 최상", "경제관념 탄탄", "한 사람만 바라봄"],
    firstImpression:
      "과장된 말보다 행동으로 보여주는 담백한 매력과 깔끔한 매너가 오래 기억에 남아요.",
    meetingPlaces: "회사·전문직 모임, 오래된 친구의 소개, 재테크·자기계발 모임",
    chemiPoint:
      "현실적인 감각과 안정감을 주어 연애가 길어질수록 신뢰와 결혼 운으로 단단히 이어져요.",
    daltoNote:
      "신중해서 표현이 느릴 수 있지만, 한 번 마음을 열면 누구보다 변함없는 편이 되어줘요.",
    palette: {
      bgFrom: "#fffbeb",
      bgVia: "#f5f3ff",
      bgTo: "#fdf2f8",
      accent: "#b45309",
    },
  },
  {
    id: "breeze-companion",
    archetypeBadge: "티키타카 단짝형",
    title: "친구처럼 웃다가 어느새 연인이 되는 사람",
    emoji: "🍃",
    keywords: ["재치 있는 말빨", "편한 티키타카", "취미 공유"],
    firstImpression:
      "장난기 어린 미소와 가벼운 농담이 자연스러워 첫 만남부터 시간이 순식간에 지나가요.",
    meetingPlaces: "동호회·보드게임·맛집 투어, 가까운 지인 모임",
    chemiPoint:
      "체면 차릴 필요 없이 본래 내 모습을 그대로 보여줄 수 있어 연애 피로도가 가장 낮아요.",
    daltoNote:
      "편해진 만큼 설렘을 놓치지 않도록 가끔은 분위기를 바꾼 저녁 데이트를 만들어 보세요.",
    palette: {
      bgFrom: "#ecfeff",
      bgVia: "#f5f3ff",
      bgTo: "#fff7ed",
      accent: "#0e7490",
    },
  },
];

const BRANCH_LIST = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const ELEMENT_OFFSET: Record<ElementKey, number> = {
  wood: 0,
  fire: 1,
  earth: 2,
  metal: 3,
  water: 4,
};

export function resolveDestinyMatch(report: SajuReport): ResolvedDestinyMatch {
  const dayBranch = report.dayBranchHanja || "午";
  const branchIdx = Math.max(0, BRANCH_LIST.indexOf(dayBranch));
  const stemCode = (report.dayMasterHanja || "甲").charCodeAt(0);
  const elOff = ELEMENT_OFFSET[report.weakestElement] ?? 0;

  const idx = (branchIdx + stemCode + elOff) % DESTINY_PROFILES.length;
  const profile = DESTINY_PROFILES[idx];

  const sortedHigh = [...report.monthlyFlow].sort((a, b) => b.score - a.score);
  const top1 = sortedHigh[0]?.label || "상반기";
  const top2 = sortedHigh[1]?.label || "하반기";
  const peakLoveMonths = top2 !== top1 ? `${top1} · ${top2}` : top1;

  const chemistryScore = Math.min(
    97,
    Math.max(86, 86 + ((branchIdx * 3 + stemCode) % 11))
  );

  return {
    profile,
    chemistryScore,
    peakLoveMonths,
  };
}
