"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { BUSINESS_INFO } from "@/lib/legal";
import { AuraBackground } from "@/components/AuraBackground";
import {
  PhoneOtpAuthBox,
  type OtpVerifiedPayload,
} from "@/components/PhoneOtpAuthBox";
import {
  WALLET_STORAGE_KEY,
  appendPaymentHistory,
} from "@/lib/client-storage";
import {
  saveOrderAccessToken,
  upsertRecentOrderBookmark,
} from "@/lib/order-client";
import type { SanitizedOrder } from "@/lib/order-db";
import type { SanitizedWallet } from "@/lib/wallet-db";
import {
  buildWalletAuthHeaders,
  clearPendingChargeRef,
  loadPendingChargeRef,
} from "@/lib/wallet-client";

interface ChargeIntentSummary {
  refCode: string;
  packId: string;
  packName: string;
  status: "pending" | "completed" | "partial_refunded" | "refunded" | "failed";
  expectedAmount: number;
  expectedCoins: number;
  paidAmount: number | null;
  creditedCoins: number;
  grobleOrderId: string | null;
}

function syncWalletToLocalStorage(wallet: SanitizedWallet) {
  try {
    const raw = window.localStorage.getItem(WALLET_STORAGE_KEY);
    const prev = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const merged = {
      ...prev,
      walletId: wallet.walletId,
      coins: wallet.coins,
      freeChatTickets: wallet.freeChatTickets,
      chatFollowUpCredits: wallet.chatFollowUpCredits,
      lastFreeResetKey: wallet.lastFreeResetKey,
      unlockedReportIds: Array.from(
        new Set([
          ...((prev.unlockedReportIds as string[] | undefined) || []),
          ...wallet.unlockedReportIds,
        ])
      ),
      profile: prev.profile || wallet.profile,
    };
    window.localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
}

function sanitizeReturnPath(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/charge/complete")
  ) {
    return "/";
  }
  return trimmed;
}

