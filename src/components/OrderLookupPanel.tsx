"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  LogOut,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { MENU_ITEMS } from "@/lib/saju-constants";
import { BUSINESS_INFO } from "@/lib/legal";
import type { SanitizedOrder } from "@/lib/order-db";
import type { SanitizedWallet } from "@/lib/wallet-db";
import {
  clearDeviceOrderCaches,
  loadRecentOrderBookmarks,
  removeRecentOrderBookmark,
  saveOrderAccessToken,
  upsertRecentOrderBookmark,
  type RecentOrderBookmark,
} from "@/lib/order-client";
import { clearWalletSession } from "@/lib/wallet-client";
import {
  PhoneOtpAuthBox,
  type OtpVerifiedPayload,
} from "@/components/PhoneOtpAuthBox";

export type LookedUpOrderItem = SanitizedOrder & { accessToken: string };

interface OrderLookupPanelProps {
  onNavigateStart?: () => void;
  onSelectOrder?: (item: LookedUpOrderItem) => void;
  onWalletRestored?: (wallet: SanitizedWallet, phoneMasked?: string) => void;
  onSessionCleared?: () => void;
  compact?: boolean;
}

function getMenuLabel(menu: string): string {
  return MENU_ITEMS.find((m) => m.id === menu)?.title ?? "정밀 사주";
}

