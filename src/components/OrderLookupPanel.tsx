"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { MENU_ITEMS } from "@/lib/saju-engine";
import type { SanitizedOrder } from "@/lib/order-db";
import {
  formatKoreanPhoneInput,
  isValidKoreanPhone,
  loadOrderDraft,
  loadRecentOrderBookmarks,
  removeRecentOrderBookmark,
  sanitizePinInput,
  saveOrderAccessToken,
  upsertRecentOrderBookmark,
  type RecentOrderBookmark,
} from "@/lib/order-client";

export type LookedUpOrderItem = SanitizedOrder & { accessToken: string };

interface OrderLookupPanelProps {
  onNavigateStart?: () => void;
  onSelectOrder?: (item: LookedUpOrderItem) => void;
  compact?: boolean;
}

function getMenuLabel(menu: string): string {
  return MENU_ITEMS.find((m) => m.id === menu)?.title ?? "정밀 사주";
}

export function OrderLookupPanel({
  onNavigateStart,
  onSelectOrder,
  compact = false,
}: OrderLookupPanelProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"phone" | "orderCode">("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [orderCodeInput, setOrderCodeInput] = useState("");
  // 보안 원칙: PIN 원문은 메모리 상태로만 유지하며 localStorage에 절대 저장하지 않음
  const [pinInput, setPinInput] = useState("");
  const [showPin, setShowPin] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockedSeconds, setLockedSeconds] = useState<number>(0);
  const [lookupResults, setLookupResults] = useState<LookedUpOrderItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [recentBookmarks, setRecentBookmarks] = useState<RecentOrderBookmark[]>(
    []
  );

  useEffect(() => {
    queueMicrotask(() => {
      setRecentBookmarks(loadRecentOrderBookmarks());
      const draft = loadOrderDraft();
      if (draft.phone) {
        setPhoneInput(formatKoreanPhoneInput(draft.phone));
      }
    });
  }, []);

  useEffect(() => {
    if (lockedSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockedSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockedSeconds]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (tab === "phone") {
      if (!isValidKoreanPhone(phoneInput)) {
        setErrorMsg("휴대폰 번호(숫자 10~11자리)를 정확히 입력해 주세요.");
        return;
      }
      if (!/^\d{4}$/.test(pinInput)) {
        setErrorMsg("결제 시 설정한 숫자 4자리 PIN을 입력해 주세요.");
        return;
      }
    } else {
      if (!orderCodeInput.trim()) {
        setErrorMsg("조회할 주문번호를 입력해 주세요.");
        return;
      }
      if (pinInput.length > 0 && !/^\d{4}$/.test(pinInput)) {
        setErrorMsg("비밀번호는 숫자 4자리로 입력해 주세요.");
        return;
      }
    }

    setIsLoading(true);
    setHasSearched(true);

    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          tab === "phone"
            ? { mode: "phone", phone: phoneInput, pin: pinInput }
            : {
                mode: "orderCode",
                orderCode: orderCodeInput.trim(),
                pin: pinInput || undefined,
              }
        ),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        items?: LookedUpOrderItem[];
        error?: string;
        locked?: boolean;
        retryAfterSeconds?: number;
      };

      if (!res.ok || !data.ok) {
        setLookupResults([]);
        if (res.status === 429 && data.retryAfterSeconds) {
          setLockedSeconds(data.retryAfterSeconds);
        }
        setErrorMsg(
          data.error || "일치하는 주문을 찾지 못했습니다. 입력값을 확인해 주세요."
        );
        return;
      }

      const items = data.items || [];
      // 조회 성공 시 각 주문의 accessToken과 최근 북마크 자동 저장 (같은 기기 재열람 편의)
      for (const item of items) {
        if (item.accessToken) {
          saveOrderAccessToken(item.orderCode, item.accessToken);
        }
        upsertRecentOrderBookmark({
          orderCode: item.orderCode,
          userName: item.userName,
          birthDate: item.birthDate,
          menu: item.menu,
          dominantElement: item.dominantElement,
          oneLineFact: item.report?.oneLineFact,
          paidPlan: item.paidPlan,
          hasPin: item.hasPin,
          phoneMasked: item.phoneMasked,
          createdAt: item.createdAt,
          visitedAt: new Date().toISOString(),
        });
      }
      setRecentBookmarks(loadRecentOrderBookmarks());
      setLookupResults(items);
      setPinInput("");
    } catch {
      setErrorMsg("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsLoading(false);
    }
  };

  const openOrderResult = (orderCode: string, matched?: LookedUpOrderItem) => {
    if (matched && onSelectOrder) {
      onSelectOrder(matched);
      return;
    }
    onNavigateStart?.();
    router.push(`/result/${encodeURIComponent(orderCode)}`);
  };

  const handleRemoveBookmark = (e: React.MouseEvent, orderCode: string) => {
    e.stopPropagation();
    removeRecentOrderBookmark(orderCode);
    setRecentBookmarks(loadRecentOrderBookmarks());
  };

  return (
    <div className={compact ? "space-y-4 text-left" : "space-y-5 text-left"}>
      {/* 2탭 전환: ① 휴대폰 번호로 찾기 / ② 주문번호로 찾기 */}
      <div className="rounded-3xl bg-gradient-to-b from-[#fffaf5] via-[#fdf5fb] to-white border border-violet-200/80 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-serif text-sm font-black text-[#2b2242] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#5c489b] shrink-0" />
            <span>내 주문 · 결과지 복구 조회</span>
          </p>
          <span className="rounded-full bg-violet-100 text-violet-800 px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap">
            비로그인 안전 조회
          </span>
        </div>

        <div
          role="tablist"
          aria-label="주문 조회 방식 선택"
          className="grid grid-cols-2 gap-1 rounded-2xl bg-violet-100/70 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "phone"}
            onClick={() => {
              setTab("phone");
              setErrorMsg(null);
              setHasSearched(false);
              setLookupResults([]);
            }}
            className={`py-2 px-2 rounded-xl text-[11.5px] font-black transition whitespace-nowrap ${
              tab === "phone"
                ? "bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] text-white shadow-xs"
                : "text-slate-600 hover:text-[#2b2242]"
            }`}
          >
            휴대폰 번호로 찾기
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "orderCode"}
            onClick={() => {
              setTab("orderCode");
              setErrorMsg(null);
              setHasSearched(false);
              setLookupResults([]);
            }}
            className={`py-2 px-2 rounded-xl text-[11.5px] font-black transition whitespace-nowrap ${
              tab === "orderCode"
                ? "bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] text-white shadow-xs"
                : "text-slate-600 hover:text-[#2b2242]"
            }`}
          >
            주문번호로 찾기
          </button>
        </div>

        {/* 모바일 320~375px 최적화 2행 레이아웃:
            1행: 휴대폰 번호 / 주문번호 (w-full min-w-0)
            2행: 4자리 PIN (flex-1 min-w-0) + 조회 버튼 (shrink-0 whitespace-nowrap) */}
        <form onSubmit={(e) => void handleLookup(e)} className="space-y-2">
          <div className="relative w-full min-w-0">
            {tab === "phone" ? (
              <>
                <Smartphone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-violet-400" />
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(formatKoreanPhoneInput(e.target.value));
                    setErrorMsg(null);
                  }}
                  placeholder="휴대폰 번호 (예: 010-1234-5678)"
                  className="w-full min-w-0 pl-9 pr-3 py-2.5 rounded-xl bg-white border border-violet-200 text-xs sm:text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#5c489b]"
                />
              </>
            ) : (
              <>
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-violet-400" />
                <input
                  type="text"
                  autoComplete="off"
                  value={orderCodeInput}
                  onChange={(e) => {
                    setOrderCodeInput(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="주문번호 입력 (예: DT-261204-XXXXXX)"
                  className="w-full min-w-0 pl-9 pr-3 py-2.5 rounded-xl bg-white border border-violet-200 text-xs sm:text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#5c489b]"
                />
              </>
            )}
          </div>

          <div className="flex items-center gap-2 w-full">
            <div className="relative flex-1 min-w-0">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-rose-400" />
              <input
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                maxLength={4}
                autoComplete="off"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(sanitizePinInput(e.target.value));
                  setErrorMsg(null);
                }}
                placeholder={
                  tab === "phone"
                    ? "4자리 PIN"
                    : "4자리 PIN (기존 주문은 생략 가능)"
                }
                className="w-full min-w-0 pl-8 pr-9 py-2.5 rounded-xl bg-white border border-violet-200 text-xs sm:text-sm font-black tracking-[0.2em] text-slate-900 placeholder:tracking-normal placeholder:font-semibold placeholder:text-slate-400 focus:outline-none focus:border-[#5c489b]"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? "PIN 숨기기" : "PIN 보기"}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-[#4c3787]"
              >
                {showPin ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <button
              type="submit"
              disabled={isLoading || lockedSeconds > 0}
              className="shrink-0 whitespace-nowrap px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 disabled:opacity-55 text-white text-xs sm:text-sm font-black shadow-sm transition"
            >
              {isLoading ? "조회 중..." : "조회"}
            </button>
          </div>

          {tab === "orderCode" && (
            <p className="text-[10.5px] text-slate-400 leading-snug break-keep">
              PIN 도입 이전 기존 주문은 비밀번호 입력 없이 주문번호만으로 열람할 수 있어요.
            </p>
          )}
        </form>

        {errorMsg && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11.5px] font-bold text-rose-700 leading-snug break-keep">
            ⚠️ {errorMsg}
            {lockedSeconds > 0 && (
              <span className="block mt-1 text-[10.5px] text-rose-600">
                잠금 해제까지 약 {Math.floor(lockedSeconds / 60)}분{" "}
                {lockedSeconds % 60}초 남음
              </span>
            )}
          </div>
        )}

        {/* 서버 조회 결과 */}
        {hasSearched && !isLoading && !errorMsg && (
          <div className="pt-1 space-y-2">
            <p className="text-[11px] font-extrabold text-[#5c489b]">
              ✨ 조회된 주문 ({lookupResults.length}건 · 이 기기에 자동 저장됨)
            </p>
            {lookupResults.length === 0 ? (
              <p className="rounded-xl bg-white/80 border border-dashed border-violet-200 p-3 text-center text-xs text-slate-500">
                일치하는 주문이 없습니다.
              </p>
            ) : (
              <div className="space-y-2">
                {lookupResults.map((item) => (
                  <button
                    key={item.orderCode}
                    type="button"
                    onClick={() => openOrderResult(item.orderCode, item)}
                    className="w-full text-left rounded-2xl bg-white hover:bg-violet-50/70 border border-violet-200/90 p-3 shadow-2xs transition flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black text-[#2b2242]">
                          {item.userName} · {getMenuLabel(item.menu)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
                            item.hasPin
                              ? "bg-violet-100 text-violet-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {item.hasPin ? "🔒 PIN 보호" : "기존 주문"}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-500 truncate">
                        주문번호 {item.orderCode} ·{" "}
                        {new Date(item.createdAt).toLocaleDateString("ko-KR")}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-violet-500 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 이 기기에서 최근 만든 주문 (최대 20건 북마크) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <p className="text-xs font-black text-[#2b2242] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#5c489b]" />
            <span>이 기기에서 최근 만든 주문 ({recentBookmarks.length}/20)</span>
          </p>
        </div>

        {recentBookmarks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-violet-200 bg-white/75 p-4 text-center space-y-1">
            <p className="text-xs font-bold text-slate-500">
              이 기기에서 열람한 주문이 아직 없어요.
            </p>
            <p className="text-[11px] text-slate-400 break-keep">
              주문을 생성하거나 위에서 휴대폰 번호 + 4자리 PIN으로 조회하면 바로 열 수 있도록 이곳에 저장됩니다.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
            {recentBookmarks.map((bm) => (
              <div
                key={bm.orderCode}
                onClick={() => openOrderResult(bm.orderCode)}
                className="cursor-pointer rounded-2xl bg-white hover:bg-[#fdf8ff] border border-violet-100 hover:border-violet-300 p-3 shadow-2xs transition flex items-center justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-black text-[#2b2242] truncate">
                      {bm.userName} · {getMenuLabel(bm.menu)}
                    </span>
                    {bm.hasPin && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-700">
                        <Lock className="w-2.5 h-2.5" />
                        바로열기
                      </span>
                    )}
                  </div>
                  <p className="text-[10.5px] text-slate-500 truncate">
                    {bm.orderCode} ·{" "}
                    {new Date(bm.createdAt).toLocaleDateString("ko-KR")}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handleRemoveBookmark(e, bm.orderCode)}
                    aria-label="바로가기 삭제"
                    title="이 기기 바로가기에서만 제거"
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <ChevronRight className="w-4 h-4 text-violet-400" />
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="rounded-xl bg-[#fff8f0] border border-orange-200/70 px-3 py-2 text-[11px] font-semibold text-slate-600 leading-relaxed break-keep">
          💡 브라우저 임시 바로가기이며, 캐시 삭제·기기 변경 시 위 ‘휴대폰 번호 + 4자리 PIN’으로 언제든 복구 열람 가능합니다.
        </p>
      </div>
    </div>
  );
}
