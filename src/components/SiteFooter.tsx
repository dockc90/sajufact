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
      className={`pt-5 pb-4 border-t border-violet-200/60 text-center text-[11px] text-slate-500 space-y-3 ${className}`.trim()}
    >
      <div className="flex items-center justify-center gap-3 text-xs font-bold text-slate-600 flex-wrap">
        {onOpenTerms ? (
          <button
            type="button"
            onClick={onOpenTerms}
            className="hover:text-violet-700 underline underline-offset-2"
          >
            이용약관
          </button>
        ) : (
          <Link
            href="/terms"
            className="hover:text-violet-700 underline underline-offset-2"
          >
            이용약관
          </Link>
        )}
        <span className="text-slate-300">|</span>
        {onOpenPrivacy ? (
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="hover:text-violet-700 underline underline-offset-2 font-extrabold"
          >
            개인정보처리방침
          </button>
        ) : (
          <Link
            href="/privacy"
            className="hover:text-violet-700 underline underline-offset-2 font-extrabold"
          >
            개인정보처리방침
          </Link>
        )}
        <span className="text-slate-300">|</span>
        {onOpenSupport ? (
          <button
            type="button"
            onClick={onOpenSupport}
            className="hover:text-violet-700 underline underline-offset-2 text-[#5c489b]"
          >
            고객센터
          </button>
        ) : (
          <Link
            href="/?support=1"
            className="hover:text-violet-700 underline underline-offset-2 text-[#5c489b]"
          >
            고객센터
          </Link>
        )}
      </div>

      <div className="max-w-xl mx-auto rounded-2xl bg-white/75 border border-violet-200/70 px-4 py-3 text-left space-y-1 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <a
            href={BUSINESS_INFO.emailInquiryHref}
            className="inline-flex items-center gap-1.5 font-extrabold text-[#261e3c] hover:text-[#5c489b] transition"
          >
            <Mail className="w-3.5 h-3.5 text-[#5c489b] shrink-0" />
            <span>이메일 문의: {BUSINESS_INFO.email}</span>
          </a>
          {onOpenSupport ? (
            <button
              type="button"
              onClick={onOpenSupport}
              className="text-[11px] font-bold text-[#5c489b] hover:underline"
            >
              1:1 문의 안내 →
            </button>
          ) : (
            <Link
              href="/?support=1"
              className="text-[11px] font-bold text-[#5c489b] hover:underline"
            >
              1:1 문의 안내 →
            </Link>
          )}
        </div>
        <p className="text-[10.5px] text-slate-500 leading-relaxed break-keep">
          {BUSINESS_INFO.supportHours} (빠르고 정확한 확인을 위해 이메일로 접수해 주세요)
        </p>
      </div>

      <div className="text-[10.5px] text-slate-400 leading-relaxed space-y-0.5 max-w-xl mx-auto">
        <p>
          상호명: {BUSINESS_INFO.companyName} | 대표자: {BUSINESS_INFO.ceoName} | 사업자등록번호:{" "}
          {BUSINESS_INFO.businessRegNo}{" "}
          <a
            href={BUSINESS_INFO.businessInfoVerifyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-violet-600"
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
        <p className="pt-1 text-[10px] text-slate-400/90 break-keep">
          {LEGAL_NOTICES.aiDisclosureShort}
        </p>
      </div>

      <p className="font-serif tracking-widest text-violet-700 font-bold">
        🐇 {BUSINESS_INFO.domain} · © {BUSINESS_INFO.companyName} All rights reserved.
      </p>
    </footer>
  );
}
