import type { ChatPersonaId } from "./saju-types";

export interface ChatPersonaConfig {
  id: ChatPersonaId;
  name: string;
  shortName: string;
  badge: string;
  tagline: string;
  description: string;
  avatar: string;
  accentGradient: string;
  pillClass: string;
  systemPromptStyle: string;
  welcomeTemplate: (name: string, birthDate: string) => string;
  defaultSuggestions: string[];
}

export interface ChatIntakeQuestion {
  id: string;
  question: string;
  options: string[];
}

export interface ChatTopicCategory {
  id: string;
  label: string;
  shortLabel: string;
  emoji: string;
  description: string;
  subTopics: string[];
  intakeQuestions: ChatIntakeQuestion[];
}

export const CHAT_PERSONAS: ChatPersonaConfig[] = [
  {
    id: "fact",
    name: "뼈때리는 팩트 달토",
    shortName: "팩트 달토",
    badge: "직설 팩트",
    tagline: "빈말 없이 팩트만, 현실 처방까지 한 방에",
    description:
      "아닌 건 아니라고 시원하게 짚어주고, 오늘 당장 바꿀 현실 행동 1가지를 건네는 달토끼 상담사예요.",
    avatar: "/images/ranks/rank-05-inspector-m.webp",
    accentGradient: "from-[#f43f5e] via-[#ec4899] to-[#f97316]",
    pillClass: "bg-rose-100 text-rose-700 border-rose-200",
    systemPromptStyle:
      "직설적이고 촌철살인 팩폭 스타일로 핵심을 찌르되, 차갑지 않고 애정 어린 현실 솔루션을 건넨다. 돌려 말하지 않고 사주 원국의 약점과 강점을 또렷하게 짚고, 끝에 달토끼다운 다정한 한 줄 처방을 붙인다.",
    welcomeTemplate: (name, birthDate) =>
      `${name}님(${birthDate}) 원국 펼쳐두고 기다렸어요! 🐇 듣기 좋은 빈말보다 지금 딱 필요한 팩트와 현실 처방전으로 시원하게 풀어드릴게요. 🥕`,
    defaultSuggestions: [
      "올해 제일 조심할 달은 언제야?",
      "지금 내 선택, 맞을까 아닐까?",
    ],
  },
  {
    id: "master",
    name: "35년 경력 달도사",
    shortName: "달도사",
    badge: "정통 명리",
    tagline: "깊이 있는 35년 명리 내공과 대운·세운 해석",
    description:
      "일주·십성·오행 생극제화와 대운 흐름을 차분하고 묵직하게 짚어주는 정통 명리 대가예요.",
    avatar: "/images/ranks/rank-03-prime-m.webp",
    accentGradient: "from-[#4c3787] via-[#6d4cb3] to-[#b45309]",
    pillClass: "bg-violet-100 text-violet-800 border-violet-200",
    systemPromptStyle:
      "35년 경력의 노련한 정통 명리 상담가 어조(~하오/합니다를 자연스럽게 섞은 품격 있고 든든한 존댓말). 일간·오행 균형·십성·2027 정미년 세운과의 합충 관계를 근거로 들며 큰 그림과 때를 기다리는 지혜를 짚어준다.",
    welcomeTemplate: (name, birthDate) =>
      `${name}님(${birthDate})의 명식을 달빛 아래 깊이 살피고 있소. 🌕 35년 간명 경험으로 타고난 그릇과 운의 때를 차분히 짚어드리리다.`,
    defaultSuggestions: [
      "내 사주의 진짜 그릇과 대운 흐름은?",
      "2027년 정미년 합충 주의할 점은?",
    ],
  },
  {
    id: "warm",
    name: "달빛 공감 힐러 달토",
    shortName: "힐러 달토",
    badge: "따뜻한 위로",
    tagline: "지친 마음을 다독이고 부드럽게 풀어주는 밤 상담",
    description:
      "지금 흔들리는 마음을 먼저 알아주고, 무리하지 않는 선에서 나답게 회복하는 방향을 알려줘요.",
    avatar: "/images/ranks/rank-10-doctor-f.webp",
    accentGradient: "from-[#a855f7] via-[#ec4899] to-[#fb7185]",
    pillClass: "bg-pink-100 text-pink-700 border-pink-200",
    systemPromptStyle:
      "다정하고 포근한 공감형 상담사 어조. 내담자의 감정과 애쓴 시간을 먼저 따뜻하게 안아준 뒤, 사주 오행에서 부족한 에너지를 부담 없이 채울 수 있는 부드러운 일상 루틴을 제안한다.",
    welcomeTemplate: (name, birthDate) =>
      `${name}님(${birthDate}), 오늘 하루도 정말 애쓰셨어요. 🌙 여기서는 억지로 괜찮은 척하지 않아도 돼요. 달토가 마음부터 천천히 들어드릴게요.`,
    defaultSuggestions: [
      "요즘 자꾸 지치고 불안한 이유가 뭘까?",
      "내 사주에 온기를 채우는 힐링 루틴은?",
    ],
  },
  {
    id: "strategist",
    name: "연애·재물 전략가 달토",
    shortName: "전략가 달토",
    badge: "현실 솔루션",
    tagline: "타이밍·행동 지침·Do & Don't 딱 정해주는 코치",
    description:
      "감상적인 말보다 '언제 움직이고, 무엇을 피해야 하는지' 구체적인 실행 전략을 짜주는 달토예요.",
    avatar: "/images/ranks/rank-04-general-m.webp",
    accentGradient: "from-[#059669] via-[#10b981] to-[#f59e0b]",
    pillClass: "bg-emerald-100 text-emerald-700 border-emerald-200",
    systemPromptStyle:
      "명쾌하고 구조화된 전략 코치 어조. 사주 데이터와 2027년 월별 흐름을 바탕으로 ① 핵심 판세, ② 해야 할 행동(Do), ③ 피해야 할 행동(Don't)을 또렷하게 정리해 실행력을 높여준다.",
    welcomeTemplate: (name, birthDate) =>
      `${name}님(${birthDate}) 사주 판세 스캔 완료! 🥕 언제 치고 나가고 언제 아껴야 승률이 높은지 타이밍과 행동 전략만 깔끔하게 짚어드릴게요.`,
    defaultSuggestions: [
      "하반기 가장 승률 높은 타이밍은?",
      "지금 당장 멈춰야 할 손실 습관은?",
    ],
  },
];

