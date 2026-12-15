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
import {
  CARROT_PACKAGES,
  recommendCarrotPackId,
  type CarrotPackId,
} from "@/lib/carrot-packages";
import { trackFunnelEvent } from "@/lib/funnel-client";
import {
  PhoneOtpAuthBox,
  type OtpVerifiedPayload,
} from "@/components/PhoneOtpAuthBox";
import { CouponRedeemPanel } from "@/components/CouponRedeemPanel";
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
  initialTab?: "charge" | "coupon";
  initialPackId?: CarrotPackId;
  requiredCoins?: number;
  unlockContextLabel?: string;
  currentCoins: number;
  authenticatedPhoneMasked?: string;
  sessionChecked?: boolean;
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
  initialTab = "charge",
  initialPackId,
  requiredCoins,
  unlockContextLabel,
  currentCoins,
  authenticatedPhoneMasked = "",
  sessionChecked = false,
  profile,
  onClose,
  onWalletSynced,
  onSessionCleared,
}: WalletChargeModalProps) {
  const [modalTab, setModalTab] = useState<"charge" | "coupon">(initialTab);
  const resolvedInitialPackId =
    initialPackId ??
    recommendCarrotPackId({
      requiredCoins,
      currentCoins,
    });
  const [selectedPackId, setSelectedPackId] = useState<CarrotPackId>(
    resolvedInitialPackId
  );
  const [sessionPhoneMasked, setSessionPhoneMasked] = useState<string>(
    authenticatedPhoneMasked
  );
  const [checkingSession, setCheckingSession] = useState(
    () => !authenticatedPhoneMasked && !sessionChecked
  );
  const [showChangePhone, setShowChangePhone] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [consent, setConsent] = useState<CheckoutConsentState>(
    INITIAL_CHECKOUT_CONSENT
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [highlightedSection, setHighlightedSection] = useState<
    "auth" | "consent" | null
  >(null);
  const [pendingConfigInfo, setPendingConfigInfo] = useState<{
    refCode: string;
    packName: string;
  } | null>(null);

  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const authSectionRef = useRef<HTMLDivElement | null>(null);
  const consentSectionRef = useRef<HTMLDivElement | null>(null);
  const consentToggleAllRef = useRef<HTMLButtonElement | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  const initialPhoneRef = useRef(authenticatedPhoneMasked);
  const sessionCheckedRef = useRef(sessionChecked);
  const initialPackIdRef = useRef(resolvedInitialPackId);
  const initialTabRef = useRef(initialTab);
  const consentTrackedRef = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    initialPhoneRef.current = authenticatedPhoneMasked;
  }, [authenticatedPhoneMasked]);

  useEffect(() => {
    sessionCheckedRef.current = sessionChecked;
  }, [sessionChecked]);

  useEffect(() => {
    initialPackIdRef.current = resolvedInitialPackId;
  }, [resolvedInitialPackId]);

  useEffect(() => {
    initialTabRef.current = initialTab;
  }, [initialTab]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // 모바일 Safari / 인앱 브라우저에서 외부 결제창 뒤로가기(bfcache) 시 버튼 잠김 즉시 해제
    const handlePageShow = () => {
      setIsProcessing(false);
    };
    window.addEventListener("pageshow", handlePageShow);

    let cancelled = false;
    const knownPhone = initialPhoneRef.current;
    const alreadyChecked = sessionCheckedRef.current;

    queueMicrotask(() => {
      if (cancelled) return;
      setModalTab(initialTabRef.current);
      setSelectedPackId(initialPackIdRef.current);
      consentTrackedRef.current = false;
      trackFunnelEvent("charge_modal_open", initialPackIdRef.current);
      setSessionPhoneMasked(knownPhone);
      setShowChangePhone(false);
      setErrorMsg(null);
      setHighlightedSection(null);
      setPendingConfigInfo(null);
      setIsProcessing(false);
      scrollBodyRef.current?.scrollTo({ top: 0 });

      // 이미 휴대폰 로그인 상태이거나 상위에서 초기 세션 확인이 완료된 경우 중복 조회/로딩 화면 생략
      // (실제 결제 진입 시 /api/wallet/charge-intent가 HttpOnly 세션 쿠키를 서버에서 최종 검증)
      if (knownPhone || alreadyChecked) {
        setCheckingSession(false);
        return;
      }

      // 예외: 상위 초기 세션 동기화 완료 직전에 모달을 연 경우에만 DB 조회 없는 경량 쿠키 검증 1회 수행
      setCheckingSession(true);
      void fetch("/api/auth/otp/session?checkOnly=1", {
        credentials: "include",
        cache: "no-store",
      })
        .then(async (res) => {
          if (cancelled) return;
          const data = (await res.json()) as {
            ok?: boolean;
            authenticated?: boolean;
            phoneMasked?: string;
          };
          if (res.ok && data.ok && data.authenticated) {
            setSessionPhoneMasked(data.phoneMasked || "인증된 번호");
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
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [open]);

  // 모달이 열린 직후 상위의 초기 세션 동기화가 완료되어 로그인 번호가 도착하면 즉시 반영
  useEffect(() => {
    if (!open || showChangePhone) return;
    if (authenticatedPhoneMasked && !sessionPhoneMasked) {
      queueMicrotask(() => {
        setSessionPhoneMasked(authenticatedPhoneMasked);
        setCheckingSession(false);
      });
    }
  }, [open, authenticatedPhoneMasked, sessionPhoneMasked, showChangePhone]);

  useEffect(() => {
    if (!open) return;
    if (isCheckoutConsentComplete(consent) && !consentTrackedRef.current) {
      consentTrackedRef.current = true;
      trackFunnelEvent("charge_consent_check", selectedPackId);
    }
  }, [open, consent, selectedPackId]);

  if (!open) return null;

  const selectedPack =
    CARROT_PACKAGES.find((p) => p.id === selectedPackId) ?? CARROT_PACKAGES[0];
  const isAuthenticated = Boolean(sessionPhoneMasked) && !showChangePhone;
  const isConsented = isCheckoutConsentComplete(consent);

  const clearHighlight = () => {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
    setHighlightedSection(null);
  };

  const scrollToSection = (
    section: "auth" | "consent",
    options?: { highlight?: boolean; focusConsent?: boolean }
  ) => {
    const highlight = options?.highlight ?? false;
    const focusConsent = options?.focusConsent ?? false;

    if (highlight) {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
      setHighlightedSection(section);
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedSection(null);
        highlightTimerRef.current = null;
      }, 3200);
    }

    // 안내 배너 마운트 직후 모달 내부 스크롤 컨테이너만 정확하게 이동 (외부 페이지 스크롤 간섭 방지)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const container = scrollBodyRef.current;
        const target =
          section === "auth"
            ? authSectionRef.current
            : consentSectionRef.current;
        if (section === "consent" && focusConsent) {
          consentToggleAllRef.current?.focus({ preventScroll: true });
        }
        if (container && target) {
          const containerRect = container.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect();
          const nextTop =
            container.scrollTop + (targetRect.top - containerRect.top) - 14;
          container.scrollTo({
            top: Math.max(0, nextTop),
            behavior: "smooth",
          });
        }
      });
    });
  };

  const handleOtpVerified = (result: OtpVerifiedPayload) => {
    setSessionPhoneMasked(result.phoneMasked || "인증 완료");
    setShowChangePhone(false);
    setErrorMsg(null);
    clearHighlight();
    if (result.wallet) {
      onWalletSynced?.(result.wallet, result.phoneMasked);
    }
    if (!isConsented) {
      scrollToSection("consent", { highlight: true, focusConsent: true });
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
    clearHighlight();
    onSessionCleared?.();
  };

  const handleProceedGroble = async () => {
    setErrorMsg(null);
    setPendingConfigInfo(null);

    if (!isConsented) {
      scrollToSection("consent", { highlight: true, focusConsent: true });
      return;
    }

    clearHighlight();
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
        guestCheckout?: boolean;
        requiresPhoneAuth?: boolean;
        error?: string;
        refCode?: string;
        packName?: string;
        checkoutUrl?: string | null;
        wallet?: SanitizedWallet | null;
      };

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "당근 충전 세션을 준비하지 못했습니다.");
        return;
      }

      if (data.wallet) {
        onWalletSynced?.(data.wallet, sessionPhoneMasked);
      }

      if (data.refCode) {
        const currentPath =
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`
            : "/";
        savePendingChargeRef({
          refCode: data.refCode,
          packId: selectedPack.id,
          packName: selectedPack.name,
          expectedCoins: selectedPack.totalCoins,
          expectedAmount: selectedPack.price,
          createdAt: new Date().toISOString(),
          returnPath:
            currentPath.startsWith("/") &&
            !currentPath.startsWith("//") &&
            !currentPath.startsWith("/charge/complete")
              ? currentPath
              : "/",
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
        className="w-full max-w-[430px] rounded-t-[32px] sm:rounded-[32px] bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] shadow-[0_24px_60px_rgba(42,29,79,0.28)] border border-white/90 max-h-[92dvh] flex flex-col overflow-hidden"
      >
        {/* 고정 헤더 + 충전/쿠폰 탭 스위처 */}
        <div className="shrink-0 px-5 pt-5 pb-3.5 space-y-3 border-b border-[#e9dff2]/80 bg-[#fffcf9]/85 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 text-left">
              <h3
                id="wallet-charge-title"
                className="font-serif text-lg font-black text-[#261e3c] leading-snug"
              >
                {modalTab === "coupon" ? "달토 쿠폰 입력소" : "달토의 당근 충전소"}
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

          <div
            role="tablist"
            aria-label="당근 충전 및 쿠폰 입력 탭"
            className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#f5eefc]/90 border border-[#e9dff2]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={modalTab === "charge"}
              onClick={() => setModalTab("charge")}
              className={`min-h-[38px] rounded-xl text-xs font-black transition ${
                modalTab === "charge"
                  ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-xs"
                  : "text-[#4c435e] hover:text-[#261e3c]"
              }`}
            >
              🥕 당근 충전
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modalTab === "coupon"}
              onClick={() => setModalTab("coupon")}
              className={`min-h-[38px] rounded-xl text-xs font-black transition ${
                modalTab === "coupon"
                  ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-xs"
                  : "text-[#4c435e] hover:text-[#261e3c]"
              }`}
            >
              🎫 쿠폰 입력
            </button>
          </div>
        </div>

        {modalTab === "coupon" ? (
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6">
            <CouponRedeemPanel
              authenticatedPhoneMasked={sessionPhoneMasked}
              profile={profile}
              onWalletSynced={(wallet, phoneMasked) => {
                if (phoneMasked) {
                  setSessionPhoneMasked(phoneMasked);
                  setShowChangePhone(false);
                }
                onWalletSynced?.(wallet, phoneMasked);
              }}
              onSuccessAction={onClose}
              successActionLabel="닫고 사주 보러 가기"
            />
          </div>
        ) : (
        <>
        {/* 스크롤 본문 */}
        <div
          ref={scrollBodyRef}
          className="flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6 space-y-4 text-left"
        >
          {/* 컴팩트 문라이트 혜택 요약 리본 */}
          <div className="moonlight-atelier-bg rounded-2xl px-4 py-3 text-white border border-violet-300/20 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-extrabold text-[#f7d78c]">
                990원(1당근)부터 가볍게 · 10당근 이상 보너스 증정
              </p>
              <p className="text-xs text-violet-100/95 break-keep">
                사전 가입·로그인 없이 바로 결제 · 결제 번호로 180일 자동 보관
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 whitespace-nowrap">
              🌕 7일 100% 환불
            </span>
          </div>

          {typeof requiredCoins === "number" && requiredCoins > currentCoins && (
            <div className="rounded-2xl bg-[#fff4e8]/95 border border-orange-200/80 px-3.5 py-2.5 text-xs font-bold text-[#261e3c] break-keep">
              🥕{" "}
              {unlockContextLabel ? (
                <strong className="text-[#c2410c]">{unlockContextLabel}</strong>
              ) : (
                "지금 열람"
              )}
              에 당근{" "}
              <strong className="text-[#c2410c]">
                {Math.max(1, requiredCoins - currentCoins)}개
              </strong>
              가 더 필요해요 · 바로 열 수 있는 팩을 선택해 두었어요.
            </div>
          )}

          {/* ① 가볍게 시작하는 소량 패키지 (990원 스타터 최상단 노출로 가격 장벽 제거) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#261e3c]">
                필요한 만큼 가볍게 시작
              </span>
              <span className="text-xs font-extrabold text-[#4e3a8f]">
                정밀 사주 1편 = 990원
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
                    className={`min-h-[104px] rounded-2xl p-3 border-2 text-center transition flex flex-col items-center justify-between gap-1 relative ${
                      active
                        ? "border-[#6d42c7] bg-gradient-to-b from-[#fff4e8] via-[#fdf3fa] to-[#f5efff] shadow-md"
                        : "border-[#e9dff2] bg-[#fffcf9] hover:border-[#6d42c7]/45"
                    }`}
                  >
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${
                        active
                          ? "bg-[#4e3a8f] text-white"
                          : pack.id === "pack_1"
                            ? "bg-[#fff4e8] text-[#c2410c]"
                            : pack.id === "pack_3"
                              ? "bg-[#f3edf8] text-[#4e3a8f]"
                              : "bg-[#faf7fc] text-[#4c435e]"
                      }`}
                    >
                      {active ? "✓ 선택됨" : pack.bestFor}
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

          {/* ② 보너스 추가 적립 패키지 (다회 이용·궁합 대용량 추천) */}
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

          {/* 선택 패키지 결과 미리보기 */}
          <div className="rounded-2xl bg-[#f3edf8]/80 border border-[#e9dff2] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#261e3c] break-keep">
              선택: <strong className="text-[#4e3a8f]">{selectedPack.name}</strong> ·{" "}
              {selectedPack.unlockSummary}
            </span>
          </div>

          {/* 2단계 체크아웃 진행 표시 (사전 문자 인증 없이 바로 약관 동의 -> 간편결제) */}
          <div className="flex items-center gap-2 text-xs font-extrabold flex-wrap">
            <button
              type="button"
              onClick={() =>
                scrollToSection("consent", {
                  highlight: !isConsented,
                  focusConsent: !isConsented,
                })
              }
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                isConsented
                  ? "bg-[#ecfdf5] text-[#047857]"
                  : "bg-[#fff4e8] text-[#c2410c] hover:bg-orange-100"
              }`}
            >
              {isConsented ? "✓" : "1."} 필수 동의
            </button>
            <span className="text-slate-300" aria-hidden="true">
              →
            </span>
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 bg-[#f3edf8] text-[#4c435e]">
              2. 바로 간편결제 (결제 번호로 자동 보관)
            </span>
          </div>

          {/* 지갑 자동 연결 안내 (로그인 유저는 현재 번호 표시 · 비로그인 유저는 무인증 선결제 안내 + 선택형 기존 지갑 불러오기) */}
          <div
            ref={authSectionRef}
            className="rounded-2xl bg-[#fffcf9] border border-[#e9dff2] p-3.5 text-left transition-all duration-300"
          >
            {isAuthenticated ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#047857] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
                    <span>연결된 지갑 ({sessionPhoneMasked})</span>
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
                  결제 완료 즉시 위 번호의 지갑으로 당근이 합산 적립됩니다 (최대 180일 자동 로그인 유지).
                </p>
              </div>
            ) : showChangePhone ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#261e3c]">
                    기존 당근 지갑 먼저 불러오기 (선택)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowChangePhone(false);
                      setErrorMsg(null);
                    }}
                    className="text-[11px] font-extrabold text-[#4e3a8f] hover:underline"
                  >
                    닫고 바로 결제하기
                  </button>
                </div>
                <PhoneOtpAuthBox
                  title=""
                  submitLabel="지갑 연결"
                  compact
                  showGuidance={false}
                  profile={profile}
                  onVerified={handleOtpVerified}
                />
              </div>
            ) : (
              <div className="rounded-xl bg-gradient-to-r from-[#fff4e8] via-[#fdf3fa] to-[#f5efff] border border-violet-200/70 px-3 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-black text-[#261e3c]">
                    ✨ 사전 회원가입·로그인 없이 바로 결제돼요
                  </p>
                  {checkingSession && (
                    <span className="text-[10.5px] font-bold text-[#6a5f7d]">
                      지갑 확인 중...
                    </span>
                  )}
                </div>
                <p className="text-[11.5px] text-[#4c435e] leading-relaxed break-keep">
                  결제창에서 본인인증하신 휴대폰 번호로 당근 지갑이 자동 생성·합산되며, 결제 직후 이 기기에 <strong className="text-[#4e3a8f]">최대 180일간 자동 로그인</strong>됩니다.
                </p>
                <button
                  type="button"
                  onClick={() => setShowChangePhone(true)}
                  className="text-[11px] font-extrabold text-[#4e3a8f] hover:text-[#6d42c7] underline underline-offset-2 pt-0.5"
                >
                  이미 다른 기기에서 충전한 당근이 있나요? 기존 지갑 먼저 불러오기 →
                </button>
              </div>
            )}
          </div>

          {/* 2단계: 결제 필수 약관·청약철회 동의 박스 */}
          <div ref={consentSectionRef}>
            <CheckoutConsentBox
              value={consent}
              highlighted={highlightedSection === "consent"}
              highlightMessage="결제를 진행하려면 아래 필수 약관에 동의해 주세요."
              toggleAllButtonRef={consentToggleAllRef}
              onChange={(next) => {
                setConsent(next);
                if (isCheckoutConsentComplete(next)) {
                  setErrorMsg(null);
                  if (highlightedSection === "consent") clearHighlight();
                }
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
                사전 가입 없이 바로 결제 · 결제 번호로 자동 로그인 & 즉시 적립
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

        {/* 고정 하단 결제 CTA 푸터 (그로블 스타일: 하단 고정 노출 + 미동의/미인증 시 해당 섹션으로 자동 이동) */}
        <div className="shrink-0 relative z-10 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[#fffcf9]/95 backdrop-blur-md border-t border-[#e9dff2] shadow-[0_-10px_28px_rgba(42,29,79,0.10)] space-y-2">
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
            className="w-full min-h-[52px] py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white font-black text-[15px] shadow-[0_10px_24px_rgba(109,66,199,0.28)] transition disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-[#f7d78c] shrink-0" />
            <span className="tabular-nums">
              {isProcessing
                ? "안전결제창으로 이동 준비 중..."
                : `🥕 ${selectedPack.totalCoins}당근 바로 결제하기 · ${selectedPack.priceText}`}
            </span>
          </motion.button>

          <p className="text-[11.5px] font-semibold text-[#5c5270] text-center flex items-center justify-center gap-1.5 break-keep">
            <ShieldCheck className="w-3.5 h-3.5 text-[#047857] shrink-0" />
            <span>
              {highlightedSection === "consent"
                ? "위 필수 약관 전체 동의 후 결제하기를 다시 눌러주세요"
                : !isConsented
                  ? "결제하기 클릭 시 필수 약관 동의 영역으로 바로 이동해요"
                  : "사전 로그인 없이 바로 결제 · 완료 즉시 180일 자동 로그인 & 7일 미사용 환불"}
            </span>
          </p>
        </div>
        </>
        )}
      </motion.div>
    </div>
  );
}
