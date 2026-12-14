/**
 * 달토사주 (DaltoSaju) 사업자 정보 · 법적 고지 · 위탁/국외 이전 안내 단일 진실 원천 (SSOT)
 */

export const POLICY_VERSION = "2026-12-08";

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
  privacyOfficerRole: "대표이사 (개인정보 보호책임자)",
  hostingProvider: "Vercel Inc.",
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
  termsEffectiveDate: "2026년 12월 8일",
  privacyEffectiveDate: "2026년 12월 7일",
} as const;

export const LEGAL_NOTICES = {
  aiDisclosureShort:
    "본 리포트와 사주 해설·카드는 인공지능 기본법 제31조에 따라 생성형 AI 기술과 전통 만세력 알고리즘을 결합해 생성되었습니다.",
  aiChatNotice:
    "달토 1:1 상담실은 생성형 AI와 만세력 엔진이 함께 답변합니다. 참고용 콘텐츠이며 의료·법률·투자 자문을 대체하지 않습니다.",
  fortuneDisclaimerShort:
    "사주·운세 해설은 자기 이해와 즐거움을 위한 참고용 콘텐츠이며, 미래를 단정하거나 의료·법률·투자 등 전문적 조언을 대체하지 않습니다.",
  minorContractNotice:
    "만 19세 미만 미성년자가 법정대리인의 동의 없이 유료 결제를 진행한 경우, 미성년자 본인 또는 법정대리인은 계약을 취소할 수 있습니다.",
  crisisHelpShort:
    "지금 마음이 많이 힘드시다면 자살예방상담전화 109 또는 정신건강상담전화 1577-0199(24시간)에서 전문가의 도움을 받으실 수 있습니다.",
} as const;

export const DOMESTIC_DELEGATION_PROVIDERS = [
  {
    company: "주식회사 솔라피 (Solapi)",
    task: "휴대폰 6자리 본인확인 인증번호(SMS · 카카오 알림톡) 발송 대행",
    items: "휴대폰 번호",
    retention: "위탁 계약 종료 시 또는 관련 법령상 보존기간 경과 시까지",
  },
  {
    company: "그로블 (Groble · 주식회사 리에종)",
    task: "유료 재화(당근) 결제 처리, 결제 시 휴대폰 본인확인, 결제 승인·취소·환불 정산 및 웹훅 연동",
    items: "결제 참조번호, 구매자명, 연락처, 이메일, 결제·환불 내역",
    retention: "전자상거래법 등 관계 법령에 따른 5년 보존 후 파기",
  },
] as const;

export const OVERSEAS_TRANSFER_PROVIDERS = [
  {
    company: "Google LLC (Google Gemini API)",
    country: "미국",
    contact: "googlekrsupport@google.com / https://policies.google.com/privacy",
    timingAndMethod:
      "사주 리포트 생성 및 AI 1:1 상담 요청 시점마다 HTTPS(TLS) 암호화 API 전송",
    items:
      "이름(닉네임), 성별, 출생지역, 사주 원국(간지·오행), 궁합 요약, AI 1:1 상담 질문 및 최근 대화 문맥 (연락처·이메일·주민번호는 자동 마스킹)",
    purpose: "맞춤형 사주 리포트 해설 및 AI 1:1 상담 답변 생성",
    retention:
      "유료 API 호출 데이터는 모델 학습에 미사용, 공급자 정책에 따른 최소 장애·악용 점검 로그 보관 후 파기",
  },
  {
    company: "Hangzhou DeepSeek Artificial Intelligence Co., Ltd. (DeepSeek API)",
    country: "중국 / 싱가포르",
    contact: "privacy@deepseek.com / https://www.deepseek.com",
    timingAndMethod:
      "주력 AI 엔진(Google Gemini) 일시 장애 시 비상 폴백에 한해 HTTPS(TLS) 암호화 API 전송",
    items:
      "사주 원국(간지·오행), 성별, 가명화된 상담 질문 요약 (실명·출생지역·연락처·이메일·주민번호 자동 비식별화 및 미전송)",
    purpose: "주력 AI 장애 시 사주 리포트·1:1 상담 비상 대체 생성",
    retention: "응답 생성 목적 달성 후 공급자 정책에 따라 파기",
  },
  {
    company: "Supabase Inc.",
    country: "미국 / 일본 (AWS 리전)",
    contact: "privacy@supabase.io / https://supabase.com/privacy",
    timingAndMethod:
      "휴대폰 인증, 당근 충전·사용, 결과지·상담·문의 저장 시 HTTPS(TLS) 암호화 전송",
    items:
      "휴대폰 번호, 이름(닉네임), 생년월일시·성별, 당근 지갑 및 결제·동의 기록, 생성된 사주 리포트·1:1 상담·문의 내역",
    purpose: "서비스 데이터베이스 안전 보관 및 기기 변경 시 결과지·당근 복구 열람",
    retention: "이용자 삭제 요청 시 또는 관련 법령상 보존 기간 종료 시까지",
  },
  {
    company: "Vercel Inc.",
    country: "미국 / 글로벌 엣지 (서울 리전 우선)",
    contact: "privacy@vercel.com / https://vercel.com/legal/privacy-policy",
    timingAndMethod:
      "웹사이트 접속 및 API 요청 시 HTTPS(TLS) 암호화 통신을 통해 실시간 처리",
    items: "서비스 접속 로그, IP 주소, 웹 애플리케이션 요청 데이터, 비식별 방문 통계(Vercel Analytics)",
    purpose: "웹 호스팅, 보안 방어 및 안정적인 API 응답 제공",
    retention: "보안·장애 대응 목적 달성 후 공급자 정책에 따라 자동 파기",
  },
] as const;

export const OVERSEAS_TRANSFER_REFUSAL_NOTICE =
  "이용자는 개인정보의 국외 이전을 거부할 수 있으며, 결제·인증 단계에서 동의하지 않거나 고객센터 이메일을 통해 이전 중단 및 개인정보 삭제를 요청할 수 있습니다. 다만, 본 서비스는 클라우드 데이터베이스 및 생성형 AI API를 기반으로 제공되므로 국외 이전을 거부하실 경우 유료 당근 충전, AI 사주 리포트 생성 및 기기 복구 기능 이용이 제한될 수 있습니다.";
