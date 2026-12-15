"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronUp, MessageSquareHeart, Star } from "lucide-react";
import type { PublicFeaturedReview } from "@/lib/reviews-coupons-db";

interface HomeReviewMarqueeProps {
  onWriteReview: () => void;
  isBoardOpen?: boolean;
  refreshKey?: number;
}

export function HomeReviewMarquee({
  onWriteReview,
  isBoardOpen = false,
  refreshKey = 0,
}: HomeReviewMarqueeProps) {
  const [reviews, setReviews] = useState<PublicFeaturedReview[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const url =
          refreshKey > 0
            ? `/api/reviews?scope=featured&limit=24&r=${refreshKey}`
            : "/api/reviews?scope=featured&limit=24";
        const res = await fetch(
          url,
          refreshKey > 0 ? { cache: "no-store" } : undefined
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          reviews?: PublicFeaturedReview[];
        };
        if (active && data.ok && Array.isArray(data.reviews)) {
          setReviews(data.reviews);
        }
      } catch {
        // silent fallback on home marquee
      } finally {
        if (active) setLoaded(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshKey]);

  // Repeat base items so each half-track has at least 6 cards for seamless -50% infinite sliding
  const marqueeLoopItems = useMemo(() => {
    if (reviews.length === 0) return [];
    const halfTrack: Array<{
      item: PublicFeaturedReview;
      key: string;
      isClone: boolean;
    }> = [];
    const minCardsPerHalf = 6;
    const repeats = Math.max(1, Math.ceil(minCardsPerHalf / reviews.length));
    for (let r = 0; r < repeats; r += 1) {
      for (const item of reviews) {
        halfTrack.push({ item, key: `h1-${r}-${item.id}`, isClone: false });
      }
    }
    const cloneHalf = halfTrack.map((entry, idx) => ({
      item: entry.item,
      key: `h2-${idx}-${entry.item.id}`,
      isClone: true,
    }));
    return [...halfTrack, ...cloneHalf];
  }, [reviews]);

  return (
    <section
      aria-label="달토사주 이용자 후기"
      className="glass-card rounded-[28px] py-5 border border-[#e9dff2] overflow-hidden space-y-4 text-left"
    >
      <div className="px-5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className="inline-flex items-center gap-0.5 text-amber-400"
              aria-hidden="true"
            >
              {[1, 2, 3, 4, 5].map((i) => (
                <Star
                  key={i}
                  className="w-3.5 h-3.5 fill-amber-400 text-amber-400"
                />
              ))}
            </span>
            <span className="text-[11px] font-extrabold text-[#925b0c]">
              실제 이용자 후기
            </span>
          </div>
          <h2 className="font-serif text-base sm:text-lg font-black text-[#261e3c]">
            달토를 먼저 만나본 분들의 이야기
          </h2>
        </div>

        <button
          type="button"
          onClick={onWriteReview}
          aria-expanded={isBoardOpen}
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-[#fff4e8] hover:bg-orange-100/80 border border-orange-200/80 px-3.5 py-1.5 text-xs font-black text-[#c2410c] transition shrink-0"
        >
          {isBoardOpen ? (
            <>
              <span>후기 작성창 접기</span>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            </>
          ) : (
            <>
              <span>후기 쓰고 🥕 당근 받기</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </>
          )}
        </button>
      </div>

      {!loaded && reviews.length === 0 ? (
        <div className="px-5" aria-busy="true" aria-live="polite">
          <div className="h-[118px] rounded-2xl bg-gradient-to-r from-[#fdf7f2] via-[#f8f1fb] to-[#fff4e8] border border-[#e9dff2] animate-pulse" />
        </div>
      ) : reviews.length === 0 ? (
        <div className="px-5">
          <div className="rounded-2xl bg-gradient-to-r from-[#fdf7f2] via-[#f8f1fb] to-[#fff4e8] border border-[#e9dff2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <MessageSquareHeart className="w-5 h-5 text-[#b54872] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-black text-[#261e3c]">
                  첫 솔직 후기를 남기면 당근 1개를 바로 선물해 드려요
                </p>
                <p className="text-xs text-[#4c435e] break-keep">
                  작성하신 후기 원문은 본인과 운영자만 볼 수 있어 안심하고 남기실 수 있어요.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onWriteReview}
              className="shrink-0 inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white px-4 py-2 text-xs font-black shadow-xs transition hover:brightness-105"
            >
              <span>후기 남기기</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="relative w-full overflow-hidden">
          {/* 좌우 소프트 페이드 마스크 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 sm:w-10 bg-gradient-to-r from-[#fffcf9] to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 sm:w-10 bg-gradient-to-l from-[#fffcf9] to-transparent"
          />

          <div className="animate-marquee dalto-review-marquee gap-3 px-3 py-1">
            {marqueeLoopItems.map(({ item, key, isClone }) => (
              <article
                key={key}
                aria-hidden={isClone || undefined}
                tabIndex={isClone ? -1 : 0}
                role={isClone ? undefined : "button"}
                onClick={onWriteReview}
                onKeyDown={
                  isClone
                    ? undefined
                    : (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onWriteReview();
                        }
                      }
                }
                className="w-[265px] sm:w-[295px] shrink-0 rounded-2xl bg-white/95 border border-[#e9dff2] shadow-[0_8px_22px_-10px_rgba(78,58,143,0.14)] p-4 flex flex-col justify-between gap-2.5 cursor-pointer hover:border-[#6d42c7]/40 transition"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-0.5 text-amber-400"
                      aria-label={`별점 ${item.rating}점`}
                    >
                      {[1, 2, 3, 4, 5].map((starIdx) => (
                        <Star
                          key={starIdx}
                          className={`w-3.5 h-3.5 ${
                            starIdx <= item.rating
                              ? "fill-amber-400 text-amber-400"
                              : "fill-slate-100 text-slate-200"
                          }`}
                        />
                      ))}
                    </span>
                    <span className="rounded-full bg-[#fff4e8] border border-orange-200/80 px-2.5 py-0.5 text-[10px] font-extrabold text-[#c2410c] truncate max-w-[130px]">
                      {item.serviceTag}
                    </span>
                  </div>

                  <p className="text-xs sm:text-[13px] text-[#261e3c] leading-relaxed line-clamp-3 break-keep">
                    “{item.excerpt}”
                  </p>
                </div>

                <div className="flex items-center justify-between text-[11px] font-bold text-[#6a5f7d] pt-1 border-t border-violet-100/70">
                  <span className="text-[#4c435e] font-extrabold">
                    {item.publicAuthor} 님
                  </span>
                  {item.createdDate && <span>{item.createdDate}</span>}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
