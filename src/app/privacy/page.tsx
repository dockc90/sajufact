import type { Metadata } from "next";
import Link from "next/link";
import {
  BUSINESS_INFO,
  OVERSEAS_TRANSFER_PROVIDERS,
  POLICY_VERSION,
} from "@/lib/legal";

export const metadata: Metadata = {
  title: "개인정보처리방침 | 달토사주 (DaltoSaju)",
  description:
    "달토사주 개인정보처리방침, AI 국외 이전 고지 및 개인정보 보호책임자 안내",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto rounded-3xl bg-white/85 backdrop-blur-md border border-violet-100 shadow-[0_18px_48px_rgba(92,72,155,0.08)] p-6 sm:p-10 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-violet-100 pb-4">
          <div>
            <h1 className="font-serif text-xl sm:text-2xl font-black text-slate-900">
              개인정보처리방침
            </h1>
            <p className="text-[11px] text-slate-400 mt-0.5">
              정책 버전 {POLICY_VERSION} · 시행일{" "}
              {BUSINESS_INFO.privacyEffectiveDate}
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
            <h2 className="font-bold text-slate-900">
              1. 수집하는 개인정보 항목 및 만 14세 기준
            </h2>
            <p>
              {BUSINESS_INFO.companyName}(이하 &ldquo;회사&rdquo;)은 달토사주
              서비스 제공을 위해 최소한의 정보만을 수집하며, 만 14세 이상
              이용자를 대상으로 합니다.
            </p>
            <p>
              • 필수 입력 항목: 이름(또는 닉네임), 성별, 생년월일(양력/음력),
              태어난 시간 및 출생 지역(진태양시 보정), 휴대폰 6자리 문자
              인증(OTP) 및 당근 지갑·결과지 복구용 휴대폰 번호, 결제 및 약관
              동의 기록
            </p>
            <p>
              • 선택 입력 항목: 궁합 상대방 생년월일·성별, 1:1 상담 및 고객 문의
              시 입력한 내용
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              2. 개인정보의 이용 목적
            </h2>
            <p>
              수집한 정보는 ① 정밀 만세력 사주 계산 및 생성형 AI 기반 리포트·1:1
              상담 답변 생성, ② 휴대폰 문자 인증(180일 자동 로그인 쿠키) 기반
              당근 지갑·결과지·상담 내역 보관 및 기기 변경 시 복구 열람, ③ 결제
              확인·환불 처리 및 고객 문의 응대 목적으로만 사용됩니다.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-slate-900">
              3. 개인정보의 국외 이전 안내 (개인정보 보호법 제28조의8)
            </h2>
            <p>
              회사는 생성형 AI 사주 해설 생성 및 안정적인 클라우드 서비스 운영을
              위해 아래와 같이 개인정보 처리를 국외 사업자에 위탁·이전하고
              있습니다. 모든 데이터는 TLS 암호화 통신으로 안전하게 전송됩니다.
            </p>
            <div className="space-y-2">
              {OVERSEAS_TRANSFER_PROVIDERS.map((p) => (
                <div
                  key={p.company}
                  className="rounded-2xl bg-violet-50/50 border border-violet-100 p-3 text-xs text-slate-600 space-y-0.5"
                >
                  <p className="font-bold text-slate-800">
                    {p.company} ({p.country})
                  </p>
                  <p>• 이전 항목: {p.items}</p>
                  <p>• 이전 목적: {p.purpose}</p>
                  <p>• 보유·이용 기간: {p.retention}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">4. 보유 및 파기 절차</h2>
            <p>
              이용자의 개인정보는 서비스 이용 목적이 달성되거나 이용자의
              삭제·탈퇴 요청 시 지체 없이 파기합니다. 개인정보 열람·정정·삭제
              요청은 고객센터 이메일(
              <a
                href={BUSINESS_INFO.emailInquiryHref}
                className="text-[#5c489b] font-semibold underline"
              >
                {BUSINESS_INFO.email}
              </a>
              )로 접수하실 수 있습니다. 단, 전자상거래 등에서의
              소비자보호에 관한 법률 등 관계 법령에 따라 보존할 필요가 있는
              결제·계약·청약철회 기록(5년) 및 소비자 불만·분쟁처리 기록(3년)은
              법정 보존 기간 동안 안전하게 보관 후 파기합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              5. 개인정보 보호책임자 및 문의처
            </h2>
            <ul className="text-xs sm:text-sm text-slate-600 space-y-1 bg-violet-50/50 rounded-2xl p-4 border border-violet-100">
              <li>• 개인정보 보호책임자: {BUSINESS_INFO.privacyOfficer}</li>
              <li>• 운영사: {BUSINESS_INFO.companyName}</li>
              <li>• 사업자등록번호: {BUSINESS_INFO.businessRegNo}</li>
              <li>• 통신판매업신고번호: {BUSINESS_INFO.ecommerceRegNo}</li>
              <li>
                • 문의 이메일:{" "}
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
                  (고객 문의는 이메일 접수)
                </span>
              </li>
              <li>• 시행일자: {BUSINESS_INFO.privacyEffectiveDate}</li>
            </ul>
          </section>
        </div>

        <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-violet-100">
          <Link
            href="/terms"
            className="text-[#5c489b] font-semibold hover:underline"
          >
            이용약관 보기 →
          </Link>
          <span>© 달토사주 (DaltoSaju)</span>
        </div>
      </div>
    </div>
  );
}
