"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Gift,
  Loader2,
  Lock,
  Sparkles,
  Star,
} from "lucide-react";
import {
  PhoneOtpAuthBox,
  type OtpVerifiedPayload,
} from "@/components/PhoneOtpAuthBox";
import { appendPaymentHistory } from "@/lib/client-storage";
import {
  REVIEW_SERVICE_TAGS,
  type UserOwnReview,
} from "@/lib/reviews-coupons-db";
import type { SanitizedWallet } from "@/lib/wallet-db";
import { buildWalletAuthHeaders } from "@/lib/wallet-client";

interface ReviewBoardSectionProps {
  authenticatedPhoneMasked?: string;
  defaultAuthorName?: string;
  profile?: {
    name?: string;
    birthDate?: string;
    gender?: "female" | "male";
    calendarType?: "solar" | "lunar";
    birthHour?: string;
  };
  onWalletSynced?: (wallet: SanitizedWallet, phoneMasked?: string) => void;
  onReviewSubmitted?: () => void;
  onOpenCouponModal?: () => void;
}

export function ReviewBoardSection({
  authenticatedPhoneMasked,
  defaultAuthorName,
  profile,
  onWalletSynced,
  onReviewSubmitted,
  onOpenCouponModal,
}: ReviewBoardSectionProps) {
  const [localPhoneMasked, setLocalPhoneMasked] = useState(
    authenticatedPhoneMasked || ""
  );
  const [myReviews, setMyReviews] = useState<UserOwnReview[]>([]);
  const [rewardClaimed, setRewardClaimed] = useState(false);
  const [loadingMine, setLoadingMine] = useState(false);

  const [rating, setRating] = useState(5);
  const [serviceTag, setServiceTag] = useState<string>(REVIEW_SERVICE_TAGS[0]);
  const [authorName, setAuthorName] = useState(defaultAuthorName || "");
  const [authorEdited, setAuthorEdited] = useState(false);
  const [content, setContent] = useState("");
  const [marketingAgreed, setMarketingAgreed] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const effectivePhone = authenticatedPhoneMasked || localPhoneMasked;
  const isAuthenticated = Boolean(effectivePhone);
  const displayedAuthorName = authorEdited
    ? authorName
    : authorName || defaultAuthorName || "";

  const fetchMyReviews = useCallback(async () => {
    setLoadingMine(true);
    try {
      const res = await fetch("/api/reviews?scope=mine", {
        headers: buildWalletAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        if (res.status === 401) {
          setMyReviews([]);
        }
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        reviews?: UserOwnReview[];
        rewardClaimed?: boolean;
      };
      if (data.ok) {
        setMyReviews(Array.isArray(data.reviews) ? data.reviews : []);
        setRewardClaimed(Boolean(data.rewardClaimed));
      }
    } catch {
      // ignore transient network errors on list refresh
    } finally {
      setLoadingMine(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (isAuthenticated) {
        void fetchMyReviews();
      } else {
        setMyReviews([]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, fetchMyReviews]);

  const handleVerified = (result: OtpVerifiedPayload) => {
    setLocalPhoneMasked(result.phoneMasked || "인증 완료");
    setFeedback(null);
    if (result.wallet) {
      if (result.wallet.reviewRewardClaimed) {
        setRewardClaimed(true);
      }
      onWalletSynced?.(result.wallet, result.phoneMasked);
    }
    void fetchMyReviews();
  };

  const handleSubmit = async () => {
    const cleanContent = content.trim();
    if (cleanContent.length < 10) {
      setFeedback({
        ok: false,
        message: "솔직한 후기를 10자 이상 남겨주세요.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: buildWalletAuthHeaders({
          "Content-Type": "application/json",
        }),
        credentials: "include",
        body: JSON.stringify({
          authorName:
            displayedAuthorName.trim() || defaultAuthorName || "달토회원",
          rating,
          serviceTag,
          content: cleanContent,
          marketingAgreed,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        review?: UserOwnReview;
        rewardedCoins?: number;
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
          message: data.error || "후기 저장에 실패했습니다.",
        });
        return;
      }

      if (data.review) {
        setMyReviews((prev) => [data.review!, ...prev]);
      } else {
        void fetchMyReviews();
      }

      const rewarded = data.rewardedCoins ?? 0;
      if (rewarded > 0) {
        setRewardClaimed(true);
        appendPaymentHistory({
          id: `review-reward-${Date.now()}`,
          kind: "coupon",
          title: "첫 후기 작성 감사 선물",
          amountText: `+🥕 ${rewarded}개`,
          detail: "비공개 후기 작성 최초 1회 당근 지급",
          createdAt: new Date().toLocaleString("ko-KR"),
          walletId: data.wallet?.walletId,
        });
      }

      if (data.wallet) {
        onWalletSynced?.(data.wallet, effectivePhone);
      }

      setContent("");
      setFeedback({
        ok: true,
        message:
          data.message ||
          (rewarded > 0
            ? `소중한 첫 후기 감사합니다! 당근 ${rewarded}개가 즉시 지급되었어요.`
            : "소중한 후기가 안전하게 저장되었습니다!"),
      });
      onReviewSubmitted?.();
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
    <div className="space-y-5 text-left">
      {/* 상단 비공개 후기장 & 최초 1회 당근 선물 배너 */}
      <section className="moonlight-atelier-bg rounded-[28px] p-5 sm:p-6 text-white border border-violet-300/20 shadow-[0_18px_42px_rgba(27,19,52,0.22)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold text-[#f7d78c]">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>작성자와 달토 운영자만 볼 수 있는 비밀 후기장</span>
          </div>
          {onOpenCouponModal && (
            <button
              type="button"
              onClick={onOpenCouponModal}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-3 py-1 text-[11px] font-extrabold text-white transition"
            >
              <Gift className="w-3.5 h-3.5 text-[#f7d78c]" />
              <span>초대 쿠폰 입력하기</span>
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <h2 className="font-serif text-lg sm:text-xl font-black text-white leading-snug">
            솔직한 사주 후기를 남겨주시면
            <br className="sm:hidden" />{" "}
            <span className="text-[#f7d78c]">첫 1회 당근 1개</span>를 바로 드려요
          </h2>
          <p className="text-xs sm:text-[13px] text-violet-100/90 leading-relaxed break-keep">
            사주 후기에는 개인적인 고민이 담길 수 있어 다른 이용자에게는 원문이 공개되지 않습니다. 내 솔직한 감상을 편하게 남겨주세요!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {rewardClaimed ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 px-3 py-1 text-xs font-extrabold text-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />첫 후기 당근 1개 지급 완료 (추가 후기 작성 가능)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff4e8] px-3 py-1 text-xs font-black text-[#c2410c]">
              🥕 첫 후기 등록 즉시 당근 1개 자동 지급
            </span>
          )}
        </div>
      </section>

      {/* 작성 카드 또는 휴대폰 인증 박스 */}
      {!isAuthenticated ? (
        <section className="glass-card rounded-[28px] p-5 space-y-3 border border-[#e9dff2]">
          <div className="space-y-1">
            <h3 className="font-serif text-base font-black text-[#261e3c]">
              휴대폰 인증 후 바로 후기를 남겨보세요
            </h3>
            <p className="text-xs text-[#4c435e] leading-relaxed break-keep">
              이용권(당근 1개) 적립과 내가 쓴 비공개 후기 보관을 위해 휴대폰 번호 확인이 필요합니다.
            </p>
          </div>
          <PhoneOtpAuthBox
            title="후기 보상 지급 · 내 후기 확인용 인증"
            submitLabel="인증 완료하고 후기 쓰기"
            profile={profile}
            onVerified={handleVerified}
          />
        </section>
      ) : (
        <section className="glass-card rounded-[28px] p-5 sm:p-6 space-y-4 border border-[#e9dff2]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="font-serif text-base sm:text-lg font-black text-[#261e3c]">
              내 후기 작성하기
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] text-[#047857] px-2.5 py-0.5 text-[11px] font-extrabold">
              <CheckCircle2 className="w-3 h-3" />
              {effectivePhone} 인증됨
            </span>
          </div>

          {/* 별점 선택 (1점부터 5점까지) */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#261e3c] block">
              만족도 별점
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((score) => {
                const active = score <= rating;
                return (
                  <button
                    key={score}
                    type="button"
                    onClick={() => setRating(score)}
                    aria-label={`별점 ${score}점`}
                    className="p-1 rounded-xl hover:bg-amber-50 transition"
                  >
                    <Star
                      className={`w-7 h-7 transition ${
                        active
                          ? "fill-amber-400 text-amber-400 drop-shadow-2xs"
                          : "fill-slate-100 text-slate-300"
                      }`}
                    />
                  </button>
                );
              })}
              <span className="ml-1.5 text-xs font-black text-[#925b0c]">
                {rating}.0 / 5.0
              </span>
            </div>
          </div>

          {/* 이용한 풀이 태그 */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#261e3c] block">
              어떤 풀이가 가장 인상 깊었나요?
            </label>
            <div className="flex flex-wrap gap-1.5">
              {REVIEW_SERVICE_TAGS.map((tag) => {
                const selected = serviceTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setServiceTag(tag)}
                    className={`rounded-full px-3 py-1.5 text-xs font-extrabold border transition ${
                      selected
                        ? "bg-gradient-to-r from-[#4e3a8f] to-[#6d42c7] text-white border-transparent shadow-xs"
                        : "bg-white/90 text-[#4c435e] border-[#e9dff2] hover:bg-violet-50"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 작성자 표시명 */}
          <div className="space-y-1">
            <label
              htmlFor="dalto-review-author"
              className="text-xs font-extrabold text-[#261e3c] block"
            >
              작성자 이름 (또는 닉네임)
            </label>
            <input
              id="dalto-review-author"
              type="text"
              maxLength={20}
              value={displayedAuthorName}
              onChange={(e) => {
                setAuthorEdited(true);
                setAuthorName(e.target.value);
              }}
              placeholder="예: 김민지"
              className="w-full rounded-xl bg-white border border-[#e9dff2] focus:border-[#6d42c7] focus:outline-none px-3.5 py-2.5 text-base sm:text-sm font-semibold text-[#261e3c]"
            />
            <p className="text-[11px] text-[#6a5f7d]">
              홍보 소개 시에는 첫 글자만 남기고 익명(예: 김**)으로 안전하게 마스킹됩니다.
            </p>
          </div>

          {/* 후기 내용 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="dalto-review-content"
                className="text-xs font-extrabold text-[#261e3c]"
              >
                솔직한 후기 내용 (10자 이상)
              </label>
              <span className="text-[11px] font-semibold text-[#6a5f7d] tabular-nums">
                {content.trim().length} / 1,000자
              </span>
            </div>
            <textarea
              id="dalto-review-content"
              rows={4}
              maxLength={1000}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (feedback && !feedback.ok) setFeedback(null);
              }}
              placeholder="어떤 부분이 잘 맞았는지, 기억에 남는 달토의 조언이나 위로를 편하게 적어주세요. (이 원문은 본인과 운영자만 볼 수 있어요)"
              className="w-full rounded-2xl bg-white border border-[#e9dff2] focus:border-[#6d42c7] focus:outline-none p-3.5 text-base sm:text-sm text-[#261e3c] leading-relaxed resize-none"
            />
          </div>

          {/* 홍보 활용 동의 */}
          <label className="flex items-start gap-2.5 rounded-2xl bg-[#fdf7f2] border border-[#e9dff2] p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={marketingAgreed}
              onChange={(e) => setMarketingAgreed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#6d42c7] rounded"
            />
            <span className="text-xs text-[#4c435e] leading-relaxed break-keep">
              <strong className="text-[#261e3c]">[선택] 익명 홍보 활용 동의</strong>{" "}
              — 이름과 개인정보를 가린 익명(예: 김**) 형태로 달토사주 홈 후기 슬라이더 및 소개 콘텐츠에 인용하는 것에 동의합니다.
            </span>
          </label>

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
              <span className="leading-relaxed break-keep">
                {feedback.message}
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={submitting || content.trim().length < 10}
            onClick={() => void handleSubmit()}
            className="w-full min-h-[50px] py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-sm sm:text-[15px] font-black shadow-[0_10px_24px_rgba(109,66,199,0.24)] transition disabled:opacity-45 flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>후기 등록 중...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#f7d78c]" />
                <span>
                  {rewardClaimed
                    ? "내 비공개 후기 등록하기"
                    : "후기 등록하고 🥕 당근 1개 바로 받기"}
                </span>
              </>
            )}
          </button>
        </section>
      )}

      {/* 내가 남긴 비공개 후기 목록 */}
      {isAuthenticated && (
        <section className="glass-card rounded-[28px] p-5 sm:p-6 space-y-3.5 border border-[#e9dff2]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-base font-black text-[#261e3c]">
                내가 남긴 후기
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 border border-violet-200/80 px-2.5 py-0.5 text-[11px] font-extrabold text-[#4e3a8f]">
                <Lock className="w-3 h-3" />
                나와 운영자만 열람
              </span>
            </div>
            <span className="text-xs font-bold text-[#6a5f7d]">
              총 {myReviews.length}건
            </span>
          </div>

          {loadingMine ? (
            <div className="py-8 text-center text-xs font-semibold text-[#6a5f7d] flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#6d42c7]" />
              <span>내 후기를 불러오는 중...</span>
            </div>
          ) : myReviews.length === 0 ? (
            <div className="rounded-2xl bg-[#fdf7f2] border border-[#e9dff2] p-6 text-center space-y-1">
              <p className="text-xs sm:text-sm font-extrabold text-[#261e3c]">
                아직 작성하신 후기가 없어요
              </p>
              <p className="text-xs text-[#6a5f7d] break-keep">
                위에 첫 후기를 남겨주시면 당근 1개가 즉시 지급됩니다.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {myReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl bg-white/90 border border-[#e9dff2] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-xs font-black text-amber-500 tracking-tight"
                        aria-label={`별점 ${rev.rating}점`}
                      >
                        {"★".repeat(rev.rating)}
                        {"☆".repeat(Math.max(0, 5 - rev.rating))}
                      </span>
                      <span className="rounded-full bg-[#fff4e8] border border-orange-200/80 px-2.5 py-0.5 text-[11px] font-extrabold text-[#c2410c]">
                        {rev.serviceTag}
                      </span>
                      {rev.rewardCoins > 0 && (
                        <span className="rounded-full bg-[#ecfdf5] border border-emerald-200 px-2.5 py-0.5 text-[11px] font-extrabold text-[#047857]">
                          🥕 +{rev.rewardCoins}개 지급됨
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-[#6a5f7d]">
                      {new Date(rev.createdAt).toLocaleDateString("ko-KR")}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#261e3c] leading-relaxed whitespace-pre-wrap break-keep">
                    {rev.content}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