export function OrderLookupPanel({
  onNavigateStart,
  onSelectOrder,
  onWalletRestored,
  onSessionCleared,
  compact = false,
}: OrderLookupPanelProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"phone" | "orderCode">("phone");

  // 현재 180일 HttpOnly 휴대폰 인증 세션 상태
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionPhoneMasked, setSessionPhoneMasked] = useState("");
  const [sessionWallet, setSessionWallet] = useState<SanitizedWallet | null>(
    null
  );
  const [sessionOrders, setSessionOrders] = useState<LookedUpOrderItem[]>([]);

  // 주문번호로 찾기 상태
  const [orderCodeInput, setOrderCodeInput] = useState("");
  const [isLoadingOrder, setIsLoadingOrder] = useState(false);
  const [orderErrorMsg, setOrderErrorMsg] = useState<string | null>(null);
  const [orderLookupResults, setOrderLookupResults] = useState<
    LookedUpOrderItem[]
  >([]);
  const [hasSearchedOrder, setHasSearchedOrder] = useState(false);

  const [recentBookmarks, setRecentBookmarks] = useState<RecentOrderBookmark[]>(
    []
  );
  const onWalletRestoredRef = useRef(onWalletRestored);
  useEffect(() => {
    onWalletRestoredRef.current = onWalletRestored;
  }, [onWalletRestored]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setRecentBookmarks(loadRecentOrderBookmarks());

      void fetch("/api/auth/otp/session?includeOrders=1", {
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
            orders?: LookedUpOrderItem[];
          };
          if (res.ok && data.ok && data.authenticated) {
            setSessionPhoneMasked(data.phoneMasked || "인증됨");
            setSessionWallet(data.wallet ?? null);
            const orders = data.orders || [];
            setSessionOrders(orders);
            for (const item of orders) {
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
            if (data.wallet) {
              onWalletRestoredRef.current?.(data.wallet, data.phoneMasked);
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSessionLoading(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleOtpVerified = (result: OtpVerifiedPayload) => {
    setSessionPhoneMasked(result.phoneMasked || "인증 완료");
    setSessionWallet(result.wallet);
    setSessionOrders(result.orders);
    setRecentBookmarks(loadRecentOrderBookmarks());
    if (result.wallet) {
      onWalletRestoredRef.current?.(result.wallet, result.phoneMasked);
    }
  };

  const handleLogoutDevice = async () => {
    await fetch("/api/auth/otp/session", {
      method: "DELETE",
      credentials: "include",
    }).catch(() => {});
    clearWalletSession();
    clearDeviceOrderCaches();
    setSessionPhoneMasked("");
    setSessionWallet(null);
    setSessionOrders([]);
    setRecentBookmarks([]);
    setOrderLookupResults([]);
    setHasSearchedOrder(false);
    setOrderCodeInput("");
    onSessionCleared?.();
  };

  const handleOrderCodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderErrorMsg(null);
    if (!orderCodeInput.trim()) {
      setOrderErrorMsg("조회할 주문번호를 입력해 주세요.");
      return;
    }

    setIsLoadingOrder(true);
    setHasSearchedOrder(true);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          mode: "orderCode",
          orderCode: orderCodeInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        items?: LookedUpOrderItem[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setOrderLookupResults([]);
        setOrderErrorMsg(
          data.error ||
            "주문번호를 찾을 수 없거나 휴대폰 문자 인증이 필요합니다."
        );
        return;
      }

      const items = data.items || [];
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
      setOrderLookupResults(items);
    } catch {
      setOrderErrorMsg("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsLoadingOrder(false);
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
      {/* 2탭 전환: ① 휴대폰 문자 인증(로그인·복구) / ② 주문번호로 찾기 */}
      <div className="rounded-3xl bg-gradient-to-b from-[#fffaf5] via-[#fdf5fb] to-white border border-violet-200/80 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#5c489b] shrink-0" />
            <span>내 당근 지갑 · 결과지 불러오기</span>
          </p>
          <span className="rounded-full bg-violet-100 text-violet-800 px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap">
            휴대폰 6자리 인증
          </span>
        </div>

        <div
          role="tablist"
          aria-label="로그인 및 주문 조회 방식 선택"
          className="grid grid-cols-2 gap-1 rounded-2xl bg-violet-100/70 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "phone"}
            onClick={() => setTab("phone")}
            className={`py-2 px-2 rounded-xl text-[11.5px] font-black transition whitespace-nowrap ${
              tab === "phone"
                ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-xs"
                : "text-slate-600 hover:text-[#261e3c]"
            }`}
          >
            휴대폰 문자 인증
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "orderCode"}
            onClick={() => {
              setTab("orderCode");
              setOrderErrorMsg(null);
            }}
            className={`py-2 px-2 rounded-xl text-[11.5px] font-black transition whitespace-nowrap ${
              tab === "orderCode"
                ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-xs"
                : "text-slate-600 hover:text-[#261e3c]"
            }`}
          >
            주문번호로 찾기
          </button>
        </div>

        {tab === "phone" ? (
          sessionLoading ? (
            <p className="text-xs font-bold text-slate-400 text-center py-3">
              로그인 상태를 확인하는 중...
            </p>
          ) : sessionPhoneMasked ? (
            <div className="space-y-3">
              {/* 인증 완료 상태 카드 + 180일 유지 안내 */}
              <div className="rounded-2xl bg-gradient-to-r from-emerald-50 to-amber-50/70 border border-emerald-200 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-black text-emerald-900 truncate">
                      {sessionPhoneMasked} 인증 로그인 중
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleLogoutDevice()}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white/90 border border-emerald-200 px-2 py-1 text-[10.5px] font-bold text-slate-600 hover:text-rose-600"
                  >
                    <LogOut className="w-3 h-3" />
                    로그아웃
                  </button>
                </div>

                {sessionWallet && (
                  <div className="flex items-center justify-between rounded-xl bg-white/90 border border-emerald-100 px-3 py-2 text-xs">
                    <span className="font-bold text-slate-600">서버 보관 당근</span>
                    <strong className="font-black text-orange-600">
                      🥕 {sessionWallet.coins}개
                    </strong>
                  </div>
                )}

                <p className="text-[10.5px] text-emerald-800 leading-relaxed break-keep">
                  • 이 기기의 쿠키·캐시가 삭제되지 않으면 <strong>최대 180일간 다시 인증하지 않고</strong> 계속 이용하실 수 있어요.
                  <br />• 캐시가 지워지거나 기기를 바꾸셔도 휴대폰 문자 인증 한 번으로 당근과 결과지가 그대로 복구됩니다.
                </p>
              </div>

              {/* 이 휴대폰 번호로 보관된 사주 결과지 목록 */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-extrabold text-[#5c489b]">
                  ✨ 서버에 보관된 내 사주 결과지 ({sessionOrders.length}건)
                </p>
                {sessionOrders.length === 0 ? (
                  <p className="rounded-xl bg-white/80 border border-dashed border-violet-200 p-3 text-center text-xs text-slate-500 break-keep">
                    아직 열람한 정밀 사주 결과지가 없어요. 당근으로 정밀 사주 리포트를 열면 여기에 자동 보관돼요.
                    <br />
                    <span className="text-[10.5px] text-slate-400">
                      (당근 충전·사용 기록은 아래 ‘결제내역’에서 확인할 수 있어요)
                    </span>
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sessionOrders.map((item) => (
                      <button
                        key={item.orderCode}
                        type="button"
                        onClick={() => openOrderResult(item.orderCode, item)}
                        className="w-full text-left rounded-2xl bg-white hover:bg-violet-50/70 border border-violet-200/90 p-3 shadow-2xs transition flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-black text-[#261e3c] truncate">
                            {item.userName} · {getMenuLabel(item.menu)}
                          </p>
                          <p className="text-[10.5px] font-mono text-slate-500 truncate">
                            {item.orderCode} · {item.birthDate}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-violet-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <PhoneOtpAuthBox
              title=""
              submitLabel="인증·복구"
              compact
              showGuidance
              onVerified={handleOtpVerified}
            />
          )
        ) : (
          /* 탭 2: 주문번호로 찾기 (기존 주문/직접 주문번호 조회) */
          <div className="space-y-2.5">
            <form
              onSubmit={(e) => void handleOrderCodeLookup(e)}
              className="flex items-center gap-2 w-full"
            >
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-violet-400" />
                <input
                  type="text"
                  autoComplete="off"
                  value={orderCodeInput}
                  onChange={(e) => {
                    setOrderCodeInput(e.target.value);
                    setOrderErrorMsg(null);
                  }}
                  placeholder="주문번호 입력 (예: DT-261205-XXXXXX)"
                  className="w-full min-w-0 pl-9 pr-3 py-2.5 rounded-xl bg-white border border-violet-200 text-xs sm:text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#5c489b]"
                />
              </div>
              <button
                type="submit"
                disabled={isLoadingOrder}
                className="shrink-0 whitespace-nowrap px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 disabled:opacity-55 text-white text-xs sm:text-sm font-black shadow-sm transition"
              >
                {isLoadingOrder ? "조회 중..." : "조회"}
              </button>
            </form>

            <p className="text-[10.5px] text-slate-500 leading-snug break-keep">
              본인 휴대폰으로 인증된 주문이나 기존 레거시 주문은 주문번호로 바로 열람할 수 있어요.
            </p>

            {orderErrorMsg && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11.5px] font-bold text-rose-700 break-keep">
                ⚠️ {orderErrorMsg}
              </div>
            )}

            {hasSearchedOrder && !isLoadingOrder && !orderErrorMsg && (
              <div className="space-y-2 pt-1">
                {orderLookupResults.map((item) => (
                  <button
                    key={item.orderCode}
                    type="button"
                    onClick={() => openOrderResult(item.orderCode, item)}
                    className="w-full text-left rounded-2xl bg-white hover:bg-violet-50/70 border border-violet-200/90 p-3 shadow-2xs transition flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-black text-[#261e3c] truncate">
                        {item.userName} · {getMenuLabel(item.menu)}
                      </p>
                      <p className="text-[10.5px] font-mono text-slate-500 truncate">
                        {item.orderCode} · {item.birthDate}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-violet-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 비로그인 상태에서 주문번호로 직접 조회한 결과지가 있을 때만 임시 바로가기 표시 */}
      {!sessionPhoneMasked && recentBookmarks.length > 0 && (
        <div className="rounded-3xl bg-white border border-violet-100 p-3.5 sm:p-4 space-y-2.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-black text-[#261e3c] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#8b5cf6] shrink-0" />
              <span>이 기기에서 최근 조회한 결과지 ({recentBookmarks.length}/20)</span>
            </p>
          </div>

          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
            {recentBookmarks.map((bm) => (
              <div
                key={bm.orderCode}
                onClick={() => openOrderResult(bm.orderCode)}
                className="cursor-pointer rounded-2xl bg-[#fdfaff] hover:bg-violet-50/80 border border-violet-100 p-2.5 flex items-center justify-between gap-2 transition"
              >
                <div className="min-w-0">
                  <p className="text-xs font-black text-[#261e3c] truncate">
                    {bm.userName} · {getMenuLabel(bm.menu)}
                  </p>
                  <p className="text-[10px] font-mono text-slate-400 truncate">
                    {bm.orderCode}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handleRemoveBookmark(e, bm.orderCode)}
                    aria-label="바로가기 삭제"
                    className="p-1 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <ChevronRight className="w-4 h-4 text-violet-400" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="px-1 text-[10.5px] text-slate-400 leading-relaxed break-keep">
        번호 변경이나 인증 오류 시{" "}
        <a
          href={BUSINESS_INFO.emailInquiryHref}
          className="font-semibold text-[#5c489b] underline underline-offset-2"
        >
          고객센터 이메일 ({BUSINESS_INFO.email})
        </a>
        로 문의해 주세요.
      </p>
    </div>
  );
}
