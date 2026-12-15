"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronRight,
  Copy,
  HelpCircle,
  Receipt,
  Send,
  Star,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { CouponRedeemPanel } from "@/components/CouponRedeemPanel";
import { ReviewBoardSection } from "@/components/ReviewBoardSection";
import type { SavedSajuProfile, WalletState } from "@/lib/saju-types";
import type { SanitizedWallet } from "@/lib/wallet-db";
import { buildWalletAuthHeaders } from "@/lib/wallet-client";
import type { ServerChargeHistoryItem } from "@/app/api/wallet/charges/route";
import { OrderLookupPanel } from "@/components/OrderLookupPanel";

import {
  PAYMENT_HISTORY_STORAGE_KEY,
  REDEEMED_COUPONS_STORAGE_KEY,
  appendPaymentHistory,
  loadPaymentHistory,
  loadPaymentHistoryForWallet,
  type PaymentHistoryRecord,
} from "@/lib/client-storage";
export {
  PAYMENT_HISTORY_STORAGE_KEY,
  REDEEMED_COUPONS_STORAGE_KEY,
  appendPaymentHistory,
  loadPaymentHistory,
  type PaymentHistoryRecord,
};

type MyPageView =
  | "main"
  | "payments"
  | "gift"
  | "coupon"
  | "reviews"
  | "exchange";

interface MyPageDrawerProps {
  open: boolean;
  activeProfile: SavedSajuProfile | null;
  wallet: WalletState;
  authenticatedPhoneMasked?: string;
  onClose: () => void;
  onBeforeRouteNavigate?: () => void;
  onOpenProfileManager: () => void;
  onOpenChargeModal: () => void;
  onOpenSupport: () => void;
  onOpenArchive: () => void;
  onExchangeCarrotForChats: (carrotQty: number) => boolean;
  onGiftCarrots: (
    carrotQty: number,
    recipientName: string,
    message: string
  ) => string | null;
  onRedeemCoupon: (code: string) => { ok: boolean; message: string };
  onWalletRestored?: (wallet: SanitizedWallet, phoneMasked?: string) => void;
  onReviewSubmitted?: () => void;
  onSessionCleared?: () => void;
  onClearDeviceCache: () => void;
  onOpenPolicy?: (type: "terms" | "privacy") => void;
}

const HISTORY_BADGE_MAP: Record<
  PaymentHistoryRecord["kind"],
  { label: string; cls: string }