export function ChargeCompleteClient() {
  const searchParams = useSearchParams();
  const [refCode, setRefCode] = useState<string>("");
  const [returnPath, setReturnPath] = useState<string>("/");
  const [rechecking, setRechecking] = useState(false);
  const [phase, setPhase] = useState<
    "checking" | "completed" | "pending" | "needs_auth" | "error"
  >("checking");
  const [intent, setIntent] = useState<ChargeIntentSummary | null>(null);
  const [wallet, setWallet] = useState<SanitizedWallet | null>(null);
  const [connectedPhoneMasked, setConnectedPhoneMasked] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkStatus = useCallback(async (targetRef: string) => {
    const queryKey = targetRef || "latest";

    try {
      const res = await fetch(
        `/api/wallet/charge-intent/${encodeURIComponent(queryKey)}`,
        {
          headers: buildWalletAuthHeaders(),
          credentials: "include",
          cache: "no-store",
        }
      );

      const data = (await res.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        phoneMasked?: string;
        requiresPin?: boolean;
        requiresPhoneAuth?: boolean;
        error?: string;
        intent?: ChargeIntentSummary | null;
        wallet?: SanitizedWallet | null;
        orders?: Array<SanitizedOrder & { accessToken?: string }>;
      };

      if (res.status === 401 && (data.requiresPin || data.requiresPhoneAuth)) {
        setPhase("needs_auth");
        return "needs_auth" as const;
      }

      if (data.phoneMasked) {
        setConnectedPhoneMasked(data.phoneMasked);
      }

      if (Array.isArray(data.orders) && data.orders.length > 0) {
        for (const item of data.orders) {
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
      }

      // ref 유실 복귀(latest)인데 최근 30분 충전 건이 없는 경우: 지갑 동기화 완료 화면
      if (!targetRef && res.ok && data.ok && !data.intent && data.wallet) {
        setWallet(data.wallet);
        syncWalletToLocalStorage(data.wallet);
        setPhase("completed");
        return "completed" as const;
      }

      if (!res.ok || !data.ok || !data.intent) {
        setErrorMsg(data.error || "충전 상태를 확인하지 못했습니다.");
        setPhase("error");
        return "error" as const;
      }

      if (!targetRef && data.intent.refCode) {
        setRefCode(data.intent.refCode);
      }
      setIntent(data.intent);
      if (data.wallet) {
        setWallet(data.wallet);
        syncWalletToLocalStorage(data.wallet);
      }

      if (data.intent.status === "completed") {
        clearPendingChargeRef();
        appendPaymentHistory({
          id: `groble-${data.intent.refCode}`,
          kind: "charge",
          title: `${data.intent.packName} (+${data.intent.creditedCoins || data.intent.expectedCoins}당근)`,
          amountText: `+🥕 ${data.intent.creditedCoins || data.intent.expectedCoins}개`,
          detail: `${(data.intent.paidAmount ?? data.intent.expectedAmount).toLocaleString()}원 · 간편결제`,
          createdAt: new Date().toLocaleString("ko-KR"),
          walletId: data.wallet?.walletId,
        });
        setPhase("completed");
        return "completed" as const;
      }

      if (data.intent.status === "failed") {
        clearPendingChargeRef();
        setErrorMsg(
          `결제 승인 검증이 보류되었거나 만료된 요청입니다 (참조번호: ${data.intent.refCode}). 실제 결제가 완료되었다면 아래 다시 확인하기를 누르거나 고객센터로 문의해 주세요.`
        );
        setPhase("error");
        return "error" as const;
      }

      if (
        data.intent.status === "refunded" ||
        data.intent.status === "partial_refunded"
      ) {
        clearPendingChargeRef();
        setErrorMsg(
          `이미 환불 처리된 충전 내역입니다 (참조번호: ${data.intent.refCode}).`
        );
        setPhase("error");
        return "error" as const;
      }

      setPhase("pending");
      return "pending" as const;
    } catch {
      setErrorMsg("네트워크 오류가 발생했습니다. 다시 확인해 주세요.");
      setPhase("error");
      return "error" as const;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;

    const queryRef =
      searchParams.get("ref")?.trim() ||
      searchParams.get("sellerReference")?.trim() ||
      "";
    const pending = loadPendingChargeRef();
    const resolvedRef = queryRef || pending?.refCode || "";
    const resolvedReturnPath = sanitizeReturnPath(pending?.returnPath);

    queueMicrotask(() => {
      if (cancelled) return;
      setRefCode(resolvedRef);
      setReturnPath(resolvedReturnPath);

      let attempts = 0;
      const runPoll = async () => {
        if (cancelled) return;
        const result = await checkStatus(resolvedRef);
        attempts += 1;
        if (!cancelled && result === "pending" && attempts < 20) {
          pollTimer = setTimeout(() => {
            void runPoll();
          }, 2000);
        }
      };
      void runPoll();
    });

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [searchParams, checkStatus]);

  // 모바일 외부 결제앱(카카오페이·토스·그로블) 완료 후 브라우저 복귀 시 자동 재확인
  useEffect(() => {
    if (phase !== "pending" || !refCode) return;
    const recheck = () => {
      if (document.visibilityState === "visible") {
        void checkStatus(refCode);
      }
    };
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [phase, refCode, checkStatus]);

  const handleOtpRecovered = (result: OtpVerifiedPayload) => {
    if (result.phoneMasked) {
      setConnectedPhoneMasked(result.phoneMasked);
    }
    if (result.wallet) {
      setWallet(result.wallet);
      syncWalletToLocalStorage(result.wallet);
    }
    if (refCode) {
      void checkStatus(refCode);
    } else {
      setPhase("completed");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] text-[#261e3c] relative overflow-x-clip flex items-center justify-center p-4">
      <AuraBackground element="wood" />

      <div className="relative z-10 w-full max-w-md rounded-[32px] glass-card border border-white/90 p-6 sm:p-7 shadow-[0_24px_60px_rgba(42,29,79,0.18)] text-center space-y-5">
        {phase === "checking" && (
          <div className="py-6 space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#5c489b] mx-auto" />
            <h1 className="font-serif text-lg font-black text-[#261e3c]">
              결제 승인 확인 중...
            </h1>
            <p className="text-xs text-slate-500 break-keep">
              당근이 지갑에 정상 적립되었는지 안전하게 검증하고 있어요.
            </p>
          </div>
        )}

        {phase === "completed" && (
          <div className="space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-emerald-100 to-amber-100 border border-emerald-200 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 px-3 py-0.5 text-[11px] font-extrabold">
                <Sparkles className="w-3 h-3" />
                당근 충전 완료
              </span>
              <h1 className="font-serif text-xl font-black text-[#261e3c]">
                {intent
                  ? `🥕 당근 ${intent.creditedCoins || intent.expectedCoins}개가 충전되었어요!`
                  : "🥕 지갑 동기화가 완료되었어요!"}
              </h1>
              {wallet && (
                <p className="text-sm font-black text-orange-600">
                  현재 총 보유 당근: 🥕 {wallet.coins}개
                </p>
              )}
              {(connectedPhoneMasked || wallet?.phoneMasked) && (
                <p className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] text-[#047857] border border-emerald-200/80 px-3 py-0.5 text-[11px] font-extrabold">
                  ✓ {connectedPhoneMasked || wallet?.phoneMasked} 지갑 자동 연결 (180일 유지)
                </p>
              )}
            </div>

            {intent && (
              <div className="rounded-2xl bg-white/85 border border-violet-100 p-3.5 text-left text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">상품명</span>
                  <strong className="text-[#261e3c]">{intent.packName}</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">결제 금액</span>
                  <strong className="text-[#261e3c]">
                    {(intent.paidAmount ?? intent.expectedAmount).toLocaleString()}원
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">참조 번호</span>
                  <code className="font-mono text-[11px] text-slate-600">
                    {intent.refCode}
                  </code>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed break-keep">
              결제창에서 인증하신 휴대폰 번호로 당근 지갑이 자동 연결되었어요. 이 기기에서 최대 180일간 로그인 상태가 자동 유지되며, 기기를 바꾸셔도 같은 번호 인증 한 번이면 당근과 결과지를 언제든 불러올 수 있어요.
            </p>

            <Link
              href={returnPath}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-sm font-black shadow-md flex items-center justify-center gap-1.5 transition"
            >
              <Sparkles className="w-4 h-4 text-amber-200" />
              {returnPath.startsWith("/result/")
                ? "보던 결과지로 돌아가기"
                : "사주 · 수다 바로 이용하러 가기"}
            </Link>
          </div>
        )}

        {phase === "pending" && (
          <div className="space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-amber-600" />
            </div>
            <div className="space-y-1">
              <h1 className="font-serif text-lg font-black text-[#261e3c]">
                결제 완료 알림을 기다리고 있어요
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed break-keep">
                결제가 방금 끝났다면 몇 초 안에 자동으로 당근이 적립됩니다. 결제 앱에서 막 돌아오셨다면 자동으로 다시 확인하며, 아래 버튼으로도 바로 확인할 수 있어요.
              </p>
              <p className="text-[11px] text-slate-400 leading-relaxed break-keep">
                ※ 결제를 시작한 브라우저가 아닌 다른 앱/브라우저로 전환된 경우, 결제 시 인증한 휴대폰 번호로 즉시 불러올 수 있어요.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={rechecking}
                onClick={async () => {
                  if (rechecking) return;
                  setRechecking(true);
                  try {
                    await checkStatus(refCode);
                  } finally {
                    setRechecking(false);
                  }
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white text-sm font-black flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60 transition"
              >
                <RefreshCw
                  className={rechecking ? "w-4 h-4 animate-spin" : "w-4 h-4"}
                />
                {rechecking ? "충전 상태 확인 중..." : "충전 상태 다시 확인하기"}
              </button>
              <Link
                href={returnPath}
                className="w-full py-2.5 rounded-2xl bg-white border border-violet-200 text-xs font-bold text-[#4c3787] flex items-center justify-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {returnPath.startsWith("/result/")
                  ? "보던 결과지로 돌아가기"
                  : "홈으로 돌아가기"}
              </Link>
              <a
                href={BUSINESS_INFO.emailInquiryHref}
                className="w-full py-2 rounded-xl text-[11px] font-bold text-[#5c489b] hover:underline inline-flex items-center justify-center gap-1"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                결제 확인이 지연되나요? 이메일 문의 ({BUSINESS_INFO.email})
              </a>
            </div>
          </div>
        )}

        {phase === "needs_auth" && (
          <div className="space-y-4 text-left">
            <div className="text-center space-y-1">
              <h1 className="font-serif text-lg font-black text-[#261e3c]">
                결제 시 인증한 번호로 지갑 불러오기
              </h1>
              <p className="text-xs text-slate-500 break-keep">
                다른 브라우저에서 열렸거나 쿠키가 초기화된 경우, 결제창에서 인증하신 휴대폰 번호로 6자리 문자 인증을 진행하면 충전된 당근이 바로 연결됩니다.
              </p>
            </div>

            <PhoneOtpAuthBox
              title=""
              submitLabel="당근 동기화"
              showGuidance
              onVerified={handleOtpRecovered}
            />
          </div>
        )}

        {phase === "error" && (
          <div className="space-y-4">
            <h1 className="font-serif text-lg font-black text-[#261e3c]">
              충전 내역을 확인하지 못했어요
            </h1>
            <p className="text-xs text-rose-600 font-semibold break-keep">
              {errorMsg || "잠시 후 다시 시도해 주세요."}
            </p>
            {refCode && (
              <button
                type="button"
                disabled={rechecking}
                onClick={async () => {
                  if (rechecking) return;
                  setRechecking(true);
                  try {
                    await checkStatus(refCode);
                  } finally {
                    setRechecking(false);
                  }
                }}
                className="w-full py-2.5 rounded-2xl bg-white border border-violet-200 text-xs font-bold text-[#4c3787] flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw
                  className={rechecking ? "w-3.5 h-3.5 animate-spin" : "w-3.5 h-3.5"}
                />
                {rechecking ? "충전 상태 확인 중..." : "충전 상태 다시 확인하기"}
              </button>
            )}
            <Link
              href={returnPath}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white text-sm font-black flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              {returnPath.startsWith("/result/")
                ? "보던 결과지로 돌아가기"
                : "홈으로 돌아가기"}
            </Link>
            <a
              href={BUSINESS_INFO.emailInquiryHref}
              className="w-full py-2 rounded-xl text-[11px] font-bold text-[#5c489b] hover:underline inline-flex items-center justify-center gap-1"
            >
              <Mail className="w-3.5 h-3.5 shrink-0" />
              고객센터 이메일 문의 ({BUSINESS_INFO.email})
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
