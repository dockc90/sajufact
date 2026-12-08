"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Coins,
  Copy,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Sparkles,
  Users,
} from "lucide-react";

export interface AdminWalletItem {
  walletId: string;
  phoneDigits?: string;
  keeperPhone?: string;
  isAdAccount?: boolean;
  userName: string;
  gender: string;
  birthDate: string;
  calendarType: string;
  birthHour: string;
  coins: number;
  freeChatTickets: number;
  unlockedCount: number;
  createdAt: string;
  updatedAt: string;
}

interface AdminWalletsTabProps {
  initialQuery?: string;
  onUnauthorized: () => void;
  onToast: (msg: string) => void;
  onWalletMutated: () => void;
}

export function AdminWalletsTab({
  initialQuery = "",
  onUnauthorized,
  onToast,
  onWalletMutated,
}: AdminWalletsTabProps) {
  const [query, setQuery] = useState(initialQuery);
  const [wallets, setWallets] = useState<AdminWalletItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyWalletId, setBusyWalletId] = useState<string | null>(null);
  const [customDeltas, setCustomDeltas] = useState<Record<string, string>>({});
  const [customSigns, setCustomSigns] = useState<Record<string, "+" | "-">>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchWalletsData = useCallback(
    async (searchText: string) => {
      const qs = searchText.trim()
        ? `?q=${encodeURIComponent(searchText.trim())}`
        : "";
      const res = await fetch(`/api/admin/wallets${qs}`, {
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return null;
      }
      const data = (await res.json()) as {
        ok: boolean;
        total?: number;
        wallets?: AdminWalletItem[];
        error?: string;
      };
      return { ok: res.ok && data.ok, data };
    },
    [onUnauthorized]
  );

  const loadWallets = useCallback(
    async (searchText: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const result = await fetchWalletsData(searchText);
        if (!result) return;
        if (result.ok) {
          setWallets(result.data.wallets || []);
          setTotalCount(result.data.total ?? (result.data.wallets?.length || 0));
        } else {
          setErrorMsg(
            result.data.error || "유저 지갑 목록을 불러오지 못했습니다."
          );
        }
      } catch {
        setErrorMsg("네트워크 오류가 발생했습니다.");
      } finally {
        setLoading(false);
      }
    },
    [fetchWalletsData]
  );

  useEffect(() => {
    let active = true;
    fetchWalletsData(initialQuery)
      .then((result) => {
        if (!active || !result) return;
        if (result.ok) {
          setWallets(result.data.wallets || []);
          setTotalCount(result.data.total ?? (result.data.wallets?.length || 0));
          setErrorMsg(null);
        } else {
          setErrorMsg(
            result.data.error || "유저 지갑 목록을 불러오지 못했습니다."
          );
        }
      })
      .catch(() => {
        if (active) setErrorMsg("네트워크 오류가 발생했습니다.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialQuery, fetchWalletsData]);

  const handleAdjust = async (
    wallet: AdminWalletItem,
    coinDelta: number,
    ticketDelta = 0
  ) => {
    const changes: string[] = [];
    if (coinDelta !== 0) {
      changes.push(`당근 ${coinDelta > 0 ? `+${coinDelta}` : coinDelta}개`);
    }
    if (ticketDelta !== 0) {
      changes.push(
        `무료 상담권 ${ticketDelta > 0 ? `+${ticketDelta}` : ticketDelta}장`
      );
    }
    if (changes.length === 0) return;

    const ok = window.confirm(
      `[${wallet.userName}] 지갑에 ${changes.join(", ")} 적용하시겠습니까?\n(현재 당근: ${wallet.coins}개 → 변경 후 예상: ${Math.max(0, wallet.coins + coinDelta)}개)`
    );
    if (!ok) return;

    setBusyWalletId(wallet.walletId);
    try {
      const res = await fetch("/api/admin/wallets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletId: wallet.walletId,
          coinDelta,
          ticketDelta,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok: boolean;
        wallet?: AdminWalletItem;
        error?: string;
      };
      if (res.ok && data.ok && data.wallet) {
        const updated = data.wallet;
        setWallets((prev) =>
          prev.map((w) => (w.walletId === updated.walletId ? updated : w))
        );
        setCustomDeltas((prev) => ({ ...prev, [wallet.walletId]: "" }));
        onToast(
          `${wallet.userName}님 지갑 조정 완료 (현재 당근 🥕 ${updated.coins}개)`
        );
        onWalletMutated();
      } else {
        onToast(data.error || "지갑 조정에 실패했습니다.");
      }
    } catch {
      onToast("네트워크 오류로 지갑 조정에 실패했습니다.");
    } finally {
      setBusyWalletId(null);
    }
  };

  const handleCopyId = (walletId: string) => {
    void navigator.clipboard?.writeText(walletId);
    setCopiedId(walletId);
    onToast("지갑 ID가 복사되었습니다.");
    setTimeout(() => setCopiedId(null), 1600);
  };

  const shownCoinsTotal = wallets.reduce((sum, w) => sum + w.coins, 0);

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-3xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-base font-black text-[#261e3c] flex items-center gap-2">
              <Users className="h-4 w-4 text-violet-600" />
              유저 지갑 · 당근 수동 관리
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              고객 문의 보상(당근 지급), 환불 차감, 무료 상담권 지급을 이름·휴대폰 번호·생년월일·지갑 ID 검색으로 즉시 처리합니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-violet-200/80 bg-violet-50 px-3 py-1 font-bold text-violet-800">
              최근 활동 {totalCount.toLocaleString()}명 중 {wallets.length}명 표시
            </span>
            <span className="rounded-full border border-orange-200/80 bg-[#fff4e8] px-3 py-1 font-bold text-orange-700">
              표시 합계 🥕 {shownCoinsTotal.toLocaleString()}개
            </span>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadWallets(query);
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="이름, 휴대폰 번호(010...), 생년월일, 또는 지갑 ID 검색..."
              className="w-full rounded-2xl border border-violet-200/70 bg-white/85 py-2.5 pl-10 pr-4 text-xs text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              검색
            </button>
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  void loadWallets("");
                }}
                className="rounded-2xl border border-violet-200/70 bg-white/80 px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-white"
              >
                초기화
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadWallets(query)}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-2xl border border-violet-200/70 bg-white/80 px-3.5 py-2.5 text-xs font-semibold text-[#261e3c] hover:bg-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              새로고침
            </button>
          </div>
        </form>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {loading && wallets.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center text-xs text-slate-500">
          유저 지갑 목록을 불러오는 중입니다...
        </div>
      ) : wallets.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center text-xs text-slate-500">
          조건에 맞는 유저 지갑이 없습니다.
        </div>
      ) : (
        <div className="space-y-3">
          {wallets.map((w) => {
            const busy = busyWalletId === w.walletId;
            const customSign = customSigns[w.walletId] ?? "+";
            const customVal = customDeltas[w.walletId] ?? "";
            const parsedQty = Math.trunc(Number(customVal));
            const customValid =
              customVal.trim() !== "" &&
              Number.isFinite(parsedQty) &&
              parsedQty >= 1 &&
              parsedQty <= 500;
            const signedDelta = customValid
              ? customSign === "-"
                ? -parsedQty
                : parsedQty
              : 0;

            return (
              <div
                key={w.walletId}
                className="glass-card rounded-3xl p-4 sm:p-5 transition hover:border-violet-200"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif text-sm font-black text-[#261e3c]">
                        {w.userName}
                      </span>
                      {w.isAdAccount && (
                        <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                          무제한 계정
                        </span>
                      )}
                      <span className="rounded-full bg-violet-100/80 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-800">
                        {w.gender === "male" ? "남성" : "여성"} ·{" "}
                        {w.birthDate || "생일 미상"} (
                        {w.calendarType === "lunar" ? "음력" : "양력"})
                      </span>
                      {(w.keeperPhone || w.phoneDigits) && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyId(w.keeperPhone || w.phoneDigits || "")
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-violet-200/80 bg-violet-50/70 px-2 py-0.5 font-mono text-[10px] font-bold text-[#4e3a8f] hover:bg-violet-100"
                          title="휴대폰 번호 복사"
                        >
                          <span>{w.keeperPhone || w.phoneDigits}</span>
                          {copiedId === (w.keeperPhone || w.phoneDigits) ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyId(w.walletId)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200/90 bg-white/80 px-2 py-0.5 font-mono text-[10px] text-slate-500 hover:text-slate-800"
                        title="지갑 ID 복사"
                      >
                        <span className="max-w-[140px] truncate">
                          {w.walletId}
                        </span>
                        {copiedId === w.walletId ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-[#fff4e8] px-2.5 py-0.5 font-extrabold text-orange-700">
                        <Coins className="h-3.5 w-3.5 text-amber-500" />
                        당근 {w.coins.toLocaleString()}개
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-violet-200/80 bg-violet-50 px-2.5 py-0.5 font-bold text-violet-700">
                        <MessageCircle className="h-3 w-3" />
                        무료 상담권 {w.freeChatTickets}장
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white/75 px-2.5 py-0.5 font-semibold text-slate-600">
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        해금 {w.unlockedCount}회
                      </span>
                      <span className="text-[11px] text-slate-400">
                        최근 활동{" "}
                        {new Date(w.updatedAt).toLocaleString("ko-KR", {
                          month: "2-digit",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {([1, 3, 5, -1] as const).map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        disabled={busy || (delta < 0 && w.coins === 0)}
                        onClick={() => void handleAdjust(w, delta, 0)}
                        className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition disabled:opacity-40 ${
                          delta > 0
                            ? "border border-orange-200 bg-[#fff4e8] text-orange-700 hover:bg-orange-100"
                            : "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        }`}
                      >
                        {delta > 0 ? `+${delta} 🥕` : `${delta} 🥕`}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAdjust(w, 0, 1)}
                      className="rounded-xl border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[11px] font-extrabold text-violet-700 transition hover:bg-violet-100 disabled:opacity-40"
                    >
                      +1 상담권
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setCustomSigns((prev) => ({
                            ...prev,
                            [w.walletId]:
                              (prev[w.walletId] ?? "+") === "+" ? "-" : "+",
                          }))
                        }
                        aria-label={
                          customSign === "+"
                            ? "당근 지급(+) 모드 — 클릭 시 차감(-)으로 전환"
                            : "당근 차감(-) 모드 — 클릭 시 지급(+)으로 전환"
                        }
                        title="클릭하여 지급(+) / 차감(-) 전환"
                        className={`inline-flex h-8 w-9 shrink-0 items-center justify-center rounded-xl border text-xs font-black transition ${
                          customSign === "+"
                            ? "border-orange-300 bg-[#fff4e8] text-[#c2410c] hover:bg-orange-100"
                            : "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        }`}
                      >
                        {customSign === "+" ? "+" : "−"}
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="수량"
                        value={customVal}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw.includes("-")) {
                            setCustomSigns((prev) => ({
                              ...prev,
                              [w.walletId]: "-",
                            }));
                          } else if (raw.includes("+")) {
                            setCustomSigns((prev) => ({
                              ...prev,
                              [w.walletId]: "+",
                            }));
                          }
                          const digitsOnly = raw.replace(/\D/g, "").slice(0, 3);
                          setCustomDeltas((prev) => ({
                            ...prev,
                            [w.walletId]: digitsOnly,
                          }));
                        }}
                        className="w-16 rounded-xl border border-violet-200/80 bg-white/90 px-2.5 py-1.5 text-center text-[11px] font-bold text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busy || !customValid}
                        onClick={() => void handleAdjust(w, signedDelta, 0)}
                        className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white transition disabled:opacity-40 ${
                          customSign === "-"
                            ? "bg-rose-600 hover:bg-rose-700"
                            : "bg-[#261e3c] hover:bg-[#3f3160]"
                        }`}
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : customValid ? (
                          `${customSign}${parsedQty} 적용`
                        ) : (
                          "적용"
                        )}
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
