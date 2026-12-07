"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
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

export function WalletChargeModal({
  open,
  currentCoins,
  authenticatedPhoneMasked = "",
  profile,
  onClose,
  onWalletSynced,
  onSessionCleared,
}: WalletChargeModalProps) {
  const [selectedPackId, setSelectedPackId] = useState<CarrotPackId>("pack_3");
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
    missingEnvKey: string | null;
  } | null>(null);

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
  }, [open, authenticatedPhoneMasked, onWalletSynced]);

  if (!open) return null;

  const selectedPack =
    CARROT_PACKAGES.find((p) => p.id === selectedPackId) ?? CARROT_PACKAGES[1];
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
      setErrorMsg("먼저 아래에서 휴대폰 6자리 문자 인증을 완료해 주세요.");
      return;
    }

    if (!isConsented) {
      setErrorMsg(
        "결제 필수 동의 항목(이용약관·개인정보 및 청약철회 제한)을 체크해 주세요."
      );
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
        missingEnvKey?: string | null;
        wallet?: SanitizedWallet;
      };

      if (res.status === 401 || data.requiresPhoneAuth) {
        setSessionPhoneMasked("");
        setShowChangePhone(true);
        setErrorMsg(
          data.error ||
            "로그인이 만료되었습니다. 휴대폰 6자리 문자 인증을 다시 진행해 주세요."
        );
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
        missingEnvKey: data.missingEnvKey ?? selectedPack.envKey,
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
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#1b1334]/45 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 36, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-[460px] rounded-t-[32px] sm:rounded-[32px] bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] p-5 sm:p-6 shadow-[0_24px_60px_rgba(42,29,79,0.25)] border border-white/90 max-h-[92vh] overflow-y-auto"
      >
        {/* 상단 달토 아틀리에 헤더 */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="min-w-0 text-left">
              <h3 className="font-serif text-base sm:text-lg font-black text-[#261e3c] leading-snug">
                달토의 당근 충전소
              </h3>
              <p className="text-[11px] font-bold text-slate-500">
                현재 보유{" "}
                <span className="text-[#c2410c] font-black">
                  🥕 {currentCoins}개
                </span>{" "}
                · 1당근 = 990원
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-9 h-9 rounded-full glass-pill hover:bg-white flex items-center justify-center text-[#4c3787] shadow-xs transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 달토 문라이트 아틀리에 MENU 카드 */}
        <div className="moonlight-atelier-bg rounded-[26px] p-4 sm:p-5 mb-4 text-white border border-violet-300/25 shadow-lg space-y-3 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/12 border border-white/20 px-3 py-0.5 text-[10px] font-extrabold text-amber-200 tracking-wider">
              ✨ DALTO CARROT MENU
            </span>
            <span className="text-[10.5px] font-bold text-violet-200">
              🌕 밤 11시 무료 수다권 1장
            </span>
          </div>

          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black">
              <span className="flex items-center gap-1.5 text-white shrink-0">
                <span>🥕</span>
                <span>1당근</span>
              </span>
              <span className="flex-1 border-b border-dotted border-white/25 mx-1" />
              <span className="text-amber-200 shrink-0">990원</span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black">
              <span className="flex items-center gap-1.5 text-white shrink-0">
                <span>🔄</span>
                <span>수다 교환</span>
              </span>
              <span className="flex-1 border-b border-dotted border-white/25 mx-1" />
              <span className="text-pink-200 shrink-0">당근 1개 → 수다 9회</span>
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2.5 text-center space-y-0.5">
            <p className="text-[11px] font-bold text-violet-100 leading-snug break-keep text-balance">
              충전한 당근으로 정밀 사주 리포트를 열거나, 수다채팅에서 당근 1개를 수다 9회로 교환해 쓸&nbsp;수&nbsp;있어요
            </p>
            <p className="text-[10.5px] font-semibold text-amber-200/90 leading-snug break-keep text-balance">
              휴대폰 6자리 문자 인증 한 번으로 최대 180일간 로그인 유지 · 캐시 삭제 시 재인증으로 100% 복구돼요
            </p>
          </div>
        </div>

        {/* 5종 패키지 선택 (1 · 3 · 5 · 10+2 · 30+8 당근) */}
        <div className="space-y-2.5 mb-4">
          {CARROT_PACKAGES.map((pack) => {
            const active = selectedPackId === pack.id;
            return (
              <motion.button
                key={pack.id}
                type="button"
                whileHover={{ scale: 1.008 }}
                whileTap={{ scale: 0.992 }}
                onClick={() => {
                  setSelectedPackId(pack.id);
                  setPendingConfigInfo(null);
                  setErrorMsg(null);
                }}
                className={`w-full text-left p-3.5 rounded-2xl border-2 transition relative ${
                  active
                    ? "border-[#7c5cb8] bg-gradient-to-r from-[#fff4e8] via-[#fdf3fa] to-[#f5efff] ring-1 ring-violet-200 shadow-md"
                    : "border-violet-100/90 bg-white/85 hover:border-violet-300"
                }`}
              >
                {pack.badge && (
                  <span
                    className={`absolute -top-2.5 left-3 px-2.5 py-0.5 rounded-full text-white text-[10px] font-black shadow-xs ${
                      pack.badge === "BEST!"
                        ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872]"
                        : "bg-gradient-to-r from-[#b45309] to-[#c2410c]"
                    }`}
                  >
                    {pack.badge}
                  </span>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#fff5eb] to-[#f6f0ff] border border-orange-200/70 flex flex-col items-center justify-center shrink-0">
                      <span className="text-base leading-none">🥕</span>
                      <span className="text-[9.5px] font-black text-orange-700 mt-0.5">
                        {pack.baseCoins}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-[#261e3c] break-keep">
                        {pack.name}
                      </p>
                      <p className="text-[11px] font-bold text-slate-600 mt-0.5 break-keep">
                        {pack.baseCoins}당근
                        {pack.bonusCoins > 0 && (
                          <span className="text-[#c2410c] font-black">
                            {" "}+ {pack.bonusCoins}당근 보너스
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5 break-keep">
                        {pack.desc}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-sm sm:text-base font-black text-[#4c3787]">
                      {pack.priceText}
                    </span>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${
                        active
                          ? "border-[#5c489b] bg-white"
                          : "border-violet-200 bg-white"
                      }`}
                    >
                      {active && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#5c489b]" />
                      )}
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* 휴대폰 6자리 OTP 지갑 인증 (180일 자동 로그인 유지) */}
        <div className="mb-4 rounded-2xl bg-white/95 border border-violet-200/80 p-3.5 shadow-2xs text-left">
          {checkingSession ? (
            <p className="text-xs font-bold text-slate-400 text-center py-2">
              휴대폰 인증 세션 확인 중...
            </p>
          ) : isAuthenticated ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>휴대폰 인증 로그인 중 ({sessionPhoneMasked})</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleSwitchPhone()}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-rose-600"
                >
                  <LogOut className="w-3 h-3" />
                  번호 변경
                </button>
              </div>
              <p className="text-[11px] text-emerald-800 bg-emerald-50/90 border border-emerald-200 rounded-xl px-3 py-2 leading-relaxed break-keep">
                이 기기에서 <strong>최대 180일간 로그인 상태가 자동 유지</strong>되며, 결제 완료 즉시 위 휴대폰 지갑으로 당근이 적립됩니다. 캐시가 삭제되거나 기기를 변경해도 같은 번호로 문자 인증 한 번이면 100% 복구돼요.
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

        {/* 결제 필수 약관·청약철회 동의 박스 */}
        <CheckoutConsentBox
          value={consent}
          onChange={(next) => {
            setConsent(next);
            if (isCheckoutConsentComplete(next)) setErrorMsg(null);
          }}
        />

        {/* 간편결제 안내 */}
        <div className="mb-4 rounded-2xl bg-violet-50/75 border border-violet-200/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left">
          <div className="min-w-0">
            <p className="text-[11.5px] font-black text-[#261e3c]">
              카카오페이 · 네이버페이 · 토스페이 · 카드 간편결제
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              회원가입 없이 안전결제 · 결제 완료 즉시 당근 자동 충전
            </p>
          </div>
          <CreditCard className="w-4 h-4 text-[#5c489b] shrink-0" />
        </div>

        {errorMsg && (
          <div className="mb-3 rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700 flex items-start gap-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-keep">{errorMsg}</span>
          </div>
        )}

        {pendingConfigInfo && (
          <div className="mb-3 rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs text-amber-900 space-y-1 text-left">
            <p className="font-black">
              결제창 연결 준비 중 ({pendingConfigInfo.packName})
            </p>
            <p className="text-[11px] leading-relaxed break-keep">
              휴대폰 당근 지갑과 충전 대기 번호(
              <code className="font-mono font-bold">
                {pendingConfigInfo.refCode}
              </code>
              )가 생성되었으나, 아직 결제 링크(
              <code className="font-mono">{pendingConfigInfo.missingEnvKey}</code>
              )가 연결되지 않았습니다.
            </p>
          </div>
        )}

        <motion.button
          type="button"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          disabled={isProcessing || !isAuthenticated || !isConsented}
          onClick={() => void handleProceedGroble()}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white font-black text-sm shadow-lg transition disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          <Sparkles className="w-4 h-4 text-amber-200" />
          {isProcessing
            ? "안전결제창으로 이동 준비 중..."
            : !isAuthenticated
              ? "먼저 휴대폰 6자리 문자 인증을 완료해 주세요"
              : !isConsented
                ? "결제 필수 사항에 동의해 주세요"
                : `${selectedPack.name} 결제하기 · ${selectedPack.priceText}`}
        </motion.button>

        <p className="text-[11px] text-slate-400 text-center mt-2.5 flex items-center justify-center gap-1 break-keep text-balance">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          결제 완료 후 자동으로 달토사주로 돌아오며 당근이 즉시 적립됩니다.
        </p>

        {/* 서비스 제공기간 및 교환·환불·취소 규정 */}
        <div className="mt-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3 text-[10.5px] text-slate-500 leading-relaxed space-y-1 break-keep text-left">
          <p className="font-bold text-slate-700">
            서비스 제공기간 및 교환·환불·취소 안내
          </p>
          <p>
            •{" "}
            <span className="font-semibold text-slate-600">
              서비스 제공·유효기간:
            </span>{" "}
            결제 완료 즉시 당근이 충전되며, 당근 기본 이용기간 및 생성 리포트
            열람 기간은 결제일로부터 1년(365일)입니다. (1년 경과 후에도 상사시효
            5년 내 잔여 유료 당근 90% 환불 가능)
          </p>
          <p>
            •{" "}
            <span className="font-semibold text-slate-600">
              교환·환불·취소 규정:
            </span>{" "}
            미사용 당근은 결제일로부터 7일 이내 고객센터 이메일(
            <a
              href={BUSINESS_INFO.emailInquiryHref}
              className="text-[#5c489b] font-semibold underline"
            >
              {BUSINESS_INFO.email}
            </a>
            ) 또는 1:1 문의하기로 전액 환불 가능합니다. 일부 사용·7일 경과 시에는
            유료 당근 우선 차감(무상 보너스 제외) 후 약관 기준에 따라 잔여 유료
            당근 환불이 가능하며, 당근을 사용해 열람·생성한 디지털 콘텐츠는
            전자상거래법 제17조에 따라 청약철회가 제한됩니다.
          </p>
          <p>
            •{" "}
            <span className="font-semibold text-slate-600">
              미성년자 계약 안내:
            </span>{" "}
            {LEGAL_NOTICES.minorContractNotice}
          </p>
        </div>
      </motion.div>
    </div>
  );
}
