"use client";

import { useState, type RefObject } from "react";
import Link from "next/link";
import { AlertCircle, Check, ExternalLink, ShieldCheck, X } from "lucide-react";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import {
  BUSINESS_INFO,
  DOMESTIC_DELEGATION_PROVIDERS,
  LEGAL_NOTICES,
  OVERSEAS_TRANSFER_PROVIDERS,
  OVERSEAS_TRANSFER_REFUSAL_NOTICE,
  POLICY_VERSION,
} from "@/lib/legal";

export interface CheckoutConsentState {
  termsAndAge14: boolean;
  privacyCollection: boolean;
  overseasTransfer: boolean;
  digitalWithdrawal: boolean;
}

export const INITIAL_CHECKOUT_CONSENT: CheckoutConsentState = {
  termsAndAge14: false,
  privacyCollection: false,
  overseasTransfer: false,
  digitalWithdrawal: false,
};

interface CheckoutConsentBoxProps {
  value: CheckoutConsentState;
  onChange: (next: CheckoutConsentState) => void;
  highlighted?: boolean;
  highlightMessage?: string;
  toggleAllButtonRef?: RefObject<HTMLButtonElement | null>;
}

type LegalModalTab = "terms" | "privacy" | "overseas" | "refund";

export function isCheckoutConsentComplete(
  state: CheckoutConsentState
): boolean {
  return (
    state.termsAndAge14 &&
    state.privacyCollection &&
    state.overseasTransfer &&
    state.digitalWithdrawal
  );
}

