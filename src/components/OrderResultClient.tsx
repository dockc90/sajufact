"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BUSINESS_INFO } from "@/lib/legal";
import { AuraBackground } from "@/components/AuraBackground";
import { ResultView } from "@/components/ResultView";
import type { ChatConsumptionReceipt } from "@/components/SajuChatDrawer";
import { MENU_ITEMS } from "@/lib/saju-constants";

const SajuChatDrawer = dynamic(
  () => import("@/components/SajuChatDrawer").then((m) => m.SajuChatDrawer),
  { ssr: false }
);
const PhoneOtpAuthBox = dynamic(
  () => import("@/components/PhoneOtpAuthBox").then((m) => m.PhoneOtpAuthBox),
  { ssr: false }
);
const WalletChargeModal = dynamic(
  () =>
    import("@/components/WalletChargeModal").then((m) => m.WalletChargeModal),
  { ssr: false }
);
import type { ChatMessage, MenuCategory, SajuReport } from "@/lib/saju-types";
import type { SanitizedOrder } from "@/lib/order-db";
import { buildWalletAuthHeaders } from "@/lib/wallet-client";
import { withParticle } from "@/lib/korean";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import {
  buildOrderAuthHeaders,
  removeOrderAccessToken,
  sanitizePinInput,
  saveOrderAccessToken,
  upsertRecentOrderBookmark,
} from "@/lib/order-client";

interface OrderResultClientProps {
  orderCode: string;
}

const CROSS_SELL_CANDIDATES: Array<{
  id: MenuCategory;
  title: string;
  subtitle: string;
  coinCost: number;
}> = [
  {
    id: "newyear2027",
    title: "2027 정미년 신년운세",
    subtitle: "월별 상승·주의 타이밍 총정리",
    coinCost: 1,
  },
  {
    id: "love",
    title: "연애·도화살 운세",
    subtitle: "인연 피크·끌림 포인트·연애 처방",
    coinCost: 1,
  },
  {
    id: "daeun",
    title: "인생 10년 대운 풀이",
    subtitle: "황금기와 인생 전환점 심층 스캔",
    coinCost: 2,
  },
  {
    id: "taekil",
    title: "계약·이직·고백 길일",
    subtitle: "내 일주와 합이 맞는 대박 날짜 3선",
    coinCost: 1,
  },
  {
    id: "exam",
    title: "시험·합격운",
    subtitle: "합격 타이밍·공부 루틴·주의 함정",
    coinCost: 1,
  },
];

