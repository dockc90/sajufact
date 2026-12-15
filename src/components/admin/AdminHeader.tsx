"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUp,
  BarChart3,
  ChevronDown,
  Inbox,
  KeyRound,
  Lightbulb,
  LogOut,
  Megaphone,
  Receipt,
  RefreshCw,
  Star,
  Ticket,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  computeAdminHeaderMinimized,
  computeCenteredTabScrollLeft,
} from "@/lib/admin-header-scroll";
import { formatUnseenTabLabel } from "@/lib/admin-tab-badges";

export type AdminHeaderTabKey =
  | "orders"
  | "analytics"
  | "sales"
  | "utm"
  | "wallets"
  | "coupons"
  | "reviews"
  | "insights"
  | "inquiries"
  | "refunds";

export interface AdminRuntimeMeta {
  geminiConfigured: boolean;
  geminiModel: string;
  deepseekConfigured: boolean;
  deepseekModel: string;
  grobleWebhookConfigured: boolean;
  groblePackagesConfiguredCount: number;
  solapiOtpMode?:
    | "alimtalk_and_sms"
    | "alimtalk_only"
    | "sms_only"
    | "unconfigured";
  supabaseMode: "service_role" | "anon";
  ga4Configured?: boolean;
  visitsSchemaReady?: boolean;
  region: string;
}

export interface AdminHeaderProps {
  activeTab: AdminHeaderTabKey;
  onSelectTab: (tab: AdminHeaderTabKey) => void;
  generatedAt?: string;
  meta?: AdminRuntimeMeta;
  isRefreshing: boolean;
  onRefresh: () => void;
  onLogout: () => void;
  unseenOrdersCount: number;
  lockedOrdersCount: number;
  unseenUtmCount: number;
  unseenInsightsCount: number;
  unresolvedInquiriesCount: number;
  pendingRefundCount: number;
}

function AdminMetaStatus({ meta }: { meta?: AdminRuntimeMeta }) {
  if (!meta) {
    return (
      <p className="mt-0.5 text-xs text-purple-100/75">
        기간별 통계 · 매출/AI원가 · 당근 지갑 · 고객 고민 · 문의/환불 통합 관리
      </p>
    );
  }

  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-purple-100/80">
      <span className="inline-flex items-center gap-1">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            meta.geminiConfigured ? "bg-emerald-400" : "bg-rose-400"
          }`}
        />
        Gemini: <strong className="text-amber-200">{meta.geminiModel}</strong>
      </span>
      <span className="inline-flex items-center gap-1">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            meta.deepseekConfigured ? "bg-emerald-400" : "bg-amber-300"
          }`}
        />
        DeepSeek:{" "}
        <strong className="text-pink-200">
          {meta.deepseekConfigured ? meta.deepseekModel : "미설정"}
        </strong>
      </span>
      <span>
        결제:{" "}
        <strong className="text-white">
          {meta.grobleWebhookConfigured
            ? `그로블 Pro (웹훅 ON · 상품 ${meta.groblePackagesConfiguredCount}/5)`
            : meta.groblePackagesConfiguredCount > 0
              ? `그로블 (상품 ${meta.groblePackagesConfiguredCount}/5 · 웹훅 미설정)`
              : "그로블 URL 대기"}
        </strong>
      </span>
      <span>
        GA4:{" "}
        <strong
          className={meta.ga4Configured ? "text-emerald-300" : "text-amber-200"}
        >
          {meta.ga4Configured ? "ON" : "미설정"}
        </strong>
      </span>
      <span>
        방문추적:{" "}
        <strong
          className={
            meta.visitsSchemaReady ? "text-emerald-300" : "text-amber-200"
          }
        >
          {meta.visitsSchemaReady ? "DB ON" : "SQL 대기"}
        </strong>
      </span>
      <span>
        OTP 인증:{" "}
        <strong className="text-white">
          {meta.solapiOtpMode === "alimtalk_and_sms"
            ? "솔라피(알림톡+SMS)"
            : meta.solapiOtpMode === "alimtalk_only"
              ? "솔라피(카카오 알림톡)"
              : meta.solapiOtpMode === "sms_only"
                ? "솔라피(SMS)"
                : "알림톡 설정 대기"}
        </strong>
      </span>
      <span>
        DB:{" "}
        <strong className="text-white">
          {meta.supabaseMode === "service_role" ? "ServiceRole" : "Anon"}
        </strong>{" "}
        ({meta.region})
      </span>
    </div>
  );
}

