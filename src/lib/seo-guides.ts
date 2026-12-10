import { Solar } from "lunar-javascript";
import {
  ELEMENT_BADGE_STYLES,
  TEN_STEM_BG_THEMES,
  type StemHanjaKey,
} from "@/lib/elementVisuals";
import type { ElementKey } from "@/lib/saju-types";
import { SITE_ORIGIN } from "@/lib/site";

export const SEO_GUIDE_UPDATED_DATE = "2026-12-10";

export type StemSlug =
  | "gapmok"
  | "eulmok"
  | "byeonghwa"
  | "jeonghwa"
  | "muto"
  | "gito"
  | "gyeonggeum"
  | "singeum"
  | "imsu"
  | "gyesu";

export interface TenStemGuide {
  slug: StemSlug;
  hanja: StemHanjaKey;
  hangul: string;
  nameKo: string;
  element: ElementKey;
  elementKo: string;
  yinYang: "양(陽)" | "음(陰)";
  natureObject: string;
  headline: string;
  summary: string;
  traits: string[];
  strengths: string[];
  cautions: string[];
  loveStyle: string;
  workMoneyStyle: string;
  year2027: {
    tenGodStem: string;
    tenGodBranch: string;
    keyword: string;
    summary: string;
    actionTip: string;
  };
  bestMatches: Array<{ slug: StemSlug; reason: string }>;
  luckyGuide: {
    balanceElementKo: string;
    colors: string;
    items: string;
    habit: string;
  };
  faqs: Array<{ q: string; a: string }>;
}

