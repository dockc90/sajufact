import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "개인정보처리방침 | 달토사주 (DaltoSaju)",
  description: "달토사주 개인정보처리방침 및 개인정보 보호책임자 안내",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fdf6f0] via-[#fdf4fc] to-[#fff9f3] py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto rounded-3xl bg-white/85 backdrop-blur-md border border-violet-100 shadow-[0_18px_48px_rgba(92,72,155,0.08)] p-6 sm:p-10 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-violet-100 pb-4">
          <h1 className="font-serif text-xl sm:text-2xl font-black text-slate-900">
            개인정보처리방침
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
            <h2 className="font-bold text-slate-900">1. 수집하는 개인정보 항목</h2>
            <p>
              주식회사 새벽시간(이하 &ldquo;회사&rdquo;)은 달토사주 서비스 제공을 위해 최소한의 정보만을 수집합니다.
            </p>
            <p>
              • 필수 입력 항목: 이름(또는 닉네임), 성별, 생년월일(양력/음력), 태어난 시간, 휴대폰 6자리 문자 인증(OTP) 및 당근 지갑·결과지 복구용 휴대폰 번호, 결제 기록
            </p>
            <p>
              • 선택 입력 항목: 궁합 상대방 생년월일·성별, 1:1 상담 및 고객 문의 시 입력한 내용
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">2. 개인정보의 이용 목적</h2>
            <p>
              수집한 정보는 ① 정밀 만세력 사주 계산 및 1:1 AI 상담 답변 생성, ② 휴대폰 문자 인증(180일 자동 로그인 쿠키) 기반 당근 지갑·결과지·상담 내역 영구 보관 및 기기 변경 시 복구 열람, ③ 결제 확인·환불 처리 및 고객 문의 응대 목적으로만 사용됩니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">3. 보유 및 파기 절차</h2>
            <p>
              이용자의 개인정보는 서비스 이용 목적이 달성되거나 이용자의 삭제·탈퇴 요청 시 지체 없이 파기합니다. 단, 전자상거래 등에서의 소비자보호에 관한 법률 등 관계 법령에 따라 보존할 필요가 있는 결제·계약 기록은 법정 보존 기간 동안 안전하게 보관 후 파기합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">4. 개인정보 보호책임자 및 문의처</h2>
            <ul className="text-xs sm:text-sm text-slate-600 space-y-1 bg-violet-50/50 rounded-2xl p-4 border border-violet-100">
              <li>• 개인정보 보호책임자: 김갑수</li>
              <li>• 운영사: 주식회사 새벽시간</li>
              <li>• 이메일: dawn-corp@naver.com</li>
              <li>• 전화번호: 070-4519-8604</li>
              <li>• 시행일자: 2026년 11월 27일</li>
            </ul>
          </section>
        </div>

        <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-violet-100">
          <Link href="/terms" className="text-[#5c489b] font-semibold hover:underline">
            이용약관 보기 →
          </Link>
          <span>© 달토사주 (DaltoSaju)</span>
        </div>
      </div>
    </div>
  );
}