export function AdminHeader({
  activeTab,
  onSelectTab,
  generatedAt,
  meta,
  isRefreshing,
  onRefresh,
  onLogout,
  unseenOrdersCount,
  lockedOrdersCount,
  unseenUtmCount,
  unseenInsightsCount,
  unresolvedInquiriesCount,
  pendingRefundCount,
}: AdminHeaderProps) {
  const fullHeaderRef = useRef<HTMLElement | null>(null);
  const miniBarRef = useRef<HTMLDivElement | null>(null);
  const compactTabsRef = useRef<HTMLDivElement | null>(null);
  const isMinimizedRef = useRef(false);

  const [isMinimized, setIsMinimized] = useState(false);
  const [isMiniDrawerOpen, setIsMiniDrawerOpen] = useState(false);

  const formattedUpdatedTime = useMemo(() => {
    if (!generatedAt) return null;
    return new Date(generatedAt).toLocaleTimeString("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }, [generatedAt]);

  const tabs = useMemo(
    () =>
      [
        {
          key: "orders" as const,
          label: formatUnseenTabLabel("주문 · PIN 관리", unseenOrdersCount),
          icon: KeyRound,
          alertCount: lockedOrdersCount,
        },
        {
          key: "analytics" as const,
          label: "분석 · 통계",
          icon: BarChart3,
          alertCount: 0,
        },
        {
          key: "sales" as const,
          label: "매출 · AI원가",
          icon: TrendingUp,
          alertCount: 0,
        },
        {
          key: "utm" as const,
          label: formatUnseenTabLabel("SNS · UTM", unseenUtmCount),
          icon: Megaphone,
          alertCount: 0,
        },
        {
          key: "wallets" as const,
          label: "유저 · 당근",
          icon: Wallet,
          alertCount: 0,
        },
        {
          key: "coupons" as const,
          label: "쿠폰 관리",
          icon: Ticket,
          alertCount: 0,
        },
        {
          key: "reviews" as const,
          label: "후기 · 슬라이더",
          icon: Star,
          alertCount: 0,
        },
        {
          key: "insights" as const,
          label: formatUnseenTabLabel("고객 고민", unseenInsightsCount),
          icon: Lightbulb,
          alertCount: 0,
        },
        {
          key: "inquiries" as const,
          label: formatUnseenTabLabel("문의 · 리뷰", unresolvedInquiriesCount),
          icon: Inbox,
          alertCount: 0,
        },
        {
          key: "refunds" as const,
          label: formatUnseenTabLabel("환불 · 결제", pendingRefundCount),
          icon: Receipt,
          alertCount: 0,
        },
      ] as const,
    [
      unseenOrdersCount,
      lockedOrdersCount,
      unseenUtmCount,
      unseenInsightsCount,
      unresolvedInquiriesCount,
      pendingRefundCount,
    ]
  );

  // Track when the in-flow full header exits the viewport so the compact fixed bar
  // slides in with zero document layout shift and hysteresis against edge jitter.
  useEffect(() => {
    let rafId: number | null = null;

    const syncMinimizedState = () => {
      rafId = null;
      const headerEl = fullHeaderRef.current;
      if (!headerEl) return;
      const rect = headerEl.getBoundingClientRect();
      const nextMinimized = computeAdminHeaderMinimized({
        scrollY: window.scrollY,
        headerBottom: rect.bottom,
        isCurrentlyMinimized: isMinimizedRef.current,
      });

      if (nextMinimized !== isMinimizedRef.current) {
        isMinimizedRef.current = nextMinimized;
        setIsMinimized(nextMinimized);
        if (!nextMinimized) {
          setIsMiniDrawerOpen(false);
        }
      }
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(syncMinimizedState);
    };

    scheduleSync();
    window.addEventListener("scroll", scheduleSync, { passive: true });
    window.addEventListener("resize", scheduleSync, { passive: true });

    return () => {
      window.removeEventListener("scroll", scheduleSync);
      window.removeEventListener("resize", scheduleSync);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  // Keep the active tab centered horizontally inside the minimized tab strip.
  useEffect(() => {
    if (!isMinimized) return;
    const container = compactTabsRef.current;
    if (!container) return;
    const activeBtn = container.querySelector<HTMLButtonElement>(
      `[data-compact-tab="${activeTab}"]`
    );
    if (!activeBtn) return;

    const targetLeft = computeCenteredTabScrollLeft({
      tabOffsetLeft: activeBtn.offsetLeft,
      tabWidth: activeBtn.offsetWidth,
      containerWidth: container.clientWidth,
      containerScrollWidth: container.scrollWidth,
    });

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    container.scrollTo({
      left: targetLeft,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, [activeTab, isMinimized]);

  // Close the quick-expand drawer on Escape or outside click.
  useEffect(() => {
    if (!isMinimized || !isMiniDrawerOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMiniDrawerOpen(false);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (miniBarRef.current && target && !miniBarRef.current.contains(target)) {
        setIsMiniDrawerOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isMinimized, isMiniDrawerOpen]);

  const handleScrollToTop = useCallback(() => {
    setIsMiniDrawerOpen(false);
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, []);

  const handleCompactTabClick = useCallback(
    (tab: AdminHeaderTabKey) => {
      setIsMiniDrawerOpen(false);
      if (tab !== activeTab) {
        onSelectTab(tab);
      }
      handleScrollToTop();
    },
    [activeTab, onSelectTab, handleScrollToTop]
  );

  const showMiniDrawer = isMinimized && isMiniDrawerOpen;

  return (
    <>
      {/* Full in-flow top header (scrolls away naturally with zero layout jump) */}
      <header
        ref={fullHeaderRef}
        className="moonlight-atelier-bg border-b border-white/15 text-white shadow-[0_10px_32px_rgba(27,19,52,0.22)]"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-lg font-black tracking-tight text-white">
                달토사주 운영 어드민 🌕
              </h1>
              {formattedUpdatedTime && (
                <span className="hidden rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-purple-100/85 sm:inline-block">
                  갱신 {formattedUpdatedTime}
                </span>
              )}
            </div>
            <AdminMetaStatus meta={meta} />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              새로고침
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-500/25 px-3 py-1.5 text-xs font-bold text-rose-100 transition hover:bg-rose-500/40"
            >
              <LogOut className="h-3.5 w-3.5" />
              로그아웃
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-extrabold text-[#261e3c] transition hover:bg-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              홈으로
            </Link>
          </div>
        </div>

        {/* Navigation Tabs (full width, never collides with period selector) */}
        <div className="mx-auto max-w-6xl border-t border-white/10 px-4 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onSelectTab(t.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-sm"
                      : "text-purple-100/80 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                  {t.alertCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-black text-white">
                      {t.alertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Minimized floating top bar when scrolled past the full header */}
      <div
        ref={miniBarRef}
        aria-hidden={!isMinimized}
        inert={!isMinimized}
        data-minimized={isMinimized ? "true" : "false"}
        className={`moonlight-atelier-bg fixed inset-x-0 top-0 z-30 border-b border-white/15 text-white shadow-[0_10px_28px_rgba(27,19,52,0.34)] transition-all duration-200 ease-out motion-reduce:transition-none ${
          isMinimized
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-full opacity-0"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-1.5 sm:px-4">
          <button
            type="button"
            onClick={handleScrollToTop}
            title="맨 위로 이동"
            aria-label="달토사주 운영 어드민 맨 위로 이동"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <span className="relative inline-flex items-center">
              <span aria-hidden="true">🌕</span>
              {meta && (
                <span
                  className={`absolute -right-0.5 -bottom-0.5 h-1.5 w-1.5 rounded-full ring-1 ring-[#1b1334] ${
                    meta.geminiConfigured ? "bg-emerald-400" : "bg-rose-400"
                  }`}
                />
              )}
            </span>
            <span className="hidden font-serif font-black tracking-tight sm:inline">
              어드민
            </span>
          </button>

          <nav
            aria-label="어드민 빠른 탭 이동"
            className="relative min-w-0 flex-1"
          >
            <div
              ref={compactTabsRef}
              className="no-scrollbar flex items-center gap-1 overflow-x-auto py-0.5 pr-5 lg:pr-0"
            >
              {tabs.map((t) => {
                const Icon = t.icon;
                const isActive = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    data-compact-tab={t.key}
                    onClick={() => handleCompactTabClick(t.key)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold transition ${
                      isActive
                        ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-sm"
                        : "text-purple-100/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{t.label}</span>
                    {t.alertCount > 0 && (
                      <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 text-[10px] font-black text-white">
                        {t.alertCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[#291c4d] to-transparent lg:hidden"
            />
          </nav>

          <div className="flex shrink-0 items-center gap-1 border-l border-white/15 pl-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="새로고침"
              aria-label="데이터 새로고침"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setIsMiniDrawerOpen((prev) => !prev)}
              aria-expanded={showMiniDrawer}
              aria-controls="admin-mini-header-drawer"
              aria-label={
                showMiniDrawer ? "상단바 상세 접기" : "상단바 상세 펼치기"
              }
              title="상단 상태 · 로그아웃 · 홈으로"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${
                showMiniDrawer
                  ? "border-amber-200/50 bg-amber-200/20 text-amber-100"
                  : "border-white/15 bg-white/10 text-purple-100 hover:bg-white/20 hover:text-white"
              }`}
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  showMiniDrawer ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>
        </div>

        {/* Optional expandable status & quick-actions drawer */}
        {showMiniDrawer && (
          <div
            id="admin-mini-header-drawer"
            className="border-t border-white/12 bg-[#1b1334]/95 px-4 py-3 backdrop-blur-md"
          >
            <div className="mx-auto max-w-6xl space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-serif text-sm font-black tracking-tight text-white">
                    달토사주 운영 어드민 🌕
                  </span>
                  {formattedUpdatedTime && (
                    <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-purple-100/85">
                      갱신 {formattedUpdatedTime}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleScrollToTop}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                    맨 위로
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMiniDrawerOpen(false);
                      onLogout();
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-300/35 bg-rose-500/25 px-2.5 py-1.5 text-xs font-bold text-rose-100 transition hover:bg-rose-500/40"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    로그아웃
                  </button>
                  <Link
                    href="/"
                    onClick={() => setIsMiniDrawerOpen(false)}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/95 px-2.5 py-1.5 text-xs font-extrabold text-[#261e3c] transition hover:bg-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    홈으로
                  </Link>
                </div>
              </div>
              <AdminMetaStatus meta={meta} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