export const TEN_STEM_GUIDES: TenStemGuide[] = [
  {
    slug: "gapmok",
    hanja: "甲",
    hangul: "갑",
    nameKo: "갑목(甲木)",
    element: "wood",
    elementKo: "목(木)",
    yinYang: "양(陽)",
    natureObject: "하늘로 곧게 뻗는 거대한 소나무",
    headline: "뚝심 있게 판을 여는 개척자, 갑목(甲木) 일간 완전 가이드",
    summary:
      "갑목(甲木)은 십천간의 첫 번째 글자로, 땅을 뚫고 하늘로 곧게 자라는 거목·소나무의 기운을 닮았습니다. 자존심과 책임감이 강하고 한 번 방향을 잡으면 끝까지 밀고 나가는 리더형 기질이 뚜렷합니다.",
    traits: [
      "누군가 시켜서 움직이기보다 스스로 판을 설계하고 앞장설 때 에너지가 가장 살아납니다.",
      "겉으로는 담백하고 묵직해 보이지만 속으로는 인정 욕구와 성장 욕심이 매우 큰 편입니다.",
      "우회하거나 눈치 보는 것을 싫어해 직설적으로 표현하는 경향이 있으며 의리가 두텁습니다.",
    ],
    strengths: [
      "시작의 에너지가 강해 신규 프로젝트·창업·이직 같은 도전 국면에서 돌파력이 뛰어납니다.",
      "주변 사람에게 든든한 그늘이 되어주어 시간이 지날수록 신뢰와 평판이 쌓입니다.",
      "원칙과 기준이 분명해 흔들리는 환경에서도 중심을 잘 잡아냅니다.",
    ],
    cautions: [
      "부러질지언정 휘어지지 않으려는 고집이 강해, 유연한 타협이 필요한 구간에서 에너지를 소모하기 쉽습니다.",
      "모든 책임을 혼자 짊어지다 번아웃이 오기 쉬워 역할을 나누는 연습이 필요합니다.",
    ],
    loveStyle:
      "표현이 화려하진 않아도 내 사람에게는 끝까지 책임지려는 우직한 스타일입니다. 명령하거나 통제하려 들기보다 서로의 독립성을 존중하고 자존심을 세워주는 상대와 오래 갑니다.",
    workMoneyStyle:
      "단기 투기보다 커리어·브랜드·자격처럼 시간이 지날수록 덩치가 커지는 자산에 강합니다. 20~30대에 뿌리를 깊게 내리면 중년 이후 안정적인 재물 기반이 빠르게 커지는 유형입니다.",
    year2027: {
      tenGodStem: "상관(傷官)",
      tenGodBranch: "정재(正財)",
      keyword: "아이디어·표현력이 곧 현실 수익으로 이어지는 해",
      summary:
        "2027 정미년(丁未年)은 갑목에게 천간 丁(상관)과 지지 未(정재)가 함께 들어오는 흐름입니다. 그동안 머릿속에만 두었던 기획·콘텐츠·전문 기술을 밖으로 드러낼수록(상관) 안정적인 수입과 계약(정재)으로 연결되기 좋습니다. 다만 말이나 표현이 날카로워질 수 있어 직장·거래처에서는 결과물로 말하는 편이 유리합니다.",
      actionTip:
        "상반기에는 새로운 시도와 포트폴리오 공개에 집중하고, 하반기에는 정산·저축·장기 계약으로 실속을 잠가 두세요.",
    },
    bestMatches: [
      {
        slug: "gito",
        reason: "갑기합(甲己合)으로 거목이 비옥한 대지에 뿌리를 내리듯 현실 감각과 안정감이 완벽히 맞물립니다.",
      },
      {
        slug: "byeonghwa",
        reason: "목생화(木生火) 흐름으로 갑목의 잠재력을 병화의 밝은 에너지가 크게 꽃피워 줍니다.",
      },
      {
        slug: "gyesu",
        reason: "봄비 같은 계수가 메마르기 쉬운 갑목의 뿌리를 부드럽게 적셔 지치지 않게 돕습니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "화(火) · 수(水) 조화",
      colors: "에메랄드 그린, 웜 버건디, 딥 네이비",
      items: "원목 소품, 만년필, 따뜻한 머그컵",
      habit: "아침 10분 산책과 하루 핵심 목표 1가지만 종이에 적기",
    },
    faqs: [
      {
        q: "갑목 일간은 정말 고집이 센가요?",
        a: "무작정 고집을 부린다기보다 자기 기준과 방향이 분명한 편입니다. 납득할 만한 논리와 존중이 있으면 의외로 빠르게 수용합니다.",
      },
      {
        q: "2027년 정미년에 갑목이 가장 주의할 점은 무엇인가요?",
        a: "상관 기운이 강해져 윗사람이나 동료와 직설적인 마찰이 생길 수 있습니다. 불만은 감정보다 문서·데이터·성과로 풀면 오히려 승진이나 수입으로 이어집니다.",
      },
      {
        q: "내 사주에 갑목이 있는지 어떻게 확인하나요?",
        a: "달토사주에서 생년월일만 입력하면 로그인 없이 10초 만에 내 일간(10천간 자연물상)과 무료 사주 카드를 바로 확인할 수 있습니다.",
      },
    ],
  },
  {
    slug: "eulmok",
    hanja: "乙",
    hangul: "을",
    nameKo: "을목(乙木)",
    element: "wood",
    elementKo: "목(木)",
    yinYang: "음(陰)",
    natureObject: "바람에도 꺾이지 않는 유연한 들꽃과 덩굴",
    headline: "부드럽지만 끝내 꽃을 피우는 생존력, 을목(乙木) 일간 완전 가이드",
    summary:
      "을목(乙木)은 화초·들꽃·덩굴처럼 겉으로는 섬세하고 다정해 보이지만, 어떤 환경에서도 뿌리를 내리고 끝내 꽃을 피워내는 끈질긴 생명력의 기운입니다.",
    traits: [
      "분위기와 사람 감정을 빠르게 읽어내어 어디서나 자연스럽게 스며드는 친화력이 뛰어납니다.",
      "정면 충돌보다는 유연하게 돌아가며 원하는 목표를 결국 손에 넣는 외유내강형입니다.",
      "미적 감각·언어 감각·공감 능력이 섬세해 취향이 분명한 편입니다.",
    ],
    strengths: [
      "변화가 빠른 시대와 낯선 환경에서도 적응 속도가 압도적으로 빠릅니다.",
      "협업·네트워킹·브랜딩·마케팅처럼 사람 마음을 움직이는 일에서 빛을 발합니다.",
      "위기가 와도 부러지지 않고 휘어지며 버텨내는 장기전 회복탄력성이 탁월합니다.",
    ],
    cautions: [
      "주변 기대와 눈치를 지나치게 챙기다 정작 내 욕구와 체력을 뒤로 미루기 쉽습니다.",
      "결정을 미루며 여러 선택지 사이에서 흔들릴 때 에너지가 분산될 수 있습니다.",
    ],
    loveStyle:
      "다정하고 배려심이 깊어 연인에게 편안한 온기를 줍니다. 다만 혼자 서운함을 쌓아두다 한 번에 거리를 두는 편이라, 작은 감정도 부드럽게 말로 나누는 관계가 잘 맞습니다.",
    workMoneyStyle:
      "혼자 고립된 일보다 사람·트렌드·콘텐츠를 연결하는 일에서 수익이 크게 열립니다. 부업·파이프라인을 여러 개 엮거나 협업 수익을 만드는 감각이 좋습니다.",
    year2027: {
      tenGodStem: "식신(食神)",
      tenGodBranch: "편재(偏財)",
      keyword: "내 재능과 꾸준함이 예상 밖의 기회·재물로 번지는 해",
      summary:
        "2027 정미년(丁未年)은 을목에게 천간 丁(식신)과 지지 未(편재)가 들어와 식신생재(食神生財)의 대표적인 실속 흐름을 만듭니다. 평소 꾸준히 갈고닦은 기술·콘텐츠·인맥이 부수입·프로젝트·사업 기회로 연결되기 좋습니다. 단, 화토(火土) 열기가 강해 체력과 수분(휴식) 관리만 놓치지 않으면 성과가 큽니다.",
      actionTip:
        "잘하는 것 하나를 꾸준히 발행·기록하고, 들어온 기회 중 수익성이 뚜렷한 2가지에 우선 집중하세요.",
    },
    bestMatches: [
      {
        slug: "gyeonggeum",
        reason: "을경합(乙庚合)으로 결단력 있는 경금이 을목의 유연함을 든든하게 받쳐 주고 방향을 잡아줍니다.",
      },
      {
        slug: "byeonghwa",
        reason: "화초가 햇빛을 만나 만개하듯 병화 옆에서 을목의 매력과 자신감이 크게 살아납니다.",
      },
      {
        slug: "gyesu",
        reason: "이슬과 봄비 같은 계수가 을목의 감성과 체력을 촉촉하게 지켜줍니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "화(火) · 수(水) 순환",
      colors: "세이지 그린, 파스텔 피치, 클리어 스카이블루",
      items: "작은 화분, 플로럴 핸드크림, 텀블러",
      habit: "거절할 일 1가지를 정중히 비우고 나만의 휴식 시간 확보하기",
    },
    faqs: [
      {
        q: "을목 일간은 정말 외유내강인가요?",
        a: "맞습니다. 겉으로는 부드럽고 양보하는 듯 보여도 마음속 목표는 쉽게 포기하지 않는 끈기가 매우 강합니다.",
      },
      {
        q: "2027년 정미년 을목 재물운 흐름은 어떤가요?",
        a: "식신과 편재가 함께 들어와 본업 외 수익, 프로젝트 수주, 매출 확장 등 움직인 만큼 보상이 따라오는 흐름이 강합니다.",
      },
      {
        q: "을목에게 잘 어울리는 직업군은 무엇인가요?",
        a: "디자인·콘텐츠·마케팅·상담·교육·기획·라이프스타일 브랜드처럼 섬세한 감각과 소통력이 필요한 분야에서 강점을 보입니다.",
      },
    ],
  },
  {
    slug: "byeonghwa",
    hanja: "丙",
    hangul: "병",
    nameKo: "병화(丙火)",
    element: "fire",
    elementKo: "화(火)",
    yinYang: "양(陽)",
    natureObject: "세상을 환하게 비추는 뜨거운 태양",
    headline: "어디서나 중심을 밝히는 태양 에너지, 병화(丙火) 일간 완전 가이드",
    summary:
      "병화(丙火)는 하늘 한가운데 떠서 만물을 비추는 태양의 기운입니다. 숨김없이 솔직하고 밝은 존재감으로 주변에 활력을 불어넣으며, 무대와 관심이 모일수록 실력이 배가 됩니다.",
    traits: [
      "속마음을 숨기지 못하고 기쁨도 서운함도 솔직하게 드러내는 투명한 성격입니다.",
      "추진력과 열정이 넘쳐 분위기 메이커이자 팀의 엔진 역할을 자주 맡습니다.",
      "뒤끝이 짧고 대범해서 사소한 계산보다는 큰 그림을 보는 편입니다.",
    ],
    strengths: [
      "발표·영업·방송·리더십·퍼스널 브랜딩에서 시선을 단숨에 사로잡는 힘이 있습니다.",
      "어려운 상황에서도 긍정적인 돌파구를 찾아내는 회복력과 낙관성이 뛰어납니다.",
      "주변 사람들을 밝게 이끌어 자연스럽게 인맥과 팬이 모입니다.",
    ],
    cautions: [
      "열정이 과열되면 초반에 모든 체력을 쏟아붓고 중반에 급격히 방전되기 쉽습니다.",
      "성급한 결정이나 직설적인 말 한마디로 오해를 살 수 있어 3초 숨 고르기가 중요합니다.",
    ],
    loveStyle:
      "좋아하면 숨기지 않고 뜨겁게 표현하는 직진형입니다. 내 감정을 진심으로 반응해 주고 칭찬을 아끼지 않는 사람에게 깊은 애정을 쏟습니다.",
    workMoneyStyle:
      "이름과 얼굴, 영향력이 곧 돈이 되는 구조에 강합니다. 수입이 시원하게 들어오는 만큼 지출도 화끈해지기 쉬워 자동 저축·분산 관리가 핵심입니다.",
    year2027: {
      tenGodStem: "겁재(劫財)",
      tenGodBranch: "상관(傷官)",
      keyword: "경쟁 속에서 나만의 차별화와 존재감을 증명하는 해",
      summary:
        "2027 정미년(丁未年)은 병화에게 천간 丁(겁재)과 지지 未(상관)가 들어와 화(火)의 열기가 매우 강해지는 해입니다. 동업·경쟁·협업 이슈가 많아지고 표현력(상관)이 폭발하지만, 자칫 감정적 소비나 무리한 투자·보증으로 돈이 샐 수 있습니다. 내 몫과 경계를 명확히 하고 독보적인 개성을 앞세우면 인기·인지도가 크게 오릅니다.",
      actionTip:
        "공동 투자·충동 지출은 한 번 더 점검하고, 체력 과열을 막는 수면·냉각 루틴을 챙기세요.",
    },
    bestMatches: [
      {
        slug: "singeum",
        reason: "병신합(丙辛合)으로 태양이 보석을 비추듯 서로의 매력을 극대화하는 강한 끌림이 생깁니다.",
      },
      {
        slug: "imsu",
        reason: "큰 바다(임수)에 태양이 비치는 강휘상영 구도로 병화의 열기를 시원하게 조율해 스케일을 키워줍니다.",
      },
      {
        slug: "gapmok",
        reason: "갑목의 우직한 기반이 병화의 열정이 꺼지지 않도록 든든한 연료가 되어줍니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "수(水) · 금(金) 식힘과 정리",
      colors: "미드나잇 네이비, 실버 화이트, 딥 라벤더",
      items: "메탈 시계, 시원한 물병, 가계부 앱",
      habit: "중요한 결제는 하루 재운 뒤 확정하기 & 충분한 수분 섭취",
    },
    faqs: [
      {
        q: "병화 일간은 화가 많은가요?",
        a: "순간적으로 감정이 빠르게 올라오지만 금방 식고 뒤끝이 없는 편입니다. 오히려 따뜻한 정과 의리가 넘치는 사람으로 기억되는 경우가 많습니다.",
      },
      {
        q: "2027년 정미년에 병화가 꼭 챙겨야 할 부분은?",
        a: "겁재 기운으로 지출·경쟁 변수가 커지므로 금전 거래·보증·충동 소비를 피하고, 대신 본인의 브랜딩과 전문성을 드러내는 데 집중하세요.",
      },
      {
        q: "병화와 가장 궁합이 좋은 일간은 누구인가요?",
        a: "일반적으로 임수(열기 조율), 신금(병신합), 갑목(든든한 지지)과 시너지가 좋지만, 정확한 궁합은 서로의 원국 전체 오행 균형을 함께 봐야 합니다.",
      },
    ],
  },
  {
    slug: "jeonghwa",
    hanja: "丁",
    hangul: "정",
    nameKo: "정화(丁火)",
    element: "fire",
    elementKo: "화(火)",
    yinYang: "음(陰)",
    natureObject: "어둠을 밝히는 은은하고 집중된 촛불",
    headline: "섬세한 직관과 깊은 몰입의 등불, 정화(丁火) 일간 완전 가이드",
    summary:
      "정화(丁火)는 밤하늘의 별빛·촛불·용광로의 불꽃처럼 겉으로는 차분하고 우아하지만, 내면에는 누구보다 뜨거운 집중력과 예리한 직관을 품은 기운입니다.",
    traits: [
      "겉으로는 조용하고 예의 바르지만 한 번 꽂힌 분야에는 밤을 새워서라도 파고드는 몰입력이 강합니다.",
      "사람의 표정·말투·분위기 변화를 기가 막히게 읽어내는 직관과 센스가 뛰어납니다.",
      "마음을 열기까지 시간이 걸리지만 내 사람에게는 아낌없이 온기를 내어주는 헌신형입니다.",
    ],
    strengths: [
      "전문성·디테일·기획·분석·창작 영역에서 남들이 보지 못하는 본질을 짚어냅니다.",
      "따뜻한 공감과 섬세한 배려 덕분에 깊은 신뢰 관계를 오래 유지합니다.",
      "위기 순간에도 감정을 정돈해 정교하게 해결책을 찾아내는 힘이 있습니다.",
    ],
    cautions: [
      "생각이 너무 깊어져 혼자 밤새 고민을 곱씹다 심지가 타버리듯 지치기 쉽습니다.",
      "서운함을 속으로 삭이다 임계점을 넘으면 단번에 마음을 닫는 경향이 있습니다.",
    ],
    loveStyle:
      "요란한 썸보다 마음이 깊게 통하는 1:1 진심 연애를 선호합니다. 세심하게 나를 기억해 주고 정서적 안정감을 주는 상대에게 누구보다 따뜻하게 헌신합니다.",
    workMoneyStyle:
      "얇고 넓은 일보다 깊은 전문성·기술·자격·브랜드 팬층을 쌓을수록 단가가 크게 올라갑니다. 소수 정예 고부가가치 영역에서 재물이 단단히 모입니다.",
    year2027: {
      tenGodStem: "비견(比肩)",
      tenGodBranch: "식신(食神)",
      keyword: "나만의 기준을 세우고 창작·전문 실력으로 승부하는 해",
      summary:
        "2027 정미년(丁未年)은 정화에게 같은 丁(비견)과 지지 未(식신)가 들어와 내 주관이 또렷해지고 실행력이 살아나는 해입니다. 남의 속도에 끌려다니기보다 내가 잘하는 영역을 독립적으로 키우거나(비견), 꾸준한 연구·콘텐츠·실무 성과(식신)를 쌓기에 좋습니다. 동료·지인과의 비교만 내려놓으면 자존감과 실력이 함께 단단해집니다.",
      actionTip:
        "완벽을 기다리지 말고 70% 완성도로 먼저 세상에 꺼내 보세요. 꾸준한 산출물이 곧 기회가 됩니다.",
    },
    bestMatches: [
      {
        slug: "imsu",
        reason: "정임합(丁壬合)으로 깊은 감성과 넓은 시야가 만나 서로에게 강한 영감과 끌림을 줍니다.",
      },
      {
        slug: "gapmok",
        reason: "촛불에 좋은 땔감이 되듯 갑목이 정화의 아이디어와 열정을 오래 타오르게 뒷받침합니다.",
      },
      {
        slug: "gyeonggeum",
        reason: "정화의 섬세한 불꽃이 경금 원석을 보석처럼 제련해 서로 성장을 이끌어냅니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "목(木) · 수(水) 안정적 연료와 휴식",
      colors: "소프트 포레스트 그린, 딥 플럼, 문라이트 크림",
      items: "우드 캔들, 다이어리, 따뜻한 허브티",
      habit: "잠들기 전 10분 스마트폰 끄고 머릿속 걱정 3줄로 정리하기",
    },
    faqs: [
      {
        q: "정화 일간은 왜 2027년 정미년이 특별한가요?",
        a: "2027년의 천간이 바로 정화(丁)이기 때문입니다. 자신과 같은 기운(비견)과 표현·창작의 기운(식신)이 만나 '내 색깔로 승부하는 전환점'이 되기 쉽습니다.",
      },
      {
        q: "병화와 정화의 가장 큰 차이는 무엇인가요?",
        a: "병화가 모두를 비추는 태양처럼 넓고 시원한 확산 에너지라면, 정화는 한 대상을 깊이 비추는 촛불처럼 섬세하고 집중된 전문 에너지입니다.",
      },
      {
        q: "정화가 지치지 않으려면 무엇이 필요한가요?",
        a: "혼자만의 감정 회복 시간과 명확한 일·휴식 경계가 필수입니다. 땔감(목)처럼 배움과 산책으로 에너지를 채워주면 심지가 오래 유지됩니다.",
      },
    ],
  },
  {
    slug: "muto",
    hanja: "戊",
    hangul: "무",
    nameKo: "무토(戊土)",
    element: "earth",
    elementKo: "토(土)",
    yinYang: "양(陽)",
    natureObject: "태풍에도 흔들리지 않는 웅장한 태산",
    headline: "묵직한 신뢰로 사람과 재물을 품는 큰 산, 무토(戊土) 일간 완전 가이드",
    summary:
      "무토(戊土)는 넓고 거대한 산과 대지처럼 쉽게 흔들리지 않는 무게감과 포용력을 지닌 기운입니다. 말보다 태도와 결과로 신뢰를 증명하며, 시간이 지날수록 스케일이 커집니다.",
    traits: [
      "작은 변수에 일희일비하지 않고 묵직하게 판 전체를 지켜보는 안정감이 강합니다.",
      "약속과 신의를 중시해 주변 사람들이 고민이나 큰일을 자연스럽게 의지합니다.",
      "한 번 마음을 정하기까지 신중하지만, 결정한 뒤에는 끝까지 버텨내는 힘이 탁월합니다.",
    ],
    strengths: [
      "위기 국면에서도 중심을 잃지 않는 멘탈과 관리 능력이 뛰어납니다.",
      "부동산·플랫폼·조직 관리·중개·운영처럼 사람과 자원을 모으는 일에서 강점을 보입니다.",
      "신뢰가 자산이 되어 중장기적으로 큰 재물과 지위를 쌓기 유리합니다.",
    ],
    cautions: [
      "변화가 필요한 타이밍에도 지나치게 신중하다가 기회를 늦게 잡을 수 있습니다.",
      "속마음을 잘 드러내지 않아 가까운 사람에게 답답하거나 무뚝뚝해 보일 수 있습니다.",
    ],
    loveStyle:
      "화려한 이벤트보다 변함없는 믿음과 행동으로 사랑을 증명합니다. 감정 기복이 큰 관계보다 서로 의지하고 미래를 함께 설계할 수 있는 안정적인 연애를 추구합니다.",
    workMoneyStyle:
      "단타보다 굵직한 장기 자산, 조직 내 핵심 관리자, 안정적 현금흐름을 만드는 사업 구조에서 큰 재물이 쌓입니다.",
    year2027: {
      tenGodStem: "정인(正印)",
      tenGodBranch: "겁재(劫財)",
      keyword: "문서·자격·귀인의 도움으로 기반을 굳히는 해",
      summary:
        "2027 정미년(丁未年)은 무토에게 천간 丁(정인)과 지지 未(겁재)가 들어와 토(土)의 무게가 크게 실리는 해입니다. 공부·자격증·계약·부동산 문서·윗사람의 지원(정인) 운이 좋아 기반을 다지기에 유리합니다. 다만 토가 과해지면 고집이 강해지고 지인 간 금전·경쟁(겁재)이 생길 수 있으니, 열린 태도로 소통하며 문서 중심으로 움직이면 안전합니다.",
      actionTip:
        "큰 계약·자격·자산 정리는 꼼꼼히 문서화하고, 지인과의 공동 자금 거래는 신중히 선을 그으세요.",
    },
    bestMatches: [
      {
        slug: "gyesu",
        reason: "무계합(戊癸合)으로 묵직한 큰 산에 촉촉한 비가 내려 생명이 자라듯 이상적인 상호보완을 이룹니다.",
      },
      {
        slug: "gapmok",
        reason: "큰 산에 소나무가 뿌리내려 명산이 되듯 갑목이 무토의 잠재력을 멋지게 드러내 줍니다.",
      },
      {
        slug: "imsu",
        reason: "넓은 물(임수)이 산 앞을 흐르며 무토에게 새로운 변화와 재물 감각을 불어넣어 줍니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "목(木) · 수(水) 소통과 순환",
      colors: "포레스트 그린, 딥 블루, 클린 화이트",
      items: "가죽 지갑, 식물 인테리어, 깔끔한 플래너",
      habit: "완벽한 계획 전에 작은 테스트 1가지를 이번 주 바로 실행해 보기",
    },
    faqs: [
      {
        q: "무토 일간은 정말 움직임이 느린가요?",
        a: "게으른 것이 아니라 리스크를 충분히 검증한 뒤 움직이는 신중형입니다. 한 번 시동이 걸리면 누구보다 오래, 크게 밀고 나갑니다.",
      },
      {
        q: "2027년 정미년에 무토에게 문서운이 좋다는 게 무슨 뜻인가요?",
        a: "정인(正印) 기운이 들어와 시험·자격·학위·임대차·매매 계약·승진 심사처럼 공식적인 인정과 문서 관련 흐름에 유리하게 작용할 수 있습니다.",
      },
      {
        q: "무토가 인간관계에서 챙기면 좋은 팁은?",
        a: "속으로만 생각하지 말고 고마움이나 애정을 짧게라도 말로 표현해 주면 신뢰감이 두 배로 깊어집니다.",
      },
    ],
  },
  {
    slug: "gito",
    hanja: "己",
    hangul: "기",
    nameKo: "기토(己土)",
    element: "earth",
    elementKo: "토(土)",
    yinYang: "음(陰)",
    natureObject: "씨앗을 열매로 키워내는 비옥한 대지와 정원",
    headline: "실속과 디테일로 결실을 길러내는 정원, 기토(己土) 일간 완전 가이드",
    summary:
      "기토(己土)는 농작물과 꽃이 자라는 부드럽고 비옥한 논밭·정원의 기운입니다. 겉으로 요란하게 과시하지 않지만, 현실 감각과 세심한 관리력으로 차곡차곡 확실한 결실을 만들어냅니다.",
    traits: [
      "현실적이고 실용적인 감각이 뛰어나 허황된 말보다 눈에 보이는 실속을 중시합니다.",
      "사람을 편하게 해주는 포근한 매력이 있어 처음 만난 이도 금방 속마음을 털어놓습니다.",
      "꼼꼼하게 챙기고 정리하는 능력이 좋아 주변에서 살림꾼·해결사로 통합니다.",
    ],
    strengths: [
      "작은 씨앗을 꾸준히 키워 안정적인 수익과 성과로 바꾸는 운영·육성 능력이 탁월합니다.",
      "재무 관리·교육·상담·운영·기획·로컬/커머스 분야에서 높은 안정감을 발휘합니다.",
      "감정 기복이 크지 않고 성실해 장기 프로젝트에서 가장 신뢰받는 파트너가 됩니다.",
    ],
    cautions: [
      "사소한 걱정이 흙처럼 쌓여 의심이나 자기 검열로 이어지면 행동이 무거워질 수 있습니다.",
      "남의 부탁을 다 받아주다 정작 내 에너지와 시간이 소진되기 쉽습니다.",
    ],
    loveStyle:
      "다정하고 생활 밀착형 배려가 넘치는 연인입니다. 말뿐인 약속보다 일상을 성실하게 함께 지켜주는 사람과 가장 깊은 행복을 느낍니다.",
    workMoneyStyle:
      "티끌 모아 태산을 실제로 해내는 알짜 재물형입니다. 고정 지출 관리와 꾸준한 적립·실무 전문성이 결합될 때 자산이 가장 단단하게 불어납니다.",
    year2027: {
      tenGodStem: "편인(偏印)",
      tenGodBranch: "비견(比肩)",
      keyword: "나만의 특화 기술과 독립된 영역을 다지는 해",
      summary:
        "2027 정미년(丁未年)은 기토에게 천간 丁(편인)과 지지 未(비견)가 들어와 깊이 있는 공부·틈새 전문성(편인)과 주체적인 자립(비견)을 동시에 자극하는 해입니다. 남과 똑같은 방식보다 나만의 독창적인 노하우·자격·콘텐츠를 파고들면 빛이 납니다. 다만 생각이 너무 많아져 실행이 늦어지거나 체력이 건조해지기 쉬우므로 작은 실행과 휴식의 균형이 중요합니다.",
      actionTip:
        "고민이 3일 이상 길어지면 가장 작은 1단계 행동부터 바로 옮겨 걱정의 매듭을 끊어내세요.",
    },
    bestMatches: [
      {
        slug: "gapmok",
        reason: "갑기합(甲己合)으로 기토의 정원에 갑목이라는 멋진 나무가 뿌리내려 서로의 가치를 완성합니다.",
      },
      {
        slug: "gyesu",
        reason: "촉촉한 봄비(계수)가 기토의 땅을 부드럽게 적셔 재물과 창의력이 술술 자라납니다.",
      },
      {
        slug: "byeonghwa",
        reason: "따뜻한 태양(병화)이 기토의 걱정을 걷어내고 밝은 활력과 확장을 가져다줍니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "수(水) · 목(木) 촉촉함과 성장",
      colors: "민트 그린, 아쿠아 블루, 웜 아이보리",
      items: "가습기·미스트, 초록 식물, 심플한 메모장",
      habit: "하루 1개 작은 성취를 기록하며 자기 확신 채우기",
    },
    faqs: [
      {
        q: "무토와 기토는 어떻게 다른가요?",
        a: "무토가 넓은 스케일과 방어력을 지닌 '큰 산'이라면, 기토는 세심한 육성과 실속에 강한 '비옥한 논밭·정원'의 성향입니다.",
      },
      {
        q: "2027년 정미년에 기토가 챙기면 좋은 개운 포인트는?",
        a: "편인·비견의 해에는 남 눈치보다 나만의 전문 기술·자격·루틴을 확립하고, 수분·산책·가벼운 운동으로 생각이 고이지 않게 순환시키는 것이 좋습니다.",
      },
      {
        q: "기토는 재물운이 좋은 편인가요?",
        a: "허영심이 적고 실속 관리에 강해 큰 기복 없이 안정적으로 자산을 모으는 힘이 뛰어난 일간으로 꼽힙니다.",
      },
    ],
  },
  {
    slug: "gyeonggeum",
    hanja: "庚",
    hangul: "경",
    nameKo: "경금(庚金)",
    element: "metal",
    elementKo: "금(金)",
    yinYang: "양(陽)",
    natureObject: "단단하게 제련된 무쇠와 바위 원석",
    headline: "본질을 꿰뚫는 결단력과 의리, 경금(庚金) 일간 완전 가이드",
    summary:
      "경금(庚金)은 깎이고 단련될수록 강해지는 강철·원석의 기운입니다. 공과 사가 분명하고 군더더기를 싫어하며, 위기의 순간에 누구보다 빠르고 단호하게 결단을 내립니다.",
    traits: [
      "빙빙 돌려 말하지 않고 핵심과 팩트를 바로 짚어내는 깔끔한 소통 스타일입니다.",
      "약속을 지키는 의리와 책임감이 강해 한 번 맺은 인연을 가볍게 여기지 않습니다.",
      "어려운 과제나 경쟁 구도일수록 승부욕과 집중력이 살아나는 강철 멘탈입니다.",
    ],
    strengths: [
      "복잡한 문제를 구조화해 불필요한 요소를 쳐내는 의사결정·실행력이 압도적입니다.",
      "금융·개발·법무·엔지니어링·스포츠·사업 운영처럼 성과 기준이 명확한 영역에서 두각을 나타냅니다.",
      "어려운 시련을 겪을수록 더 단단한 무기로 만들어내는 단련의 힘이 있습니다.",
    ],
    cautions: [
      "솔직한 직언이 상대에게는 차갑거나 날카롭게 들릴 수 있어 쿠션어가 필요합니다.",
      "스스로에게도 엄격해 쉬는 것을 죄책감으로 느끼다 피로가 누적되기 쉽습니다.",
    ],
    loveStyle:
      "표현은 다소 무뚝뚝해 보여도 결정적인 순간에 가장 든든하게 지켜주는 츤데레·의리형입니다. 말장난이나 밀당보다 솔직하고 담백한 진심에 마음을 엽니다.",
    workMoneyStyle:
      "실력과 성과가 숫자로 명확히 보상받는 구조에서 큰돈을 법니다. 규칙적인 시스템과 명확한 손익 기준을 세우면 자산이 빠르게 커집니다.",
    year2027: {
      tenGodStem: "정관(正官)",
      tenGodBranch: "정인(正印)",
      keyword: "원석이 명검으로 제련되어 지위·인정·안정을 얻는 해",
      summary:
        "2027 정미년(丁未年)은 경금에게 천간 丁(정관)과 지지 未(정인)가 들어오는 '관인상생(官印相生)'의 매우 정통적이고 반가운 구조입니다. 경금은 원래 정화(丁)의 불꽃으로 제련될 때 가장 빛나는 기운이라, 승진·합격·대기업/공공 프로젝트·직책 상승·신뢰 획득처럼 사회적으로 격이 올라가는 기회가 열리기 좋습니다.",
      actionTip:
        "올해는 꼼수보다 정공법이 통합니다. 자격·직책·공식 평판을 높이는 도전에 과감히 지원해 보세요.",
    },
    bestMatches: [
      {
        slug: "eulmok",
        reason: "을경합(乙庚合)으로 경금의 단단함에 을목의 부드러움과 센스가 더해져 최고의 균형을 이룹니다.",
      },
      {
        slug: "jeonghwa",
        reason: "정화의 정교한 불꽃이 경금 원석을 빛나는 명검으로 다듬어 주는 성장 시너지가 큽니다.",
      },
      {
        slug: "imsu",
        reason: "금생수(金生水) 흐름으로 경금의 단단한 실력을 임수가 넓은 세상으로 유연하게 펼쳐줍니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "화(火) 제련 · 수(水) 유연함",
      colors: "버건디 로즈, 딥 인디고, 쿨 실버",
      items: "따뜻한 조명, 깔끔한 스테인리스 액세서리, 스트레칭 밴드",
      habit: "피드백을 건네기 전 긍정 한 마디 먼저 붙이기",
    },
    faqs: [
      {
        q: "2027년 정미년이 경금에게 유독 좋다고 하는 이유는?",
        a: "명리에서 경금 원석은 정화(丁)로 제련될 때 가치가 올라간다고 봅니다. 2027년은 천간 정관(丁)과 지지 정인(未)이 함께 와 명예·승진·합격·기반 안정에 힘이 실리기 쉽습니다.",
      },
      {
        q: "경금 일간은 차갑다는 말을 자주 듣나요?",
        a: "겉표현이 담백하고 효율 중심이라 첫인상이 차가워 보일 수 있지만, 알고 보면 내 사람을 가장 든든하게 챙기는 의리파가 많습니다.",
      },
      {
        q: "경금이 2027년에 피해야 할 태도는?",
        a: "지나친 완벽주의로 본인을 몰아붙이거나 주변에 날카롭게 평가하는 것만 줄이면, 들어오는 귀인과 직책 운을 온전히 내 것으로 만들 수 있습니다.",
      },
    ],
  },
  {
    slug: "singeum",
    hanja: "辛",
    hangul: "신",
    nameKo: "신금(辛金)",
    element: "metal",
    elementKo: "금(金)",
    yinYang: "음(陰)",
    natureObject: "빛을 받아 반짝이는 영롱한 보석",
    headline: "1mm의 디테일로 가치를 증명하는 보석, 신금(辛金) 일간 완전 가이드",
    summary:
      "신금(辛金)은 이미 정교하게 세공된 보석·보검의 기운입니다. 높은 심미안과 예리한 감각, 깔끔한 자존심을 지니고 있어 남들과 다른 독보적인 취향과 전문성으로 주목받습니다.",
    traits: [
      "대충 넘어가는 법이 없고 디테일·퀄리티·미감에 대한 기준이 매우 높습니다.",
      "겉으로는 단아하고 세련돼 보이지만 속으로는 누구보다 단단한 자존심과 승부욕을 품고 있습니다.",
      "거칠고 무례한 환경을 싫어하며 깔끔하고 품격 있는 관계와 공간을 선호합니다.",
    ],
    strengths: [
      "브랜딩·뷰티·디자인·정밀 분석·의료·컨설팅·큐레이션 분야에서 압도적인 안목을 발휘합니다.",
      "핵심을 정확히 짚어내는 예리함으로 문제를 깔끔하게 정리합니다.",
      "자기 관리 능력이 뛰어나 시간이 지날수록 고유의 아우라와 가치가 올라갑니다.",
    ],
    cautions: [
      "스스로와 타인에게 거는 완벽주의 기준이 높아 예민해지거나 피로해지기 쉽습니다.",
      "상처를 받으면 겉으로 티 내지 않다가 차갑게 거리를 두는 편입니다.",
    ],
    loveStyle:
      "아무에게나 쉽게 마음을 열지 않는 신중한 스타일이지만, 내 취향과 자존심을 존중해 주는 사람에게는 섬세하고 세련된 애정을 아낌없이 표현합니다.",
    workMoneyStyle:
      "박리다매보다 '프리미엄·고단가·나만의 브랜드' 전략이 훨씬 잘 맞습니다. 실력과 취향을 정교하게 다듬을수록 돈과 기회가 스스로 찾아옵니다.",
    year2027: {
      tenGodStem: "편관(偏官)",
      tenGodBranch: "편인(偏印)",
      keyword: "압박을 실력으로 돌파해 나만의 브랜드 격을 높이는 해",
      summary:
        "2027 정미년(丁未年)은 신금에게 천간 丁(편관)과 지지 未(편인)가 들어오는 흐름입니다. 보석(신금)에게는 강한 열기가 다소 부담이나 압박(편관)으로 느껴질 수 있어 업무 강도나 책임이 커질 수 있습니다. 하지만 편인(깊은 전략·전문성)과 결합해 어려운 과제를 해결해 내면 단숨에 대체 불가능한 전문가로 인정받습니다.",
      actionTip:
        "과열된 일정과 예민함을 식혀줄 수(水) 휴식 루틴(물·수영·반신욕·충분한 수면)을 최우선으로 챙기세요.",
    },
    bestMatches: [
      {
        slug: "imsu",
        reason: "보석을 맑은 물에 씻어 빛내는 '도세주옥' 구도로, 임수가 신금의 매력을 가장 우아하게 빛내줍니다.",
      },
      {
        slug: "byeonghwa",
        reason: "병신합(丙辛合)으로 태양빛 아래 보석이 반짝이듯 서로에게 강한 끌림과 활력을 줍니다.",
      },
      {
        slug: "gyesu",
        reason: "맑은 이슬(계수)이 신금의 예민한 열기를 부드럽게 식히고 창의력을 깨워줍니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "수(水) 맑은 세정과 여유",
      colors: "아이스 블루, 진주 화이트, 딥 네이비",
      items: "진주·실버 주얼리, 맑은 유리컵, 보습 케어",
      habit: "완벽하지 않아도 80점에서 멈추고 스스로 칭찬해 주기",
    },
    faqs: [
      {
        q: "신금 일간은 정말 까다로운가요?",
        a: "까다롭다기보다 퀄리티와 매너에 대한 기준이 높은 편입니다. 진정성과 존중이 느껴지면 의외로 아주 따뜻하고 다정합니다.",
      },
      {
        q: "2027년 정미년에 신금이 조심해야 할 점은?",
        a: "화토(火土) 기운이 강해 책임감과 스트레스가 늘 수 있습니다. 혼자 완벽하게 떠안기보다 우선순위를 줄이고 멘탈·컨디션 관리에 신경 쓰세요.",
      },
      {
        q: "신금의 개운 비결은 무엇인가요?",
        a: "보석은 맑은 물에 씻길 때 가장 빛납니다. 여행·산책·기록·대화처럼 감정을 흘려보내는 수(水) 활동이 최고의 개운법입니다.",
      },
    ],
  },
  {
    slug: "imsu",
    hanja: "壬",
    hangul: "임",
    nameKo: "임수(壬水)",
    element: "water",
    elementKo: "수(水)",
    yinYang: "양(陽)",
    natureObject: "세상을 품고 거침없이 흐르는 드넓은 바다",
    headline: "스케일 큰 지혜와 유연한 돌파력, 임수(壬水) 일간 완전 가이드",
    summary:
      "임수(壬水)는 끝없이 펼쳐진 바다와 큰 강처럼 스케일이 크고 두뇌 회전이 빠른 지혜의 기운입니다. 좁은 틀에 갇히기보다 넓은 세상과 변화를 즐기며 큰 기회를 포착합니다.",
    traits: [
      "상황 파악과 눈치가 매우 빠르고, 다양한 정보를 연결해 큰 그림을 그리는 능력이 탁월합니다.",
      "누구와도 격의 없이 어울리지만 정작 진짜 속마음은 깊은 바다처럼 쉽게 다 보여주지 않습니다.",
      "고정관념에 얽매이지 않고 새로운 트렌드·해외·이동·변화를 자연스럽게 흡수합니다.",
    ],
    strengths: [
      "변동성이 큰 시장·IT·무역·콘텐츠·기획·투자·비즈니스 확장 영역에서 강한 승부 감각을 발휘합니다.",
      "포용력과 스케일이 커서 다양한 성향의 사람과 자원을 한데 모읍니다.",
      "막히면 돌아가고 뚫리면 거침없이 나아가는 유연한 전략가 기질이 뛰어납니다.",
    ],
    cautions: [
      "물길을 잡아줄 둑(목표와 루틴)이 없으면 관심사가 사방으로 흩어져 마무리가 약해질 수 있습니다.",
      "감정이 깊게 가라앉을 때 스스로 고립되지 않도록 주기적인 환기가 필요합니다.",
    ],
    loveStyle:
      "속박하고 캐묻는 연애보다 서로의 자유와 세계를 존중하며 함께 성장하는 대화가 통하는 상대를 좋아합니다. 한 번 깊게 신뢰하면 바다처럼 넓게 품어줍니다.",
    workMoneyStyle:
      "소소한 월급에만 머무르기보다 유통·플랫폼·투자·글로벌·확장성 있는 파이프라인에서 큰 재물을 끌어당기는 스케일형입니다.",
    year2027: {
      tenGodStem: "정재(正財)",
      tenGodBranch: "정관(正官)",
      keyword: "재물과 명예·안정이 정임합으로 깔끔하게 손에 잡히는 해",
      summary:
        "2027 정미년(丁未年)은 임수에게 천간 丁(정재·정임합)과 지지 未(정관)가 들어오는 '재관쌍미(財官雙美)'의 탄탄한 기회 흐름입니다. 흩어졌던 아이디어와 인맥이 확실한 수입·계약(정재)과 직책·사회적 신뢰(정관)로 정리되기 좋습니다. 특히 정임합(丁壬合)으로 귀인·좋은 파트너·연애 인연과의 결속도 강해지는 시기입니다.",
      actionTip:
        "벌려둔 일 중 가장 확실한 1~2개의 메인 트랙에 집중하면 돈과 직책이 동시에 따라옵니다.",
    },
    bestMatches: [
      {
        slug: "jeonghwa",
        reason: "정임합(丁壬合)으로 임수의 넓은 스케일과 정화의 섬세한 몰입이 만나 강력한 시너지를 냅니다.",
      },
      {
        slug: "byeonghwa",
        reason: "바다 위 태양처럼 임수의 지혜가 병화의 밝은 무대를 만나 크게 주목받습니다.",
      },
      {
        slug: "muto",
        reason: "큰 산(무토)이 넓은 바다의 든든한 제방이 되어주어 임수의 에너지가 흩어지지 않고 자산으로 모입니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "토(土) 중심 잡기 · 화(火) 온기",
      colors: "웜 골드, 코랄 로즈, 샌드 베이지",
      items: "주간 플래너, 따뜻한 조명, 가죽 파우치",
      habit: "아이디어가 떠오를 때마다 3가지만 남기고 나머지는 보류 리스트로 정리하기",
    },
    faqs: [
      {
        q: "2027년 정미년에 임수 운세가 좋다고 하는 이유는?",
        a: "정재(丁)와 정관(未)이 함께 들어오고 천간에서 정임합을 이루어, 안정적인 수입·계약·승진·좋은 인연처럼 현실적인 성과가 잡히기 좋은 구조이기 때문입니다.",
      },
      {
        q: "임수 일간이 돈을 잘 모으려면 어떻게 해야 하나요?",
        a: "들어오는 스케일이 큰 만큼 빠져나가는 흐름도 빠를 수 있습니다. 자동 저축·장기 자산처럼 '물길을 가두는 둑(토)' 시스템을 만들어 두면 자산이 빠르게 커집니다.",
      },
      {
        q: "임수와 계수의 차이는 무엇인가요?",
        a: "임수가 넓고 거침없이 흐르는 '바다·큰 강'의 스케일이라면, 계수는 세밀하게 스며드는 '봄비·이슬'의 직관과 감성입니다.",
      },
    ],
  },
  {
    slug: "gyesu",
    hanja: "癸",
    hangul: "계",
    nameKo: "계수(癸水)",
    element: "water",
    elementKo: "수(水)",
    yinYang: "음(陰)",
    natureObject: "만물을 조용히 적시는 맑은 봄비와 이슬",
    headline: "조용히 스며들어 마음을 움직이는 지혜, 계수(癸水) 일간 완전 가이드",
    summary:
      "계수(癸水)는 십천간의 마지막 글자로, 모든 순환의 지혜를 품은 봄비·이슬·안개의 기운입니다. 겉으로는 차분하고 여려 보여도 상황에 맞춰 어떤 그릇에든 스며드는 영리함과 직관력이 남다릅니다.",
    traits: [
      "관찰력과 감수성이 섬세해 남들이 놓치는 작은 뉘앙스와 속마음을 빠르게 포착합니다.",
      "겉으로는 부드럽고 겸손하지만 속으로는 치밀하게 계산하고 대비하는 영리한 전략가입니다.",
      "혼자 조용히 생각하고 몰입할 때 가장 뛰어난 아이디어와 영감이 떠오릅니다.",
    ],
    strengths: [
      "기획·글쓰기·연구·심리·상담·교육·데이터 분석·스토리텔링에서 깊은 통찰력을 발휘합니다.",
      "부드러운 화법과 공감 능력으로 갈등을 조용히 풀고 사람 마음을 얻습니다.",
      "작은 틈새와 기회를 가장 먼저 발견해 실속 있게 키워내는 감각이 뛰어납니다.",
    ],
    cautions: [
      "생각이 꼬리에 꼬리를 물어 걱정과 불안이 커질 때 에너지를 많이 소모합니다.",
      "속내를 너무 감추면 가까운 사람도 내 마음을 몰라 오해가 생길 수 있습니다.",
    ],
    loveStyle:
      "섬세하고 로맨틱한 감성을 지녔으며, 말하지 않아도 마음을 알아주는 정서적 교감을 가장 중시합니다. 든든하게 중심을 잡아주는 따뜻한 상대 옆에서 편안하게 빛납니다.",
    workMoneyStyle:
      "체력을 갈아 넣는 일보다 머리·정보·지식·콘텐츠·디지털 자산처럼 레버리지가 큰 일에서 재물이 잘 모입니다.",
    year2027: {
      tenGodStem: "편재(偏財)",
      tenGodBranch: "편관(偏官)",
      keyword: "과감한 도전으로 더 큰 판과 재물 기회를 여는 해",
      summary:
        "2027 정미년(丁未年)은 계수에게 천간 丁(편재)과 지지 未(편관)가 들어와 활동 반경과 재물 스케일이 크게 넓어지는 해입니다. 새로운 프로젝트·사업·이직·부수입처럼 큰 기회(편재)가 보이는 동시에, 책임감과 경쟁 압박(편관)도 함께 따라옵니다. 작은 물(계수)이 뜨거운 화토를 만나면 체력이 빠르게 마를 수 있으니, 휴식과 수면 리듬만 잘 지키면 큰 도약을 이룰 수 있습니다.",
      actionTip:
        "기회가 들어올 때 혼자 다 떠안지 말고 신뢰할 수 있는 파트너·시스템과 함께 움직여 체력을 아끼세요.",
    },
    bestMatches: [
      {
        slug: "muto",
        reason: "무계합(戊癸合)으로 흔들리기 쉬운 계수의 마음을 묵직한 무토가 든든하게 안아주고 현실로 이끌어줍니다.",
      },
      {
        slug: "gapmok",
        reason: "봄비가 소나무를 키우듯 계수의 지혜와 배려가 갑목의 성장을 돕고 함께 큰 성과를 만듭니다.",
      },
      {
        slug: "singeum",
        reason: "금생수(金生水)로 신금의 깔끔한 기준과 안목이 계수에게 끊임없는 영감과 원천이 되어줍니다.",
      },
    ],
    luckyGuide: {
      balanceElementKo: "금(金) 원천 보충 · 수(水) 회복",
      colors: "펄 화이트, 실버 그레이, 딥 로열 블루",
      items: "은빛 펜·액세서리, 따뜻한 족욕, 아로마 오일",
      habit: "일주일에 한 번은 아무 약속 없는 완전한 충전의 반나절 만들기",
    },
    faqs: [
      {
        q: "계수 일간은 정말 직관력이 뛰어난가요?",
        a: "맞습니다. 사람과 상황의 미세한 흐름을 빠르게 감지해 '촉이 좋다'는 이야기를 자주 듣는 일간입니다.",
      },
      {
        q: "2027년 정미년에 계수가 가장 신경 써야 할 것은?",
        a: "편재·편관의 해에는 욕심나는 일과 책임이 동시에 몰립니다. 체력 방전을 막는 수면 관리와 무리 없는 일정 조율이 최고의 개운 전략입니다.",
      },
      {
        q: "내 일간이 계수인지 무료로 확인할 수 있나요?",
        a: "달토사주 메인에서 생년월일을 입력하면 진태양시 보정 만세력으로 내 일간과 10천간 자연물상 카드를 무료로 바로 받아볼 수 있습니다.",
      },
    ],
  },
];

export const TEN_STEM_GUIDE_BY_SLUG: Record<StemSlug, TenStemGuide> =
  Object.fromEntries(TEN_STEM_GUIDES.map((g) => [g.slug, g])) as Record<
    StemSlug,
    TenStemGuide
  >;

export function getTenStemGuide(slug: string): TenStemGuide | null {
  if (slug in TEN_STEM_GUIDE_BY_SLUG) {
    return TEN_STEM_GUIDE_BY_SLUG[slug as StemSlug];
  }
  return null;
}

export function getTenStemVisualBundle(guide: TenStemGuide) {
  return {
    theme: TEN_STEM_BG_THEMES[guide.hanja],
    badge: ELEMENT_BADGE_STYLES[guide.element],
  };
}

// ============================================================================
// 2027 정미년(丁未年 · 붉은 양의 해) 12띠별 흐름 요약
// - 전통 명리 12지지 관계(오미합·해묘미 삼합/날삼재·축미충·자미원진·술미형) 정확 반영
// ============================================================================

export interface Zodiac2027Guide {
  id: string;
  animalKo: string;
  branchHanja: string;
  emoji: string;
  relationTag: string;
  tone: "positive" | "change" | "steady";
  headline: string;
  summary: string;
  tip: string;
}

export const ZODIAC_2027_GUIDES: Zodiac2027Guide[] = [
  {
    id: "horse",
    animalKo: "말띠",
    branchHanja: "午",
    emoji: "🐴",
    relationTag: "오미 육합 · 귀인 협력",
    tone: "positive",
    headline: "인맥과 협업이 자연스럽게 결실로 묶이는 해",
    summary:
      "2027 정미년(未)과 육합(午未合)을 이루어 도와주는 귀인과 좋은 파트너십이 붙기 쉬운 흐름입니다. 혼자 뛰기보다 팀·협업·네트워크를 활용할수록 성과가 커집니다.",
    tip: "열정이 과열되지 않도록 계약 조건과 체력 분배만 차분히 챙기세요.",
  },
  {
    id: "rabbit",
    animalKo: "토끼띠",
    branchHanja: "卯",
    emoji: "🐇",
    relationTag: "해묘미 삼합 · 날삼재 마무리",
    tone: "positive",
    headline: "삼재를 정리하고 새 판으로 도약하는 전환점",
    summary:
      "2025(들삼재)·2026(눌삼재)을 거쳐 2027년은 삼재가 나가는 '날삼재'이면서 동시에 해묘미 삼합이 작동하는 해입니다. 묵은 부담을 깔끔히 털어내고 새 기회를 잡는 '복삼재' 흐름으로 만들기 좋습니다.",
    tip: "연초에는 정리·마무리에 집중하고, 하반기에 새 도전을 열어보세요.",
  },
  {
    id: "pig",
    animalKo: "돼지띠",
    branchHanja: "亥",
    emoji: "🐷",
    relationTag: "해묘미 삼합 · 날삼재 마무리",
    tone: "positive",
    headline: "긴 터널을 지나 실속과 안정감을 되찾는 해",
    summary:
      "토끼띠·양띠와 함께 삼재를 마무리하는 날삼재이면서 삼합의 조화를 받습니다. 지난 2년간 흔들렸던 일·인간관계가 정리되며 나에게 꼭 맞는 자리가 또렷해집니다.",
    tip: "마무리 단계의 작은 문서·정산 실수만 꼼꼼히 확인하면 깔끔하게 넘어갑니다.",
  },
  {
    id: "sheep",
    animalKo: "양띠",
    branchHanja: "未",
    emoji: "🐑",
    relationTag: "본명년 · 날삼재 마무리",
    tone: "change",
    headline: "내 기준을 다시 세우고 주인공으로 서는 해",
    summary:
      "정미년의 주인공(본명년)이자 날삼재의 마지막 해입니다. 자기 색깔과 독립심이 강해지는 만큼 주변과 속도를 맞추는 유연함이 중요합니다.",
    tip: "큰 결정은 한 번 더 조언을 구하고, 건강·수면 루틴을 최우선으로 챙기세요.",
  },
  {
    id: "ox",
    animalKo: "소띠",
    branchHanja: "丑",
    emoji: "🐮",
    relationTag: "축미충 · 변동·이동수",
    tone: "change",
    headline: "고여 있던 판이 움직이며 새 무대가 열리는 변화의 해",
    summary:
      "지지에서 축미충(丑未沖)이 일어나 이사·이직·부서 이동·사업 구조 개편 같은 변동수가 강하게 들어오기 쉽습니다. 충은 무조건 나쁜 것이 아니라, 묵은 정체를 깨고 새 길을 여는 신호이기도 합니다.",
    tip: "변화를 억지로 막기보다 미리 준비된 이동(이직·이사·포트폴리오 정비)으로 주도권을 잡으세요.",
  },
  {
    id: "rat",
    animalKo: "쥐띠",
    branchHanja: "子",
    emoji: "🐭",
    relationTag: "자미 원진 참고 · 관계 조율",
    tone: "change",
    headline: "가까운 관계의 오해를 줄이고 내실에 집중하는 해",
    summary:
      "자미 원진·해(害) 기운이 스칠 수 있어 가까운 사람에게 사소한 서운함이나 오해가 쌓이기 쉽습니다. 감정보다 명확한 약속과 선 긋기가 관계를 지켜줍니다.",
    tip: "금전 거래와 말실수만 줄이면 본업 성과는 차분하게 올라갑니다.",
  },
  {
    id: "dog",
    animalKo: "개띠",
    branchHanja: "戌",
    emoji: "🐶",
    relationTag: "술미 형 참고 · 정교한 점검",
    tone: "change",
    headline: "디테일을 다듬어 완성도를 높이는 점검의 해",
    summary:
      "술미 형살 기운으로 일이나 계약에서 사소한 규정·조건을 꼼꼼히 따져봐야 할 일이 생길 수 있습니다. 꼼꼼히 검수할수록 오히려 전문성을 인정받습니다.",
    tip: "계약서·세금·일정 마감일을 미리 체크리스트로 관리하세요.",
  },
  {
    id: "tiger",
    animalKo: "호랑이띠",
    branchHanja: "寅",
    emoji: "🐯",
    relationTag: "실속 결실 · 차분한 확장",
    tone: "steady",
    headline: "열정을 현실적인 성과와 자산으로 바꾸는 해",
    summary:
      "벌려둔 일들을 정리해 눈에 보이는 수익과 성과로 연결하기 좋은 흐름입니다. 2028년 삼재 진입 전에 탄탄한 기반과 비상금을 만들어 두면 든든합니다.",
    tip: "새로운 확장보다 기존 핵심 프로젝트의 수익성을 끌어올리는 데 집중하세요.",
  },
  {
    id: "dragon",
    animalKo: "용띠",
    branchHanja: "辰",
    emoji: "🐲",
    relationTag: "기반 보강 · 인맥 확장",
    tone: "steady",
    headline: "든든한 기반 위에서 영향력을 넓혀가는 해",
    summary:
      "안정적인 토(土)의 흐름 속에서 조직·자산·평판을 두텁게 쌓기 좋습니다. 묵직하게 버티면서 좋은 인연을 늘리면 하반기 성과가 또렷해집니다.",
    tip: "고집이 세지지 않도록 다양한 세대·분야의 의견을 가볍게 들어보세요.",
  },
  {
    id: "snake",
    animalKo: "뱀띠",
    branchHanja: "巳",
    emoji: "🐍",
    relationTag: "화기 상승 · 표현과 인기",
    tone: "positive",
    headline: "매력과 존재감이 빛나며 무대가 넓어지는 해",
    summary:
      "화(火)의 온기가 이어지며 내 아이디어와 매력이 외부로 잘 드러나는 흐름입니다. 브랜딩·발표·연애·대인관계에서 긍정적인 주목을 받기 좋습니다.",
    tip: "일정을 너무 빽빽하게 잡지 말고 주 1회는 완전한 휴식을 배정하세요.",
  },
  {
    id: "monkey",
    animalKo: "원숭이띠",
    branchHanja: "申",
    emoji: "🐵",
    relationTag: "학습과 성장 · 자격·승진",
    tone: "positive",
    headline: "실력을 다듬어 한 단계 높은 자리로 오르는 해",
    summary:
      "지혜와 실무 감각이 인정을 받아 승진·이직·자격 취득 같은 공식적인 도약에 유리합니다. 배움에 투자한 시간만큼 보상이 빠르게 돌아옵니다.",
    tip: "기회가 왔을 때 바로 보여줄 수 있도록 포트폴리오·이력을 상반기에 정리하세요.",
  },
  {
    id: "rooster",
    animalKo: "닭띠",
    branchHanja: "酉",
    emoji: "🐔",
    relationTag: "정밀 제련 · 전문성 강화",
    tone: "steady",
    headline: "섬세한 실력이 인정받아 몸값이 올라가는 해",
    summary:
      "디테일한 실무와 전문성이 돋보이며 윗사람·고객의 신뢰를 얻기 좋습니다. 다소 까다로운 과제가 와도 깔끔하게 해내면 평판이 크게 상승합니다.",
    tip: "예민함이 쌓이지 않도록 가벼운 운동과 규칙적인 수면 리듬을 지켜주세요.",
  },
];

// ============================================================================
// 오행(木·火·土·金·水) 궁합 가이드 데이터
// ============================================================================

export interface ElementCompatRow {
  element: ElementKey;
  nameKo: string;
  emoji: string;
  generates: string;
  generatedBy: string;
  controls: string;
  loveKeyword: string;
  compatTip: string;
}

export const FIVE_ELEMENTS_COMPAT_ROWS: ElementCompatRow[] = [
  {
    element: "wood",
    nameKo: "목(木) · 성장과 시작",
    emoji: "🌳",
    generates: "화(火)에게 에너지와 표현력을 북돋워 줍니다.",
    generatedBy: "수(水)에게 지혜와 정서적 안정감을 공급받습니다.",
    controls: "토(土)의 정체된 흐름을 깨고 새로운 방향을 엽니다.",
    loveKeyword: "함께 성장하고 응원해 주는 파트너형 연애",
    compatTip: "존중과 칭찬이 관계를 키웁니다. 상대의 속도를 재촉하지 않는 여유가 핵심이에요.",
  },
  {
    element: "fire",
    nameKo: "화(火) · 열정과 표현",
    emoji: "☀️",
    generates: "토(土)에게 따뜻한 온기와 현실 결실을 만들어 줍니다.",
    generatedBy: "목(木)에게 변함없는 지지와 활력을 얻습니다.",
    controls: "금(金)의 차가움을 녹이고 새로운 매력으로 다듬습니다.",
    loveKeyword: "솔직한 표현과 뜨거운 공감이 살아있는 연애",
    compatTip: "감정이 빠르게 달아올라도 3초만 숨을 고르고 말하면 다툼이 절반으로 줄어듭니다.",
  },
  {
    element: "earth",
    nameKo: "토(土) · 신뢰와 포용",
    emoji: "⛰️",
    generates: "금(金)에게 단단한 기반과 결실을 길러줍니다.",
    generatedBy: "화(火)에게 밝은 에너지와 추진력을 얻습니다.",
    controls: "수(水)의 흩어지는 흐름에 든든한 중심을 잡아줍니다.",
    loveKeyword: "편안함과 믿음으로 오래 가는 안정형 연애",
    compatTip: "속마음을 너무 아끼지 말고 작은 고마움부터 말로 건네면 관계가 훨씬 따뜻해집니다.",
  },
  {
    element: "metal",
    nameKo: "금(金) · 기준과 결단",
    emoji: "💎",
    generates: "수(水)에게 맑은 통찰과 깔끔한 실행력을 보탭니다.",
    generatedBy: "토(土)에게 흔들리지 않는 신뢰와 버팀목을 얻습니다.",
    controls: "목(木)의 불필요한 가지를 정리해 핵심을 세웁니다.",
    loveKeyword: "깔끔한 매너와 깊은 의리가 바탕이 되는 연애",
    compatTip: "옳고 그름을 따지기 전에 상대의 감정을 먼저 한 줄 공감해 주면 갈등이 부드럽게 풀립니다.",
  },
  {
    element: "water",
    nameKo: "수(水) · 지혜와 공감",
    emoji: "🌊",
    generates: "목(木)에게 성장의 밑거름과 창의력을 불어넣습니다.",
    generatedBy: "금(金)에게 명확한 기준과 단단한 뒷받침을 얻습니다.",
    controls: "화(火)의 과열된 감정을 차분하게 식혀 균형을 맞춥니다.",
    loveKeyword: "깊은 대화와 정서적 교감이 통하는 연애",
    compatTip: "서운함을 혼자 곱씹기보다 솔직하고 부드럽게 신호를 주면 상대가 훨씬 잘 맞출 수 있어요.",
  },
];

// ============================================================================
// 2027년 손없는 날(음력 9·10·19·20·29·30일) — lunar-javascript 결정론적 계산
// ============================================================================

const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;
const STEM_HANJA_TO_KO: Record<string, string> = {
  甲: "갑",
  乙: "을",
  丙: "병",
  丁: "정",
  戊: "무",
  己: "기",
  庚: "경",
  辛: "신",
  壬: "임",
  癸: "계",
};
const BRANCH_HANJA_TO_KO: Record<string, string> = {
  子: "자",
  丑: "축",
  寅: "인",
  卯: "묘",
  辰: "진",
  巳: "사",
  午: "오",
  未: "미",
  申: "신",
  酉: "유",
  戌: "술",
  亥: "해",
};

function formatGanZhiKo(ganZhiHanja: string): string {
  const s = ganZhiHanja.charAt(0);
  const b = ganZhiHanja.charAt(1);
  const ko = `${STEM_HANJA_TO_KO[s] ?? ""}${BRANCH_HANJA_TO_KO[b] ?? ""}`;
  return ko ? `${ko}일(${ganZhiHanja})` : ganZhiHanja;
}

export interface LuckyDay2027Item {
  isoDate: string; // 2027-01-16
  month: number;
  day: number;
  weekdayKo: string;
  isWeekend: boolean;
  lunarMonthLabel: string; // 음력 12월 9일
  lunarDay: number;
  dayGanZhiKo: string;
}

export interface LuckyDays2027MonthGroup {
  month: number;
  monthLabel: string;
  days: LuckyDay2027Item[];
  weekendCount: number;
}

let CACHED_LUCKY_DAYS_2027: LuckyDays2027MonthGroup[] | null = null;

export function getLuckyDays2027ByMonth(): LuckyDays2027MonthGroup[] {
  if (CACHED_LUCKY_DAYS_2027) return CACHED_LUCKY_DAYS_2027;

  const groups: LuckyDays2027MonthGroup[] = [];

  for (let month = 1; month <= 12; month++) {
    const daysInMonth = new Date(Date.UTC(2027, month, 0)).getUTCDate();
    const items: LuckyDay2027Item[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const solar = Solar.fromYmdHms(2027, month, day, 12, 0, 0);
      const lunar = solar.getLunar();
      const lunarDay = lunar.getDay();

      // 한국 전통 손없는 날: 음력 끝자리가 9 또는 0인 날 (9, 10, 19, 20, 29, 30일)
      if (lunarDay % 10 !== 9 && lunarDay % 10 !== 0) continue;

      const weekIdx = solar.getWeek(); // 0=일 .. 6=토
      const weekdayKo = WEEKDAY_KO[weekIdx] ?? "";
      const isWeekend = weekIdx === 0 || weekIdx === 6;
      const rawLunarMonth = lunar.getMonth();
      const isLeap = rawLunarMonth < 0;
      const absLunarMonth = Math.abs(rawLunarMonth);
      const lunarMonthLabel = `음력 ${isLeap ? "윤" : ""}${absLunarMonth}월 ${lunarDay}일`;

      items.push({
        isoDate: `2027-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        month,
        day,
        weekdayKo,
        isWeekend,
        lunarMonthLabel,
        lunarDay,
        dayGanZhiKo: formatGanZhiKo(lunar.getDayInGanZhi()),
      });
    }

    groups.push({
      month,
      monthLabel: `2027년 ${month}월`,
      days: items,
      weekendCount: items.filter((d) => d.isWeekend).length,
    });
  }

  CACHED_LUCKY_DAYS_2027 = groups;
  return groups;
}

// ============================================================================
// SEO 허브 내비게이션 & JSON-LD 헬퍼
// ============================================================================

export interface SeoHubLink {
  href: string;
  badge: string;
  title: string;
  desc: string;
  emoji: string;
  ctaHref: string;
}

export const SEO_HUB_LINKS: SeoHubLink[] = [
  {
    href: "/newyear-2027",
    badge: "2027 정미년",
    title: "2027년 정미년 무료 신년운세 가이드",
    desc: "붉은 양의 해 12띠별 핵심 흐름, 날삼재·축미충·오미합과 10천간별 운세 포인트 총정리",
    emoji: "🌅",
    ctaHref: "/?start=newyear2027",
  },
  {
    href: "/today-rank",
    badge: "오늘의 운세",
    title: "오늘의 일진 · 조선 20계급 신분 도감",
    desc: "1위 임금부터 20위 노비까지 조선 20계급 전체 카드와 오늘 내 신분 무료 뽑기 안내",
    emoji: "👑",
    ctaHref: "/?start=today",
  },
  {
    href: "/saju-types",
    badge: "10천간 도감",
    title: "내 사주 10천간 자연물상 유형 백과",
    desc: "갑목 큰 소나무부터 계수 봄비까지 10가지 일간별 성격·연애·재물·2027년 흐름",
    emoji: "🌲",
    ctaHref: "/?start=lifetime",
  },
  {
    href: "/compatibility",
    badge: "오행 궁합",
    title: "무료 오행 궁합 · 배우자궁 보는 법",
    desc: "목·화·토·금·수 상생·상극 궁합표와 연인·썸·친구 궁합 핵심 포인트",
    emoji: "💞",
    ctaHref: "/?start=compat",
  },
  {
    href: "/lucky-days-2027",
    badge: "길일 달력",
    title: "2027년 손없는 날 · 이사·계약 길일 달력",
    desc: "음력 기준 2027년 1월~12월 전체 손없는 날, 주말 길일 및 개인 맞춤 택일 가이드",
    emoji: "📅",
    ctaHref: "/?start=taekil",
  },
];

export interface BreadcrumbItem {
  name: string;
  href: string;
}

export function buildSeoPageJsonLd(options: {
  path: string;
  title: string;
  description: string;
  pageType?: "Article" | "CollectionPage" | "WebPage";
  image?: string;
  breadcrumbs: BreadcrumbItem[];
}) {
  const canonicalUrl = `${SITE_ORIGIN}${options.path === "/" ? "" : options.path}`;
  const imageUrl = options.image
    ? options.image.startsWith("http")
      ? options.image
      : `${SITE_ORIGIN}${options.image}`
    : `${SITE_ORIGIN}/og/dalto-og-v4.jpg`;

  const breadcrumbList = {
    "@type": "BreadcrumbList",
    "@id": `${canonicalUrl}#breadcrumb`,
    itemListElement: options.breadcrumbs.map((b, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: b.name,
      item: `${SITE_ORIGIN}${b.href === "/" ? "" : b.href}`,
    })),
  };

  const mainNode =
    options.pageType === "Article"
      ? {
          "@type": "Article",
          "@id": `${canonicalUrl}#article`,
          headline: options.title,
          description: options.description,
          image: [imageUrl],
          inLanguage: "ko-KR",
          datePublished: SEO_GUIDE_UPDATED_DATE,
          dateModified: SEO_GUIDE_UPDATED_DATE,
          mainEntityOfPage: canonicalUrl,
          author: { "@id": `${SITE_ORIGIN}/#organization` },
          publisher: { "@id": `${SITE_ORIGIN}/#organization` },
        }
      : {
          "@type": options.pageType ?? "WebPage",
          "@id": `${canonicalUrl}#webpage`,
          url: canonicalUrl,
          name: options.title,
          description: options.description,
          inLanguage: "ko-KR",
          dateModified: SEO_GUIDE_UPDATED_DATE,
          isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
          primaryImageOfPage: {
            "@type": "ImageObject",
            url: imageUrl,
          },
          breadcrumb: { "@id": `${canonicalUrl}#breadcrumb` },
        };

  return {
    "@context": "https://schema.org",
    "@graph": [mainNode, breadcrumbList],
  };
}
