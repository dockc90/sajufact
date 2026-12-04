"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import type { PaymentPlan, SajuReport } from "@/lib/saju-types";
import {
  buildOrderAuthHeaders,
  formatKoreanPhoneInput,
  isValidKoreanPhone,
  loadOrderDraft,
  sanitizePinInput,
  saveOrderAccessToken,
  saveOrderDraft,
  upsertRecentOrderBookmark,
} from "@/lib/order-client";
import type { SanitizedOrder } from "@/lib/order-db";

export interface CompletedOrderResult {
  orderCode: string;
  accessToken: string;
  order: SanitizedOrder;
  plan: PaymentPlan;
  phone: string;
  paidAmount: number;
  payMethod: "kakao" | "toss" | "naver" | "card";
}

interface PaymentModalProps {
  open: boolean;
  report: SajuReport;
  initialPlan: PaymentPlan;
  currentPaidPlan?: PaymentPlan | null;
  existingOrderCode?: string | null;
  defaultPhone?: string;
  walletCoins?: number;
  coinCost?: number;
  onUseCoins?: () => boolean;
  onClose: () => void;
  onComplete: (result: CompletedOrderResult) => void;
}

const PAY_METHODS: Array<{
  id: "kakao" | "toss" | "naver" | "card";
  label: string;
  bg: string;
}> = [
  { id: "kakao", label: "카카오페이", bg: "bg-[#FEE500] text-[#191919]" },
  { id: "toss", label: "토스페이", bg: "bg-[#0064FF] text-white" },
  { id: "naver", label: "네이버페이", bg: "bg-[#03C75A] text-white" },
  { id: "card", label: "신용카드", bg: "bg-[#5c489b] text-white" },
];

