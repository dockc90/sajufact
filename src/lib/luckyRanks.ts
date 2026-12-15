export interface LuckyRankInfo {
  rank: number;
  id: string;
  minScore: number;
  maxScore: number;
  titleKo: string;
  subtitleKo: string;
  emoji: string;
  defaultGender: "male" | "female";
  image: string;
  pillBg: string;
  pillText: string;
  moodHeadline: string;
  moodDesc: string;
}

export const LUCKY_RANKS: LuckyRankInfo[] = [
  {
    rank: 1,
    id: "rank-01-king",
    minScore: 95,
    maxScore: 100,
    titleKo: "임금",
    subtitleKo: "조선의 주인",
    emoji: "👑",
    defaultGender: "male",
    image: "/images/ranks/rank-01-king.webp",
    pillBg: "bg-gradient-to-r from-[#b45309] to-[#be123c] text-white",
    pillText: "text-amber-800",
    moodHeadline: "온 세상이 내 편으로 기우는 용상 데이",
    moodDesc:
      "어디를 가도 환대와 귀인이 먼저 줄 서는 황금 기운이에요. 망설이던 큰 결정도 오늘 밀어붙이면 완벽히 내 편이 돼요.",
  },
  {
    rank: 2,
    id: "rank-02-prince",
    minScore: 90,
    maxScore: 94,
    titleKo: "왕세자",
    subtitleKo: "빛나는 후계자",
    emoji: "🌟",
    defaultGender: "male",
    image: "/images/ranks/rank-02-prince.webp",
    pillBg: "bg-gradient-to-r from-[#5b3cc4] to-[#b45309] text-white",
    pillText: "text-violet-800",
    moodHeadline: "기대와 스포트라이트가 한몸에 모이는 날",
    moodDesc:
      "실력과 존재감이 자연스럽게 빛나며 주변의 인정을 듬뿍 받는 분위기예요. 당당한 미소 하나가 큰 기회를 데려와요.",
  },
  {
    rank: 3,
    id: "rank-03-prime",
    minScore: 85,
    maxScore: 89,
    titleKo: "영의정",
    subtitleKo: "만인지상 정승",
    emoji: "🏯",
    defaultGender: "male",
    image: "/images/ranks/rank-03-prime.webp",
    pillBg: "bg-gradient-to-r from-indigo-700 to-[#6d42c7] text-white",
    pillText: "text-indigo-800",
    moodHeadline: "판 전체를 읽고 유리하게 이끄는 날",
    moodDesc:
      "차분한 지혜와 판단력이 정점에 올라 꼬였던 일도 술술 풀려요. 한 수 앞을 내다보는 여유가 빛을 발하는 하루예요.",
  },
  {
    rank: 4,
    id: "rank-04-general",
    minScore: 80,
    maxScore: 84,
    titleKo: "대장군",
    subtitleKo: "천하무적 장수",
    emoji: "🛡️",
    defaultGender: "male",
    image: "/images/ranks/rank-04-general.webp",
    pillBg: "bg-gradient-to-r from-[#be123c] to-[#c2410c] text-white",
    pillText: "text-rose-800",
    moodHeadline: "거침없는 추진력으로 돌파하는 승리 데이",
    moodDesc:
      "고민보다 실행이 답이 되는 강인한 기운이에요. 묵혀두었던 과제나 난관에 정면으로 맞서면 깔끔하게 뚫려요.",
  },
  {
    rank: 5,
    id: "rank-05-inspector",
    minScore: 75,
    maxScore: 79,
    titleKo: "암행어사",
    subtitleKo: "정의의 마패",
    emoji: "📜",
    defaultGender: "male",
    image: "/images/ranks/rank-05-inspector.webp",
    pillBg: "bg-gradient-to-r from-[#047857] to-[#0f766e] text-white",
    pillText: "text-emerald-800",
    moodHeadline: "핵심을 꿰뚫어 반전을 만드는 마패 데이",
    moodDesc:
      "남들이 놓치는 작은 힌트에서 결정적인 기회를 발견하는 날이에요. 조용히 움직이다 결정적 한 방에 판을 뒤집어요.",
  },
  {
    rank: 6,
    id: "rank-06-magistrate",
    minScore: 70,
    maxScore: 74,
    titleKo: "사또",
    subtitleKo: "고을의 수령",
    emoji: "🏮",
    defaultGender: "male",
    image: "/images/ranks/rank-06-magistrate.webp",
    pillBg: "bg-gradient-to-r from-sky-700 to-indigo-700 text-white",
    pillText: "text-sky-800",
    moodHeadline: "내 영역을 든든하게 지켜내는 안정감",
    moodDesc:
      "중심을 잡고 주변을 다독이면 모든 흐름이 질서 있게 맞춰지는 기분 좋은 날이에요. 약속과 관계가 편안하게 무르익어요.",
  },
  {
    rank: 7,
    id: "rank-07-top-scholar",
    minScore: 65,
    maxScore: 69,
    titleKo: "장원급제",
    subtitleKo: "어사화 선비",
    emoji: "🌸",
    defaultGender: "male",
    image: "/images/ranks/rank-07-top-scholar.webp",
    pillBg: "bg-gradient-to-r from-[#9f2d5e] to-[#b54872] text-white",
    pillText: "text-pink-800",
    moodHeadline: "노력의 결실과 반가운 합격 소식이 스미는 날",
    moodDesc:
      "작은 성취가 기분 좋은 칭찬과 보상으로 돌아오는 산뜻한 흐름이에요. 배우고 표현하는 일에 행운이 가득 깃들어요.",
  },
  {
    rank: 8,
    id: "rank-08-noble",
    minScore: 60,
    maxScore: 64,
    titleKo: "양반 대감",
    subtitleKo: "풍류 귀족",
    emoji: "🎐",
    defaultGender: "male",
    image: "/images/ranks/rank-08-noble.webp",
    pillBg: "bg-gradient-to-r from-[#6d28d9] to-[#9f2d5e] text-white",
    pillText: "text-purple-800",
    moodHeadline: "여유로운 품격 속에서 복이 따라오는 날",
    moodDesc:
      "조급하게 뛰지 않아도 우아하게 페이스를 유지하면 좋은 인연과 소식이 알아서 찾아와요. 따뜻한 차 한 잔의 여유가 행운을 불러요.",
  },
  {
    rank: 9,
    id: "rank-09-merchant",
    minScore: 55,
    maxScore: 59,
    titleKo: "거상",
    subtitleKo: "황금 상단주",
    emoji: "💰",
    defaultGender: "female",
    image: "/images/ranks/rank-09-merchant.webp",
    pillBg: "bg-gradient-to-r from-[#a16207] to-[#b45309] text-white",
    pillText: "text-amber-800",
    moodHeadline: "실속과 이득을 쏠쏠히 챙기는 기분 좋은 날",
    moodDesc:
      "작은 정보나 대화가 예상 밖의 보람과 이득으로 이어지기 쉬워요. 계산이 깔끔하게 떨어져 속이 후련한 하루예요.",
  },
  {
    rank: 10,
    id: "rank-10-doctor",
    minScore: 50,
    maxScore: 54,
    titleKo: "어의",
    subtitleKo: "따뜻한 명의",
    emoji: "🍵",
    defaultGender: "female",
    image: "/images/ranks/rank-10-doctor.webp",
    pillBg: "bg-gradient-to-r from-teal-700 to-emerald-700 text-white",
    pillText: "text-teal-800",
    moodHeadline: "지친 마음을 다독이고 균형을 되찾는 날",
    moodDesc:
      "크게 오르거나 내리지 않는 포근한 기운이에요. 내 컨디션과 속도를 다정하게 돌보면 오후로 갈수록 기분이 맑아져요.",
  },
  {
    rank: 11,
    id: "rank-11-artist",
    minScore: 45,
    maxScore: 49,
    titleKo: "도화서 화원",
    subtitleKo: "낭만 화가",
    emoji: "🎨",
    defaultGender: "female",
    image: "/images/ranks/rank-11-artist.webp",
    pillBg: "bg-gradient-to-r from-fuchsia-700 to-purple-700 text-white",
    pillText: "text-fuchsia-800",
    moodHeadline: "감성과 낭만으로 나만의 색을 칠하는 날",
    moodDesc:
      "정해진 틀보다 내 취향과 영감이 빛나는 잔잔한 분위기예요. 좋아하는 음악이나 예쁜 풍경 속에서 기분 전환이 톡 이뤄져요.",
  },
  {
    rank: 12,
    id: "rank-12-scholar",
    minScore: 40,
    maxScore: 44,
    titleKo: "선비",
    subtitleKo: "서당 도령",
    emoji: "📖",
    defaultGender: "male",
    image: "/images/ranks/rank-12-scholar.webp",
    pillBg: "bg-gradient-to-r from-[#475569] to-indigo-700 text-white",
    pillText: "text-slate-700",
    moodHeadline: "조용히 내실을 다지며 내일을 준비하는 날",
    moodDesc:
      "겉으로 크게 치고 나가기보다 기본기를 정리하기 좋은 차분한 흐름이에요. 조용한 집중이 내일의 도약대가 돼요.",
  },
  {
    rank: 13,
    id: "rank-13-musician",
    minScore: 35,
    maxScore: 39,
    titleKo: "풍류 악사",
    subtitleKo: "가야금 예인",
    emoji: "🎶",
    defaultGender: "female",
    image: "/images/ranks/rank-13-musician.webp",
    pillBg: "bg-gradient-to-r from-[#5b3cc4] to-sky-700 text-white",
    pillText: "text-violet-800",
    moodHeadline: "흔들리는 바람을 흥과 리듬으로 넘기는 날",
    moodDesc:
      "계획이 살짝 어긋나도 유연한 농담과 웃음으로 분위기를 살릴 수 있어요. 마음의 여백을 넓게 잡을수록 편안해져요.",
  },
  {
    rank: 14,
    id: "rank-14-innkeeper",
    minScore: 30,
    maxScore: 34,
    titleKo: "주막 주모",
    subtitleKo: "인심 넉넉한 주인",
    emoji: "🥟",
    defaultGender: "female",
    image: "/images/ranks/rank-14-innkeeper.webp",
    pillBg: "bg-gradient-to-r from-[#c2410c] to-[#b45309] text-white",
    pillText: "text-orange-800",
    moodHeadline: "따끈한 수다와 맛있는 음식이 위로가 되는 날",
    moodDesc:
      "크게 애쓰기보다 맛있는 한 끼와 정다운 수다로 기운을 보충하기 좋아요. 사소한 일은 쿨하게 털어버리는 게 상책이에요.",
  },
  {
    rank: 15,
    id: "rank-15-peddler",
    minScore: 25,
    maxScore: 29,
    titleKo: "보부상",
    subtitleKo: "전국 유랑객",
    emoji: "🎒",
    defaultGender: "male",
    image: "/images/ranks/rank-15-peddler.webp",
    pillBg: "bg-gradient-to-r from-[#92400e] to-stone-700 text-white",
    pillText: "text-amber-900",
    moodHeadline: "이리저리 발품 팔며 부지런히 움직이는 날",
    moodDesc:
      "할 일은 조금 많지만 발걸음을 가볍게 옮기면 무사히 하루를 넘길 수 있어요. 큰 욕심보다 오늘 할 만큼만 챙기면 충분해요.",
  },
  {
    rank: 16,
    id: "rank-16-farmer",
    minScore: 20,
    maxScore: 24,
    titleKo: "농부",
    subtitleKo: "성실한 밭일꾼",
    emoji: "🥕",
    defaultGender: "male",
    image: "/images/ranks/rank-16-farmer.webp",
    pillBg: "bg-gradient-to-r from-[#15803d] to-[#047857] text-white",
    pillText: "text-emerald-900",
    moodHeadline: "당장은 더뎌 보여도 묵묵히 땀방울을 심는 날",
    moodDesc:
      "바로 결과가 안 보여 답답할 수 있지만, 오늘 성실하게 다져둔 땅에서 머지않아 큰 당근이 자라날 거예요.",
  },
  {
    rank: 17,
    id: "rank-17-blacksmith",
    minScore: 15,
    maxScore: 19,
    titleKo: "대장장이",
    subtitleKo: "불꽃 장인",
    emoji: "🔨",
    defaultGender: "male",
    image: "/images/ranks/rank-17-blacksmith.webp",
    pillBg: "bg-gradient-to-r from-[#b91c1c] to-[#b45309] text-white",
    pillText: "text-red-800",
    moodHeadline: "담금질 속에서 단단하게 단련되는 하루",
    moodDesc:
      "예민하거나 손이 많이 가는 일이 생길 수 있지만, 한 걸음 물러서 식혀가며 다듬으면 오히려 내 내공이 훨씬 단단해져요.",
  },
  {
    rank: 18,
    id: "rank-18-clown",
    minScore: 10,
    maxScore: 14,
    titleKo: "광대",
    subtitleKo: "흥 넘치는 재주꾼",
    emoji: "🎪",
    defaultGender: "female",
    image: "/images/ranks/rank-18-clown.webp",
    pillBg: "bg-gradient-to-r from-[#b54872] to-[#5b3cc4] text-white",
    pillText: "text-rose-800",
    moodHeadline: "어수선한 기운을 유쾌한 웃음으로 넘기는 날",
    moodDesc:
      "사소한 해프닝이 잦을 수 있지만 심각하게 받아들이기보다 웃고 넘기면 금방 지나가요. 오늘은 무리한 약속은 피하는 게 좋아요.",
  },
  {
    rank: 19,
    id: "rank-19-butcher",
    minScore: 5,
    maxScore: 9,
    titleKo: "백정",
    subtitleKo: "투박한 장터 상인",
    emoji: "🧺",
    defaultGender: "male",
    image: "/images/ranks/rank-19-butcher.webp",
    pillBg: "bg-gradient-to-r from-stone-600 to-slate-600 text-white",
    pillText: "text-stone-700",
    moodHeadline: "눈치 보지 말고 내 몫만 묵묵히 챙기는 방어 데이",
    moodDesc:
      "기운이 다소 거칠고 엇박자가 나기 쉬워 굳이 남의 일에 끼어들지 않는 편이 유리해요. 일찍 귀가해 내 공간에서 쉬어주세요.",
  },
  {
    rank: 20,
    id: "rank-20-servant",
    minScore: 0,
    maxScore: 4,
    titleKo: "노비",
    subtitleKo: "바쁜 심부름꾼",
    emoji: "🪵",
    defaultGender: "male",
    image: "/images/ranks/rank-20-servant.webp",
    pillBg: "bg-gradient-to-r from-slate-700 to-zinc-600 text-white",
    pillText: "text-slate-700",
    moodHeadline: "오늘 하루는 납작 엎드려 내 에너지 아끼는 날",
    moodDesc:
      "내 뜻대로 일이 잘 안 풀릴 때는 억지로 밀지 말고 가볍게 피하는 게 최고예요. 오늘은 푹 쉬며 내일의 역전운을 기다려요!",
  },
];

