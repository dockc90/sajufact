import type { Metadata } from "next";
import Link from "next/link";
import {
  BUSINESS_INFO,
  LEGAL_NOTICES,
  POLICY_VERSION,
} from "@/lib/legal";

export const metadata: Metadata = {
  title: "이용약관 | 달토사주 (DaltoSaju)",
  description:
    "달토사주 서비스 이용약관, 생성형 AI 고지 및 유료 재화(당근)·디지털 콘텐츠 환불 규정",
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
              제2조 (이용 연령 및 서비스의 성격)
            </h2>
            <p>
              1. 본 서비스는 <strong>만 14세 이상</strong>의 이용자를 대상으로 제공되며,
              만 14세 미만 아동은 법정대리인의 동의 없이 유료 결제를 이용할 수 없습니다.
            </p>
            <p>
              2. 회사는 이용자가 입력한 생년월일시·성별·출생지역을 바탕으로 전통 만세력
              알고리즘과 생성형 인공지능(AI)을 결합한 사주 리포트, 오행 물상 카드, AI
              1:1 상담 등의 디지털 콘텐츠를 제공합니다.
            </p>
            <p>
              3. {LEGAL_NOTICES.fortuneDisclaimerShort}
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제3조 (생성형 AI 이용 고지 · 인공지능 기본법 제31조)
            </h2>
            <p>
              1. {LEGAL_NOTICES.aiDisclosureShort}
            </p>
            <p>
              2. 이용자가 입력한 상담 내용 중 자해·극단적 선택 등 심리적 위기 징후가
              감지되는 경우, 서비스는 사주 해석을 중단하고 전문 위기상담 기관(109,
              1577-0199)을 안내할 수 있습니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제4조 (서비스 제공 방법 및 이용 기간)
            </h2>
            <p>
              1. 본 서비스는 실물 배송이 없는 무형 디지털 콘텐츠(온라인 사주 리포트,
              행운카드, AI 사주 상담 등)로, 결제 완료 후 즉시 휴대폰 인증 지갑으로 유료
              재화(당근)가 지급되며 이용자가 콘텐츠를 생성·열람하는 방식으로 제공됩니다.
            </p>
            <p>
              2. 결제 이후 서비스 제공 주기(최종 제공 완료 및 열람 가능 기간)는{" "}
              <strong>결제일로부터 1년(365일) 이내</strong>로 제한됩니다.
            </p>
            <p>
              3. 구매한 유료 재화(당근)의 사용 기한 및 생성된 디지털 콘텐츠의 열람 기간은
              결제일(또는 생성일)로부터 <strong>최대 1년</strong>까지이며, 기간 경과
              후에는 이용 및 열람이 제한될 수 있습니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              제5조 (유료 재화 및 청약철회·환불 · 전자상거래법 제17조)
            </h2>
            <p>
              1. 유료 재화(당근)는 결제일로부터 7일 이내에 전혀 사용하지 않은 잔여
              수량에 한하여 전액 환불(청약철회)이 가능합니다.
            </p>
            <p>
              2. 「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제2항 제5호 및
              제6항에 따라, 당근을 사용하여 즉시 열람·생성된 디지털 콘텐츠(정밀 사주
              리포트, 오늘의 행운카드, AI 1:1 상담 등)는 이용자의 사전 동의하에 콘텐츠
              제공이 개시된 이후 청약철회가 제한됩니다.
            </p>
            <p>
              3. 시스템 오류 또는 중복 결제 등 회사의 귀책사유로 정상적인 서비스 이용이
              불가능한 경우, 확인 후 지체 없이 환불 또는 재화 복구 조치를 진행합니다.
            </p>
            <p>
              4. 청약철회 및 환불 신청은 정확한 주문·결제 내역 확인을 위해
              고객센터 이메일(
              <a
                href={BUSINESS_INFO.emailInquiryHref}
                className="text-[#5c489b] font-semibold underline"
              >
                {BUSINESS_INFO.email}
              </a>
              ) 또는 서비스 내 1:1 문의하기를 통해 접수할 수 있으며, 회사는
              접수일로부터 영업일 기준 3일 이내에 결제 수단과 동일한 방법으로
              환불을 진행합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">제6조 (사업자 정보 및 고객센터)</h2>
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
              <li>
                • 대표번호: {BUSINESS_INFO.phone}{" "}
                <span className="text-slate-400">
                  (빠르고 정확한 확인을 위해 고객 문의는 이메일로 접수해 주세요)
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
          <span>© 달토사주 (DaltoSaju)</span>
        </div>
      </div>
    </div>
  );
}