export function PaymentModal({
  open,
  report,
  initialPlan,
  currentPaidPlan = null,
  existingOrderCode = null,
  defaultPhone = "",
  walletCoins = 0,
  coinCost = 1,
  onUseCoins,
  onClose,
  onComplete,
}: PaymentModalProps) {
  const isUpgradeFromSingle =
    currentPaidPlan === "single" && Boolean(existingOrderCode);

  const [selectedPlan, setSelectedPlan] = useState<PaymentPlan>(
    isUpgradeFromSingle ? "allinone" : initialPlan
  );
  const [payMethod, setPayMethod] = useState<
    "kakao" | "toss" | "naver" | "card"
  >("kakao");
  const [phone, setPhone] = useState("");
  // 보안 원칙: PIN 원문은 오직 React 메모리 상태에만 유지하고 localStorage에 절대 저장하지 않음
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      const draft = loadOrderDraft();
      const initialPhone = defaultPhone || draft.phone || "";
      setPhone(formatKoreanPhoneInput(initialPhone));
      if (draft.payMethod) setPayMethod(draft.payMethod);
      setPin("");
      setShowPin(false);
      setFormError(null);
    });
  }, [open, defaultPhone]);

  if (!open) return null;

  const resolvedPlan: PaymentPlan = isUpgradeFromSingle
    ? "allinone"
    : selectedPlan;
  const amount: 990 | 1910 | 2900 =
    resolvedPlan === "allinone" ? (isUpgradeFromSingle ? 1910 : 2900) : 990;
  const priceText =
    amount === 1910 ? "1,910원" : amount === 2900 ? "2,900원" : "990원";
  const portoneStoreId = process.env.NEXT_PUBLIC_PORTONE_STORE_ID;
  const portoneChannelKey = process.env.NEXT_PUBLIC_PORTONE_CHANNEL_KEY;
  const isPortoneConfigured = Boolean(portoneStoreId && portoneChannelKey);

  const handlePhoneChange = (raw: string) => {
    const formatted = formatKoreanPhoneInput(raw);
    setPhone(formatted);
    setFormError(null);
    // 초안 저장 시 휴대폰 번호·플랜·결제수단만 저장 (PIN은 절대 저장 금지)
    saveOrderDraft({ phone: formatted, plan: resolvedPlan, payMethod });
  };

  const handlePinChange = (raw: string) => {
    setPin(sanitizePinInput(raw));
    setFormError(null);
  };

  const validateBeforeOrder = (): boolean => {
    if (isUpgradeFromSingle) return true;
    if (!isValidKoreanPhone(phone)) {
      setFormError(
        "휴대폰 번호(숫자 10~11자리)를 정확히 입력해 주세요. (예: 010-1234-5678)"
      );
      return false;
    }
    if (!/^\d{4}$/.test(pin)) {
      setFormError(
        "열람 비밀번호는 숫자 4자리(PIN)로 반드시 입력해 주세요."
      );
      return false;
    }
    return true;
  };

  const submitOrderToServer = async (
    usedMethod: "kakao" | "toss" | "naver" | "card",
    paidAmount: number,
    merchantUid: string
  ) => {
    // 기존 단건 주문 -> 올인원 차액 업그레이드
    if (isUpgradeFromSingle && existingOrderCode) {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(existingOrderCode)}`,
        {
          method: "PATCH",
          headers: buildOrderAuthHeaders(existingOrderCode, {
            "Content-Type": "application/json",
          }),
          body: JSON.stringify({
            paidPlan: "allinone",
            report,
            payment: {
              plan: "allinone",
              amount: paidAmount,
              payMethod: usedMethod,
              merchantUid,
            },
          }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        order?: SanitizedOrder;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.order) {
        throw new Error(data.error || "업그레이드 처리에 실패했습니다.");
      }

      upsertRecentOrderBookmark({
        orderCode: data.order.orderCode,
        userName: data.order.userName,
        birthDate: data.order.birthDate,
        menu: data.order.menu,
        dominantElement: data.order.dominantElement,
        oneLineFact: data.order.report?.oneLineFact,
        paidPlan: data.order.paidPlan,
        hasPin: data.order.hasPin,
        phoneMasked: data.order.phoneMasked,
        createdAt: data.order.createdAt,
        visitedAt: new Date().toISOString(),
      });

      onComplete({
        orderCode: data.order.orderCode,
        accessToken: "",
        order: data.order,
        plan: "allinone",
        phone: data.order.keeperPhone || phone,
        paidAmount,
        payMethod: usedMethod,
      });
      return;
    }

    // 신규 비로그인 주문 생성 (휴대폰 번호 + 4자리 PIN 필수)
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        report,
        paidPlan: resolvedPlan,
        phone,
        pin,
        amount: paidAmount,
        payMethod: usedMethod,
        merchantUid,
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      orderCode?: string;
      accessToken?: string;
      order?: SanitizedOrder;
      error?: string;
    };

    if (!res.ok || !data.ok || !data.orderCode || !data.accessToken || !data.order) {
      throw new Error(data.error || "주문 생성에 실패했습니다.");
    }

    // 같은 기기 즉시 열람용 서명 토큰 & 최근 20건 북마크 저장 (PIN 원문은 저장하지 않음)
    saveOrderAccessToken(data.orderCode, data.accessToken);
    upsertRecentOrderBookmark({
      orderCode: data.orderCode,
      userName: data.order.userName,
      birthDate: data.order.birthDate,
      menu: data.order.menu,
      dominantElement: data.order.dominantElement,
      oneLineFact: data.order.report?.oneLineFact,
      paidPlan: data.order.paidPlan,
      hasPin: data.order.hasPin,
      phoneMasked: data.order.phoneMasked,
      createdAt: data.order.createdAt,
      visitedAt: new Date().toISOString(),
    });
    saveOrderDraft({ phone, plan: resolvedPlan, payMethod: usedMethod });
    setPin("");

    onComplete({
      orderCode: data.orderCode,
      accessToken: data.accessToken,
      order: data.order,
      plan: resolvedPlan,
      phone: data.order.keeperPhone || phone,
      paidAmount,
      payMethod: usedMethod,
    });
  };

  const handlePay = async (skipPg = false, useCarrotCoins = false) => {
    if (!validateBeforeOrder()) return;
    setFormError(null);
    setIsProcessing(true);

    try {
      const paymentId = `sf-${Date.now()}`;

      if (useCarrotCoins && onUseCoins) {
        const deducted = onUseCoins();
        if (!deducted) {
          setFormError("보유 당근이 부족합니다.");
          return;
        }
        await submitOrderToServer(payMethod, 0, `sf-carrot-${Date.now()}`);
        return;
      }

      if (!skipPg) {
        const win = window as unknown as {
          PortOne?: {
            requestPayment: (
              params: Record<string, unknown>
            ) => Promise<{ code?: string }>;
          };
        };
        if (
          isPortoneConfigured &&
          win.PortOne &&
          !portoneStoreId?.includes("sajufact-prod-001")
        ) {
          const res = await win.PortOne.requestPayment({
            storeId: portoneStoreId,
            channelKey: portoneChannelKey,
            paymentId,
            orderName: isUpgradeFromSingle
              ? "달토사주 올인원 업그레이드 (차액 결제)"
              : resolvedPlan === "allinone"
                ? "달토사주 올인원 패키지"
                : "달토사주 단건 테마 리포트",
            totalAmount: amount,
            currency: "KRW",
            payMethod: payMethod === "card" ? "CARD" : "EASY_PAY",
          });
          if (res?.code) {
            setFormError("결제가 취소되었습니다. 다시 시도해 주세요.");
            return;
          }
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: buildOrderAuthHeaders(existingOrderCode, {
              "Content-Type": "application/json",
            }),
            body: JSON.stringify({
              paymentId,
              expectedAmount: amount,
              orderCode: existingOrderCode || undefined,
            }),
          });
          if (!verifyRes.ok) {
            setFormError("결제 검증에 실패했습니다. 잠시 후 다시 시도해 주세요.");
            return;
          }
        } else {
          await new Promise((r) => setTimeout(r, 450));
        }
      }

      await submitOrderToServer(payMethod, amount, paymentId);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "주문 처리 중 오류가 발생했습니다. 다시 시도해 주세요."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const canUseCarrots =
    !isUpgradeFromSingle && Boolean(onUseCoins) && walletCoins >= coinCost;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1b1334]/50 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 36, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-[460px] rounded-t-[32px] sm:rounded-[32px] bg-gradient-to-b from-[#fdf6f0] via-[#fdf4fc] to-[#fff9f3] p-5 sm:p-6 shadow-[0_24px_60px_rgba(42,29,79,0.24)] border border-white/90 max-h-[92vh] overflow-y-auto text-left"
      >
        <div className="flex items-start justify-between gap-2 mb-4">
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10px] font-extrabold">
              <Lock className="w-3 h-3" />
              비로그인 주문 · 영구 결과지 보관
            </span>
            <h3 className="font-serif text-lg font-black text-[#2b2242] leading-snug">
              달토 정밀 리포트 잠금 해제
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full glass-pill hover:bg-white flex items-center justify-center text-[#4c3787] shrink-0 transition"
            aria-label="결제 모달 닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1) 필수 주문자 연락처 + 4자리 PIN 설정 (로그인 대체) */}
        {!isUpgradeFromSingle && (
          <div className="mb-4 rounded-3xl bg-white/90 border border-violet-200/80 p-4 space-y-3 shadow-xs">
            <div className="space-y-0.5">
              <p className="text-xs font-black text-[#2b2242] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#5c489b] shrink-0" />
                <span>결과지 영구 보관 · 조회용 정보 (필수)</span>
              </p>
              <p className="text-[11px] text-slate-500 leading-relaxed break-keep">
                회원가입 없이{" "}
                <strong className="text-[#5c489b]">휴대폰 번호 + 4자리 PIN</strong>
                만으로 기기를 바꿔도 결과지와 1:1 상담을 언제든 다시 열 수 있어요.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="checkout-phone"
                className="text-[11.5px] font-extrabold text-slate-700 flex items-center gap-1"
              >
                <Smartphone className="w-3.5 h-3.5 text-[#5c489b]" />
                <span>휴대폰 번호</span>
                <span className="text-rose-500">*</span>
              </label>
              <input
                id="checkout-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="010-0000-0000 (숫자 10~11자리)"
                className="w-full min-w-0 px-3.5 py-2.5 rounded-2xl bg-[#fdf9ff] border border-violet-200/90 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#5c489b] focus:bg-white transition"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="checkout-pin"
                className="text-[11.5px] font-extrabold text-slate-700 flex items-center gap-1"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#d96b8a]" />
                <span>열람 비밀번호 (숫자 4자리 PIN)</span>
                <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="checkout-pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="off"
                  value={pin}
                  onChange={(e) => handlePinChange(e.target.value)}
                  placeholder="숫자 4자리 입력 (예: 1234)"
                  className="w-full min-w-0 pl-3.5 pr-11 py-2.5 rounded-2xl bg-[#fdf9ff] border border-violet-200/90 text-sm font-black tracking-[0.28em] text-slate-900 placeholder:tracking-normal placeholder:font-semibold placeholder:text-slate-400 focus:outline-none focus:border-[#5c489b] focus:bg-white transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? "비밀번호 숨기기" : "비밀번호 보기"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-xl text-slate-500 hover:bg-violet-100/70 hover:text-[#4c3787] transition"
                >
                  {showPin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-[10.5px] text-slate-400 leading-snug break-keep">
                오타 확인은 오른쪽 눈 아이콘을 눌러주세요. PIN 원문은 암호화 저장되며 브라우저에는 저장되지 않습니다.
              </p>
            </div>
          </div>
        )}

        {/* 2) 플랜 선택 */}
        {isUpgradeFromSingle && (
          <div className="mb-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
            ✅ 단건 테마 리포트(990원) 기결제가 확인되어{" "}
            <span className="underline">차액 1,910원만</span> 결제됩니다.
          </div>
        )}

        <div className="space-y-2.5 mb-4">
          <button
            type="button"
            onClick={() => {
              setSelectedPlan("allinone");
              saveOrderDraft({ phone, plan: "allinone", payMethod });
            }}
            className={`w-full text-left p-4 rounded-2xl border-2 transition relative ${
              resolvedPlan === "allinone"
                ? "border-[#5c489b] bg-gradient-to-r from-[#fff8f0] via-[#fdf3fa] to-[#f5efff] shadow-sm"
                : "border-violet-100 bg-white/85 hover:border-violet-300"
            }`}
          >
            <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] text-white text-[10px] font-bold">
              {isUpgradeFromSingle
                ? "990원 기결제 차액 할인"
                : "BEST 주력 · 84% 선택"}
            </span>
            <div className="flex items-center justify-between mb-1">
              <span className="font-extrabold text-[#2b2242] flex items-center gap-1.5 text-sm">
                <Sparkles className="w-4 h-4 text-amber-500" />
                {isUpgradeFromSingle
                  ? "올인원 패키지 업그레이드"
                  : "올인원 패키지"}
              </span>
              <div className="text-right">
                <span className="text-xs line-through text-slate-400 mr-1.5">
                  {isUpgradeFromSingle ? "2,900원" : "5,900원"}
                </span>
                <span className="text-base font-black text-rose-600">
                  {isUpgradeFromSingle ? "1,910원" : "2,900원"}
                </span>
              </div>
            </div>
            <ul className="text-[11.5px] text-slate-600 space-y-1 mt-1.5">
              <li className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                선택 테마 전체 풀이 + 파스텔 오라 사주 카드 (9:16 / 4:5 저장)
              </li>
              <li className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                2027년 12개월 월별 운세 상세 + 1:1 상담 대화 영구 보관
              </li>
              <li className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                부족한 오행 보완 개운 처방 &amp; 전용 결과 링크 발급
              </li>
            </ul>
          </button>

          <button
            type="button"
            disabled={isUpgradeFromSingle}
            onClick={() => {
              setSelectedPlan("single");
              saveOrderDraft({ phone, plan: "single", payMethod });
            }}
            className={`w-full text-left p-3.5 rounded-2xl border-2 transition ${
              isUpgradeFromSingle
                ? "border-slate-200 bg-slate-100/70 opacity-55 cursor-not-allowed"
                : resolvedPlan === "single"
                  ? "border-[#5c489b] bg-white shadow-sm"
                  : "border-violet-100 bg-white/85 hover:border-violet-300"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="font-extrabold text-sm text-[#2b2242]">
                  단건 테마 리포트 {isUpgradeFromSingle ? "(이미 결제됨)" : ""}
                </span>
                <p className="text-[11.5px] text-slate-500 mt-0.5">
                  선택한 테마 1종 전체 리포트 + 인스타 공유 카드 저장
                </p>
              </div>
              <span className="text-base font-black text-[#4c3787] shrink-0">
                {isUpgradeFromSingle ? "결제 완료" : "990원"}
              </span>
            </div>
          </button>
        </div>

        {/* 3) 결제 수단 선택 */}
        <div className="mb-4">
          <p className="text-xs font-bold text-slate-600 mb-2">결제 수단 선택</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PAY_METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setPayMethod(m.id);
                  saveOrderDraft({ phone, plan: resolvedPlan, payMethod: m.id });
                }}
                className={`py-2.5 px-2 rounded-xl text-xs font-extrabold transition border-2 ${
                  m.bg
                } ${
                  payMethod === m.id
                    ? "border-[#2b2242] scale-[1.02] shadow-md"
                    : "border-transparent opacity-80 hover:opacity-100"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {formError && (
          <div className="mb-3 rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700 break-keep">
            ⚠️ {formError}
          </div>
        )}

        <div className="space-y-2">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => void handlePay(false, false)}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 text-white font-black text-sm shadow-lg transition disabled:opacity-60"
          >
            {isProcessing
              ? "주문 생성 및 승인 처리 중..."
              : `${priceText} 결제하고 결과지 바로 열기`}
          </button>

          {canUseCarrots && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => void handlePay(true, true)}
              className="w-full py-3 rounded-2xl bg-[#fff8f0] hover:bg-orange-100/70 border border-orange-300 text-orange-900 text-xs font-black transition disabled:opacity-60"
            >
              🥕 보유 당근 {coinCost}개로 바로 주문 생성하기 (보유 {walletCoins}개)
            </button>
          )}

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => void handlePay(true, false)}
            className="w-full py-2.5 rounded-2xl bg-violet-50/90 hover:bg-violet-100/80 text-[#4c3787] text-xs font-bold flex items-center justify-center gap-1.5 border border-violet-200 transition disabled:opacity-60"
          >
            <Zap className="w-3.5 h-3.5 text-orange-500" />
            테스트용 결제 즉시 완료 ({priceText} · 주문 생성 확인)
          </button>
        </div>

        <p className="text-[11px] text-slate-400 text-center mt-3 flex items-center justify-center gap-1 break-keep">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          {isPortoneConfigured
            ? "포트원 V2 간편결제 · 결제 즉시 전용 결과 링크 & 토큰 자동 발급"
            : "결제 즉시 전용 결과 링크가 발급되며 같은 기기에서는 재입력 없이 열람됩니다"}
        </p>
      </motion.div>
    </div>
  );
}