export const LUCKY_RANK_VARIANTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export type LuckyRankVariant = (typeof LUCKY_RANK_VARIANTS)[number];

export type LuckyRankVariantTier = "free" | "special" | "hidden";

export interface LuckyRankVariantMeta {
  id: LuckyRankVariant;
  tier: LuckyRankVariantTier;
  label: string;
  shortTag: string;
}

export const LUCKY_RANK_VARIANT_META: Record<LuckyRankVariant, LuckyRankVariantMeta> = {
  1: { id: 1, tier: "free", label: "기본 대표", shortTag: "무료" },
  2: { id: 2, tier: "special", label: "상쾌한 아침", shortTag: "스페셜" },
  3: { id: 3, tier: "special", label: "달콤 티타임", shortTag: "스페셜" },
  4: { id: 4, tier: "special", label: "봄비 우산", shortTag: "스페셜" },
  5: { id: 5, tier: "special", label: "꾸벅 낮잠", shortTag: "스페셜" },
  6: { id: 6, tier: "special", label: "계절 나들이", shortTag: "스페셜" },
  7: { id: 7, tier: "special", label: "소원 연등제", shortTag: "스페셜" },
  8: { id: 8, tier: "special", label: "열일 코믹", shortTag: "스페셜" },
  9: { id: 9, tier: "hidden", label: "초승달 그네", shortTag: "✨ 히든" },
  10: { id: 10, tier: "hidden", label: "은하수 오로라", shortTag: "✨ 히든" },
  11: { id: 11, tier: "hidden", label: "진주 위시코어", shortTag: "✨ 히든" },
  12: { id: 12, tier: "hidden", label: "만월 마스터피스", shortTag: "✨ 히든" },
};

export function getLuckyRankImage(
  rank: LuckyRankInfo,
  variant: LuckyRankVariant = 1,
  _gender?: string
): string {
  void _gender;
  const suffix = variant > 1 ? `-${variant}` : "";
  return `/images/ranks/${rank.id}${suffix}.webp`;
}

export function getLuckyRankByScore(score: number): LuckyRankInfo {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const found = LUCKY_RANKS.find(
    (r) => clamped >= r.minScore && clamped <= r.maxScore
  );
  return found ?? LUCKY_RANKS[LUCKY_RANKS.length - 1];
}