export function CheckoutConsentBox({
  value,
  onChange,
  highlighted = false,
  highlightMessage,
  toggleAllButtonRef,
}: CheckoutConsentBoxProps) {
  const [modalTab, setModalTab] = useState<LegalModalTab | null>(null);
  useBodyScrollLock(Boolean(modalTab));
  const allChecked = isCheckoutConsentComplete(value);
  const showHighlight = highlighted && !allChecked;

  const toggleAll = () => {
    const next = !allChecked;
    onChange({
      termsAndAge14: next,
      privacyCollection: next,
      overseasTransfer: next,
      digitalWithdrawal: next,
    });
  };

  return (
    <>
      <div
        className={`rounded-2xl bg-[#fffcf9] p-3.5 text-left space-y-2.5 transition-all duration-300 ${
          showHighlight
            ? "border-2 border-[#b54872] ring-4 ring-[#b54872]/15 shadow-[0_10px_28px_rgba(181,72,114,0.16)]"
            : "border border-[#e9dff2] shadow-2xs"
        }`}
      >
        {showHighlight && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-[#fff1f2] border border-rose-200/90 px-3 py-2 text-xs font-extrabold text-[#be123c] flex items-center gap-1.5 break-keep"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {highlightMessage ||
                "결제를 진행하려면 아래 필수 약관에 동의해 주세요."}
            </span>
          </div>
        )}

        <button
          ref={toggleAllButtonRef}
          type="button"
          onClick={toggleAll}
          aria-pressed={allChecked}
          className={`w-full min-h-[46px] flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 border transition text-left ${
            allChecked
              ? "bg-gradient-to-r from-[#fff4e8] via-[#fdf3fa] to-[#f5efff] border-[#7c5cb8] text-[#261e3c]"
              : showHighlight
                ? "bg-[#fdf2f7] border-[#b54872]/70 text-[#261e3c] hover:border-[#b54872]"
                : "bg-slate-50/90 border-violet-100 text-slate-700 hover:border-violet-300"
          }`}
        >
          <span className="flex items-center gap-2 text-xs font-black">
            <span
              className={`w-4.5 h-4.5 rounded-md flex items-center justify-center border transition shrink-0 ${
                allChecked
                  ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] border-transparent text-white"
                  : "bg-white border-violet-300 text-transparent"
              }`}
            >
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
            <span>결제 필수 사항 전체 동의</span>
          </span>
          <span className="text-[10px] font-bold text-[#5c489b] shrink-0">
            {allChecked ? "동의 완료" : "필수 4건"}
          </span>
        </button>

        {/* 개인정보보호법 제22조·제28조의8 구분 동의: 이용약관 / 개인정보 수집·위탁 / 국외 이전 / 청약철회 제한 분리 */}
        <div className="space-y-2 px-1">
          {/* 1) 이용약관 및 만 14세 이상 확인 */}
          <div className="flex items-start justify-between gap-2">
            <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-600 leading-snug break-keep flex-1">
              <input
                type="checkbox"
                checked={value.termsAndAge14}
                onChange={(e) =>
                  onChange({ ...value, termsAndAge14: e.target.checked })
                }
                className="mt-0.5 accent-[#6d4db8] w-3.5 h-3.5 shrink-0 rounded"
              />
              <span>
                <strong className="text-[#4c3787]">[필수]</strong> 만 14세
                이상이며 달토사주 이용약관(이용기간 1년·미성년자 결제 취소권
                포함)에 동의합니다.
              </span>
            </label>
            <button
              type="button"
              onClick={() => setModalTab("terms")}
              className="text-[10.5px] font-bold text-slate-400 hover:text-[#5c489b] underline underline-offset-2 shrink-0 pt-0.5"
            >
              약관
            </button>
          </div>

          {/* 2) 개인정보 수집·이용 및 국내 처리위탁 */}
          <div className="flex items-start justify-between gap-2">
            <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-600 leading-snug break-keep flex-1">
              <input
                type="checkbox"
                checked={value.privacyCollection}
                onChange={(e) =>
                  onChange({ ...value, privacyCollection: e.target.checked })
                }
                className="mt-0.5 accent-[#6d4db8] w-3.5 h-3.5 shrink-0 rounded"
              />
              <span>
                <strong className="text-[#4c3787]">[필수]</strong> 결제·복구를
                위한 개인정보 수집·이용 및 국내 위탁(솔라피·그로블)에
                동의합니다.
              </span>
            </label>
            <button
              type="button"
              onClick={() => setModalTab("privacy")}
              className="text-[10.5px] font-bold text-slate-400 hover:text-[#5c489b] underline underline-offset-2 shrink-0 pt-0.5"
            >
              개인정보
            </button>
          </div>

          {/* 3) 개인정보 국외 이전 별도 동의 (제28조의8) */}
          <div className="flex items-start justify-between gap-2">
            <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-600 leading-snug break-keep flex-1">
              <input
                type="checkbox"
                checked={value.overseasTransfer}
                onChange={(e) =>
                  onChange({ ...value, overseasTransfer: e.target.checked })
                }
                className="mt-0.5 accent-[#6d4db8] w-3.5 h-3.5 shrink-0 rounded"
              />
              <span>
                <strong className="text-[#4c3787]">[필수]</strong> AI 사주 해설
                생성 및 클라우드 보관을 위한 개인정보 국외 이전(Google·Supabase·Vercel
                등)에 동의합니다.
              </span>
            </label>
            <button
              type="button"
              onClick={() => setModalTab("overseas")}
              className="text-[10.5px] font-bold text-slate-400 hover:text-[#5c489b] underline underline-offset-2 shrink-0 pt-0.5"
            >
              국외이전
            </button>
          </div>

          {/* 4) 전자상거래법 제17조 제6항 디지털 콘텐츠 청약철회 제한 */}
          <div className="flex items-start justify-between gap-2">
            <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-600 leading-snug break-keep flex-1">
              <input
                type="checkbox"
                checked={value.digitalWithdrawal}
                onChange={(e) =>
                  onChange({ ...value, digitalWithdrawal: e.target.checked })
                }
                className="mt-0.5 accent-[#6d4db8] w-3.5 h-3.5 shrink-0 rounded"
              />
              <span>
                <strong className="text-[#4c3787]">[필수]</strong> 미사용 유료
                당근은 결제일로부터 7일 이내에 한해 환불 가능하며(7일 경과 시
                단순 변심 환불 불가 · 무상 보너스 제외), 당근으로 디지털
                콘텐츠를 열람·생성한 이후에는 전자상거래법 제17조에 따라
                청약철회가 제한됨을 확인·동의합니다.
              </span>
            </label>
            <button
              type="button"
              onClick={() => setModalTab("refund")}
              className="text-[10.5px] font-bold text-slate-400 hover:text-[#5c489b] underline underline-offset-2 shrink-0 pt-0.5"
            >
              환불규정
            </button>
          </div>
        </div>

        <p className="text-[10px] text-slate-400 leading-relaxed pt-1 border-t border-violet-100/80 flex items-start gap-1.5 break-keep">
          <ShieldCheck className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
          <span>
            {LEGAL_NOTICES.aiDisclosureShort} (정책 버전 {POLICY_VERSION})
          </span>
        </p>
      </div>

      {/* 인라인 약관/개인정보/국외이전/환불 모달 (결제 모달 z-[60] 위에 z-[70] 표시) */}
      {modalTab && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalTab(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1b1334]/55 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[398px] rounded-3xl bg-white p-5 shadow-2xl border border-violet-100 space-y-3 text-left"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 flex-wrap">
                {(
                  [
                    { id: "terms", label: "이용약관" },
                    { id: "privacy", label: "개인정보·위탁" },
                    { id: "overseas", label: "국외이전" },
                    { id: "refund", label: "청약철회·환불" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setModalTab(t.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold transition ${
                      modalTab === t.id
                        ? "bg-[#291c4d] text-white"
                        : "bg-violet-50 text-slate-600 hover:bg-violet-100"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setModalTab(null)}
                aria-label="닫기"
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[11.5px] text-slate-600 leading-relaxed space-y-2.5 max-h-72 overflow-y-auto overscroll-contain pr-1 break-keep">
              {modalTab === "terms" && (
                <>
                  <p>
                    <strong>1. 운영사 및 서비스 성격</strong>
                    <br />
                    {BUSINESS_INFO.companyName}(대표 {BUSINESS_INFO.ceoName})이
                    운영하는 {BUSINESS_INFO.serviceName}는 만세력 명리 알고리즘과
                    생성형 AI를 결합한 디지털 사주·운세 콘텐츠 서비스입니다.
                    만 14세 이상 이용자를 대상으로 하며, 모든 결과는 참고용
                    콘텐츠로 의료·법률·투자 자문을 대체하지 않습니다.
                  </p>
                  <p>
                    <strong>2. 미성년자 결제 취소권 안내</strong>
                    <br />
                    {LEGAL_NOTICES.minorContractNotice}
                  </p>
                  <p>
                    <strong>3. 생성형 AI 고지 (인공지능 기본법 제31조)</strong>
                    <br />
                    {LEGAL_NOTICES.aiDisclosureShort}
                  </p>
                  <p>
                    <strong>4. 이용 기간 및 유효기간</strong>
                    <br />
                    결제 완료 즉시 결제창에서 본인확인된 휴대폰 번호(로그인 상태인
                    경우 현재 연결된 지갑)로 당근이 지급되며, 구매한 당근 및
                    생성된 리포트의 기본 이용·열람 기간은 결제일로부터
                    1년(365일)입니다. 결제일로부터 7일이 경과한 단순 변심 환불 및
                    무상 보너스 당근은 환불 대상에서 제외됩니다.
                  </p>
                  <p>
                    <Link
                      href="/terms"
                      target="_blank"
                      className="inline-flex items-center gap-1 text-[#5c489b] font-bold underline"
                    >
                      이용약관 전문 보기 <ExternalLink className="w-3 h-3" />
                    </Link>
                  </p>
                </>
              )}

              {modalTab === "privacy" && (
                <>
                  <p>
                    <strong>1. 수집 항목 및 이용 목적</strong>
                    <br />
                    이름(닉네임), 성별, 생년월일시·출생지역, 결제창 본인확인 및
                    지갑 복구용 휴대폰 번호, 결제·동의 기록을 수집하며 사주
                    리포트 생성, 180일 자동 로그인 기반 당근 지갑·결과지 자동
                    보관·복구, 결제·환불 및 고객 응대에만 사용합니다.
                  </p>
                  <p>
                    <strong>2. 국내 개인정보 처리위탁 (제26조)</strong>
                  </p>
                  <ul className="space-y-1.5 rounded-xl bg-violet-50/70 border border-violet-100 p-2.5 text-[11px]">
                    {DOMESTIC_DELEGATION_PROVIDERS.map((d) => (
                      <li key={d.company}>
                        <strong>• {d.company}</strong>: {d.task} ({d.items})
                      </li>
                    ))}
                  </ul>
                  <p>
                    • 개인정보 보호책임자: {BUSINESS_INFO.privacyOfficer} (
                    {BUSINESS_INFO.phone} /{" "}
                    <a
                      href={BUSINESS_INFO.emailInquiryHref}
                      className="text-[#5c489b] font-semibold underline"
                    >
                      {BUSINESS_INFO.email}
                    </a>
                    )
                  </p>
                  <p>
                    <Link
                      href="/privacy"
                      target="_blank"
                      className="inline-flex items-center gap-1 text-[#5c489b] font-bold underline"
                    >
                      개인정보처리방침 전문 보기{" "}
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </p>
                </>
              )}

              {modalTab === "overseas" && (
                <>
                  <p>
                    <strong>
                      개인정보 국외 이전 고지 (개인정보 보호법 제28조의8)
                    </strong>
                    <br />
                    AI 사주 해설 생성 및 클라우드 보관을 위해 아래 국외 사업자에
                    TLS 암호화 통신으로 처리 위탁·이전됩니다.
                  </p>
                  <ul className="space-y-2 rounded-xl bg-violet-50/70 border border-violet-100 p-2.5 text-[11px]">
                    {OVERSEAS_TRANSFER_PROVIDERS.map((p) => (
                      <li key={p.company} className="space-y-0.5">
                        <p className="font-bold text-slate-800">
                          • {p.company} ({p.country})
                        </p>
                        <p>항목: {p.items}</p>
                        <p>목적: {p.purpose}</p>
                        <p>연락처: {p.contact}</p>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-slate-500">
                    {OVERSEAS_TRANSFER_REFUSAL_NOTICE}
                  </p>
                </>
              )}

              {modalTab === "refund" && (
                <>
                  <p>
                    <strong>1. 미사용 당근 전액 환불 (7일 이내)</strong>
                    <br />
                    전자상거래법 제17조에 따라 결제일로부터 7일 이내에 당근을
                    전혀 사용하지 않은 경우 고객센터 이메일(
                    <a
                      href={BUSINESS_INFO.emailInquiryHref}
                      className="text-[#5c489b] font-semibold underline"
                    >
                      {BUSINESS_INFO.email}
                    </a>
                    ) 또는 1:1 문의하기로 전액 환불(결제 취소)할 수 있습니다.
                  </p>
                  <p>
                    <strong>2. 7일 이내 일부 사용 시 부분 환불</strong>
                    <br />
                    당근 사용 시 유료 당근이 우선 차감되며 무상 보너스 당근은
                    환불 대상에서 제외됩니다. 결제일로부터 7일 이내에 일부
                    사용한 경우 잔여 유료 당근에 한해 부분 환불이 가능합니다.
                    (유료 수량 60%/1만원 이하 80% 이상 사용 시 잔액 전액, 미만 시
                    10% 수수료 공제)
                  </p>
                  <p>
                    <strong>
                      3. 7일 경과 및 디지털 콘텐츠 청약철회 제한 (제17조)
                    </strong>
                    <br />
                    결제일로부터 7일이 경과한 결제건은 청약철회 기간 만료로 단순
                    변심 환불이 불가하며, 7일 이내라도 당근을 사용해 사주
                    리포트·행운카드·AI 1:1 상담 등 디지털 콘텐츠를 생성·열람한
                    사용분은 청약철회가 제한됩니다.
                  </p>
                  <p>
                    <strong>4. 회사 귀책 및 사업자 정보</strong>
                    <br />
                    중복 결제나 시스템 오류 시 확인 즉시 환불·복구하며, 접수 후
                    영업일 3일 이내 환불합니다.
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {BUSINESS_INFO.companyName} · 사업자등록번호{" "}
                    {BUSINESS_INFO.businessRegNo} · 통신판매업신고번호{" "}
                    {BUSINESS_INFO.ecommerceRegNo} · 호스팅{" "}
                    {BUSINESS_INFO.hostingProvider}{" "}
                    <a
                      href={BUSINESS_INFO.businessInfoVerifyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[#5c489b] underline"
                    >
                      사업자정보확인
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </p>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setModalTab(null)}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white text-xs font-extrabold"
            >
              확인하고 결제창으로 돌아가기
            </button>
          </div>
        </div>
      )}
    </>
  );
}
