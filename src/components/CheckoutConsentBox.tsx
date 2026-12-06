"use client";

import { useState } from "react";
import { Check, ExternalLink, ShieldCheck, X } from "lucide-react";
import {
  BUSINESS_INFO,
  LEGAL_NOTICES,
  OVERSEAS_TRANSFER_PROVIDERS,
  POLICY_VERSION,
} from "@/lib/legal";

export interface CheckoutConsentState {
  termsPrivacyAge: boolean;
  digitalWithdrawal: boolean;
}

interface CheckoutConsentBoxProps {
  value: CheckoutConsentState;
  onChange: (next: CheckoutConsentState) => void;
}

type LegalModalTab = "terms" | "privacy" | "refund";

export function isCheckoutConsentComplete(
  state: CheckoutConsentState
): boolean {
  return state.termsPrivacyAge && state.digitalWithdrawal;
}

export function CheckoutConsentBox({
  value,
  onChange,
}: CheckoutConsentBoxProps) {
  const [modalTab, setModalTab] = useState<LegalModalTab | null>(null);
  const allChecked = value.termsPrivacyAge && value.digitalWithdrawal;

  const toggleAll = () => {
    const next = !allChecked;
    onChange({
      termsPrivacyAge: next,
      digitalWithdrawal: next,
    });
  };

  return (
    <>
      <div className="mb-4 rounded-2xl bg-white/95 border border-violet-200/80 p-3.5 shadow-2xs text-left space-y-2.5">
        <button
          type="button"
          onClick={toggleAll}
          aria-pressed={allChecked}
          className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 border transition text-left ${
            allChecked
              ? "bg-gradient-to-r from-[#fff4e8] via-[#fdf3fa] to-[#f5efff] border-[#7c5cb8] text-[#261e3c]"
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
            {allChecked ? "동의 완료" : "필수 2건"}
          </span>
        </button>

        <div className="space-y-2 px-1">
          {/* 1) 이용약관 · 개인정보 수집/국외이전 · 만 14세 이상 */}
          <div className="flex items-start justify-between gap-2">
            <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-600 leading-snug break-keep flex-1">
              <input
                type="checkbox"
                checked={value.termsPrivacyAge}
                onChange={(e) =>
                  onChange({ ...value, termsPrivacyAge: e.target.checked })
                }
                className="mt-0.5 accent-[#6d4db8] w-3.5 h-3.5 shrink-0 rounded"
              />
              <span>
                <strong className="text-[#4c3787]">[필수]</strong> 이용약관,
                개인정보 수집·이용 및 AI 생성을 위한 국외 이전, 만 14세 이상
                확인에 동의합니다.
              </span>
            </label>
            <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
              <button
                type="button"
                onClick={() => setModalTab("terms")}
                className="text-[10.5px] font-bold text-slate-400 hover:text-[#5c489b] underline underline-offset-2"
              >
                약관
              </button>
              <button
                type="button"
                onClick={() => setModalTab("privacy")}
                className="text-[10.5px] font-bold text-slate-400 hover:text-[#5c489b] underline underline-offset-2"
              >
                개인정보
              </button>
            </div>
          </div>

          {/* 2) 전자상거래법 제17조 제6항 디지털 콘텐츠 청약철회 제한 */}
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
                <strong className="text-[#4c3787]">[필수]</strong> 당근은 미사용
                시 7일 이내 전액 환불 가능하나, 당근을 사용해 디지털 콘텐츠를
                열람·생성한 이후에는 전자상거래법 제17조에 따라 청약철회가
                제한됨을 확인·동의합니다.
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

      {/* 인라인 약관/개인정보/환불 모달 (결제 모달 z-[60] 위에 z-[70] 표시) */}
      {modalTab && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalTab(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1b1334]/55 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl border border-violet-100 space-y-3 text-left"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "terms", label: "이용약관" },
                    { id: "privacy", label: "개인정보·국외이전" },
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
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[11.5px] text-slate-600 leading-relaxed space-y-2.5 max-h-72 overflow-y-auto pr-1 break-keep">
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
                    <strong>2. 생성형 AI 고지 (인공지능 기본법 제31조)</strong>
                    <br />
                    {LEGAL_NOTICES.aiDisclosureShort}
                  </p>
                  <p>
                    <strong>3. 이용 기간 및 제공 방식</strong>
                    <br />
                    결제 완료 즉시 휴대폰 인증 지갑으로 당근이 지급되며,
                    구매한 당근 및 생성된 리포트의 이용·열람 기간은 결제일로부터
                    최대 1년(365일)입니다.
                  </p>
                </>
              )}

              {modalTab === "privacy" && (
                <>
                  <p>
                    <strong>1. 수집 항목 및 목적</strong>
                    <br />
                    이름(닉네임), 성별, 생년월일시·출생지역, 휴대폰 인증 번호,
                    결제 기록을 수집하며 사주 리포트 생성, 180일 자동 로그인 기반
                    당근 지갑·결과지 복구, 결제 및 환불 응대에만 사용합니다.
                  </p>
                  <p>
                    <strong>
                      2. 개인정보 국외 이전 안내 (개인정보 보호법 제28조의8)
                    </strong>
                    <br />
                    AI 사주 해설 생성 및 안정적인 데이터 보관을 위해 아래 해외
                    클라우드·AI 사업자 API를 이용하며, 전송 구간은 암호화됩니다.
                  </p>
                  <ul className="space-y-1.5 rounded-xl bg-violet-50/70 border border-violet-100 p-2.5 text-[11px]">
                    {OVERSEAS_TRANSFER_PROVIDERS.map((p) => (
                      <li key={p.company}>
                        <strong>
                          • {p.company} ({p.country})
                        </strong>
                        : {p.purpose}
                      </li>
                    ))}
                  </ul>
                  <p>
                    • 개인정보 보호책임자: {BUSINESS_INFO.privacyOfficer} (이메일:{" "}
                    <a
                      href={BUSINESS_INFO.emailInquiryHref}
                      className="text-[#5c489b] font-semibold underline"
                    >
                      {BUSINESS_INFO.email}
                    </a>
                    )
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
                    ) 또는 서비스 내 1:1 문의하기를 통해 전액 환불(결제 취소)할
                    수 있습니다.
                  </p>
                  <p>
                    <strong>
                      2. 디지털 콘텐츠 열람 후 청약철회 제한 (제17조 제2항·제6항)
                    </strong>
                    <br />
                    충전한 당근을 사용하여 사주 리포트, 행운카드, AI 1:1 상담 등
                    디지털 콘텐츠를 즉시 생성·열람한 경우 콘텐츠 제공이 개시된
                    시점부터 해당 사용분에 대한 청약철회가 제한됩니다.
                  </p>
                  <p>
                    <strong>3. 회사 귀책 및 사업자 정보</strong>
                    <br />
                    중복 결제나 시스템 오류로 정상 이용이 불가한 경우 확인 즉시
                    환불 또는 당근 복구를 진행합니다.
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {BUSINESS_INFO.companyName} · 사업자등록번호{" "}
                    {BUSINESS_INFO.businessRegNo} · 통신판매업신고번호{" "}
                    {BUSINESS_INFO.ecommerceRegNo}{" "}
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
