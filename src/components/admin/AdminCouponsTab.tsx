"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Search,
  Ticket,
  Users,
} from "lucide-react";
import type { AdminCouponRecord } from "@/lib/reviews-coupons-db";

interface AdminCouponsTabProps {
  onToast: (msg: string) => void;
  onUnauthorized: () => void;
  onJumpToWallet?: (walletSearch: string) => void;
}

interface CouponDraft {
  label: string;
  rewardCoins: string;
  maxUses: string;
  unlimited: boolean;
}

export function AdminCouponsTab({
  onToast,
  onUnauthorized,
  onJumpToWallet,
}: AdminCouponsTabProps) {
  const [coupons, setCoupons] = useState<AdminCouponRecord[]>([]);
  const [schemaReady, setSchemaReady] = useState(true);
  const [loading, setLoading] = useState(true);

  // 신규 쿠폰 추가 폼 상태
  const [newCode, setNewCode] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newRewardCoins, setNewRewardCoins] = useState("3");
  const [newMaxUses, setNewMaxUses] = useState("30");
  const [newUnlimited, setNewUnlimited] = useState(false);
  const [creating, setCreating] = useState(false);

  // 기존 쿠폰 수정 드래프트 & 펼침 상태
  const [drafts, setDrafts] = useState<Record<string, CouponDraft>>({});
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [expandedCode, setExpandedCode] = useState<string | null>("DALTO2027");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [redemptionQueries, setRedemptionQueries] = useState<
    Record<string, string>
  >({});

  const syncDraftsFromCoupons = (list: AdminCouponRecord[]) => {
    const next: Record<string, CouponDraft> = {};
    for (const c of list) {
      next[c.code] = {
        label: c.label,
        rewardCoins: String(c.rewardCoins),
        maxUses: c.maxUses === null ? "30" : String(c.maxUses),
        unlimited: c.maxUses === null,
      };
    }
    setDrafts(next);
  };

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/coupons", {
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        coupons?: AdminCouponRecord[];
        schemaReady?: boolean;
      };
      if (data.ok) {
        const list = Array.isArray(data.coupons) ? data.coupons : [];
        setCoupons(list);
        setSchemaReady(data.schemaReady !== false);
        syncDraftsFromCoupons(list);
      }
    } catch {
      onToast("쿠폰 목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [onToast, onUnauthorized]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadCoupons();
    });
  }, [loadCoupons]);

  const handleCreateCoupon = async () => {
    const cleanCode = newCode.trim().toUpperCase();
    if (!cleanCode) {
      onToast("쿠폰 코드를 입력해 주세요.");
      return;
    }
    const reward = Math.max(1, Math.min(100, Number(newRewardCoins) || 3));
    const maxUses = newUnlimited
      ? null
      : Math.max(0, Math.trunc(Number(newMaxUses) || 0));

    setCreating(true);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          code: cleanCode,
          label: newLabel.trim() || `${cleanCode} 이벤트 쿠폰`,
          rewardCoins: reward,
          maxUses,
          isActive: true,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onToast(data.error || "쿠폰 생성에 실패했습니다.");
        return;
      }

      onToast(`새 쿠폰(${cleanCode})이 추가되었습니다!`);
      setNewCode("");
      setNewLabel("");
      setNewRewardCoins("3");
      setNewMaxUses("30");
      setNewUnlimited(false);
      setExpandedCode(cleanCode);
      await loadCoupons();
    } catch {
      onToast("네트워크 오류로 쿠폰을 생성하지 못했습니다.");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (coupon: AdminCouponRecord) => {
    const nextActive = !coupon.isActive;
    setSavingCode(coupon.code);
    try {
      const res = await fetch(
        `/api/admin/coupons/${encodeURIComponent(coupon.code)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ isActive: nextActive }),
        }
      );
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onToast(data.error || "쿠폰 상태 변경에 실패했습니다.");
        return;
      }
      setCoupons((prev) =>
        prev.map((c) =>
          c.code === coupon.code ? { ...c, isActive: nextActive } : c
        )
      );
      onToast(
        `${coupon.code} 쿠폰이 ${nextActive ? "활성화(ON)" : "중지(OFF)"}되었습니다.`
      );
    } catch {
      onToast("네트워크 오류가 발생했습니다.");
    } finally {
      setSavingCode(null);
    }
  };

  const handleSaveDraft = async (code: string) => {
    const draft = drafts[code];
    if (!draft) return;

    const rewardCoins = Math.max(
      1,
      Math.min(100, Math.trunc(Number(draft.rewardCoins) || 1))
    );
    const maxUses = draft.unlimited
      ? null
      : Math.max(0, Math.trunc(Number(draft.maxUses) || 0));

    setSavingCode(code);
    try {
      const res = await fetch(`/api/admin/coupons/${encodeURIComponent(code)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          label: draft.label.trim(),
          rewardCoins,
          maxUses,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onToast(data.error || "쿠폰 설정 저장에 실패했습니다.");
        return;
      }
      onToast(
        `${code} 쿠폰 설정 저장 완료 (지급 🥕 ${rewardCoins}개 · 한도 ${
          maxUses === null ? "무제한" : `${maxUses}명`
        })`
      );
      await loadCoupons();
    } catch {
      onToast("네트워크 오류로 저장하지 못했습니다.");
    } finally {
      setSavingCode(null);
    }
  };

  return (
    <div className="space-y-5 text-left">
      {!schemaReady && (
        <div className="rounded-3xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <div className="space-y-1">
            <p className="font-black">
              쿠폰 테이블 DB 마이그레이션 적용이 필요합니다
            </p>
            <p className="leading-relaxed">
              Supabase SQL Editor에서{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                supabase/migrations/20261215160000_reviews_and_coupons.sql
              </code>{" "}
              파일을 실행하면 기본 쿠폰 <strong>DALTO2027</strong>(당근 3개 지급)이 즉시 활성화됩니다.
            </p>
          </div>
        </div>
      )}

      {/* 새 쿠폰 만들기 카드 */}
      <section className="glass-card rounded-3xl p-5 border border-[#e9dff2] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-black text-[#261e3c] flex items-center gap-1.5">
              <Ticket className="h-4 w-4 text-[#6d42c7]" />새 쿠폰 추가하기
            </h2>
            <p className="text-xs text-[#4c435e] mt-0.5">
              이용자가 대소문자 구분 없이 입력하면 지정한 당근이 즉시 지급됩니다. (쿠폰당 1인 1회)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadCoupons()}
            className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white px-3 py-1.5 text-xs font-bold text-[#4e3a8f] hover:bg-violet-50 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            새로고침
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3 space-y-1">
            <label className="text-[11px] font-extrabold text-[#261e3c] block">
              쿠폰 코드 (영문·숫자)
            </label>
            <input
              type="text"
              value={newCode}
              maxLength={32}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              placeholder="예: FRIEND2027"
              className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-black uppercase tracking-wider text-[#261e3c] focus:outline-none focus:border-[#6d42c7]"
            />
          </div>

          <div className="sm:col-span-4 space-y-1">
            <label className="text-[11px] font-extrabold text-[#261e3c] block">
              쿠폰 이름 · 메모
            </label>
            <input
              type="text"
              value={newLabel}
              maxLength={80}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="예: 지인 초대 후기 이벤트"
              className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-[#261e3c] focus:outline-none focus:border-[#6d42c7]"
            />
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="text-[11px] font-extrabold text-[#261e3c] block">
              지급 당근 수
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={newRewardCoins}
              onChange={(e) => setNewRewardCoins(e.target.value)}
              className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-black text-[#c2410c] focus:outline-none focus:border-[#6d42c7]"
            />
          </div>

          <div className="sm:col-span-3 space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-extrabold text-[#261e3c]">
                총 사용 가능 수량
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6d42c7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newUnlimited}
                  onChange={(e) => setNewUnlimited(e.target.checked)}
                  className="accent-[#6d42c7]"
                />
                무제한
              </label>
            </div>
            <input
              type="number"
              min={0}
              disabled={newUnlimited}
              value={newUnlimited ? "" : newMaxUses}
              placeholder={newUnlimited ? "제한 없음" : "예: 30"}
              onChange={(e) => setNewMaxUses(e.target.value)}
              className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-bold text-[#261e3c] disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-[#6d42c7]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={creating || !newCode.trim()}
            onClick={() => void handleCreateCoupon()}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-4 py-2.5 text-xs font-black text-white shadow-xs hover:brightness-105 transition disabled:opacity-45"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            쿠폰 추가하기
          </button>
        </div>
      </section>

      {/* 쿠폰 목록 및 실시간 제어 */}
      {loading && coupons.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center text-xs font-semibold text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-[#6d42c7]" />
          쿠폰 목록을 불러오는 중입니다...
        </div>
      ) : coupons.length === 0 ? (
        <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-500">
          등록된 쿠폰이 없습니다. 위에서 쿠폰(예: DALTO2027)을 추가해 주세요.
        </div>
      ) : (
        <div className="space-y-4">
          {coupons.map((coupon) => {
            const draft = drafts[coupon.code] || {
              label: coupon.label,
              rewardCoins: String(coupon.rewardCoins),
              maxUses: coupon.maxUses === null ? "30" : String(coupon.maxUses),
              unlimited: coupon.maxUses === null,
            };
            const isExpanded = expandedCode === coupon.code;
            const isBusy = savingCode === coupon.code;
            const isSoldOut =
              coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses;

            const couponQuery = redemptionQueries[coupon.code] ?? "";
            const filteredRedemptions = couponQuery.trim()
              ? coupon.redemptions.filter((r) => {
                  const q = couponQuery.trim().toLowerCase();
                  return (
                    r.userName.toLowerCase().includes(q) ||
                    r.phoneFormatted.toLowerCase().includes(q) ||
                    r.walletId.toLowerCase().includes(q)
                  );
                })
              : coupon.redemptions;

            return (
              <div
                key={coupon.code}
                className="glass-card rounded-3xl p-5 border border-[#e9dff2] space-y-4"
              >
                {/* 상단 헤더 바 */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-xl bg-[#291c4d] px-3 py-1 font-mono text-sm font-black tracking-wider text-[#f7d78c]">
                      {coupon.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard
                          ?.writeText(coupon.code)
                          .catch(() => {});
                        setCopiedCode(coupon.code);
                        setTimeout(() => setCopiedCode(null), 1800);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#4e3a8f] hover:bg-violet-50 transition"
                    >
                      {copiedCode === coupon.code ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          복사됨
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          코드 복사
                        </>
                      )}
                    </button>

                    <span className="rounded-full bg-[#fff4e8] border border-orange-200/80 px-2.5 py-1 text-xs font-black text-[#c2410c]">
                      🥕 {coupon.rewardCoins}개 지급
                    </span>

                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-extrabold ${
                        isSoldOut
                          ? "border-rose-200 bg-rose-50 text-rose-700"
                          : "border-violet-200 bg-violet-50 text-[#4e3a8f]"
                      }`}
                    >
                      사용 {coupon.usedCount}
                      {coupon.maxUses === null
                        ? "명 (무제한)"
                        : ` / ${coupon.maxUses}명`}
                    </span>
                  </div>

                  {/* ON / OFF 즉시 전환 버튼 */}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleActive(coupon)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-black border transition ${
                      coupon.isActive
                        ? "border-emerald-300 bg-emerald-50 text-[#047857] hover:bg-emerald-100"
                        : "border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {coupon.isActive ? "사용 가능 (ON)" : "사용 중지됨 (OFF)"}
                  </button>
                </div>

                {/* 인라인 수량 · 지급 당근 · 메모 조절 */}
                <div className="rounded-2xl bg-[#fdf7f2] border border-[#e9dff2] p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-5 space-y-1">
                    <label className="text-[11px] font-extrabold text-[#4c435e] block">
                      쿠폰 설명 · 메모
                    </label>
                    <input
                      type="text"
                      value={draft.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDrafts((prev) => ({
                          ...prev,
                          [coupon.code]: {
                            ...(prev[coupon.code] ?? draft),
                            label: val,
                          },
                        }));
                      }}
                      className="w-full rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#261e3c]"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] font-extrabold text-[#4c435e] block">
                      지급 당근 수
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={draft.rewardCoins}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDrafts((prev) => ({
                          ...prev,
                          [coupon.code]: {
                            ...(prev[coupon.code] ?? draft),
                            rewardCoins: val,
                          },
                        }));
                      }}
                      className="w-full rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-black text-[#c2410c]"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-extrabold text-[#4c435e]">
                        총 수량 한도
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6d42c7] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.unlimited}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setDrafts((prev) => ({
                              ...prev,
                              [coupon.code]: {
                                ...(prev[coupon.code] ?? draft),
                                unlimited: checked,
                              },
                            }));
                          }}
                          className="accent-[#6d42c7]"
                        />
                        무제한
                      </label>
                    </div>
                    <input
                      type="number"
                      min={0}
                      disabled={draft.unlimited}
                      value={draft.unlimited ? "" : draft.maxUses}
                      placeholder={draft.unlimited ? "무제한" : "수량 입력"}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDrafts((prev) => ({
                          ...prev,
                          [coupon.code]: {
                            ...(prev[coupon.code] ?? draft),
                            maxUses: val,
                          },
                        }));
                      }}
                      className="w-full rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-bold text-[#261e3c] disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSaveDraft(coupon.code)}
                      className="w-full rounded-xl bg-[#4e3a8f] hover:bg-[#3d2c73] py-2 px-3 text-xs font-black text-white transition disabled:opacity-50"
                    >
                      {isBusy ? "저장 중..." : "수량·설정 저장"}
                    </button>
                  </div>
                </div>

                {/* 누가 언제 사용했는지 펼침 토글 */}
                <div className="border-t border-violet-100/80 pt-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCode(isExpanded ? null : coupon.code)
                    }
                    className="flex w-full items-center justify-between text-xs font-extrabold text-[#4e3a8f] hover:text-[#261e3c] transition"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-[#6d42c7]" />
                      누가 언제 사용했는지 보기 ({coupon.redemptions.length}명)
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isExpanded && (
                    <div className="mt-3 space-y-2.5">
                      {coupon.redemptions.length > 3 && (
                        <div className="relative max-w-xs">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={couponQuery}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRedemptionQueries((prev) => ({
                                ...prev,
                                [coupon.code]: val,
                              }));
                            }}
                            placeholder="이름 또는 휴대폰 번호 검색"
                            className="w-full rounded-xl border border-violet-200 bg-white pl-8 pr-3 py-1.5 text-xs font-semibold text-[#261e3c]"
                          />
                        </div>
                      )}

                      {filteredRedemptions.length === 0 ? (
                        <div className="rounded-2xl bg-white/80 border border-violet-100 p-4 text-center text-xs text-slate-500">
                          아직 이 쿠폰을 사용한 내역이 없습니다.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-2xl border border-violet-100 bg-white">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-violet-50/70 text-[11px] font-extrabold text-[#4c435e]">
                              <tr>
                                <th className="px-3 py-2">이름</th>
                                <th className="px-3 py-2">휴대폰 번호</th>
                                <th className="px-3 py-2">지갑 ID</th>
                                <th className="px-3 py-2">지급 당근</th>
                                <th className="px-3 py-2">사용 일시</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-violet-50">
                              {filteredRedemptions.map((rec) => (
                                <tr
                                  key={rec.id}
                                  className="hover:bg-violet-50/30"
                                >
                                  <td className="px-3 py-2 font-extrabold text-[#261e3c]">
                                    {rec.userName}
                                  </td>
                                  <td className="px-3 py-2 font-semibold text-[#4c435e] tabular-nums">
                                    {rec.phoneFormatted}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[11px]">
                                    {onJumpToWallet ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onJumpToWallet(rec.walletId)
                                        }
                                        className="text-[#6d42c7] underline hover:text-[#4e3a8f]"
                                      >
                                        {rec.walletId}
                                      </button>
                                    ) : (
                                      rec.walletId
                                    )}
                                  </td>
                                  <td className="px-3 py-2 font-black text-[#c2410c]">
                                    +🥕 {rec.creditedCoins}개
                                  </td>
                                  <td className="px-3 py-2 text-slate-500 tabular-nums whitespace-nowrap">
                                    {new Date(rec.redeemedAt).toLocaleString(
                                      "ko-KR"
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
