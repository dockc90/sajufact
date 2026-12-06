/**
 * 달토사주 (DaltoSaju) 사업자 정보 · 법적 고지 · AI 기본법 및 국외 이전 안내 단일 진실 원천 (SSOT)
 */

export const POLICY_VERSION = "2026-12-05";

const INQUIRY_MAIL_SUBJECT = "[달토사주 문의] ";
const INQUIRY_MAIL_BODY = [
  "성함 / 휴대폰 번호: ",
  "주문·참조번호(있는 경우): ",
  "문의 내용: ",
].join("\n");

export const BUSINESS_INFO = {
  serviceName: "달토사주",
  serviceNameEn: "DaltoSaju",
  domain: "daltosaju.com",
  companyName: "주식회사 새벽시간",
  ceoName: "김갑수",
  privacyOfficer: "김갑수",
  businessRegNo: "826-81-02447",
  businessInfoVerifyUrl:
    "https://www.ftc.go.kr/bizCommPop.do?wrkr_no=8268102447",
  ecommerceRegNo: "제 2022-진접오남-0246 호",
  address:
    "경기도 남양주시 진접읍 해밀예당1로 50-47, 506호 에이59(리첸타워)",
  phone: "070-4519-8604",
  email: "dawn-corp@naver.com",
  emailHref: "mailto:dawn-corp@naver.com",
  emailInquiryHref: `mailto:dawn-corp@naver.com?subject=${encodeURIComponent(
    INQUIRY_MAIL_SUBJECT
  )}&body=${encodeURIComponent(INQUIRY_MAIL_BODY)}`,
  supportHours:
    "이메일 24시간 접수 · 평일 10:00 ~ 18:00 순차 답변 (주말·공휴일 휴무)",
  termsEffectiveDate: "2026년 12월 5일",
  privacyEffectiveDate: "2026년 12월 5일",
} as const;

export const LEGAL_NOTICES = {
  aiDisclosureShort:
    "본 리포트와 사주 해설·카드는 인공지능 기본법 제31조에 따라 생성형 AI 기술과 전통 만세력 알고리즘을 결합해 생성되었습니다.",
  aiChatNotice:
    "달토 1:1 상담실은 생성형 AI와 만세력 엔진이 함께 답변합니다. 참고용 콘텐츠이며 의료·법률·투자 자문을 대체하지 않습니다.",
  fortuneDisclaimerShort:
    "사주·운세 해설은 자기 이해와 즐거움을 위한 참고용 콘텐츠이며, 미래를 단정하거나 의료·법률·투자 등 전문적 조언을 대체하지 않습니다.",
  crisisHelpShort:
    "지금 마음이 많이 힘드시다면 자살예방상담전화 109 또는 정신건강상담전화 1577-0199(24시간)에서 전문가의 도움을 받으실 수 있습니다.",
} as const;

export const OVERSEAS_TRANSFER_PROVIDERS = [
  {
    company: "Google LLC (Google Gemini API)",
    country: "미국",
    items: "사주 원국(간지·오행), 생년월일시, 성별, AI 1:1 상담 질문 텍스트",
    purpose: "맞춤형 사주 리포트 해설 및 AI 1:1 상담 답변 생성",
    retention: "API 응답 생성 직후 모델 학습에 미사용 (공급자 정책에 따른 최소 로그 보관 후 파기)",
  },
  {
    company: "DeepSeek (Hangzhou DeepSeek AI)",
    country: "싱가포르 / 중국",
    items: "사주 원국(간지·오행), 성별, 상담 질문 요약 (실명·연락처 미전송)",
    purpose: "사주 리포트 및 1:1 상담 생성 (기본·백업 AI 엔진)",
    retention: "응답 생성 목적 달성 후 공급자 정책에 따라 파기",
  },
  {
    company: "Supabase Inc.",
    country: "미국 / 일본(AWS 리전)",
    items: "당근 지갑 정보, 휴대폰 인증 기록, 생성된 사주 리포트·주문·상담 기록",
    purpose: "서비스 데이터베이스 보관 및 기기 변경 시 100% 복구 열람",
    retention: "이용자 삭제 요청 시 또는 관련 법령상 보존 기간 종료 시까지",
  },
  {
    company: "Vercel Inc.",
    country: "미국 / 글로벌 엣지",
    items: "서비스 접속 로그 및 웹 애플리케이션 요청 데이터",
    purpose: "웹 호스팅, 보안 및 안정적인 API 응답 제공",
    retention: "보안·장애 대응 목적 달성 후 자동 파기",
  },
] as const;
