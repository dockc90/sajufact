"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
  Ticket,
} from "lucide-react";
import {
  PhoneOtpAuthBox,
  type OtpVerifiedPayload,
} from "@/components/PhoneOtpAuthBox";
import { appendPaymentHistory } from "@/lib/client-storage";
import type { SanitizedWallet } from "@/lib/wallet-db";
import { buildWalletAuthHeaders } from "@/lib/wallet-client";

interface CouponRedeemPanelProps {
  authenticatedPhoneMasked?: string;
  profile?: {
    name?: string;
    birthDate?: string;
    gender?: "female" | "male";
    calendarType?: "solar" | "lunar";
    birthHour?: string;
  };
  onWalletSynced?: (wallet: SanitizedWallet, phoneMasked?: string) => void;
  onSuccessAction?: () => void;
  successActionLabel?: string;
}

export function CouponRedeemPanel({
  authenticatedPhoneMasked,
  profile,
  onWalletSynced,
  onSuccessAction,
  successActionLabel,
}: CouponRedeemPanelProps) {
  const [localPhoneMasked, setLocalPhoneMasked] = useState(
    authenticatedPhoneMasked || ""
  );
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
    creditedCoins?: number;
  } | null>(null);

  const effectivePhone = authenticatedPhoneMasked || localPhoneMasked;
  const isAuthenticated = Boolean(effectivePhone);

  const handleVerified = (result: OtpVerifiedPayload) => {
    setLocalPhoneMasked(result.phoneMasked || "인증 완료");
    setFeedback(null);
    if (result.wallet) {
      onWalletSynced?.(result.wallet, result.phoneMasked);
    }
  };

  const handleRedeem = async () => {
    const trimmed = code.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/coupons/redeem", {
        method: "POST",
        headers: buildWalletAuthHeaders({
          "Content-Type": "application/json",
        }),
        credentials: "include",
        body: JSON.stringify({ code: trimmed }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        couponCode?: string;
        creditedCoins?: number;
        wallet?: SanitizedWallet;
        message?: string;
        error?: string;
        requiresPhoneAuth?: boolean;
      };

      if (!res.ok || !data.ok) {
        if (data.requiresPhoneAuth) {
          setLocalPhoneMasked("");
        }
        setFeedback({
          ok: false,
          message: data.error || "쿠폰 등록에 실패했습니다.",
        });
        return;
      }

      const credited = data.creditedCoins ?? 3;
      const normalizedCode = data.couponCode || trimmed.toUpperCase();

      appendPaymentHistory({
        id: `coupon-${Date.now()}`,
        kind: "coupon",
        title: `쿠폰 등록 (${normalizedCode})`,
        amountText: `+🥕 ${credited}개`,
        detail: `이벤트 쿠폰 당근 ${credited}개 적립`,
        createdAt: new Date().toLocaleString("ko-KR"),
        walletId: data.wallet?.walletId,
      });

      if (data.wallet) {
        onWalletSynced?.(data.wallet, effectivePhone);
      }

      setCode("");
      setFeedback({
        ok: true,
        creditedCoins: credited,
        message:
          data.message || `쿠폰 등록 완료! 당근 ${credited}개가 지급되었어요.`,
      });
    } catch {
      setFeedback({
        ok: false,
        message: "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 text-left">
      <div className="moonlight-atelier-bg rounded-2xl p-4 text-white border border-violet-300/20 space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#f7d78c]">
            <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
            달토 초대 쿠폰
          </span>
        </div>
        <p className="font-serif text-sm sm:text-[15px] font-black text-white">
          선물받은 쿠폰 코드를 입력하고 당근을 받으세요
        </p>
        <p className="text-xs text-violet-100/90 leading-relaxed break-keep">
          대소문자 구분 없이 입력하면 내 휴대폰 당근 지갑으로 이용권(당근)이 즉시 지급됩니다. (쿠폰당 1인 1회)
        </p>
      </div>

      {!isAuthenticated ? (
        <div className="space-y-2.5">
          <div className="rounded-2xl bg-[#fff4e8] border border-orange-200/80 px-3.5 py-2.5 text-xs font-bold text-[#925b0c] break-keep">
            당근을 안전하게 적립하고 보관하기 위해 먼저 휴대폰 번호 인증(10초)을 완료해 주세요.
          </div>
          <PhoneOtpAuthBox
            title="쿠폰 적립용 휴대폰 번호 인증"
            submitLabel="인증 완료하고 쿠폰 입력하기"
            compact
            profile={profile}
            onVerified={handleVerified}
          />
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-4 space-y-3.5 border border-[#e9dff2]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-[#261e3c]">
              쿠폰 코드 입력
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] text-[#047857] px-2.5 py-0.5 text-[11px] font-extrabold">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              {effectivePhone} 지갑 연결됨
            </span>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                if (feedback && !feedback.ok) setFeedback(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleRedeem();
                }
              }}
              placeholder="쿠폰 코드 입력 (예: dalto2027)"
              maxLength={32}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              className="w-full rounded-xl bg-white border border-violet-200 px-3.5 py-3 text-base sm:text-sm font-black text-[#261e3c] uppercase tracking-wider focus:outline-none focus:border-[#6d42c7]"
            />
          </div>

          {feedback && (
            <div
              role="status"
              className={`rounded-2xl px-3.5 py-3 text-xs font-extrabold border flex items-start gap-2 ${
                feedback.ok
                  ? "bg-[#ecfdf5] border-emerald-200 text-[#047857]"
                  : "bg-[#fff1f2] border-rose-200 text-[#be123c]"
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="space-y-2 min-w-0 flex-1">
                <p className="leading-relaxed break-keep">{feedback.message}</p>
                {feedback.ok && onSuccessAction && (
                  <button
                    type="button"
                    onClick={onSuccessAction}
                    className="inline-flex items-center gap-1 rounded-full bg-[#047857] hover:brightness-105 text-white px-3 py-1.5 text-[11px] font-black transition"
                  >
                    <Sparkles className="w-3 h-3" />
                    {successActionLabel || "사주 보러 가기"}
                  </button>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={!code.trim() || submitting}
            onClick={() => void handleRedeem()}
            className="w-full min-h-[48px] py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-sm font-black shadow-md transition disabled:opacity-45 flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>쿠폰 확인 중...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#f7d78c]" />
                <span>쿠폰 등록하고 당근 받기</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
