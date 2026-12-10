import Link from "next/link";
import { Mail } from "lucide-react";
import { BUSINESS_INFO, LEGAL_NOTICES } from "@/lib/legal";

interface SiteFooterProps {
  onOpenTerms?: () => void;
  onOpenPrivacy?: () => void;
  onOpenSupport?: () => void;
  className?: string;
}

export function SiteFooter({
  onOpenTerms,
  onOpenPrivacy,
  onOpenSupport,
  className = "",
}: SiteFooterProps) {
  return (
    <footer
      className={`pt-6 pb-5 border-t border-violet-200/60 text-center text-xs text-slate-500 space-y-3.5 ${className}`.trim()}
    >
      {/* SEO 가이드 내부 링크 (검색엔진 크롤링 & 사용자 탐색 허브) */}
      <nav
        aria-label="달토사주 사주·운세 가이드"
        className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold text-[#4c435e]"
      >
        <Link
          href="/newyear-2027"
          className="rounded-full bg-white/80 border border-[#e9dff2] px-2.5 py-1 hover:border-[#6d42c7] hover:text-[#4e3a8f] transition"
        >
          2027 정미년 운세
        </Link>
        <Link
          href="/today-rank"
          className="rounded-full bg-white/80 border border-[#e9dff2] px-2.5 py-1 hover:border-[#6d42c7] hover:text-[#4e3a8f] transition"
        >
          오늘 조선 신분 도감
        </Link>
        <Link
          href="/saju-types"
          className="rounded-full bg-white/80 border border-[#e9dff2] px-2.5 py-1 hover:border-[#6d42c7] hover:text-[#4e3a8f] transition"
        >
          10천간 사주 유형
        </Link>
        <Link
          href="/compatibility"
          className="rounded-full bg-white/80 border border-[#e9dff2] px-2.5 py-1 hover:border-[#6d42c7] hover:text-[#4e3a8f] transition"
        >
          오행 궁합 가이드
        </Link>
        <Link
          href="/lucky-days-2027"
          className="rounded-full bg-white/80 border border-[#e9dff2] px-2.5 py-1 hover:border-[#6d42c7] hover:text-[#4e3a8f] transition"
        >
          2027 손없는 날
        </Link>
        <Link
          href="/guide"
          className="rounded-full bg-[#f8f1fb] border border-violet-200/80 px-2.5 py-1 text-[#4e3a8f] hover:bg-violet-100/80 transition"
        >
          가이드 전체 →
        </Link>
      </nav>

      <div className="flex items-center justify-center gap-2 sm:gap-3 text-xs font-bold text-slate-600 flex-wrap">
        {onOpenTerms ? (
          <button
            type="button"
            onClick={onOpenTerms}
            className="py-2 px-1.5 hover:text-violet-700 underline underline-offset-4"
          >
            이용약관
          </button>
        ) : (
          <Link
            href="/terms"
            className="py-2 px-1.5 hover:text-violet-700 underline underline-offset-4"
          >
            이용약관
          </Link>
        )}
        <span className="text-slate-300" aria-hidden="true">|</span>
        {onOpenPrivacy ? (
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="py-2 px-1.5 hover:text-violet-700 underline underline-offset-4 font-extrabold text-[#261e3c]"
          >
            개인정보처리방침
          </button>
        ) : (
          <Link
            href="/privacy"
            className="py-2 px-1.5 hover:text-violet-700 underline underline-offset-4 font-extrabold text-[#261e3c]"
          >
            개인정보처리방침
          </Link>
        )}
        <span className="text-slate-300" aria-hidden="true">|</span>
        {onOpenSupport ? (
          <button
            type="button"
            onClick={onOpenSupport}
            className="py-2 px-1.5 hover:text-violet-700 underline underline-offset-4 text-[#4e3a8f]"
          >
            고객센터
          </button>
        ) : (
          <Link
            href="/?support=1"
            className="py-2 px-1.5 hover:text-violet-700 underline underline-offset-4 text-[#4e3a8f]"
          >
            고객센터
          </Link>
        )}
      </div>

      <div className="max-w-xl mx-auto rounded-2xl bg-[#fffcf9]/90 border border-[#e9dff2] px-4 py-3 text-left space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <a
            href={BUSINESS_INFO.emailInquiryHref}
            className="inline-flex items-center gap-1.5 py-1 font-extrabold text-[#261e3c] hover:text-[#4e3a8f] transition"
          >
            <Mail className="w-3.5 h-3.5 text-[#4e3a8f] shrink-0" />
            <span>이메일 문의: {BUSINESS_INFO.email}</span>
          </a>
          {onOpenSupport ? (
            <button
              type="button"
              onClick={onOpenSupport}
              className="py-1 text-xs font-bold text-[#4e3a8f] hover:underline underline-offset-4"
            >
              1:1 문의하기 →
            </button>
          ) : (
            <Link
              href="/?support=1"
              className="py-1 text-xs font-bold text-[#4e3a8f] hover:underline underline-offset-4"
            >
              1:1 문의하기 →
            </Link>
          )}
        </div>
        <p className="text-xs text-slate-500 leading-relaxed break-keep">
          {BUSINESS_INFO.supportHours} (빠르고 정확한 확인을 위해 이메일로 접수해 주세요)
        </p>
      </div>

      <div className="text-xs text-slate-500 leading-relaxed space-y-1 max-w-xl mx-auto">
        <p>
          상호명: {BUSINESS_INFO.companyName} | 대표자: {BUSINESS_INFO.ceoName} | 사업자등록번호:{" "}
          {BUSINESS_INFO.businessRegNo}{" "}
          <a
            href={BUSINESS_INFO.businessInfoVerifyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block py-0.5 text-[#4e3a8f] font-semibold underline underline-offset-2 hover:text-[#6d42c7]"
          >
            [사업자정보확인]
          </a>
        </p>
        <p>통신판매업신고번호: {BUSINESS_INFO.ecommerceRegNo} | 호스팅 제공자: {BUSINESS_INFO.hostingProvider}</p>
        <p>사업장 소재지: {BUSINESS_INFO.address}</p>
        <p>
          대표번호: {BUSINESS_INFO.phone} | 이메일: {BUSINESS_INFO.email}
        </p>
        <p>
          개인정보 보호책임자: {BUSINESS_INFO.privacyOfficer} ({BUSINESS_INFO.email})
        </p>
        <p className="pt-1.5 text-xs text-slate-500 break-keep">
          {LEGAL_NOTICES.aiDisclosureShort}
        </p>
      </div>

      <p className="font-serif tracking-wide text-[#4e3a8f] font-bold text-xs">
        🐇 {BUSINESS_INFO.domain} · © {BUSINESS_INFO.companyName} All rights reserved.
      </p>
    </footer>
  );
}