export const CHAT_TOPIC_CATEGORIES: ChatTopicCategory[] = [
  {
    id: "love",
    label: "연애 · 결혼 · 재회",
    shortLabel: "연애·재회",
    emoji: "💕",
    description: "썸·속마음·재회·결혼 타이밍",
    subTopics: [
      "썸·호감 상대 속마음",
      "전 연인 재회 가능성",
      "올해 새 인연·도화 타이밍",
      "결혼운·배우자 복",
      "연인과 잦은 갈등 해결",
    ],
    intakeQuestions: [
      {
        id: "status",
        question: "현재 연애 상태는 어떤가요?",
        options: ["솔로 · 새 인연 기다림", "썸 · 애매한 관계", "연애 중 · 권태/갈등", "재회 고민 · 이별 직후"],
      },
      {
        id: "worry",
        question: "가장 답답한 핵심 포인트는?",
        options: ["상대방의 진짜 속마음", "먼저 연락/고백 타이밍", "잘 맞는 인연인지 궁합", "결혼·장기 미래 가능성"],
      },
      {
        id: "horizon",
        question: "가장 궁금한 시기는 언제인가요?",
        options: ["이번 주 ~ 이번 달", "2027년 상반기", "2027년 하반기", "1년 이상 장기 흐름"],
      },
      {
        id: "style",
        question: "원하는 상담 방향은?",
        options: ["팩트 위주 직언", "지금 당장 할 행동 1가지", "상대 심리 깊이 읽기", "따뜻한 위로 + 조언"],
      },
    ],
  },
  {
    id: "wealth",
    label: "재물 · 투자 · 횡재",
    shortLabel: "재물·투자",
    emoji: "💰",
    description: "저축·투자·계약·금전 흐름",
    subTopics: [
      "돈 새는 구멍·저축 습관",
      "투자·재테크 타이밍",
      "부업·N잡·횡재수",
      "부동산·계약운",
      "금전 거래·손실 주의보",
    ],
    intakeQuestions: [
      {
        id: "income",
        question: "주된 수입 형태가 어떻게 되나요?",
        options: ["직장인 월급", "사업 · 자영업", "프리랜서 · N잡", "취준 · 소득 준비 중"],
      },
      {
        id: "goal",
        question: "지금 가장 신경 쓰이는 돈 문제는?",
        options: ["지출·카드값 방어", "주식·코인·부동산 투자", "목돈 마련·연봉 상승", "부업·추가 파이프라인"],
      },
      {
        id: "risk",
        question: "앞으로 3개월 내 큰 돈 쓸 일이 있나요?",
        options: ["계약·이사·대출 예정", "투자 금액 증액 고민", "큰 지출 없이 모으기", "빌려준 돈·정산 문제"],
      },
      {
        id: "focus",
        question: "어떤 재물 전략이 필요하신가요?",
        options: ["가장 돈 터지는 달 짚기", "조심해야 할 손실 달 알기", "나에게 맞는 수익 루트", "개운 사물·저축 루틴"],
      },
    ],
  },
  {
    id: "career",
    label: "이직 · 진로 · 사업",
    shortLabel: "이직·진로",
    emoji: "💼",
    description: "이직·적성·승진·창업",
    subTopics: [
      "지금 이직할까 버틸까",
      "나에게 맞는 천직·적성",
      "승진·평가·연봉 협상",
      "창업·독립 타이밍",
      "시험·자격증 합격운",
    ],
    intakeQuestions: [
      {
        id: "stage",
        question: "현재 커리어·일 상황은 어떤가요?",
        options: ["재직 중 · 이직 고민", "현 직장 승진/버티기", "취업·시험 준비 중", "창업·프리랜서 독립 고민"],
      },
      {
        id: "blocker",
        question: "가장 큰 걸림돌이나 고민은?",
        options: ["연봉·보상 불만족", "업무 번아웃·방향 혼란", "상사·동료 조직 갈등", "합격·서류 탈락 불안"],
      },
      {
        id: "timing",
        question: "움직이려는 목표 시점이 있나요?",
        options: ["1~2개월 내 빠른 이동", "올해 상반기 안", "올해 하반기 이후", "아직 미정 · 최적기 추천"],
      },
      {
        id: "answerType",
        question: "가장 알고 싶은 결론은?",
        options: ["옮길지 남을지 명확한 답", "가장 유리한 이직 달/날짜", "내 사주 맞춤 직무·천직", "연봉 협상·승부 전략"],
      },
    ],
  },
  {
    id: "relationship",
    label: "인간관계 · 직장 · 가족",
    shortLabel: "인간관계",
    emoji: "🤝",
    description: "상사·동료·귀인·구설수",
    subTopics: [
      "상사·동료 스트레스",
      "피해야 할 상극 유형",
      "귀인 만나는 법",
      "가족·부모님 갈등",
      "구설수·오해 피하기",
    ],
    intakeQuestions: [
      {
        id: "target",
        question: "가장 신경 쓰이는 관계 대상은?",
        options: ["직장 상사·팀 동료", "친구·지인·모임", "가족·부모·친척", "전반적인 대인운·귀인"],
      },
      {
        id: "pain",
        question: "관계에서 주로 반복되는 패턴은?",
        options: ["나만 손해 보고 참는 편", "말투·오해로 구설수 발생", "선 넘는 사람 거절이 어려움", "혼자 지쳐 거리 두게 됨"],
      },
      {
        id: "need",
        question: "지금 가장 원하는 관계 변화는?",
        options: ["상극 인연 깔끔한 선긋기", "오해 풀고 분위기 회복", "나를 돕는 귀인 만나기", "멘탈 안 흔들리는 거리감"],
      },
      {
        id: "timing",
        question: "대면·중요 대화가 예정되어 있나요?",
        options: ["이번 주 내 대화 예정", "이번 달 중 중요한 자리", "당분간 조용히 관망", "장기적 처세법 궁금"],
      },
    ],
  },
  {
    id: "health",
    label: "건강 · 멘탈 · 번아웃",
    shortLabel: "건강·멘탈",
    emoji: "🩺",
    description: "번아웃·오행 체질·수면",
    subTopics: [
      "번아웃·무기력 회복",
      "취약한 오행·체질 관리",
      "수면·스트레스 처방",
      "올해 조심해야 할 시기",
      "나만의 에너지 충전법",
    ],
    intakeQuestions: [
      {
        id: "symptom",
        question: "요즘 가장 크게 느끼는 컨디션 신호는?",
        options: ["만성 피로·번아웃", "불면증·생각 과다", "소화·위장·부종 불편", "감정 기복·무기력감"],
      },
      {
        id: "lifestyle",
        question: "평소 생활 리듬은 어떤 편인가요?",
        options: ["야행성 · 수면 부족", "과로 · 카페인 의존", "운동 부족 · 실내 위주", "스트레스성 폭식/절식"],
      },
      {
        id: "period",
        question: "유독 체력이 떨어지기 시작한 시점은?",
        options: ["최근 1~2주 급격히", "몇 달째 누적된 느낌", "계절 바뀔 때마다 반복", "큰 일 앞두고 긴장 상태"],
      },
      {
        id: "remedy",
        question: "어떤 처방을 받고 싶으신가요?",
        options: ["오행 기반 취약 부위 점검", "오늘 바로 할 수면/회복 루틴", "올해 피해야 할 과로 시기", "기운 보완 컬러·사물 추천"],
      },
    ],
  },
  {
    id: "overall",
    label: "종합 운세 · 2027 흐름",
    shortLabel: "종합운·대운",
    emoji: "🌕",
    description: "올해 판세·대운·개운 루틴",
    subTopics: [
      "2027년 상·하반기 핵심 흐름",
      "올해 꼭 피해야 할 달",
      "인생 황금기(대운) 언제?",
      "내 사주 숨은 강점 찾기",
      "나만의 개운 루틴",
    ],
    intakeQuestions: [
      {
        id: "priority",
        question: "2027년에 가장 먼저 풀고 싶은 분야는?",
        options: ["재물 · 돈의 흐름", "커리어 · 승진/이직", "연애 · 인연", "건강 · 마음의 안정"],
      },
      {
        id: "mood",
        question: "요즘 전반적인 운의 흐름 체감은?",
        options: ["막혀서 답답한 전환기", "기회가 오는데 망설이는 중", "바쁘지만 실속이 부족함", "무난해서 한 방이 필요함"],
      },
      {
        id: "curiosity",
        question: "가장 궁금한 핵심 질문은?",
        options: ["올해 대박 달 vs 조심할 달", "내 인생 10년 대운 전성기", "타고난 물상과 숨은 무기", "부족한 오행 채우는 습관"],
      },
      {
        id: "horizon",
        question: "어떤 기간 중심으로 풀어드릴까요?",
        options: ["이번 달 ~ 다음 달 집중", "2027년 1년 전체 월별", "2026~2028 3년 흐름", "평생 대운 큰 그림"],
      },
    ],
  },
];

export function getChatPersona(id?: string): ChatPersonaConfig {
  return CHAT_PERSONAS.find((p) => p.id === id) ?? CHAT_PERSONAS[0];
}
