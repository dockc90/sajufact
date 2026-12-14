import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import {
  BUSINESS_INFO,
  DOMESTIC_DELEGATION_PROVIDERS,
  OVERSEAS_TRANSFER_PROVIDERS,
  OVERSEAS_TRANSFER_REFUSAL_NOTICE,
  POLICY_VERSION,
} from "@/lib/legal";

export const metadata: Metadata = {
  title: "개인정보처리방침",
  description:
    "달토사주 개인정보처리방침, 국내 위탁·국외 이전 고지, 쿠키 거부 및 개인정보 보호책임자 안내",
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: "개인정보처리방침 | 달토사주",
    description:
      "달토사주 개인정보처리방침, 국내 위탁·국외 이전 고지, 쿠키 거부 및 개인정보 보호책임자 안내",
    url: "/privacy",
    images: [{ url: "/og/dalto-og-v4.jpg", width: 1200, height: 630 }],
  },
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
              1. 수집하는 개인정보 항목, 수집 방법 및 만 14세 기준
            </h2>
            <p>
              {BUSINESS_INFO.companyName}(이하 &ldquo;회사&rdquo;)은 「개인정보
              보호법」 제30조에 따라 달토사주 서비스 제공에 필요한 최소한의
              개인정보만을 수집하며, <strong>만 14세 이상</strong> 이용자를
              대상으로 합니다. 만 14세 미만 아동의 정보는 법정대리인의 명확한
              동의 없이 수집하지 않습니다.
            </p>
            <p>
              • 필수 수집 항목: 이름(또는 닉네임), 성별, 생년월일(양력/음력),
              태어난 시간 및 출생 지역(진태양시 보정), 결제창 본인확인 및 휴대폰
              6자리 문자 인증(OTP) 기반 당근 지갑·결과지 자동 보관·복구용 휴대폰
              번호, 결제 및 약관·동의 기록
            </p>
            <p>
              • 선택 수집 항목: 궁합 상대방 이름·생년월일·성별, 1:1 상담 질문
              내용, 고객센터 문의·환불 요청 내용 및 첨부 이미지
            </p>
            <p>
              • 자동 생성·수집 항목: 서비스 접속 IP, 접속 일시, 브라우저 정보,
              180일 자동 로그인 세션 쿠키, 비식별 방문 통계(Vercel Analytics)
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              2. 개인정보의 처리 목적
            </h2>
            <p>
              수집한 개인정보는 ① 정밀 만세력 사주 계산 및 생성형 AI 기반
              리포트·1:1 상담 답변 생성, ② 결제창 본인확인 및 휴대폰 문자
              인증(180일 자동 로그인 쿠키) 기반 당근 지갑·결과지·상담 내역 자동
              보관 및 기기 변경 시 복구 열람, ③ 유료 결제 확인·청약철회·환불 처리
              및 고객 문의·분쟁 응대, ④ 부정 이용 방지 및 서비스 보안 유지
              목적으로만 처리됩니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              3. 개인정보의 처리 및 보유 기간
            </h2>
            <p>
              원칙적으로 이용 목적 달성 또는 이용자의 삭제 요청 시 지체 없이
              파기합니다. 다만, 서비스 제공(결과지·지갑 열람 1년) 및 관계 법령에
              따라 보존이 필요한 항목은 아래 법정 기간 동안 안전하게 보관한 뒤
              파기합니다.
            </p>
            <ul className="text-xs text-slate-600 space-y-1 bg-violet-50/40 rounded-2xl p-3.5 border border-violet-100">
              <li>
                • 계약 또는 청약철회, 대금결제 및 재화 공급 기록: <strong>5년</strong> (전자상거래법 제6조)
              </li>
              <li>
                • 소비자의 불만 또는 분쟁처리에 관한 기록: <strong>3년</strong> (전자상거래법 제6조)
              </li>
              <li>
                • 표시·광고에 관한 기록: <strong>6개월</strong> (전자상거래법 제6조)
              </li>
              <li>
                • 서비스 접속 로그(통신사실확인자료): <strong>3개월</strong> (통신비밀보호법 제15조의2)
              </li>
              <li>
                • 휴대폰 OTP 인증번호 해시: 인증 완료 시 즉시 무효화, 미인증 시 3분 만료
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              4. 개인정보의 제3자 제공에 관한 사항
            </h2>
            <p>
              회사는 이용자의 개인정보를 제2조에서 명시한 목적 범위 내에서만
              처리하며, 이용자의 별도 사전 동의가 있거나 법률에 특별한 규정이
              있는 경우를 제외하고는 제3자에게 제공하지 않습니다.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-slate-900">
              5. 개인정보 처리의 위탁 (국내 수탁사 · 제26조)
            </h2>
            <p>
              회사는 원활한 본인확인 문자 발송 및 결제 처리를 위해 아래와 같이
              개인정보 처리업무를 위탁하고 있으며, 수탁사가 개인정보를 안전하게
              처리하도록 관리·감독하고 있습니다.
            </p>
            <div className="space-y-2">
              {DOMESTIC_DELEGATION_PROVIDERS.map((d) => (
                <div
                  key={d.company}
                  className="rounded-2xl bg-violet-50/50 border border-violet-100 p-3 text-xs text-slate-600 space-y-0.5"
                >
                  <p className="font-bold text-slate-800">{d.company}</p>
                  <p>• 위탁 업무: {d.task}</p>
                  <p>• 위탁 항목: {d.items}</p>
                  <p>• 보유·이용 기간: {d.retention}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="font-bold text-slate-900">
              6. 개인정보의 국외 이전 (개인정보 보호법 제28조의8)
            </h2>
            <p>
              회사는 생성형 AI 사주 해설 생성 및 안정적인 클라우드 운영을 위해
              아래와 같이 개인정보를 국외 사업자에 위탁·이전하고 있습니다. 모든
              전송 구간은 HTTPS(TLS)로 암호화됩니다.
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
                  <p>• 이전받는 자 연락처: {p.contact}</p>
                  <p>• 이전 시기 및 방법: {p.timingAndMethod}</p>
                  <p>• 이전 항목: {p.items}</p>
                  <p>• 이전 목적: {p.purpose}</p>
                  <p>• 보유·이용 기간: {p.retention}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-600 bg-amber-50/70 border border-amber-200/70 rounded-xl p-3">
              <strong>국외 이전 거부 방법 및 효과:</strong>{" "}
              {OVERSEAS_TRANSFER_REFUSAL_NOTICE}
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              7. 개인정보의 파기 절차 및 방법
            </h2>
            <p>
              회사는 보유 기간 경과, 처리 목적 달성 또는 정보주체의 삭제 요청이
              있는 경우 지체 없이 해당 개인정보를 파기합니다. 전자적 파일 형태의
              정보는 복구·재생할 수 없는 기술적 방법으로 영구 삭제하며, 출력물
              등 종이 문서는 분쇄 또는 소각하여 파기합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              8. 정보주체와 법정대리인의 권리·의무 및 행사방법
            </h2>
            <p>
              이용자(또는 법정대리인)는 언제든지 회사에 대하여 자신의 개인정보
              열람, 정정, 삭제, 처리정지 및 동의 철회를 요구할 수 있습니다. 권리
              행사는 고객센터 이메일(
              <a
                href={BUSINESS_INFO.emailInquiryHref}
                className="text-[#5c489b] font-semibold underline"
              >
                {BUSINESS_INFO.email}
              </a>
              ) 또는 서비스 내 1:1 문의를 통해 신청하실 수 있으며, 회사는 본인
              확인 후 지체 없이 조치합니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              9. 자동화된 결정에 대한 거부권 및 설명요구권 (제37조의2)
            </h2>
            <p>
              달토사주의 사주 리포트와 1:1 상담 응답은 만세력 알고리즘과 생성형
              AI를 통해 자동 생성되는 참고용 엔터테인먼트 콘텐츠이며, 이용자의
              법적 권리나 의무에 중대한 영향을 미치는 결정을 내리지 않습니다.
              이용자는 AI 생성 원리나 결과에 대해 언제든 고객센터를 통해 설명을
              요구하거나 이용을 중단할 수 있습니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              10. 개인정보 자동 수집 장치(쿠키 등)의 설치·운영 및 거부
            </h2>
            <p>
              회사는 휴대폰 OTP 로그인 유지(최대 180일 HttpOnly 보안 쿠키), 기기
              임시 보관함(`localStorage`) 및 비식별 서비스 품질 분석(Vercel
              Analytics)을 사용합니다. 이용자는 웹 브라우저 설정(예: Chrome 설정
              &gt; 개인정보 보호 및 보안 &gt; 쿠키 및 기타 사이트 데이터)에서
              쿠키 저장을 거부하거나, 서비스 내 &lsquo;마이페이지 &gt; 이 기기
              임시 기록 초기화&rsquo;로 즉시 삭제할 수 있습니다. 단, 필수 보안
              쿠키를 차단할 경우 자동 로그인 유지가 제한될 수 있습니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              11. 개인정보의 안전성 확보조치 (제29조)
            </h2>
            <p>
              회사는 개인정보의 안전성 확보를 위해 ① 전 구간 HTTPS(TLS) 암호화
              전송, ② 비밀번호·PIN의 PBKDF2-SHA256 단방향 해싱 및 브루트포스
              5회 잠금, ③ 데이터베이스 행 수준 접근통제(RLS) 및 서버 전용 키
              분리, ④ 관리자(개인정보취급자) 접속기록 보관 및 점검 조치를
              시행하고 있습니다.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-bold text-slate-900">
              12. 개인정보 보호책임자 및 권익침해 구제방법
            </h2>
            <ul className="text-xs sm:text-sm text-slate-600 space-y-1 bg-violet-50/50 rounded-2xl p-4 border border-violet-100">
              <li>
                • 개인정보 보호책임자: {BUSINESS_INFO.privacyOfficer} (
                {BUSINESS_INFO.privacyOfficerRole})
              </li>
              <li>• 운영사: {BUSINESS_INFO.companyName}</li>
              <li>• 전화번호: {BUSINESS_INFO.phone}</li>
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
              <li>• 사업자등록번호: {BUSINESS_INFO.businessRegNo}</li>
              <li>• 통신판매업신고번호: {BUSINESS_INFO.ecommerceRegNo}</li>
              <li>• 시행일자: {BUSINESS_INFO.privacyEffectiveDate}</li>
            </ul>
            <p className="text-xs text-slate-500 pt-1">
              개인정보 침해에 대한 신고나 상담이 필요하신 경우 아래 기관에 문의하실
              수 있습니다: 개인정보분쟁조정위원회(국번없이 1833-6972,
              www.kopico.go.kr), 개인정보침해신고센터(국번없이 118,
              privacy.kisa.or.kr), 대검찰청(국번없이 1301), 경찰청(국번없이 182).
            </p>
          </section>
        </div>

        <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-violet-100">
          <Link
            href="/terms"
            className="text-[#5c489b] font-semibold hover:underline"
          >
            이용약관 보기 →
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