export function OrderResultClient({ orderCode }: OrderResultClientProps) {
  const router = useRouter();
  const [status, setStatus] = useState<
    "loading" | "ready" | "locked" | "not_found" | "error"
  >("loading");
  const [order, setOrder] = useState<SanitizedOrder | null>(null);
  const [accessVia, setAccessVia] = useState<
    "admin" | "phone_session" | "legacy" | "token" | null
  >(null);
  const [persistedMessages, setPersistedMessages] = useState<ChatMessage[]>([]);
  const [maskedName, setMaskedName] = useState<string>("고객");
  const [hasLegacyPin, setHasLegacyPin] = useState<boolean>(false);
  const [showLegacyPinForm, setShowLegacyPinForm] = useState<boolean>(false);

  // PIN 잠금 해제 상태 (PIN은 절대 브라우저 저장소에 기록하지 않음)
  const [pinInput, setPinInput] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [lockedSeconds, setLockedSeconds] = useState(0);
  const [walletCoins, setWalletCoins] = useState(0);
  const [chargeModalOpen, setChargeModalOpen] = useState(false);
  const [chargeRequiredCoins, setChargeRequiredCoins] = useState<
    number | undefined
  >(undefined);
  const [chargeContextLabel, setChargeContextLabel] = useState<
    string | undefined
  >(undefined);

  // 공유/복사 & 채팅 & 교차판매 상태
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatContext, setChatContext] = useState<string | undefined>(undefined);
  const [crossSellLoadingMenu, setCrossSellLoadingMenu] =
    useState<MenuCategory | null>(null);
  const [pendingCrossSell, setPendingCrossSell] = useState<{
    id: MenuCategory;
    title: string;
    subtitle: string;
    coinCost: number;
  } | null>(null);
  const [crossSellError, setCrossSellError] = useState<string | null>(null);

  useBodyScrollLock(Boolean(pendingCrossSell));

  const loadOrder = useCallback(async () => {
    setStatus("loading");
    setUnlockError(null);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderCode)}`,
        {
          headers: buildOrderAuthHeaders(orderCode),
          credentials: "include",
          cache: "no-store",
        }
      );

      const data = (await res.json()) as {
        ok?: boolean;
        order?: SanitizedOrder;
        messages?: ChatMessage[];
        accessVia?: "admin" | "phone_session" | "legacy" | "token";
        accessToken?: string;
        requiresPin?: boolean;
        requiresPhoneAuth?: boolean;
        hasLegacyPin?: boolean;
        customerNameMasked?: string;
        error?: string;
      };

      if (res.status === 401 && (data.requiresPin || data.requiresPhoneAuth)) {
        removeOrderAccessToken(orderCode);
        setMaskedName(data.customerNameMasked || "고객");
        setHasLegacyPin(Boolean(data.hasLegacyPin));
        setShowLegacyPinForm(false);
        setStatus("locked");
        return;
      }

      if (res.status === 404) {
        setStatus("not_found");
        return;
      }

      if (!res.ok || !data.ok || !data.order) {
        setStatus("error");
        return;
      }

      if (data.accessToken) {
        saveOrderAccessToken(data.order.orderCode, data.accessToken);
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

      setOrder(data.order);
      setAccessVia(data.accessVia ?? null);
      setPersistedMessages(data.messages || []);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [orderCode]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadOrder();
    });
  }, [loadOrder]);

  useEffect(() => {
    if (status !== "ready") return;
    let cancelled = false;
    void fetch("/api/wallet/me", {
      method: "GET",
      headers: buildWalletAuthHeaders(),
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          wallet?: { coins?: number };
        };
        if (!cancelled && data.ok && typeof data.wallet?.coins === "number") {
          setWalletCoins(Math.max(0, Math.trunc(data.wallet.coins)));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status]);

  const [compatErrorSeq, setCompatErrorSeq] = useState(0);

  const handleOrderUnlockWithCoins = (
    unlockKey: string,
    coinCost: number,
    targetReport?: SajuReport
  ): boolean => {
    if (walletCoins < coinCost) return false;
    const isCompat = unlockKey.startsWith("compat-");
    const prevCoins = walletCoins;
    setWalletCoins((c) => Math.max(0, c - coinCost));
    void fetch("/api/wallet/spend", {
      method: "POST",
      headers: buildWalletAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({
        action: isCompat ? "unlock_compat" : "unlock_report",
        cost: coinCost,
        unlockKey,
        ...(targetReport
          ? { input: targetReport.input, report: targetReport }
          : {}),
      }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          coins?: number;
          wallet?: { coins?: number };
          report?: SajuReport;
          compatibility?: SajuReport["compatibility"];
        };
        if (!res.ok || !data.ok) {
          setWalletCoins(
            typeof data.coins === "number" ? Math.max(0, data.coins) : prevCoins
          );
          if (isCompat) setCompatErrorSeq((s) => s + 1);
          if (res.status === 401 || res.status === 402) {
            setChargeRequiredCoins(coinCost);
            setChargeContextLabel("인연 궁합 스캔");
            setChargeModalOpen(true);
          }
          return;
        }
        if (typeof data.wallet?.coins === "number") {
          setWalletCoins(Math.max(0, Math.trunc(data.wallet.coins)));
        }
        const aiCompat = data.compatibility ?? data.report?.compatibility;
        if (isCompat && aiCompat) {
          setOrder((prev) =>
            prev
              ? {
                  ...prev,
                  report: { ...prev.report, compatibility: aiCompat },
                }
              : prev
          );
        }
      })
      .catch(() => {
        setWalletCoins(prevCoins);
        if (isCompat) setCompatErrorSeq((s) => s + 1);
      });
    return true;
  };

  const handleOrderRedrawCard = (
    _kind: "today" | "saju",
    cost = 1
  ): boolean => {
    if (walletCoins < cost) return false;
    const prevCoins = walletCoins;
    setWalletCoins((c) => Math.max(0, c - cost));
    void fetch("/api/wallet/spend", {
      method: "POST",
      headers: buildWalletAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({ action: "redraw_card", cost }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          coins?: number;
          wallet?: { coins?: number };
        };
        if (!res.ok || !data.ok) {
          setWalletCoins(
            typeof data.coins === "number" ? Math.max(0, data.coins) : prevCoins
          );
          if (res.status === 401 || res.status === 402) {
            setChargeRequiredCoins(cost);
            setChargeContextLabel("사주 카드 다시 뽑기");
            setChargeModalOpen(true);
          }
          return;
        }
        if (typeof data.wallet?.coins === "number") {
          setWalletCoins(Math.max(0, Math.trunc(data.wallet.coins)));
        }
      })
      .catch(() => {
        setWalletCoins(prevCoins);
      });
    return true;
  };

  useEffect(() => {
    if (lockedSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockedSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockedSeconds]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput)) {
      setUnlockError("결제 시 설정한 숫자 4자리 PIN을 입력해 주세요.");
      return;
    }

    setUnlocking(true);
    setUnlockError(null);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderCode)}/unlock`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: pinInput }),
        }
      );

      const data = (await res.json()) as {
        ok?: boolean;
        accessToken?: string;
        order?: SanitizedOrder;
        messages?: ChatMessage[];
        error?: string;
        retryAfterSeconds?: number;
      };

      if (!res.ok || !data.ok || !data.order || !data.accessToken) {
        if (res.status === 429 && data.retryAfterSeconds) {
          setLockedSeconds(data.retryAfterSeconds);
        }
        setUnlockError(
          data.error || "비밀번호가 올바르지 않습니다. 다시 확인해 주세요."
        );
        return;
      }

      saveOrderAccessToken(data.order.orderCode, data.accessToken);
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

      setPinInput("");
      setOrder(data.order);
      setAccessVia("token");
      setPersistedMessages(data.messages || []);
      setStatus("ready");
    } catch {
      setUnlockError("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setUnlocking(false);
    }
  };

  const handleCopyPermanentLink = () => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/result/${encodeURIComponent(
      order?.orderCode || orderCode
    )}`;
    void navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleCrossSellOrder = async (targetItem: {
    id: MenuCategory;
    title: string;
    coinCost: number;
  }) => {
    if (!order || crossSellLoadingMenu) return;
    const targetMenu = targetItem.id;
    setCrossSellLoadingMenu(targetMenu);
    setCrossSellError(null);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(order.orderCode)}/cross-sell`,
        {
          method: "POST",
          headers: buildWalletAuthHeaders(
            buildOrderAuthHeaders(order.orderCode, {
              "Content-Type": "application/json",
            })
          ),
          credentials: "include",
          body: JSON.stringify({
            menu: targetMenu,
            paidPlan: "allinone",
          }),
        }
      );

      const data = (await res.json()) as {
        ok?: boolean;
        orderCode?: string;
        accessToken?: string;
        order?: SanitizedOrder;
        requiresPin?: boolean;
        requiresWalletAuth?: boolean;
        insufficientCoins?: boolean;
        requiredCoins?: number;
        coins?: number;
        error?: string;
      };

      if (res.status === 401 && data.requiresPin) {
        removeOrderAccessToken(order.orderCode);
        setStatus("locked");
        return;
      }

      if (res.status === 401 && data.requiresWalletAuth) {
        setCrossSellError(
          data.error || "바로 당근을 충전하거나 기존 지갑을 불러온 뒤 이용해 주세요."
        );
        setChargeRequiredCoins(targetItem.coinCost);
        setChargeContextLabel(targetItem.title);
        setChargeModalOpen(true);
        return;
      }

      if (res.status === 402 || data.insufficientCoins) {
        if (typeof data.coins === "number") setWalletCoins(data.coins);
        setCrossSellError(
          data.error || "보유 당근이 부족해요. 당근을 충전해 주세요."
        );
        setChargeRequiredCoins(data.requiredCoins ?? targetItem.coinCost);
        setChargeContextLabel(targetItem.title);
        setChargeModalOpen(true);
        return;
      }

      if (!res.ok || !data.ok || !data.orderCode || !data.accessToken || !data.order) {
        setCrossSellError(data.error || "추가 주문 생성에 실패했습니다.");
        return;
      }

      // 부모 주문의 PIN을 자동 승계한 새 주문 토큰 & 북마크 저장 후 즉시 이동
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

      router.push(`/result/${encodeURIComponent(data.orderCode)}`);
    } catch {
      setCrossSellError("네트워크 오류로 추가 주문에 실패했습니다.");
    } finally {
      setCrossSellLoadingMenu(null);
    }
  };

  // 주문 기반 1:1 상담은 주문 권한이 확인된 사용자에게 자유 질문 제공
  const handleOrderChatConsume = (): ChatConsumptionReceipt => ({
    kind: "followup",
    label: "주문 전용 상담",
    prevTickets: 1,
    prevCoins: 0,
    prevFollowUps: 99,
  });

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] flex items-center justify-center p-4">
        <div className="glass-card rounded-[32px] p-8 max-w-sm w-full text-center space-y-3">
          <Sparkles className="w-8 h-8 text-[#8b5cf6] mx-auto animate-spin" />
          <p className="font-serif text-base font-black text-[#261e3c]">
            결과지를 불러오는 중이에요...
          </p>
          <p className="text-xs text-slate-500">주문번호 {orderCode}</p>
        </div>
      </div>
    );
  }

  if (status === "locked") {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] flex items-center justify-center p-4">
        <div className="animate-modal-pop w-full max-w-[440px] rounded-[32px] bg-white/94 backdrop-blur-xl border border-white/90 shadow-[0_24px_60px_rgba(42,29,79,0.18)] overflow-hidden">
          <div className="moonlight-atelier-bg px-6 py-6 text-white text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 mx-auto flex items-center justify-center">
              <Lock className="w-6 h-6 text-amber-200" />
            </div>
            <span className="inline-block rounded-full bg-white/15 border border-white/20 px-3 py-0.5 text-[10.5px] font-extrabold text-amber-200">
              주문번호 {orderCode}
            </span>
            <h1 className="font-serif text-xl font-black text-white">
              {maskedName}님의 사주 결과지
            </h1>
            <p className="text-xs text-violet-100/90 leading-relaxed break-keep">
              개인정보 보호를 위해 잠겨 있습니다.{" "}
              <strong className="text-amber-200">휴대폰 6자리 문자 인증</strong>을
              완료하면 결과지와 1:1 상담 내역이 바로 열립니다.
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-4 text-left">
            <PhoneOtpAuthBox
              title="휴대폰 6자리 문자 인증으로 열기"
              submitLabel="인증하고 열기"
              compact
              showGuidance
              onVerified={() => {
                void loadOrder();
              }}
            />

            {hasLegacyPin && (
              <div className="pt-2 border-t border-violet-100 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowLegacyPinForm((v) => !v)}
                  className="text-[11.5px] font-bold text-slate-500 hover:text-[#4c3787] underline"
                >
                  {showLegacyPinForm
                    ? "기존 4자리 PIN 입력 닫기"
                    : "예전 4자리 PIN으로 주문하셨나요? PIN으로 열기"}
                </button>

                {showLegacyPinForm && (
                  <form
                    onSubmit={(e) => void handleUnlockSubmit(e)}
                    className="space-y-3"
                  >
                    <div className="space-y-1.5">
                      <label
                        htmlFor="unlock-pin"
                        className="text-xs font-extrabold text-[#261e3c] flex items-center gap-1.5"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#5c489b]" />
                        <span>기존 4자리 PIN</span>
                      </label>
                      <div className="relative">
                        <input
                          id="unlock-pin"
                          type={showPin ? "text" : "password"}
                          inputMode="numeric"
                          maxLength={4}
                          autoComplete="off"
                          value={pinInput}
                          onChange={(e) => {
                            setPinInput(sanitizePinInput(e.target.value));
                            setUnlockError(null);
                          }}
                          placeholder="● ● ● ●"
                          className="w-full min-w-0 pl-4 pr-11 py-2.5 rounded-2xl bg-[#fdf9ff] border border-violet-200 text-center text-base font-black tracking-[0.4em] text-[#261e3c] placeholder:tracking-[0.3em] placeholder:text-slate-300 focus:outline-none focus:border-[#5c489b] focus:bg-white transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPin((v) => !v)}
                          aria-label={showPin ? "PIN 숨기기" : "PIN 보기"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-xl text-slate-400 hover:bg-violet-100 hover:text-[#4c3787]"
                        >
                          {showPin ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {unlockError && (
                      <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700 leading-snug break-keep">
                        ⚠️ {unlockError}
                        {lockedSeconds > 0 && (
                          <span className="block mt-1 text-[11px] text-rose-600">
                            잠금 해제까지 {Math.floor(lockedSeconds / 60)}분{" "}
                            {lockedSeconds % 60}초 남음
                          </span>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={unlocking || lockedSeconds > 0 || pinInput.length < 4}
                      className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-55 text-white text-xs font-black transition"
                    >
                      {unlocking ? "확인 중..." : "기존 PIN으로 잠금 해제"}
                    </button>
                  </form>
                )}
              </div>
            )}

            <div className="pt-1 flex items-center justify-between text-xs text-slate-500">
              <Link
                href="/"
                className="inline-flex items-center gap-1 font-bold text-[#5c489b] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                홈으로 돌아가기
              </Link>
              <a
                href={BUSINESS_INFO.emailInquiryHref}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5c489b] hover:underline"
              >
                <Mail className="w-3 h-3 shrink-0" />
                이메일 문의: {BUSINESS_INFO.email}
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (status === "not_found" || status === "error" || !order) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] flex items-center justify-center p-4">
        <div className="glass-card rounded-[32px] p-8 max-w-md w-full text-center space-y-4">
          <p className="text-3xl">🌕</p>
          <h1 className="font-serif text-lg font-black text-[#261e3c]">
            {status === "not_found"
              ? "해당 주문 결과지를 찾을 수 없어요"
              : "결과지를 불러오는 중 오류가 발생했어요"}
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed break-keep">
            주문번호({orderCode})를 다시 확인하시거나, 홈 화면 마이페이지에서
            휴대폰 6자리 문자 인증으로 내 결과지를 불러와 보세요.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-5 py-3 text-xs font-black text-white shadow-md"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            달토사주 홈으로 이동
          </Link>
          <p className="text-[11px] text-slate-500 pt-1">
            계속 문제가 발생한다면{" "}
            <a
              href={BUSINESS_INFO.emailInquiryHref}
              className="font-bold text-[#5c489b] underline underline-offset-2"
            >
              고객센터 이메일 ({BUSINESS_INFO.email})
            </a>
            로 문의해 주세요.
          </p>
        </div>
      </div>
    );
  }

  const crossSellOptions = CROSS_SELL_CANDIDATES.filter(
    (c) => c.id !== order.menu
  );
  const currentMenuTitle =
    MENU_ITEMS.find((m) => m.id === order.menu)?.title ?? "정밀 사주";

  return (
    <>
      <AuraBackground element={order.report.dominantElement} />

      <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-4 space-y-3">
        {/* 관리자 열람 배너 */}
        {accessVia === "admin" && (
          <div className="rounded-2xl bg-[#291c4d] text-amber-200 px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-extrabold shadow-md">
            <span>👑 관리자 세션으로 고객 PIN 없이 결과지를 열람 중입니다.</span>
            <Link
              href="/admin"
              className="rounded-full bg-white/15 hover:bg-white/25 px-3 py-1 text-[11px] text-white whitespace-nowrap transition"
            >
              관리자 센터 →
            </Link>
          </div>
        )}

        {/* 영구 보관 주문 정보 & 전용 링크 바 */}
        <div className="glass-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 border border-white/90">
          <div className="min-w-0 space-y-0.5 text-left">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10px] font-extrabold">
                <ShieldCheck className="w-3 h-3" />
                {order.hasPin ? "본인인증 보호 보관 (열람 1년)" : "기존 주문 (레거시)"}
              </span>
              <span className="text-xs font-black text-[#261e3c]">
                주문번호 {order.orderCode}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              {order.userName}님 · {currentMenuTitle}
              {order.parentOrderCode
                ? ` · 추가 주문(기준: ${order.parentOrderCode})`
                : ""}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyPermanentLink}
              className="inline-flex items-center gap-1 rounded-full bg-white hover:bg-violet-50 border border-violet-200 px-3 py-1.5 text-[11px] font-extrabold text-[#4c3787] transition whitespace-nowrap"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  링크 복사됨
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  결과 링크 복사
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setChatContext(
                  `[${currentMenuTitle}] ${order.report.oneLineFact}`
                );
                setChatOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              1:1 상담 ({persistedMessages.filter((m) => m.role === "user").length}/20)
            </button>
          </div>
        </div>
      </div>

      {/* 본문 사주 결과지 */}
      <ResultView
        key={`${order.orderCode}-${compatErrorSeq}`}
        initialReport={order.report}
        initialPaidPlan={order.paidPlan ?? "allinone"}
        initialTodayCardUnlocked
        initialPhone={order.keeperPhone}
        existingOrderCode={order.orderCode}
        walletCoins={walletCoins}
        freeChatTickets={1}
        onUnlockWithCoins={handleOrderUnlockWithCoins}
        onRedrawCard={handleOrderRedrawCard}
        onOpenChargeModal={(required, label) => {
          setChargeRequiredCoins(required ?? 1);
          setChargeContextLabel(label ?? "인연 궁합 스캔");
          setChargeModalOpen(true);
        }}
        onOpenChat={(ctx) => {
          setChatContext(ctx);
          setChatOpen(true);
        }}
        onResetHome={() => router.push("/")}
        onGoDeepTab={() => router.push("/")}
      />

      {/* 추가 주문 (교차판매 · 부모 주문 PIN/정보 자동 승계) */}
      <section className="max-w-3xl mx-auto w-full px-4 sm:px-6 pb-16">
        <div className="glass-card rounded-[28px] p-5 border border-violet-200/80 space-y-3.5 text-left">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[10px] font-extrabold">
              <Sparkles className="w-3 h-3" />
              생년월일 재입력 없음 · 당근으로 즉시 열기
            </span>
            <h2 className="font-serif text-base sm:text-lg font-black text-[#261e3c]">
              {order.userName}님 사주로 다른 테마도 바로 열어볼까요?
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed break-keep">
              생년월일을 다시 입력하지 않고 기존 주문({order.orderCode})의 정보를
              그대로 이어받아 보유 당근으로 즉시 새 결과지를 발급해 드려요.
            </p>
          </div>

          {crossSellError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">
              ⚠️ {crossSellError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {crossSellOptions.map((item) => {
              const busy = crossSellLoadingMenu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={crossSellLoadingMenu !== null}
                  onClick={() => {
                    setCrossSellError(null);
                    setPendingCrossSell(item);
                  }}
                  className="rounded-2xl bg-white/95 hover:bg-violet-50/70 border border-violet-100 hover:border-violet-300 p-3.5 text-left flex items-center justify-between gap-2.5 transition disabled:opacity-60 shadow-2xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs sm:text-sm font-black text-[#261e3c] truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500 break-keep">
                      {item.subtitle}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white px-3 py-1.5 text-[11px] font-black whitespace-nowrap">
                    {busy ? "생성 중..." : `🥕 ${item.coinCost}개`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {chatOpen && (
        <SajuChatDrawer
          open={chatOpen}
          orderCode={order.orderCode}
          initialServerMessages={persistedMessages}
          walletId={order.orderCode}
          profile={{
            name: order.userName,
            gender: order.gender,
            birthDate: order.birthDate,
            calendarType: order.calendarType,
            birthHour: order.birthHour,
            birthRegion: order.report?.input?.birthRegion || "서울",
          }}
          coins={walletCoins}
          freeChatTickets={0}
          followUpCredits={Math.max(
            0,
            20 - persistedMessages.filter((m) => m.role === "user").length
          )}
          initialContext={chatContext}
          activeReport={order.report}
          onClose={() => setChatOpen(false)}
          onConsumeForChat={handleOrderChatConsume}
          onOpenChargeModal={() => {
            setChargeRequiredCoins(1);
            setChargeContextLabel("달토 1:1 수다 9회 충전");
            setChargeModalOpen(true);
          }}
          onMessagesSynced={(nextMsgs) => setPersistedMessages(nextMsgs)}
          onUnauthorized={() => {
            removeOrderAccessToken(order.orderCode);
            setChatOpen(false);
            setStatus("locked");
          }}
        />
      )}

      {/* 추가 주문 당근 차감 재확인 모달 (전자상거래법 제14조·제17조 제6항 청약철회 제한 고지) */}
      {pendingCrossSell && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingCrossSell(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1b1334]/50 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[28px] bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] border border-white/90 p-5 shadow-2xl text-left space-y-3.5"
          >
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-[#4c3787] px-2.5 py-0.5 text-[10px] font-extrabold">
                당근 사용 확인
              </span>
              <h3 className="font-serif text-base font-black text-[#261e3c]">
                {withParticle(pendingCrossSell.title, "을/를")} 열까요?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed break-keep">
                보유 중인{" "}
                <strong className="text-[#c2410c]">
                  당근 {pendingCrossSell.coinCost}개
                </strong>
                가 즉시 차감되며, {order.userName}님 사주로 새 결과지가 바로
                생성됩니다.
              </p>
            </div>
            <p className="rounded-xl bg-white/85 border border-violet-100 px-3 py-2 text-[11px] text-slate-500 leading-relaxed break-keep">
              ※ 당근을 사용하여 디지털 콘텐츠가 즉시 생성·열람된 이후에는
              전자상거래법 제17조에 따라 해당 사용분의 청약철회가 제한됩니다.
              (열람 기간: 생성일로부터 1년)
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingCrossSell(null)}
                className="py-2.5 rounded-xl bg-white border border-violet-200 text-xs font-extrabold text-slate-600 hover:bg-slate-50 transition"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingCrossSell;
                  setPendingCrossSell(null);
                  void handleCrossSellOrder(target);
                }}
                className="py-2.5 rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white text-xs font-black shadow-sm hover:brightness-105 transition"
              >
                🥕 당근 {pendingCrossSell.coinCost}개로 열기
              </button>
            </div>
          </div>
        </div>
      )}

      {chargeModalOpen && (
        <WalletChargeModal
          open={chargeModalOpen}
          requiredCoins={chargeRequiredCoins}
          unlockContextLabel={chargeContextLabel}
          currentCoins={walletCoins}
          authenticatedPhoneMasked={
            accessVia === "phone_session" ? order.phoneMasked || "인증됨" : ""
          }
          sessionChecked={accessVia === "phone_session"}
          profile={{
            name: order.userName,
            birthDate: order.birthDate,
            gender: order.gender,
            calendarType: order.calendarType,
            birthHour: order.birthHour,
          }}
          onClose={() => setChargeModalOpen(false)}
          onWalletSynced={(w) => setWalletCoins(w.coins)}
        />
      )}
    </>
  );
}