> = {
  charge: {
    label: "충전",
    cls: "bg-orange-50 text-orange-700 border-orange-200",
  },
  exchange: {
    label: "수다 교환",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  gift: {
    label: "선물",
    cls: "bg-pink-50 text-pink-700 border-pink-200",
  },
  coupon: {
    label: "쿠폰",
    cls: "bg-violet-50 text-violet-700 border-violet-200",
  },
  redraw: {
    label: "카드 뽑기",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  refund: {
    label: "환불",
    cls: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

export function MyPageDrawer({
  open,
  activeProfile,
  wallet,
  authenticatedPhoneMasked = "",
  onClose,
  onBeforeRouteNavigate,
  onOpenProfileManager,
  onOpenChargeModal,
  onOpenSupport,
  onOpenArchive,
  onExchangeCarrotForChats,
  onGiftCarrots,
  onRedeemCoupon,
  onWalletRestored,
  onReviewSubmitted,
  onSessionCleared,
  onClearDeviceCache,
}: MyPageDrawerProps) {
  const [view, setView] = useState<MyPageView>("main");
  const [paymentTab, setPaymentTab] = useState<"charge" | "use" | "refund">("charge");
  const [historyList, setHistoryList] = useState<PaymentHistoryRecord[]>([]);
  const [serverHistoryItems, setServerHistoryItems] = useState<PaymentHistoryRecord[]>([]);
  const [authenticatedWalletId, setAuthenticatedWalletId] = useState<string | null>(null);
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // 교환 상태
  const [exchangeQty, setExchangeQty] = useState(1);

  // 선물하기 상태
  const [giftQty, setGiftQty] = useState(1);
  const [giftRecipient, setGiftRecipient] = useState("");
  const [giftNote, setGiftNote] = useState("");
  const [generatedGiftCode, setGeneratedGiftCode] = useState<string | null>(
    null
  );
  const [copiedGiftCode, setCopiedGiftCode] = useState(false);

  const buildScopedHistory = useCallback(
    (walletId: string | null, serverItems: PaymentHistoryRecord[]) => {
      if (!walletId) return [];
      const serverIds = new Set(serverItems.map((s) => s.id));
      // 충전·환불 원장은 로그인 계정의 서버 데이터만 신뢰하고, 사용 기록은 동일 walletId 로컬 기록만 병합
      const localUsageOnly = loadPaymentHistoryForWallet(walletId).filter(
        (item) =>
          item.kind !== "charge" &&
          item.kind !== "refund" &&
          !serverIds.has(item.id)
      );
      return [...serverItems, ...localUsageOnly];
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setView("main");
      setPaymentTab("charge");
      setConfirmWithdrawOpen(false);
      setToastMsg(null);
      setGeneratedGiftCode(null);
      setCopiedGiftCode(false);
      setExchangeQty(1);
      setGiftQty(1);
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      // 서버 충전·환불 원장 조회 (계정 전환·무제한 계정·로그아웃 즉시 반영, 타 계정 로컬 내역 혼선 원천 차단)
      void (async () => {
        try {
          const res = await fetch("/api/wallet/charges", {
            headers: buildWalletAuthHeaders(),
            credentials: "include",
            cache: "no-store",
          });
          if (!res.ok || cancelled) {
            if (!cancelled) {
              setAuthenticatedWalletId(null);
              setServerHistoryItems([]);
              setHistoryList([]);
            }
            return;
          }
          const data = (await res.json()) as {
            ok?: boolean;
            authenticated?: boolean;
            walletId?: string;
            charges?: ServerChargeHistoryItem[];
          };
          if (cancelled) return;
          if (!data.ok || !data.authenticated || !data.walletId) {
            setAuthenticatedWalletId(null);
            setServerHistoryItems([]);
            setHistoryList([]);
            return;
          }
          const serverItems: PaymentHistoryRecord[] = [];
          for (const c of Array.isArray(data.charges) ? data.charges : []) {
            const chargeId = `groble-${c.refCode}`;
            serverItems.push({
              id: chargeId,
              kind: "charge",
              title: `${c.packName} (+${c.creditedCoins}당근)`,
              amountText: `+🥕 ${c.creditedCoins}개`,
              detail: `${c.paidAmount.toLocaleString("ko-KR")}원 · 간편결제`,
              createdAt: new Date(c.completedAt || c.createdAt).toLocaleString("ko-KR"),
              walletId: data.walletId,
            });
            if (
              c.refundedAmount > 0 ||
              c.status === "refunded" ||
              c.status === "partial_refunded"
            ) {
              serverItems.push({
                id: `groble-refund-${c.refCode}`,
                kind: "refund",
                title:
                  c.status === "partial_refunded"
                    ? `${c.packName} 부분 환불`
                    : `${c.packName} 전액 환불`,
                amountText: `-${c.refundedAmount.toLocaleString("ko-KR")}원`,
                detail:
                  c.refundedCoins > 0
                    ? `당근 -${c.refundedCoins}개 회수 · 참조 ${c.refCode}`
                    : `참조 ${c.refCode}`,
                createdAt: new Date(
                  c.refundedAt || c.completedAt || c.createdAt
                ).toLocaleString("ko-KR"),
                walletId: data.walletId,
              });
            }
          }
          setAuthenticatedWalletId(data.walletId);
          setServerHistoryItems(serverItems);
          setHistoryList(buildScopedHistory(data.walletId, serverItems));
        } catch {
          if (!cancelled) {
            setAuthenticatedWalletId(null);
            setServerHistoryItems([]);
            setHistoryList([]);
          }
        }
      })();
    });
    return () => {
      cancelled = true;
    };
  }, [open, wallet.walletId, authenticatedPhoneMasked, buildScopedHistory]);

  if (!open) return null;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2800);
  };

  const viewTitles: Record<MyPageView, string> = {
    main: "마이페이지",
    payments: "결제내역",
    gift: "선물하기",
    coupon: "쿠폰 등록하기",
    reviews: "후기 작성 · 내 후기",
    exchange: "당근-수다 교환하기",
  };

  const profileInitial = activeProfile?.name
    ? activeProfile.name.trim().slice(0, 1)
    : "달";

  const handleExchangeSubmit = () => {
    if (wallet.coins < exchangeQty) {
      onClose();
      onOpenChargeModal();
      return;
    }
    const ok = onExchangeCarrotForChats(exchangeQty);
    if (ok) {
      setHistoryList(buildScopedHistory(authenticatedWalletId, serverHistoryItems));
      showToast(
        `당근 ${exchangeQty}개를 수다 ${exchangeQty * 9}회로 교환했어요!`
      );
      setView("main");
    }
  };

  const handleGiftSubmit = () => {
    if (wallet.coins < giftQty) {
      onClose();
      onOpenChargeModal();
      return;
    }
    const code = onGiftCarrots(
      giftQty,
      giftRecipient.trim() || "소중한 친구",
      giftNote.trim()
    );
    if (code) {
      setGeneratedGiftCode(code);
      setHistoryList(buildScopedHistory(authenticatedWalletId, serverHistoryItems));
      showToast(`🥕 당근 ${giftQty}개 선물 코드가 생성되었어요!`);
    }
  };

  void onRedeemCoupon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-violet-950/35 backdrop-blur-sm"
    >
      <div className="w-full max-w-[430px] mx-auto h-full flex justify-end overflow-hidden">
        <motion.div
          initial={{ x: 340, opacity: 0.9 }}
          animate={{ x: 0, opacity: 1 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-[390px] h-full bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] shadow-2xl border-l border-[#e9dff2] flex flex-col overflow-hidden"
        >
        {/* 상단 파스텔 문라이트 헤더 */}
        <div className="bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-4 py-3.5 flex items-center justify-between text-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {view !== "main" && (
              <button
                type="button"
                onClick={() => setView("main")}
                aria-label="마이페이지 메인으로"
                className="w-10 h-10 rounded-full hover:bg-white/20 flex items-center justify-center transition shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h3 className="text-base font-black tracking-tight">
              {viewTitles[view]}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-10 h-10 rounded-full hover:bg-white/20 flex items-center justify-center transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {toastMsg && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-xs font-extrabold text-emerald-800 flex items-center gap-1.5 shrink-0">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* 본문 */}
        <div className="flex-1 overflow-y-auto bg-[#fdfaff]">
          {view === "main" && (
            <div className="divide-y divide-violet-100/80">
              {/* 1) 휴대폰 6자리 문자 인증 로그인 · 지갑/결과지 복구 */}
              <div className="bg-gradient-to-b from-[#fdf6f0] via-[#fdf4fc] to-white px-4 py-4">
                <OrderLookupPanel
                  onNavigateStart={() => onBeforeRouteNavigate?.()}
                  onWalletRestored={onWalletRestored}
                  onSessionCleared={() => {
                    setAuthenticatedWalletId(null);
                    setServerHistoryItems([]);
                    setHistoryList([]);
                    setView("main");
                    onSessionCleared?.();
                  }}
                  compact
                />
              </div>

              {/* 2) 대표프로필 */}
              <div className="bg-white px-4 py-4 space-y-2.5 text-left">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                  <Star className="w-3.5 h-3.5 fill-rose-400 text-rose-400 shrink-0" />
                  <span>대표프로필</span>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-[#fdfcff] p-3 flex items-center justify-between gap-3">
                  {activeProfile ? (
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-gradient-to-br from-[#4e3a8f] to-[#6d42c7] text-white font-black text-sm flex items-center justify-center shrink-0">
                        {profileInitial}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-900 flex items-center gap-1.5 truncate">
                          <span>{activeProfile.name}</span>
                          <span className="text-[11px] font-bold text-slate-400">
                            {activeProfile.customRelation ||
                              activeProfile.relation}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {activeProfile.birthDate}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-slate-500">
                      대표 사주 프로필을 등록해 주세요.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProfileManager();
                    }}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition"
                  >
                    {activeProfile ? "변경" : "등록"}
                  </button>
                </div>
              </div>

              {/* 3) 내 당근 · 남은 수다 · 충전 버튼 */}
              <div className="bg-white px-4 py-4 space-y-3 text-left">
                <div className="rounded-2xl border border-slate-200/80 bg-white divide-y divide-slate-100">
                  <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                      <span className="text-base">🥕</span>
                      <span>내 당근</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <strong className="text-base font-black text-slate-900">
                        {wallet.coins}
                      </strong>
                      <button
                        type="button"
                        onClick={() => setView("gift")}
                        aria-label="당근 선물하기"
                        title="당근 선물하기"
                        className="min-h-[36px] px-2.5 rounded-full border border-violet-200 bg-violet-50 hover:bg-violet-100 text-[#4e3a8f] text-xs font-extrabold inline-flex items-center gap-1 transition"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>선물</span>
                      </button>
                    </div>
                  </div>

                  <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 min-w-0">
                      <span className="text-base">💬</span>
                      <span>남은 수다</span>
                      <span className="rounded-full bg-[#fdf2f7] border border-[#b54872]/25 px-2 py-0.5 text-[11px] font-bold text-[#9f2d5e] whitespace-nowrap">
                        수다권 {wallet.freeChatTickets}/1
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <strong className="text-base font-black text-slate-900">
                        {wallet.chatFollowUpCredits ?? 0}회
                      </strong>
                      <button
                        type="button"
                        onClick={() => setView("exchange")}
                        aria-label="당근-수다 교환하기"
                        title="당근 1개 → 수다 9회 교환"
                        className="min-h-[36px] px-2.5 rounded-full border border-[#b54872]/25 bg-[#fdf2f7] hover:bg-rose-100/70 text-[#9f2d5e] text-xs font-extrabold inline-flex items-center gap-1 transition"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>교환</span>
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onOpenChargeModal();
                  }}
                  className="w-full min-h-[48px] py-3.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-sm font-black shadow-md transition"
                >
                  🥕 당근 충전하기
                </button>
              </div>

              {/* 4) 기능 메뉴 6종 */}
              <div className="bg-white divide-y divide-slate-100 text-left">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSupport();
                  }}
                  className="w-full px-4 py-3.5 hover:bg-rose-50/40 flex items-center justify-between text-xs sm:text-[13px] font-bold text-rose-500 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <HelpCircle className="w-4 h-4 shrink-0" />
                    <span>문의하기</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-rose-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setHistoryList(
                      buildScopedHistory(authenticatedWalletId, serverHistoryItems)
                    );
                    setView("payments");
                  }}
                  className="w-full px-4 py-3.5 hover:bg-violet-50/40 flex items-center justify-between text-xs sm:text-[13px] font-bold text-slate-800 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Receipt className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>결제내역</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenArchive();
                  }}
                  className="w-full px-4 py-3.5 hover:bg-violet-50/40 flex items-center justify-between text-xs sm:text-[13px] font-bold text-slate-800 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Archive className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>보관함</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => setView("reviews")}
                  className="w-full px-4 py-3.5 hover:bg-amber-50/40 flex items-center justify-between text-xs sm:text-[13px] font-bold text-[#925b0c] transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-500 shrink-0" />
                    <span>후기 작성 · 내 후기 (첫 1회 🥕 1개)</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-amber-500" />
                </button>

                <button
                  type="button"
                  onClick={() => setView("coupon")}
                  className="w-full px-4 py-3.5 hover:bg-violet-50/40 flex items-center justify-between text-xs sm:text-[13px] font-bold text-[#4e3a8f] transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Ticket className="w-4 h-4 text-[#6d42c7] shrink-0" />
                    <span>쿠폰 등록하기</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-violet-400" />
                </button>

                <button
                  type="button"
                  onClick={() => setView("exchange")}
                  className="w-full px-4 py-3.5 hover:bg-violet-50/40 flex items-center justify-between text-xs sm:text-[13px] font-bold text-slate-800 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <ArrowLeftRight className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>당근-수다 교환하기</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              {/* 5) 이 기기 임시 기록 초기화 & 약관 */}
              <div className="bg-white divide-y divide-slate-100 text-left">
                <button
                  type="button"
                  onClick={() => setConfirmWithdrawOpen(true)}
                  className="w-full px-4 py-3.5 hover:bg-rose-50/50 flex items-center gap-2.5 text-xs font-bold text-slate-400 hover:text-rose-500 transition"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>이 기기 임시 기록 초기화</span>
                </button>
              </div>

              <div className="px-4 py-4 flex items-center justify-center gap-3 text-[11px] font-semibold text-slate-400">
                <Link
                  href="/terms"
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      onBeforeRouteNavigate?.();
                    }
                  }}
                  className="hover:text-slate-700"
                >
                  이용약관
                </Link>
                <span>·</span>
                <Link
                  href="/privacy"
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                      onBeforeRouteNavigate?.();
                    }
                  }}
                  className="hover:text-slate-700"
                >
                  개인정보처리방침
                </Link>
              </div>
            </div>
          )}

          {/* 결제내역 뷰 */}
          {view === "payments" && (() => {
            const filteredHistory = historyList.filter((item) => {
              if (paymentTab === "charge") {
                return item.kind === "charge" || item.kind === "coupon";
              }
              if (paymentTab === "use") {
                return (
                  item.kind === "exchange" ||
                  item.kind === "gift" ||
                  item.kind === "redraw"
                );
              }
              return item.kind === "refund";
            });

            return (
            <div className="p-4 space-y-3 text-left">
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-violet-50/90 p-1 border border-violet-100">
                {(
                  [
                    { id: "charge", label: "충전" },
                    { id: "use", label: "사용" },
                    { id: "refund", label: "환불" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPaymentTab(tab.id)}
                    className={`py-2 rounded-xl text-xs font-black transition ${
                      paymentTab === tab.id
                        ? "bg-white text-violet-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {filteredHistory.length === 0 ? (
                <div className="rounded-3xl bg-white border border-violet-100 p-8 text-center space-y-3">
                  <p className="text-xs font-bold text-slate-400">
                    {paymentTab === "charge"
                      ? "아직 충전 · 쿠폰 내역이 없습니다."
                      : paymentTab === "use"
                        ? "아직 당근 사용 내역이 없습니다."
                        : "아직 환불 내역이 없습니다."}
                  </p>
                  {paymentTab === "charge" && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChargeModal();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-xs font-black text-white shadow-sm transition"
                    >
                      🥕 당근 충전하러 가기
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredHistory.map((item) => {
                    const badge = HISTORY_BADGE_MAP[item.kind];
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-white border border-violet-100 p-3.5 space-y-1 shadow-2xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-xs font-black text-rose-600">
                            {item.amountText}
                          </span>
                        </div>
                        <p className="text-xs font-black text-slate-900">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.detail} · {item.createdAt}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            );
          })()}

          {/* 당근 선물하기 뷰 */}
          {view === "gift" && (
            <div className="p-4 space-y-4 text-left">
              <div className="rounded-2xl bg-gradient-to-r from-[#fff3d6] via-[#ffe9df] to-[#fce7f3] border border-amber-200/70 p-4 space-y-1">
                <p className="text-sm font-black text-slate-900">
                  🎁 친구에게 당근 선물하기
                </p>
                <p className="text-xs text-slate-600 leading-relaxed break-keep">
                  보유한 당근으로 선물 코드를 만들어 전달하면, 상대방이 마이페이지 &gt; 쿠폰 등록하기에서 바로 받을 수 있어요.
                </p>
              </div>

              <div className="rounded-2xl bg-[#fff7ef] border border-orange-200 px-3.5 py-2.5 flex items-center justify-between text-xs font-extrabold">
                <span className="text-orange-900">내 보유 당근</span>
                <span className="text-orange-600 font-black">
                  🥕 {wallet.coins}개
                </span>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-black text-slate-900 block">
                  선물할 당근 개수
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 3, 5].map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() => setGiftQty(qty)}
                      className={`py-2.5 rounded-xl border-2 text-xs font-black transition ${
                        giftQty === qty
                          ? "border-rose-400 bg-rose-50 text-rose-700"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      🥕 {qty}개
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={giftRecipient}
                  onChange={(e) => setGiftRecipient(e.target.value)}
                  placeholder="받는 분 이름 또는 닉네임 (예: 지은)"
                  className="w-full rounded-xl bg-white border border-violet-200 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-violet-400"
                />
                <input
                  type="text"
                  value={giftNote}
                  onChange={(e) => setGiftNote(e.target.value)}
                  placeholder="응원 한마디 (선택)"
                  className="w-full rounded-xl bg-white border border-violet-200 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-violet-400"
                />
              </div>

              <button
                type="button"
                onClick={handleGiftSubmit}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#ea7da6] to-[#9b59b6] hover:brightness-105 text-white text-sm font-black shadow-md transition"
              >
                {wallet.coins >= giftQty
                  ? `🥕 당근 ${giftQty}개 선물 코드 만들기`
                  : "🥕 당근 충전하고 선물하기"}
              </button>

              {generatedGiftCode && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2 text-center">
                  <p className="text-xs font-extrabold text-emerald-800">
                    선물 코드가 발급되었어요! 아래 코드를 복사해 전달하세요.
                  </p>
                  <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2 flex items-center justify-between gap-2">
                    <code className="text-xs font-black text-slate-900 tracking-wider">
                      {generatedGiftCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard
                          ?.writeText(generatedGiftCode)
                          .catch(() => {});
                        setCopiedGiftCode(true);
                        setTimeout(() => setCopiedGiftCode(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-bold"
                    >
                      {copiedGiftCode ? (
                        <>
                          <Check className="w-3 h-3" /> 복사됨
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> 복사
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 후기 작성 · 내 후기 뷰 */}
          {view === "reviews" && (
            <div className="p-4 text-left">
              <ReviewBoardSection
                authenticatedPhoneMasked={authenticatedPhoneMasked}
                defaultAuthorName={activeProfile?.name || wallet.profile.name}
                profile={
                  activeProfile
                    ? {
                        name: activeProfile.name,
                        birthDate: activeProfile.birthDate,
                        gender: activeProfile.gender,
                        calendarType: activeProfile.calendarType,
                        birthHour: activeProfile.birthHour,
                      }
                    : wallet.profile
                }
                onWalletSynced={(restoredWallet, phoneMasked) => {
                  onWalletRestored?.(restoredWallet, phoneMasked);
                  setHistoryList(
                    buildScopedHistory(
                      restoredWallet.walletId,
                      serverHistoryItems
                    )
                  );
                }}
                onReviewSubmitted={onReviewSubmitted}
                onOpenCouponModal={() => setView("coupon")}
              />
            </div>
          )}

          {/* 쿠폰 등록하기 뷰 (서버 원장 연동) */}
          {view === "coupon" && (
            <div className="p-4 text-left">
              <CouponRedeemPanel
                authenticatedPhoneMasked={authenticatedPhoneMasked}
                profile={
                  activeProfile
                    ? {
                        name: activeProfile.name,
                        birthDate: activeProfile.birthDate,
                        gender: activeProfile.gender,
                        calendarType: activeProfile.calendarType,
                        birthHour: activeProfile.birthHour,
                      }
                    : wallet.profile
                }
                onWalletSynced={(restoredWallet, phoneMasked) => {
                  onWalletRestored?.(restoredWallet, phoneMasked);
                  setHistoryList(
                    buildScopedHistory(
                      restoredWallet.walletId,
                      serverHistoryItems
                    )
                  );
                }}
                onSuccessAction={() => {
                  setView("main");
                  onClose();
                }}
                successActionLabel="사주 보러 가기"
              />
            </div>
          )}

          {/* 당근-수다 교환하기 뷰 */}
          {view === "exchange" && (
            <div className="p-4 space-y-4 text-left">
              <div className="rounded-2xl bg-gradient-to-r from-[#fff3d6] via-[#ffe9df] to-[#fce7f3] border border-amber-200/70 p-4 text-center space-y-1">
                <p className="text-sm font-black text-slate-900 break-keep text-balance">
                  🥕 당근 1개 = 💬 수다 9회 교환
                </p>
                <p className="text-xs text-slate-600 break-keep text-balance">
                  보유한 당근을 1:1 수다 채팅 횟수로 미리 바꿔둘&nbsp;수&nbsp;있어요.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => setExchangeQty(qty)}
                    className={`rounded-2xl border-2 p-3 text-center transition space-y-0.5 ${
                      exchangeQty === qty
                        ? "border-rose-400 bg-rose-50/70 shadow-xs"
                        : "border-slate-200 bg-white hover:border-violet-200"
                    }`}
                  >
                    <span className="block text-xs font-black text-slate-900">
                      🥕 {qty}개
                    </span>
                    <span className="block text-[11px] font-extrabold text-rose-600">
                      → 수다 {qty * 9}회
                    </span>
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-white border border-violet-100 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold">교환 후 내 당근</span>
                  <strong className="text-slate-900 font-black">
                    {wallet.coins}개 → {Math.max(0, wallet.coins - exchangeQty)}개
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold">교환 후 남은 수다</span>
                  <strong className="text-emerald-700 font-black">
                    {wallet.chatFollowUpCredits ?? 0}회 →{" "}
                    {(wallet.chatFollowUpCredits ?? 0) + exchangeQty * 9}회
                  </strong>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExchangeSubmit}
                className="w-full min-h-[48px] py-3.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-sm font-black shadow-md transition"
              >
                {wallet.coins >= exchangeQty
                  ? `🥕 당근 ${exchangeQty}개 → 수다 ${exchangeQty * 9}회 교환하기`
                  : "🥕 당근 충전하고 교환하기"}
              </button>
            </div>
          )}
        </div>

        {/* 이 기기 임시 캐시 초기화 2단계 확인 오버레이 */}
        {confirmWithdrawOpen && (
          <div
            onClick={() => setConfirmWithdrawOpen(false)}
            className="absolute inset-0 z-[60] flex items-center justify-center bg-[#1b1334]/45 backdrop-blur-[2px] p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[310px] rounded-3xl bg-white p-5 shadow-2xl border border-rose-100 text-center space-y-3"
            >
              <h4 className="font-serif text-base font-black text-slate-900">
                이 기기의 임시 기록을 초기화할까요?
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed break-keep text-balance">
                이 기기의 로그인 세션·프로필·최근 주문 바로가기만 삭제됩니다. 서버에 보관된 당근 잔액·사주 결과지·상담 내역은 그대로 유지되며 휴대폰 6자리 문자 인증으로 언제든 100% 복구할 수 있습니다.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmWithdrawOpen(false)}
                  className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-700"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmWithdrawOpen(false);
                    onClearDeviceCache();
                  }}
                  className="py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-xs font-extrabold text-white"
                >
                  초기화
                </button>
              </div>
            </div>
          </div>
        )}
        </motion.div>
      </div>
    </div>
  );
}
