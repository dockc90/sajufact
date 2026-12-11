import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import {
  BUSINESS_INFO,
  LEGAL_NOTICES,
  POLICY_VERSION,
} from "@/lib/legal";

export const metadata: Metadata = {
  title: "이용약관",
  description:
    "달토사주 서비스 이용약관, 생성형 AI 고지 및 유료 재화(당근)·디지털 콘텐츠 환불 규정",
  alternates: { canonical: "/terms" },
  openGraph: {
    title: "이용약관 | 달토사주",
    description:
      "달토사주 서비스 이용약관, 생성형 AI 고지 및 유료 재화(당근)·디지털 콘텐츠 환불 규정",
    url: "/terms",
    images: [{ url: "/og/dalto-og-v4.jpg", width: 1200, height: 630 }],
  },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto rounded-3xl bg-white/85 backdrop-blur-md border border-violet-100 shadow-[0_18px_48px_rgba(92,72,155,0.08)] p-6 sm:p-10 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-violet-100 pb-4">
          <div>
            <h1 className="font-serif text-xl sm:text-2xl font-black text-slate-900">
              달토사주 이용약관
            </h1>
            <p className="text-[11px] text-slate-400 mt-0.5">
              정책 버전 {POLICY_VERSION} · 시행일 {BUSINESS_INFO.termsEffectiveDate}
            </p>
          </div>
          <Link
            href="/"
            className="text-xs font-bold text-[#5c489b] hover:underline shrink-0"
          >
            ← 홈으로
          </Link>
        </div>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed break-keep">
          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">제1조 (목적 및 운영자)</h2>
            <p>
              본 약관은 {BUSINESS_INFO.companyName}(이하 &ldquo;회사&rdquo;)이 운영하는{" "}
              {BUSINESS_INFO.serviceName}({BUSINESS_INFO.serviceNameEn}) 웹사이트 및 관련
              제반 서비스(이하 &ldquo;서비스&rdquo;)의 이용 조건과 절차, 회사와 이용자의
              권리·의무를 규정함을 목적으로 합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제2조 (약관의 명시, 효력 및 개정)
            </h2>
            <p>
              1. 회사는 본 약관의 내용을 이용자가 쉽게 알 수 있도록 서비스 초기화면 하단
              및 전용 페이지(/terms)에 게시합니다.
            </p>
            <p>
              2. 회사가 관련 법령을 위배하지 않는 범위에서 약관을 개정할 경우, 적용일자
              및 개정 사유를 명시하여 시행일 <strong>7일 전</strong>(이용자에게 불리하거나
              중대한 사항의 변경은 <strong>30일 전</strong>)부터 서비스 내 공지합니다.
            </p>
            <p>
              3. 개정 약관 시행일까지 거부 의사를 표시하지 않고 서비스를 계속 이용하는
              경우 개정 약관에 동의한 것으로 보며, 동의하지 않는 이용자는 이용계약을
              해지하고 미사용 유료 재화에 대한 환불을 요청할 수 있습니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제3조 (이용 연령, 미성년자 계약 취소권 및 서비스 성격)
            </h2>
            <p>
              1. 본 서비스는 <strong>만 14세 이상</strong>의 이용자를 대상으로 제공되며,
              만 14세 미만 아동은 법정대리인의 동의 없이 개인정보를 등록하거나 서비스를
              이용할 수 없습니다.
            </p>
            <p>
              2. {LEGAL_NOTICES.minorContractNotice}
            </p>
            <p>
              3. 회사는 이용자가 입력한 생년월일시·성별·출생지역을 바탕으로 전통 만세력
              알고리즘과 생성형 인공지능(AI)을 결합한 사주 리포트, 오행 물상 카드, AI
              1:1 상담 등의 디지털 콘텐츠를 제공합니다.
            </p>
            <p>
              4. {LEGAL_NOTICES.fortuneDisclaimerShort}
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제4조 (생성형 AI 이용 고지 · 인공지능 기본법 제31조)
            </h2>
            <p>
              1. {LEGAL_NOTICES.aiDisclosureShort}
            </p>
            <p>
              2. 이용자가 입력한 상담 내용 중 자해·극단적 선택 등 심리적 위기 징후가
              감지되는 경우, 서비스는 사주 해석을 중단하고 전문 위기상담 기관(109,
              1577-0199)을 안내합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제5조 (서비스 제공 방법 및 이용·유효 기간)
            </h2>
            <p>
              1. 본 서비스는 실물 배송이 없는 무형 디지털 콘텐츠로, 결제 완료 즉시 휴대폰
              인증 지갑으로 유료 재화(당근)가 지급되며 이용자가 원하는 콘텐츠를
              생성·열람하는 방식으로 제공됩니다. 충전한 당근은 달토사주 서비스 내부에서만
              사용할 수 있습니다.
            </p>
            <p>
              2. 유료로 구매한 당근의 기본 이용 기한 및 생성된 디지털 사주 리포트의
              온라인 보관·열람 기간은 결제일(또는 생성일)로부터{" "}
              <strong>1년(365일)</strong>입니다.
            </p>
            <p>
              3. 이벤트·패키지 혜택 등으로 무상 지급된 보너스 당근과 결제일로부터{" "}
              <strong>7일</strong>이 경과한 유료 재화는 단순 변심에 의한 청약철회(환불)
              대상에서 제외됩니다. (단, 회사의 귀책사유 또는 관계 법령상 강행규정에 따라
              환불이 필요한 경우에는 관련 법령에 따릅니다.)
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제6조 (유료 재화 · 청약철회 및 환불 · 전자상거래법 제17조)
            </h2>
            <p>
              1. <strong>전액 환불(청약철회):</strong> 유료 재화(당근)는 결제일로부터{" "}
              <strong>7일 이내</strong>에 전혀 사용하지 않은 경우 전액 환불(결제 취소)할
              수 있습니다.
            </p>
            <p>
              2. <strong>7일 이내 일부 사용 시 잔여 유료 당근 부분 환불:</strong> 패키지
              구매 시 유료 당근과 무상 보너스 당근이 함께 지급되는 경우,{" "}
              <strong>유료 당근이 먼저 차감</strong>되며 무상 보너스 당근은 환불 금액
              산정에서 제외되고 환불 비율에 따라 함께 회수됩니다. 결제일로부터{" "}
              <strong>7일 이내</strong>에 유료 당근을 일부 사용한 경우 잔여 유료 당근에
              대하여 부분 환불을 요청할 수 있으며, 유료 구매 수량의 60% 이상(결제액 1만원
              이하 시 80% 이상)을 사용한 경우 잔여 유료 당근 금액 전액을, 그 미만 사용한
              경우 잔여 유료 당근 금액에서 10%의 환불 수수료를 공제한 금액을 환불합니다.
            </p>
            <p>
              3. <strong>청약철회 및 환불 제한(7일 경과 · 디지털 콘텐츠 열람):</strong>{" "}
              ① 「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제1항에 따라{" "}
              <strong>결제일로부터 7일이 경과한 결제건</strong>은 청약철회 기간 만료로
              단순 변심에 의한 환불이 불가합니다. ② 7일 이내라 하더라도 같은 법 제17조
              제2항 제5호 및 제6항에 따라 당근을 사용하여 즉시 열람·생성된 디지털
              콘텐츠(정밀 사주 리포트, 오늘의 행운카드, 궁합, AI 1:1 상담 등)는 이용자의
              사전 동의하에 콘텐츠 제공이 개시된 이후 해당 사용분에 대한 청약철회가
              제한됩니다.
            </p>
            <p>
              4. <strong>회사 귀책사유 및 법령상 예외 환불:</strong> 시스템 오류, AI 응답
              생성 실패, 중복 결제 등 회사의 귀책사유로 정상적인 서비스 이용이 불가능한
              경우 또는 관계 법령상 강행규정에 해당하는 경우, 결제일 경과 여부와 관계없이
              확인 즉시 전액 환불 또는 당근 복구 조치를 진행합니다.
            </p>
            <p>
              5. <strong>환불 절차 및 기한:</strong> 청약철회 및 환불 신청은 고객센터
              이메일(
              <a
                href={BUSINESS_INFO.emailInquiryHref}
                className="text-[#5c489b] font-semibold underline"
              >
                {BUSINESS_INFO.email}
              </a>
              ) 또는 서비스 내 1:1 문의하기를 통해 접수할 수 있으며, 회사는 접수일로부터
              영업일 기준 <strong>3일 이내</strong>에 결제 수단과 동일한 방법으로 환불을
              진행합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제7조 (지식재산권 및 이용자의 의무)
            </h2>
            <p>
              1. 서비스 내 디자인, 일러스트, 만세력 알고리즘 및 리포트 템플릿에 관한
              저작권·지식재산권은 회사에 귀속됩니다.
            </p>
            <p>
              2. 이용자는 발급받은 사주 리포트·사주 카드·행운카드를 개인적인 소장 및
              비상업적 SNS 공유 용도로 자유롭게 사용할 수 있으나, 회사의 사전 서면 동의
              없이 영리 목적의 무단 복제·재판매·자동화 크롤링을 해서는 안 됩니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제8조 (서비스 중단 및 책임의 한계)
            </h2>
            <p>
              1. 천재지변, 기간통신사업자의 장애, 클라우드·결제 대행사 점검 등 불가항력적
              사유로 서비스가 일시 중단될 수 있으며, 회사의 고의 또는 과실로 유료 서비스
              이용에 손해가 발생한 경우 관계 법령 및 콘텐츠이용자보호지침에 따라
              당근 복구 또는 환불로 보상합니다.
            </p>
            <p>
              2. 회사는 이용자가 본 서비스의 참고용 사주·운세 콘텐츠에 기초하여 스스로
              내린 의료·법률·투자 등 의사결정의 결과에 대하여 회사의 고의 또는 중대한
              과실이 없는 한 책임을 부담하지 않습니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">제9조 (준거법 및 분쟁 해결)</h2>
            <p>
              본 약관과 서비스 이용에 관한 분쟁은 대한민국 법률을 준거법으로 하며,
              회사와 이용자 간 소송이 제기되는 경우 「민사소송법」상 관할법원에
              제소합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제10조 (사업자 정보, 호스팅 제공자 및 고객센터)
            </h2>
            <ul className="text-xs sm:text-sm text-slate-600 space-y-1 bg-violet-50/50 rounded-2xl p-4 border border-violet-100">
              <li>• 상호명: {BUSINESS_INFO.companyName}</li>
              <li>• 대표자: {BUSINESS_INFO.ceoName}</li>
              <li>
                • 사업자등록번호: {BUSINESS_INFO.businessRegNo}{" "}
                <a
                  href={BUSINESS_INFO.businessInfoVerifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#5c489b] font-semibold underline"
                >
                  [사업자정보확인]
                </a>
              </li>
              <li>• 통신판매업신고번호: {BUSINESS_INFO.ecommerceRegNo}</li>
              <li>• 사업장 소재지: {BUSINESS_INFO.address}</li>
              <li>• 대표전화: {BUSINESS_INFO.phone}</li>
              <li>• 호스팅서비스 제공자: {BUSINESS_INFO.hostingProvider}</li>
              <li>
                • 고객센터 이메일:{" "}
                <a
                  href={BUSINESS_INFO.emailInquiryHref}
                  className="text-[#5c489b] font-semibold underline"
                >
                  {BUSINESS_INFO.email}
                </a>{" "}
                <span className="text-slate-500">
                  ({BUSINESS_INFO.supportHours})
                </span>
              </li>
              <li>• 시행일자: {BUSINESS_INFO.termsEffectiveDate}</li>
            </ul>
          </section>
        </div>

        <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-violet-100">
          <Link
            href="/privacy"
            className="text-[#5c489b] font-semibold hover:underline"
          >
            개인정보처리방침 보기 →
          </Link>
          <span>© {BUSINESS_INFO.companyName}</span>
        </div>
      </div>
      <div className="max-w-2xl mx-auto mt-8">
        <SiteFooter />
      </div>
    </div>
  );
}
