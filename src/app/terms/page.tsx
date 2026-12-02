import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "이용약관 | 달토사주 (DaltoSaju)",
  description: "달토사주 서비스 이용약관 및 유료 재화(당근)·디지털 콘텐츠 환불 규정",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fdf6f0] via-[#fdf4fc] to-[#fff9f3] py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto rounded-3xl bg-white/85 backdrop-blur-md border border-violet-100 shadow-[0_18px_48px_rgba(92,72,155,0.08)] p-6 sm:p-10 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-violet-100 pb-4">
          <h1 className="font-serif text-xl sm:text-2xl font-black text-slate-900">
            달토사주 이용약관
          </h1>
          <Link
            href="/"
            className="text-xs font-bold text-[#5c489b] hover:underline shrink-0"
          >
            ← 홈으로
          </Link>
        </div>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">제1조 (목적 및 운영자)</h2>
            <p>
              본 약관은 주식회사 새벽시간(이하 &ldquo;회사&rdquo;)이 운영하는 달토사주(DaltoSaju) 웹사이트 및 관련 제반 서비스(이하 &ldquo;서비스&rdquo;)의 이용 조건과 절차, 회사와 이용자의 권리·의무를 규정함을 목적으로 합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">제2조 (서비스의 내용)</h2>
            <p>
              회사는 이용자가 입력한 생년월일시 및 성별 정보를 바탕으로 만세력 명리 분석 리포트, 오행 물상 카드, AI 사주 상담 등의 디지털 콘텐츠를 제공합니다. 본 서비스의 분석 결과는 전통 명리학 및 통계적 해석을 기반으로 한 참고용 콘텐츠이며, 법률·의료·투자 등 전문적 자문을 대체하지 않습니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">제3조 (서비스 제공 방법 및 이용 기간)</h2>
            <p>
              1. 본 서비스는 실물 배송이 없는 무형 디지털 콘텐츠(온라인 사주 리포트, 행운카드, AI 사주 상담 등)로, 결제 완료 후 즉시 서비스 내 유료 재화(당근)가 지급되며 이용자가 콘텐츠를 생성·열람하는 방식으로 제공됩니다.
            </p>
            <p>
              2. 결제 이후 서비스 제공 주기(최종 제공 완료 및 열람 가능 기간)는 <strong>결제일로부터 1년(365일) 이내</strong>로 제한됩니다.
            </p>
            <p>
              3. 구매한 유료 재화(당근)의 사용 기한 및 생성된 디지털 콘텐츠의 열람 기간은 결제일(또는 생성일)로부터 <strong>최대 1년</strong>까지이며, 기간 경과 후에는 이용 및 열람이 제한될 수 있습니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">제4조 (유료 재화 및 청약철회·환불)</h2>
            <p>
              1. 유료 재화(당근)는 결제일로부터 7일 이내에 전혀 사용하지 않은 잔여 수량에 한하여 전액 환불(청약철회)이 가능합니다.
            </p>
            <p>
              2. 전자상거래 등에서의 소비자보호에 관한 법률에 따라, 구매 후 당근을 사용하여 즉시 열람·생성된 디지털 콘텐츠(정밀 사주 리포트, 오늘의 행운카드, AI 1:1 상담 등)는 콘텐츠 제공이 개시된 이후 청약철회가 제한됩니다.
            </p>
            <p>
              3. 시스템 오류 또는 중복 결제 등 회사의 귀책사유로 정상적인 서비스 이용이 불가능한 경우, 확인 후 지체 없이 환불 또는 재화 복구 조치를 진행합니다.
            </p>
            <p>
              4. 청약철회 및 환불 신청은 고객센터(이메일 또는 전화)를 통해 접수할 수 있으며, 회사는 접수일로부터 영업일 기준 3일 이내에 결제 수단과 동일한 방법으로 환불을 진행합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">제5조 (사업자 정보 및 고객센터)</h2>
            <ul className="text-xs sm:text-sm text-slate-600 space-y-1 bg-violet-50/50 rounded-2xl p-4 border border-violet-100">
              <li>• 상호명: 주식회사 새벽시간</li>
              <li>• 고객센터 이메일: dawn-corp@naver.com</li>
              <li>• 고객센터 전화번호: 070-4519-8604</li>
              <li>• 시행일자: 2026년 12월 2일</li>
            </ul>
          </section>
        </div>

        <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-violet-100">
          <Link href="/privacy" className="text-[#5c489b] font-semibold hover:underline">
            개인정보처리방침 보기 →
          </Link>
          <span>© 달토사주 (DaltoSaju)</span>
        </div>
      </div>
    </div>
  );
}
