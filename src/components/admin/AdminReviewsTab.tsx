"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import {
  formatPromoReviewCaption,
  REVIEW_SERVICE_TAGS,
  type AdminReviewRecord,
} from "@/lib/reviews-coupons-db";

interface AdminReviewsTabProps {
  onToast: (msg: string) => void;
  onUnauthorized: () => void;
}

interface ReviewEditDraft {
  publicAuthor: string;
  publicExcerpt: string;
  adminMemo: string;
}

export function AdminReviewsTab({
  onToast,
  onUnauthorized,
}: AdminReviewsTabProps) {
  const [reviews, setReviews] = useState<AdminReviewRecord[]>([]);
  const [schemaReady, setSchemaReady] = useState(true);
  const [loading, setLoading] = useState(true);

  const [filter, setFilter] = useState<"all" | "featured" | "agreed">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, ReviewEditDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // 관리자 수동 후기 등록 폼 (카톡 등으로 받은 지인 실제 후기 추가용)
  const [manualOpen, setManualOpen] = useState(false);
  const [manualAuthor, setManualAuthor] = useState("");
  const [manualPublicAuthor, setManualPublicAuthor] = useState("");
  const [manualRating, setManualRating] = useState(5);
  const [manualTag, setManualTag] = useState<string>(REVIEW_SERVICE_TAGS[0]);
  const [manualContent, setManualContent] = useState("");
  const [creatingManual, setCreatingManual] = useState(false);

  const syncDrafts = (items: AdminReviewRecord[]) => {
    const next: Record<string, ReviewEditDraft> = {};
    for (const r of items) {
      next[r.id] = {
        publicAuthor: r.publicAuthor,
        publicExcerpt: r.publicExcerpt || "",
        adminMemo: r.adminMemo || "",
      };
    }
    setDrafts(next);
  };

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/reviews", {
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        reviews?: AdminReviewRecord[];
        schemaReady?: boolean;
      };
      if (data.ok) {
        const list = Array.isArray(data.reviews) ? data.reviews : [];
        setReviews(list);
        setSchemaReady(data.schemaReady !== false);
        syncDrafts(list);
      }
    } catch {
      onToast("후기 목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [onToast, onUnauthorized]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadReviews();
    });
  }, [loadReviews]);

  const stats = useMemo(() => {
    const total = reviews.length;
    const featured = reviews.filter((r) => r.isFeatured).length;
    const agreed = reviews.filter((r) => r.marketingAgreed).length;
    const avg =
      total > 0
        ? (reviews.reduce((acc, r) => acc + r.rating, 0) / total).toFixed(1)
        : "0.0";
    return { total, featured, agreed, avg };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (filter === "featured" && !r.isFeatured) return false;
      if (filter === "agreed" && !r.marketingAgreed) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          r.authorName.toLowerCase().includes(q) ||
          r.publicAuthor.toLowerCase().includes(q) ||
          r.content.toLowerCase().includes(q) ||
          r.serviceTag.toLowerCase().includes(q) ||
          (r.phoneFormatted || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reviews, filter, searchQuery]);

  const handleToggleFeatured = async (item: AdminReviewRecord) => {
    const nextFeatured = !item.isFeatured;
    setSavingId(item.id);
    try {
      const res = await fetch(
        `/api/admin/reviews/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ isFeatured: nextFeatured }),
        }
      );
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        review?: AdminReviewRecord;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onToast(data.error || "슬라이더 노출 상태 변경에 실패했습니다.");
        return;
      }
      setReviews((prev) =>
        prev.map((r) =>
          r.id === item.id ? { ...r, isFeatured: nextFeatured } : r
        )
      );
      onToast(
        nextFeatured
          ? "홈 하단 별점 슬라이더에 노출(ON)되었습니다!"
          : "홈 하단 슬라이더에서 숨김(OFF) 처리되었습니다."
      );
    } catch {
      onToast("네트워크 오류가 발생했습니다.");
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveDraft = async (item: AdminReviewRecord) => {
    const draft = drafts[item.id];
    if (!draft) return;

    setSavingId(item.id);
    try {
      const res = await fetch(
        `/api/admin/reviews/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            publicAuthor: draft.publicAuthor.trim(),
            publicExcerpt: draft.publicExcerpt.trim() || null,
            adminMemo: draft.adminMemo.trim() || null,
          }),
        }
      );
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        review?: AdminReviewRecord;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onToast(data.error || "노출 문구 저장에 실패했습니다.");
        return;
      }
      if (data.review) {
        setReviews((prev) =>
          prev.map((r) => (r.id === item.id ? data.review! : r))
        );
      }
      onToast("슬라이더·홍보 노출 문구가 저장되었습니다.");
    } catch {
      onToast("네트워크 오류로 저장하지 못했습니다.");
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateManual = async () => {
    if (manualContent.trim().length < 5) {
      onToast("후기 내용을 5자 이상 입력해 주세요.");
      return;
    }
    setCreatingManual(true);
    try {
      const res = await fetch("/api/admin/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          authorName: manualAuthor.trim() || "지인 후기",
          publicAuthor: manualPublicAuthor.trim() || undefined,
          rating: manualRating,
          serviceTag: manualTag,
          content: manualContent.trim(),
          isFeatured: true,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onToast(data.error || "후기 등록에 실패했습니다.");
        return;
      }
      onToast("홈 슬라이더 노출 후기가 추가되었습니다!");
      setManualAuthor("");
      setManualPublicAuthor("");
      setManualContent("");
      setManualOpen(false);
      await loadReviews();
    } catch {
      onToast("네트워크 오류가 발생했습니다.");
    } finally {
      setCreatingManual(false);
    }
  };

  const handleDeleteManual = async (id: string) => {
    if (!window.confirm("이 후기 카드를 삭제하시겠습니까?")) return;
    setSavingId(id);
    try {
      const res = await fetch(`/api/admin/reviews/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (res.ok && data.ok !== false) {
        setReviews((prev) => prev.filter((r) => r.id !== id));
        onToast("후기 카드가 삭제되었습니다.");
      } else {
        onToast(data.error || "삭제에 실패했습니다.");
      }
    } catch {
      onToast("네트워크 오류로 삭제에 실패했습니다.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5 text-left">
      {!schemaReady && (
        <div className="rounded-3xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <div className="space-y-1">
            <p className="font-black">
              후기 테이블 DB 마이그레이션 적용이 필요합니다
            </p>
            <p className="leading-relaxed">
              Supabase SQL Editor에서{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                supabase/migrations/20261215160000_reviews_and_coupons.sql
              </code>{" "}
              파일을 실행해 주세요.
            </p>
          </div>
        </div>
      )}

      {/* 상단 통계 요약 + 수동 추가 버튼 */}
      <section className="glass-card rounded-3xl p-5 border border-[#e9dff2] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-serif text-base font-black text-[#261e3c]">
              비공개 수집 후기 · 홈 하단 슬라이더 관리
            </h2>
            <p className="text-xs text-[#4c435e]">
              이용자가 남긴 비공개 후기를 모아 보고, <strong>홈 슬라이더 노출 ON</strong>으로 켠 후기만 익명 별 5개 카드로 홈 하단에서 자동 슬라이딩됩니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setManualOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-3.5 py-1.5 text-xs font-black text-white shadow-xs hover:brightness-105 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              지인·홍보 후기 직접 추가
            </button>
            <button
              type="button"
              onClick={() => void loadReviews()}
              className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white px-3 py-1.5 text-xs font-bold text-[#4e3a8f] hover:bg-violet-50 transition"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              새로고침
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/90 border border-violet-100 p-3">
            <p className="text-[11px] font-bold text-slate-500">총 수집 후기</p>
            <p className="mt-0.5 text-lg font-black text-[#261e3c]">
              {stats.total}건
            </p>
          </div>
          <div className="rounded-2xl bg-[#fff4e8] border border-orange-200/80 p-3">
            <p className="text-[11px] font-bold text-[#925b0c]">평균 만족도</p>
            <p className="mt-0.5 text-lg font-black text-[#c2410c]">
              ★ {stats.avg} / 5.0
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-3">
            <p className="text-[11px] font-bold text-[#047857]">
              홈 슬라이더 노출중
            </p>
            <p className="mt-0.5 text-lg font-black text-[#047857]">
              {stats.featured}건
            </p>
          </div>
          <div className="rounded-2xl bg-violet-50/80 border border-violet-200 p-3">
            <p className="text-[11px] font-bold text-[#4e3a8f]">
              홍보 활용 동의
            </p>
            <p className="mt-0.5 text-lg font-black text-[#4e3a8f]">
              {stats.agreed}건
            </p>
          </div>
        </div>

        {manualOpen && (
          <div className="rounded-2xl bg-[#fdf7f2] border border-orange-200/80 p-4 space-y-3">
            <p className="text-xs font-black text-[#261e3c]">
              카톡·DM 등으로 전달받은 실제 지인 후기를 홈 슬라이더에 바로 추가합니다
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={manualAuthor}
                onChange={(e) => setManualAuthor(e.target.value)}
                placeholder="관리용 작성자 메모 (예: 카톡 지인 민지)"
                className="rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-[#261e3c]"
              />
              <input
                type="text"
                value={manualPublicAuthor}
                onChange={(e) => setManualPublicAuthor(e.target.value)}
                placeholder="홈 노출 익명 표기 (비워두면 자동 김**)"
                className="rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-[#261e3c]"
              />
              <div className="flex items-center gap-2">
                <select
                  value={manualTag}
                  onChange={(e) => setManualTag(e.target.value)}
                  className="flex-1 rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-bold text-[#261e3c]"
                >
                  {REVIEW_SERVICE_TAGS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  value={manualRating}
                  onChange={(e) => setManualRating(Number(e.target.value))}
                  className="rounded-xl border border-violet-200 bg-white px-2.5 py-2 text-xs font-black text-amber-600"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      ★ {n}점
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <textarea
              rows={3}
              value={manualContent}
              onChange={(e) => setManualContent(e.target.value)}
              placeholder="홈 하단 슬라이더에 노출할 후기 내용을 입력해 주세요."
              className="w-full rounded-2xl border border-violet-200 bg-white p-3 text-xs text-[#261e3c] leading-relaxed resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600"
              >
                취소
              </button>
              <button
                type="button"
                disabled={creatingManual}
                onClick={() => void handleCreateManual()}
                className="rounded-xl bg-[#4e3a8f] px-4 py-1.5 text-xs font-black text-white disabled:opacity-50"
              >
                {creatingManual ? "추가 중..." : "홈 슬라이더에 바로 등록"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 필터 바 & 검색 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "all", label: `전체 (${stats.total})` },
              { key: "featured", label: `홈 슬라이더 노출중 (${stats.featured})` },
              { key: "agreed", label: `홍보 동의 (${stats.agreed})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === tab.key
                  ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white"
                  : "border border-violet-200/80 bg-white/85 text-slate-600 hover:bg-violet-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="작성자·연락처·내용 검색"
            className="w-full rounded-full border border-violet-200 bg-white pl-8 pr-3.5 py-1.5 text-xs font-semibold text-[#261e3c]"
          />
        </div>
      </div>

      {/* 후기 목록 */}
      {loading && reviews.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center text-xs font-semibold text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-[#6d42c7]" />
          후기를 불러오는 중입니다...
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-500">
          해당 조건의 후기가 없습니다.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReviews.map((item) => {
            const draft = drafts[item.id] || {
              publicAuthor: item.publicAuthor,
              publicExcerpt: item.publicExcerpt || "",
              adminMemo: item.adminMemo || "",
            };
            const isBusy = savingId === item.id;

            return (
              <div
                key={item.id}
                className={`glass-card rounded-3xl p-5 border space-y-3.5 ${
                  item.isFeatured
                    ? "border-emerald-300 shadow-[0_10px_28px_rgba(4,120,87,0.08)]"
                    : "border-[#e9dff2]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-0.5 text-amber-400">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-3.5 w-3.5 ${
                            s <= item.rating
                              ? "fill-amber-400 text-amber-400"
                              : "fill-slate-100 text-slate-200"
                          }`}
                        />
                      ))}
                    </span>
                    <span className="rounded-full bg-[#fff4e8] border border-orange-200/80 px-2.5 py-0.5 text-[11px] font-extrabold text-[#c2410c]">
                      {item.serviceTag}
                    </span>
                    {item.rewardCoins > 0 && (
                      <span className="rounded-full bg-violet-50 border border-violet-200 px-2.5 py-0.5 text-[11px] font-extrabold text-[#4e3a8f]">
                        🥕 첫 후기 +{item.rewardCoins}개 지급
                      </span>
                    )}
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        item.marketingAgreed
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-slate-100 text-slate-500"
                      }`}
                    >
                      {item.marketingAgreed ? "홍보 동의" : "홍보 미동의"}
                    </span>
                    <span className="text-xs text-slate-400">
                      {new Date(item.createdAt).toLocaleString("ko-KR")}
                    </span>
                  </div>

                  <div className="text-xs text-slate-500 sm:text-right space-y-0.5">
                    <div className="font-extrabold text-[#261e3c]">
                      작성자 원문명: {item.authorName}
                    </div>
                    {item.phoneFormatted && (
                      <div className="font-semibold text-slate-600 tabular-nums">
                        연락처: {item.phoneFormatted}
                      </div>
                    )}
                    <div className="font-mono text-[11px] text-slate-400">
                      {item.walletId}
                    </div>
                  </div>
                </div>

                {/* 비공개 원문 */}
                <div className="rounded-2xl bg-white/90 border border-violet-100 p-3.5">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#261e3c]">
                    {item.content}
                  </p>
                </div>

                {/* 홈 슬라이더 & 인스타 홍보 큐레이션 제어 */}
                <div className="rounded-2xl bg-[#fdf7f2] border border-[#e9dff2] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#261e3c]">
                      홈 하단 별 5개 슬라이더 · 홍보 노출 설정
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const caption = formatPromoReviewCaption({
                            rating: item.rating,
                            serviceTag: item.serviceTag,
                            publicAuthor:
                              draft.publicAuthor.trim() || item.publicAuthor,
                            publicExcerpt:
                              draft.publicExcerpt.trim() || item.publicExcerpt,
                            content: item.content,
                          });
                          navigator.clipboard
                            ?.writeText(caption)
                            .catch(() => {});
                          setCopiedId(item.id);
                          setTimeout(() => setCopiedId(null), 1800);
                          onToast("홍보·인스타용 후기 문구가 복사되었습니다!");
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white px-3 py-1 text-[11px] font-extrabold text-[#4e3a8f] hover:bg-violet-50 transition"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            복사됨
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            홍보·인스타 문구 복사
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={
                          isBusy || (!item.isFeatured && !item.marketingAgreed)
                        }
                        title={
                          !item.marketingAgreed
                            ? "작성자가 홍보 활용에 동의하지 않은 후기입니다"
                            : undefined
                        }
                        onClick={() => void handleToggleFeatured(item)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-black border transition disabled:opacity-45 disabled:cursor-not-allowed ${
                          item.isFeatured
                            ? "border-emerald-300 bg-emerald-600 text-white hover:bg-emerald-700"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-violet-50"
                        }`}
                      >
                        {item.isFeatured ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            홈 슬라이더 노출중 (ON)
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            홈 슬라이더 숨김 (OFF)
                          </>
                        )}
                      </button>

                      {item.walletId === "admin_manual" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteManual(item.id)}
                          title="수동 등록 카드 삭제"
                          className="inline-flex items-center justify-center rounded-full border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-3 space-y-1">
                      <label className="text-[11px] font-bold text-[#4c435e] block">
                        노출용 익명 표기
                      </label>
                      <input
                        type="text"
                        value={draft.publicAuthor}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: {
                              ...draft,
                              publicAuthor: e.target.value,
                            },
                          }))
                        }
                        placeholder="예: 김**"
                        className="w-full rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-bold text-[#261e3c]"
                      />
                    </div>

                    <div className="sm:col-span-7 space-y-1">
                      <label className="text-[11px] font-bold text-[#4c435e] block">
                        슬라이더·홍보 다듬은 문구 (비워두면 원문 사용)
                      </label>
                      <input
                        type="text"
                        value={draft.publicExcerpt}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: {
                              ...draft,
                              publicExcerpt: e.target.value,
                            },
                          }))
                        }
                        placeholder="개인정보를 가리거나 핵심 한두 문장으로 다듬을 때 입력해 주세요."
                        className="w-full rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#261e3c]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveDraft(item)}
                        className="w-full rounded-xl bg-[#4e3a8f] hover:bg-[#3d2c73] py-1.5 px-3 text-xs font-black text-white transition disabled:opacity-50"
                      >
                        문구 저장
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
