"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  LogOut,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { CARROT_PACKAGES, type CarrotPackId } from "@/lib/carrot-packages";
import {
  PhoneOtpAuthBox,
  type OtpVerifiedPayload,
} from "@/components/PhoneOtpAuthBox";
import {
  CheckoutConsentBox,
  INITIAL_CHECKOUT_CONSENT,
  isCheckoutConsentComplete,
  type CheckoutConsentState,
} from "@/components/CheckoutConsentBox";
import { BUSINESS_INFO, LEGAL_NOTICES, POLICY_VERSION } from "@/lib/legal";
import { getStoredUtm } from "@/lib/utm";
import type { SanitizedWallet } from "@/lib/wallet-db";
import {
  buildWalletAuthHeaders,
  clearWalletSession,
  savePendingChargeRef,
} from "@/lib/wallet-client";

interface WalletChargeModalProps {
  open: boolean;
  initialPackId?: CarrotPackId;
  currentCoins: number;
  authenticatedPhoneMasked?: string;
  profile?: {
    name?: string;
    birthDate?: string;
    gender?: "female" | "male";
    calendarType?: "solar" | "lunar";
    birthHour?: string;
  };
  onClose: () => void;
  onWalletSynced?: (wallet: SanitizedWallet, phoneMasked?: string) => void;
  onSessionCleared?: () => void;
}

const BONUS_PACKAGES = CARROT_PACKAGES.filter((p) => p.bonusCoins > 0);
const STARTER_PACKAGES = CARROT_PACKAGES.filter((p) => p.bonusCoins === 0);

export function WalletChargeModal({
  open,
  initialPackId = "pack_10",
  currentCoins,
  authenticatedPhoneMasked = "",
  profile,
  onClose,
  onWalletSynced,
  onSessionCleared,
}: WalletChargeModalProps) {
  const [selectedPackId, setSelectedPackId] =
    useState<CarrotPackId>(initialPackId);
  const [sessionPhoneMasked, setSessionPhoneMasked] = useState<string>(
    authenticatedPhoneMasked
  );
  const [checkingSession, setCheckingSession] = useState(false);
  const [showChangePhone, setShowChangePhone] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [consent, setConsent] = useState<CheckoutConsentState>(
    INITIAL_CHECKOUT_CONSENT
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingConfigInfo, setPendingConfigInfo] = useState<{
    refCode: string;
    packName: string;
  } | null>(null);

  const authSectionRef = useRef<HTMLDivElement | null>(null);
  const consentSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    // 모바일 Safari / 인앱 브라우저에서 외부 결제창 뒤로가기(bfcache) 시 버튼 잠김 즉시 해제
    const handlePageShow = () => {
      setIsProcessing(false);
    };
    window.addEventListener("pageshow", handlePageShow);

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setSelectedPackId(initialPackId);
      setSessionPhoneMasked(authenticatedPhoneMasked);
      setShowChangePhone(false);
      setErrorMsg(null);
      setPendingConfigInfo(null);
      setIsProcessing(false);
      setCheckingSession(true);

      void fetch("/api/auth/otp/session", {
        credentials: "include",
        cache: "no-store",
      })
        .then(async (res) => {
          if (cancelled) return;
          const data = (await res.json()) as {
            ok?: boolean;
            authenticated?: boolean;
            phoneMasked?: string;
            wallet?: SanitizedWallet | null;
          };
          if (res.ok && data.ok && data.authenticated) {
            setSessionPhoneMasked(data.phoneMasked || "인증된 번호");
            if (data.wallet) {
              onWalletSynced?.(data.wallet, data.phoneMasked);
            }
          } else {
            setSessionPhoneMasked("");
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setCheckingSession(false);
        });
    });
    return () => {
      cancelled = true;
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [open, initialPackId, authenticatedPhoneMasked, onWalletSynced]);

  if (!open) return null;

  const selectedPack =
    CARROT_PACKAGES.find((p) => p.id === selectedPackId) ?? CARROT_PACKAGES[3];
  const isAuthenticated = Boolean(sessionPhoneMasked) && !showChangePhone;
  const isConsented = isCheckoutConsentComplete(consent);

  const handleOtpVerified = (result: OtpVerifiedPayload) => {
    setSessionPhoneMasked(result.phoneMasked || "인증 완료");
    setShowChangePhone(false);
    setErrorMsg(null);
    if (result.wallet) {
      onWalletSynced?.(result.wallet, result.phoneMasked);
    }
  };

  const handleSwitchPhone = async () => {
    await fetch("/api/auth/otp/session", {
      method: "DELETE",
      credentials: "include",
    }).catch(() => {});
    clearWalletSession();
    setSessionPhoneMasked("");
    setShowChangePhone(true);
    onSessionCleared?.();
  };

  const handleProceedGroble = async () => {
    setErrorMsg(null);
    setPendingConfigInfo(null);

    if (!isAuthenticated) {
      setErrorMsg("1단계 휴대폰 6자리 문자 인증을 먼저 완료해 주세요.");
      authSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      return;
    }

    if (!isConsented) {
      setErrorMsg(
        "2단계 결제 필수 동의(전체 동의)를 체크한 뒤 결제를 진행해 주세요."
      );
      consentSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      return;
    }

    setIsProcessing(true);
    try {
      const res = await fetch("/api/wallet/charge-intent", {
        method: "POST",
        headers: buildWalletAuthHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({
          packId: selectedPack.id,
          consented: true,
          consentDetails: consent,
          policyVersion: POLICY_VERSION,
          profile,
          utm: getStoredUtm(),
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        requiresPhoneAuth?: boolean;
        error?: string;
        refCode?: string;
        packName?: string;
        checkoutUrl?: string | null;
        wallet?: SanitizedWallet;
      };

      if (res.status === 401 || data.requiresPhoneAuth) {
        setSessionPhoneMasked("");
        setShowChangePhone(true);
        setErrorMsg(
          data.error ||
            "로그인이 만료되었습니다. 휴대폰 6자리 문자 인증을 다시 진행해 주세요."
        );
        authSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
        return;
      }

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "당근 충전 세션을 준비하지 못했습니다.");
        return;
      }

      if (data.wallet) {
        onWalletSynced?.(data.wallet, sessionPhoneMasked);
      }

      if (data.refCode) {
        savePendingChargeRef({
          refCode: data.refCode,
          packId: selectedPack.id,
          packName: selectedPack.name,
          expectedCoins: selectedPack.totalCoins,
          expectedAmount: selectedPack.price,
          createdAt: new Date().toISOString(),
        });
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      setPendingConfigInfo({
        refCode: data.refCode || "",
        packName: selectedPack.name,
      });
    } catch {
      setErrorMsg("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-charge-title"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#1b1334]/50 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 28, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[470px] rounded-t-[32px] sm:rounded-[32px] bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] shadow-[0_24px_60px_rgba(42,29,79,0.28)] border border-white/90 max-h-[92dvh] flex flex-col overflow-hidden"
      >
        {/* 고정 헤더 */}
        <div className="shrink-0 px-5 pt-5 pb-3.5 flex items-center justify-between gap-2 border-b border-[#e9dff2]/80 bg-[#fffcf9]/85 backdrop-blur-md">
          <div className="min-w-0 text-left">
            <h3
              id="wallet-charge-title"
              className="font-serif text-lg font-black text-[#261e3c] leading-snug"
            >
              달토의 당근 충전소
            </h3>
            <p className="text-xs font-bold text-[#4c435e] mt-0.5 tabular-nums">
              현재 보유{" "}
              <span className="text-[#c2410c] font-black">
                🥕 {currentCoins}개
              </span>{" "}
              · 정밀 사주 1편 = 1당근 (수다 9회 교환)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-10 h-10 rounded-full glass-pill hover:bg-white flex items-center justify-center text-[#4e3a8f] transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 스크롤 본문 */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4 text-left">
          {/* 컴팩트 문라이트 혜택 요약 리본 */}
          <div className="moonlight-atelier-bg rounded-2xl px-4 py-3 text-white border border-violet-300/20 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-extrabold text-[#f7d78c]">
                10당근 이상 충전 시 보너스 당근 무료 증정
              </p>
              <p className="text-xs text-violet-100/95 break-keep">
                결제 즉시 적립 · 1년 보관 · 휴대폰 번호로 기기 복구
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 whitespace-nowrap">
              🌕 7일 100% 환불
            </span>
          </div>

          {/* ① 보너스 추가 적립 패키지 (앵커링: 10+1 추천 · 30+4 최대 절약) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#261e3c]">
                보너스 추가 적립 패키지
              </span>
              <span className="text-xs font-bold text-[#c2410c]">
                최대 12% 절약
              </span>
            </div>

            <div className="space-y-2.5">
              {BONUS_PACKAGES.map((pack) => {
                const active = selectedPackId === pack.id;
                const isRecommended = pack.id === "pack_10";
                return (
                  <button
                    key={pack.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedPackId(pack.id);
                      setPendingConfigInfo(null);
                      setErrorMsg(null);
                    }}
                    className={`w-full text-left p-3.5 sm:p-4 rounded-2xl border-2 transition relative ${
                      active
                        ? "border-[#6d42c7] bg-gradient-to-r from-[#fff4e8] via-[#fdf3fa] to-[#f5efff] shadow-md"
                        : isRecommended
                          ? "border-[#6d42c7]/35 bg-[#fffcf9] hover:border-[#6d42c7]/70"
                          : "border-[#e9dff2] bg-[#fffcf9] hover:border-[#6d42c7]/45"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm sm:text-[15px] font-black text-[#261e3c]">
                            🥕 {pack.baseCoins}당근
                            <span className="text-[#c2410c]">
                              {" "}
                              + {pack.bonusCoins} 보너스
                            </span>
                          </span>
                          {pack.badge && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-black text-white ${
                                isRecommended
                                  ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872]"
                                  : "bg-[#c2410c]"
                              }`}
                            >
                              {pack.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[#4c435e] break-keep">
                          {pack.name} · {pack.bestFor} (총 {pack.totalCoins}당근)
                        </p>
                      </div>

                      <div className="text-right shrink-0 space-y-0.5">
                        <p className="text-base font-black text-[#4e3a8f] tabular-nums">
                          {pack.priceText}
                        </p>
                        <p className="text-xs font-extrabold text-[#047857] tabular-nums">
                          개당 {pack.unitPrice.toLocaleString("ko-KR")}원
                        </p>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-[#e9dff2]/80 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#4c435e]">
                        {pack.savingsWon.toLocaleString("ko-KR")}원 상당 무료 적립
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-extrabold ${
                          active ? "text-[#4e3a8f]" : "text-slate-500"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                            active
                              ? "border-[#4e3a8f] bg-[#4e3a8f] text-white"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        {active ? "선택됨" : "선택"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ② 가볍게 시작하는 소량 패키지 (1 · 3 · 5당근 1행 3열 컴팩트 타일) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#261e3c]">
                필요한 만큼 가볍게 시작
              </span>
              <span className="text-xs font-semibold text-slate-500">
                개당 990원
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {STARTER_PACKAGES.map((pack) => {
                const active = selectedPackId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedPackId(pack.id);
                      setPendingConfigInfo(null);
                      setErrorMsg(null);
                    }}
                    className={`min-h-[96px] rounded-2xl p-3 border-2 text-center transition flex flex-col items-center justify-between gap-1 ${
                      active
                        ? "border-[#6d42c7] bg-gradient-to-b from-[#fff4e8] to-[#f5efff] shadow-sm"
                        : "border-[#e9dff2] bg-[#fffcf9] hover:border-[#6d42c7]/45"
                    }`}
                  >
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${
                        pack.id === "pack_3"
                          ? "bg-[#f3edf8] text-[#4e3a8f]"
                          : "bg-[#faf7fc] text-[#4c435e]"
                      }`}
                    >
                      {pack.bestFor}
                    </span>
                    <span className="text-sm font-black text-[#261e3c] tabular-nums">
                      🥕 {pack.baseCoins}당근
                    </span>
                    <span className="text-xs font-black text-[#4e3a8f] tabular-nums">
                      {pack.priceText}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 선택 패키지 결과 미리보기 */}
          <div className="rounded-2xl bg-[#f3edf8]/80 border border-[#e9dff2] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#261e3c] break-keep">
              선택: <strong className="text-[#4e3a8f]">{selectedPack.name}</strong> ·{" "}
              {selectedPack.unlockSummary}
            </span>
          </div>

          {/* 2단계 체크아웃 진행 표시 */}
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                isAuthenticated
                  ? "bg-[#ecfdf5] text-[#047857]"
                  : "bg-[#fff4e8] text-[#c2410c]"
              }`}
            >
              {isAuthenticated ? "✓" : "1."} 휴대폰 인증
            </span>
            <span className="text-slate-300" aria-hidden="true">
              →
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                isConsented
                  ? "bg-[#ecfdf5] text-[#047857]"
                  : "bg-[#f3edf8] text-[#4c435e]"
              }`}
            >
              {isConsented ? "✓" : "2."} 필수 동의
            </span>
            <span className="text-slate-300" aria-hidden="true">
              →
            </span>
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 bg-[#f3edf8] text-[#4c435e]">
              3. 간편결제
            </span>
          </div>

          {/* 1단계: 휴대폰 6자리 OTP 지갑 인증 (180일 자동 로그인 유지) */}
          <div
            ref={authSectionRef}
            className="rounded-2xl bg-white/95 border border-[#e9dff2] p-3.5 text-left"
          >
            {checkingSession ? (
              <p className="text-xs font-bold text-slate-500 text-center py-2">
                휴대폰 인증 세션 확인 중...
              </p>
            ) : isAuthenticated ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#047857] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
                    <span>인증 완료 ({sessionPhoneMasked})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSwitchPhone()}
                    className="inline-flex items-center gap-1 py-1 text-xs font-bold text-slate-500 hover:text-[#be123c]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    번호 변경
                  </button>
                </div>
                <p className="text-xs text-[#047857] bg-[#ecfdf5] border border-emerald-200/80 rounded-xl px-3 py-2 leading-relaxed break-keep">
                  최대 180일간 로그인 상태가 유지되며, 결제 즉시 위 번호의 지갑으로 당근이 적립됩니다.
                </p>
              </div>
            ) : (
              <PhoneOtpAuthBox
                title="1단계 · 휴대폰 6자리 문자 인증 (최초 1회)"
                submitLabel="인증 완료"
                compact
                showGuidance
                profile={profile}
                onVerified={handleOtpVerified}
              />
            )}
          </div>

          {/* 2단계: 결제 필수 약관·청약철회 동의 박스 */}
          <div ref={consentSectionRef}>
            <CheckoutConsentBox
              value={consent}
              onChange={(next) => {
                setConsent(next);
                if (isCheckoutConsentComplete(next)) setErrorMsg(null);
              }}
            />
          </div>

          {/* 간편결제 & 신뢰 보장 요약 */}
          <div className="rounded-2xl bg-[#f3edf8]/70 border border-[#e9dff2] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-black text-[#261e3c]">
                카카오페이 · 네이버페이 · 토스페이 · 카드 간편결제
              </p>
              <p className="text-xs text-[#4c435e] mt-0.5">
                회원가입 없이 안전결제 · 결제 후 자동으로 돌아와 즉시 적립
              </p>
            </div>
            <CreditCard className="w-4 h-4 text-[#4e3a8f] shrink-0" aria-hidden="true" />
          </div>

          {/* 서비스 제공기간 및 교환·환불·취소 규정 (필수 고지 요약 + 상세 펼치기) */}
          <details className="rounded-2xl bg-[#fffcf9] border border-[#e9dff2] p-3.5 text-xs text-[#4c435e] leading-relaxed break-keep">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-2 font-bold text-[#261e3c]">
              <span>
                결제 즉시 적립 · 1년 이용 · 미사용 7일 이내 전액 환불 규정 보기
              </span>
              <ChevronDown className="w-4 h-4 text-[#4e3a8f] shrink-0" />
            </summary>
            <div className="mt-2.5 pt-2.5 border-t border-[#e9dff2] space-y-1.5">
              <p>
                • <strong className="text-[#261e3c]">서비스 제공·유효기간:</strong>{" "}
                결제 완료 즉시 당근이 충전되며, 당근 기본 이용기간 및 생성 리포트 열람 기간은 결제일로부터 1년(365일)입니다.
              </p>
              <p>
                • <strong className="text-[#261e3c]">교환·환불·취소 규정:</strong>{" "}
                미사용 유료 당근은 결제일로부터 7일 이내 고객센터 이메일(
                <a
                  href={BUSINESS_INFO.emailInquiryHref}
                  className="text-[#4e3a8f] font-semibold underline"
                >
                  {BUSINESS_INFO.email}
                </a>
                ) 또는 1:1 문의하기로 전액 환불(일부 사용 시 유료 우선 차감·보너스 제외 기준 부분 환불) 가능합니다. 결제일로부터 7일이 경과한 결제건과 당근을 사용해 열람·생성한 디지털 콘텐츠는 전자상거래법 제17조에 따라 청약철회가 제한됩니다.
              </p>
              <p>
                • <strong className="text-[#261e3c]">미성년자 계약 안내:</strong>{" "}
                {LEGAL_NOTICES.minorContractNotice}
              </p>
            </div>
          </details>
        </div>

        {/* 고정 하단 결제 CTA 푸터 (스크롤 위치와 무관하게 항상 노출 + 미완료 단계로 안내) */}
        <div className="shrink-0 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[#fffcf9]/95 backdrop-blur-md border-t border-[#e9dff2] space-y-2.5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl bg-[#fff1f2] border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-[#be123c] flex items-start gap-2 text-left"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-keep">{errorMsg}</span>
            </div>
          )}

          {pendingConfigInfo && (
            <div className="rounded-2xl bg-[#fff4e8] border border-orange-200 px-3.5 py-2.5 text-xs text-[#925b0c] space-y-1 text-left">
              <p className="font-black">
                결제창 연결을 준비 중입니다 ({pendingConfigInfo.packName})
              </p>
              <p className="leading-relaxed break-keep">
                잠시 후 다시 시도해 주시거나 고객센터(
                <a
                  href={BUSINESS_INFO.emailInquiryHref}
                  className="underline font-bold"
                >
                  {BUSINESS_INFO.email}
                </a>
                )로 참조번호({pendingConfigInfo.refCode})를 알려주시면 빠르게 도와드릴게요.
              </p>
            </div>
          )}

          <motion.button
            type="button"
            whileHover={isProcessing ? undefined : { scale: 1.008 }}
            whileTap={isProcessing ? undefined : { scale: 0.99 }}
            disabled={isProcessing}
            onClick={() => void handleProceedGroble()}
            className="w-full min-h-[50px] py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white font-black text-sm shadow-lg transition disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-[#f7d78c] shrink-0" />
            <span className="tabular-nums">
              {isProcessing
                ? "안전결제창으로 이동 준비 중..."
                : `🥕 ${selectedPack.totalCoins}당근 충전하기 · ${selectedPack.priceText}`}
            </span>
          </motion.button>

          <p className="text-xs text-slate-500 text-center flex items-center justify-center gap-1.5 break-keep">
            <ShieldCheck className="w-3.5 h-3.5 text-[#047857] shrink-0" />
            <span>
              {!isAuthenticated
                ? "결제 전 휴대폰 6자리 인증과 필수 동의가 필요해요"
                : !isConsented
                  ? "필수 동의 체크 후 바로 간편결제로 이동해요"
                  : "결제 완료 즉시 자동 복귀 · 7일 이내 미사용 100% 환불"}
            </span>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
