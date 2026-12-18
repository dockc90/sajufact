"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Coins,
  Cpu,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { AdminHeader } from "@/components/admin/AdminHeader";
import { AdminLoginView } from "@/components/admin/AdminLoginView";
import type { UtmAnalyticsData } from "@/components/admin/AdminUtmTab";
import {
  computeRefundChecklistState,
  extractStoredReclaimRecordFromLabels,
  extractStoredRefundSteps,
  REFUND_STEPS,
  type RefundPreReclaimRecord,
  type RefundStepId,
} from "@/lib/refund-steps";
import {
  computeUnconfirmedInquiryCounts,
  computeUnseenTimestampCount,
  computeUnseenUtmPaidCount,
  formatUnseenTabLabel,
  getLatestIsoTimestamp,
  readAdminTabSeenState,
  writeAdminTabSeenState,
  type AdminTabSeenState,
} from "@/lib/admin-tab-badges";
import { formatPhoneNumber } from "@/lib/order-security";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import {
  SNS_EVENT_REWARD_COINS,
  extractPhoneDigitsForSnsReward,
  extractSnsRewardPaidRecord,
  isSnsEventInquiryPaid,
  isValidKoreanMobileDigits,
  type SnsRewardPaidRecord,
} from "@/lib/sns-event";

const AdminWalletsTab = dynamic(
  () =>
    import("@/components/admin/AdminWalletsTab").then((m) => m.AdminWalletsTab),
  { ssr: false }
);
const AdminUtmTab = dynamic(
  () => import("@/components/admin/AdminUtmTab").then((m) => m.AdminUtmTab),
  { ssr: false }
);
const AdminRefundDetailModal = dynamic(
  () =>
    import("@/components/admin/AdminRefundDetailModal").then(
      (m) => m.AdminRefundDetailModal
    ),
  { ssr: false }
);
const AdminCouponsTab = dynamic(
  () =>
    import("@/components/admin/AdminCouponsTab").then((m) => m.AdminCouponsTab),
  { ssr: false }
);
const AdminReviewsTab = dynamic(
  () =>
    import("@/components/admin/AdminReviewsTab").then((m) => m.AdminReviewsTab),
  { ssr: false }
);

type InquiryType = "error" | "feedback" | "review" | "refund" | "sns_event";
type AdminTab =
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

interface AdminOrderItem {
  orderCode: string;
  id: string;
  userName: string;
  gender: string;
  birthDate: string;
  menu: string;
  paidPlan: string | null;
  keeperPhone: string;
  phoneDigits: string;
  hasPin: boolean;
  isLegacy: boolean;
  parentOrderCode: string | null;
  orderStatus: string;
  amount: number | null;
  payMethod: string | null;
  createdAt: string;
  updatedAt: string;
  isLocked: boolean;
  failedCount: number;
  lockedUntil: string | null;
}

function formatAdminUserLabel(raw?: string | null) {
  if (!raw) return "비로그인";
  return (
    raw
      .replace(/\s*\((?:naver|kakao|google)_[A-Za-z0-9_-]+\)/gi, "")
      .trim() || "비로그인"
  );
}

function parseRefundContent(content: string) {
  const [userPart, rest] = content.split("\n\n[약관 자동 검토:");
  if (!rest) {
    return { userContent: content, autoReview: null, draftReply: "" };
  }
  const [reviewPart, draftPart] = rest.split("\n\n[답변 초안]\n");
  return {
    userContent: userPart,
    autoReview: `[약관 자동 검토:${reviewPart}`,
    draftReply: draftPart ? draftPart.trim() : "",
  };
}

type PeriodDays = "1" | "3" | "7" | "15" | "30" | "all";
type MarketingChannel = "reels" | "push" | "product";

interface LinkedRefundCharge {
  refCode: string;
  grobleOrderId: string | null;
  walletId: string;
  packId: string;
  packName: string;
  status: "pending" | "completed" | "partial_refunded" | "refunded" | "failed";
  paidAmount: number;
  creditedCoins: number;
  refundedAmount: number;
  refundedCoins: number;
  remainingAmount: number;
  refundedAt: string | null;
  completedAt: string | null;
  webhookEventCount: number;
  liveWalletCoins: number | null;
  liveEstimate: {
    eligible: boolean;
    refundKind: "full" | "partial" | "ineligible";
    within7Days?: boolean | null;
    reasonCode?: string;
    finalRefundAmount: number;
    feeApplied: boolean;
    feeRatePct: number;
    feeAmount: number;
    refundablePaidCoins: number;
    coinsToDeduct: number;
    usedCoins: number;
    customerSummary: string;
  } | null;
}

interface AdminInquiry {
  id: string;
  user_id: string | null;
  user_email: string | null;
  type: InquiryType;
  title: string;
  content: string;
  status: string;
  admin_reply: string | null;
  rating: number | null;
  marketing_agreed: boolean | null;
  contact: string | null;
  selected_report_labels: string[] | null;
  images: string[] | null;
  created_at: string;
  refund_steps?: RefundStepId[];
  pre_reclaim?: RefundPreReclaimRecord | null;
  matched_wallet_id?: string | null;
  linked_charge?: LinkedRefundCharge | null;
  sns_reward_paid?: SnsRewardPaidRecord | null;
  sns_phone_digits?: string | null;
}

interface NameCount {
  name: string;
  count: number;
}

interface AnalyticsData {
  ok: boolean;
  days: number | "all";
  generatedAt: string;
  runtimeMeta?: {
    geminiConfigured: boolean;
    geminiModel: string;
    deepseekConfigured: boolean;
    deepseekModel: string;
    grobleWebhookConfigured: boolean;
    groblePackagesConfiguredCount: number;
    solapiOtpMode?: "alimtalk_and_sms" | "alimtalk_only" | "sms_only" | "unconfigured";
    supabaseMode: "service_role" | "anon";
    ga4Configured?: boolean;
    visitsSchemaReady?: boolean;
    region: string;
  };
  overview: {
    totalPageviews?: number;
    uniqueVisitors?: number;
    todayPageviews?: number;
    todayUniqueVisitors?: number;
    visitsSchemaReady?: boolean;
    totalUsers: number;
    allTimeUsers: number;
    totalReports: number;
    allTimeReports: number;
    paidReportCount: number;
    conversionRate: number;
    totalRevenue: number;
    paidPaymentCount: number;
    totalCoinsAll: number;
    avgCoins: number;
    totalFreeTicketsAll: number;
    totalUnlockedEvents: number;
    totalChatMessages: number;
    userChatCount: number;
    uniqueChatWallets: number;
    totalInquiries: number;
    pendingInquiries: number;
    pendingRefunds?: number;
    unresolvedErrors?: number;
    avgRating: number | null;
    marketingAgreedCount: number;
  };
  charts: {
    dailyTrend: Array<{ date: string; reports: number; users: number }>;
    hourlyDistribution: Array<{ hour: string; count: number }>;
    peakHour: string | null;
    menuPopularity: NameCount[];
    genderBreakdown: NameCount[];
    ageBreakdown: NameCount[];
    elementBreakdown: NameCount[];
    carrotUsageByFeature: NameCount[];
    paidPlans: NameCount[];
    payMethods: Array<{ name: string; count: number; amount: number }>;
  };
  worryKeywords: Array<{ word: string; count: number }>;
  recentWorries: Array<{
    id: string;
    menu: string;
    gender: string;
    ageGroup: string;
    worry: string;
    createdAt: string;
  }>;
  topUsers: Array<{
    walletId?: string;
    name: string;
    gender: string;
    ageGroup: string;
    coins: number;
    freeChatTickets?: number;
    unlockedCount: number;
    createdAt: string;
    updatedAt?: string;
  }>;
  businessInsights: string[];
  sales?: {
    totalRevenue: number;
    paidPaymentCount: number;
    avgOrderValue: number;
    refundedCount: number;
    refundedAmount: number;
    todayRevenue: number;
    todayPaymentCount: number;
    peakRevenueHour: string | null;
    periodAiCostKrw?: number;
    netProfitKrw?: number;
    aiCostRatioPct?: number;
    dailyRevenue: Array<{
      date: string;
      revenue: number;
      count: number;
      avgOrderValue: number;
      aiCostKrw?: number;
      aiCalls?: number;
      netProfitKrw?: number;
    }>;
    hourlyRevenue: Array<{ hour: string; revenue: number; count: number }>;
    planBreakdown: Array<{
      name: string;
      count: number;
      revenue: number;
      sharePct: number;
    }>;
    recentPayments: Array<{
      id: string;
      reportId?: string | null;
      merchantUid?: string | null;
      plan: string;
      amount: number;
      refundedAmount?: number;
      payMethod: string;
      status: string;
      createdAt: string;
    }>;
  };
  aiUsage?: {
    usingDedicatedLogTable?: boolean;
    validationFailedCount?: number;
    errorCount?: number;
    byOperation?: Array<{
      operation: string;
      calls: number;
      costKrw: number;
      totalTokens: number;
    }>;
    totalCalls: number;
    totalTokens: number;
    totalCostUsd: number;
    totalCostKrw: number;
    avgCostKrw: number;
    periodCalls?: number;
    periodTokens?: number;
    periodCostUsd?: number;
    periodCostKrw?: number;
    periodAvgCostKrw?: number;
    byModel: Array<{
      model: string;
      calls: number;
      totalTokens: number;
      costKrw: number;
    }>;
    recentLogs: Array<{
      id: string;
      userName: string | null;
      operation?: string;
      status?: string;
      menu: string;
      model: string;
      promptTokens: number;
      outputTokens: number;
      thinkingTokens: number;
      totalTokens: number;
      estimatedCostUsd: number;
      estimatedCostKrw: number;
      attempts: number;
      createdAt: string;
    }>;
  };
  utmAnalytics?: UtmAnalyticsData;
}

const PERIOD_OPTIONS: Array<{ key: PeriodDays; label: string }> = [
  { key: "1", label: "오늘(1일)" },
  { key: "3", label: "3일" },
  { key: "7", label: "7일" },
  { key: "15", label: "15일" },
  { key: "30", label: "30일" },
  { key: "all", label: "전체" },
];

const TYPE_LABEL: Record<InquiryType, { label: string; cls: string }> = {
  error: { label: "오류 문의", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  feedback: {
    label: "피드백",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  review: {
    label: "리뷰",
    cls: "bg-violet-50 text-violet-700 border-violet-200",
  },
  refund: {
    label: "환불 요청",
    cls: "bg-sky-50 text-sky-700 border-sky-200",
  },
  sns_event: {
    label: "SNS 인증",
    cls: "bg-[#fff4e8] text-[#c2410c] border-orange-200",
  },
};

const MENU_KR: Record<string, string> = {
  today: "오늘의 운세",
  lifetime: "990원 사주",
  newyear2027: "2027 정미년 신년운세",
  newyear: "신년운세",
  love: "내 사주 연애운",
  compatibility: "연애·인간 궁합 스캔",
  daeun: "인생 10년 대운 풀이",
  yeonun: "2026~2028 연운 스캔",
  taekil: "계약·이직·연애 택일",
  exam: "시험·합격운",
  wealth: "재물·직업·천직운",
  career: "직장·진로운",
  health: "건강운",
  tarot: "타로",
};

const ELEMENT_KR: Record<string, string> = {
  metal: "금(金)",
  water: "수(水)",
  wood: "목(木)",
  fire: "화(火)",
  earth: "토(土)",
};

const PLAN_KR: Record<string, string> = {
  carrot_1: "당근 1개",
  carrot_3: "당근 3개",
  carrot_5: "당근 5개",
  carrot_10: "당근 10개",
  carrot_20: "당근 20개",
  carrot_30: "당근 30개",
  allinone: "올인원 패키지",
  basic: "기본 플랜",
  single: "단건 결제",
  premium: "프리미엄 플랜",
};

const STATUS_OPTIONS = ["접수 완료", "확인 중", "답변 완료"] as const;

function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const csv = [
    headers.map(escape).join(","),
    ...rows.map((r) => r.map((c) => escape(String(c ?? ""))).join(",")),
  ].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function BreakdownCard({
  title,
  subtitle,
  items,
  labelMap,
  barColor = "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872]",
  unit = "건",
}: {
  title: string;
  subtitle?: string;
  items: NameCount[];
  labelMap?: Record<string, string>;
  barColor?: string;
  unit?: string;
}) {
  const total = items.reduce((sum, i) => sum + i.count, 0) || 1;
  return (
    <div className="glass-card rounded-3xl p-5">
      <div className="mb-4">
        <h3 className="font-serif text-sm font-black text-[#261e3c]">{title}</h3>
        {subtitle && (
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        )}
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-400">
          해당 기간 데이터가 없습니다.
        </p>
      ) : (
        <div className="space-y-3">
          {items.slice(0, 8).map((item) => {
            const pct = Math.round((item.count / total) * 100);
            const display = labelMap?.[item.name] || item.name;
            return (
              <div key={item.name}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{display}</span>
                  <span className="font-bold text-[#261e3c]">
                    {item.count.toLocaleString()}
                    {unit} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-violet-100/70">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const inquiriesLoadedRef = useRef(false);

  const [activeTab, setActiveTab] = useState<AdminTab>("analytics");
  const activeTabRef = useRef<AdminTab>("analytics");
  const [tabSeenState, setTabSeenState] = useState<AdminTabSeenState>(() =>
    readAdminTabSeenState()
  );
  const [salesStatusFilter, setSalesStatusFilter] = useState<
    "all" | "paid" | "refunded"
  >("all");
  const [paymentQuery, setPaymentQuery] = useState("");
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [walletSearchSeed, setWalletSearchSeed] = useState("");

  const [refundSubTab, setRefundSubTab] = useState<
    "pending" | "completed" | "rejected" | "all"
  >("pending");
  const [refundQuery, setRefundQuery] = useState("");
  const [selectedRefundId, setSelectedRefundId] = useState<string | null>(null);
  const [periodDays, setPeriodDays] = useState<PeriodDays>("15");
  const [marketingChannel, setMarketingChannel] =
    useState<MarketingChannel>("reels");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [adminOrders, setAdminOrders] = useState<AdminOrderItem[]>([]);
  const analyticsRef = useRef<AnalyticsData | null>(null);
  const adminOrdersRef = useRef<AdminOrderItem[]>([]);
  const periodDaysRef = useRef<PeriodDays>(periodDays);
  useEffect(() => {
    analyticsRef.current = analytics;
    adminOrdersRef.current = adminOrders;
    periodDaysRef.current = periodDays;
  }, [analytics, adminOrders, periodDays]);
  const [orderSearchQuery, setOrderSearchQuery] = useState("");
  const [orderPinFilter, setOrderPinFilter] = useState<
    "all" | "pin" | "legacy" | "locked"
  >("all");
  const [resetTargetOrder, setResetTargetOrder] =
    useState<AdminOrderItem | null>(null);
  const [resetNewPin, setResetNewPin] = useState("");
  const [showResetPin, setShowResetPin] = useState(false);
  const [resettingPin, setResettingPin] = useState(false);
  const [resetPinError, setResetPinError] = useState<string | null>(null);
  const [regeneratingOrderCode, setRegeneratingOrderCode] = useState<string | null>(null);
  const [inquiries, setInquiries] = useState<AdminInquiry[]>([]);
  const [filterType, setFilterType] = useState<"all" | InquiryType>("all");
  const [resolutionFilter, setResolutionFilter] = useState<
    "all" | "unresolved" | "resolved"
  >("all");
  const [inquiryQuery, setInquiryQuery] = useState("");
  const [worryQuery, setWorryQuery] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [rewardingSnsId, setRewardingSnsId] = useState<string | null>(null);
  const [previewImageSrc, setPreviewImageSrc] = useState<string | null>(null);
  useBodyScrollLock(Boolean(resetTargetOrder || previewImageSrc));
  const [savingRefundStepKey, setSavingRefundStepKey] = useState<string | null>(
    null
  );
  const [copiedReviewId, setCopiedReviewId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  const markTabSeen = useCallback(
    (
      tab: AdminTab,
      overrides?: {
        orders?: AdminOrderItem[];
        analyticsData?: AnalyticsData | null;
        days?: PeriodDays;
      }
    ) => {
      if (tab !== "orders" && tab !== "insights" && tab !== "utm") return;
      const nowIso = new Date().toISOString();
      const targetOrders = overrides?.orders ?? adminOrdersRef.current;
      const targetAna =
        overrides?.analyticsData !== undefined
          ? overrides.analyticsData
          : analyticsRef.current;
      const targetDays = overrides?.days ?? periodDaysRef.current;

      setTabSeenState((prev) => {
        let next: AdminTabSeenState = prev;
        if (tab === "orders") {
          const latest =
            getLatestIsoTimestamp([
              ...targetOrders.map((o) => o.createdAt),
              nowIso,
            ]) ?? nowIso;
          if (prev.ordersLastSeenAt === latest) return prev;
          next = { ...prev, ordersLastSeenAt: latest };
        } else if (tab === "insights") {
          const latest =
            getLatestIsoTimestamp([
              ...(targetAna?.recentWorries ?? []).map((w) => w.createdAt),
              nowIso,
            ]) ?? nowIso;
          if (prev.insightsLastSeenAt === latest) return prev;
          next = { ...prev, insightsLastSeenAt: latest };
        } else if (tab === "utm") {
          const paidOrders = targetAna?.utmAnalytics?.summary.paidOrders ?? 0;
          const latest =
            getLatestIsoTimestamp([
              ...(targetAna?.utmAnalytics?.byContent ?? []).map(
                (c) => c.lastSeenAt
              ),
              nowIso,
            ]) ?? nowIso;
          next = {
            ...prev,
            utmLastSeenAt: latest,
            utmSeenPaidByPeriod: {
              ...(prev.utmSeenPaidByPeriod ?? {}),
              [targetDays]: paidOrders,
            },
          };
        }
        writeAdminTabSeenState(next);
        return next;
      });
    },
    []
  );

  const handleSelectTab = useCallback(
    (tab: AdminTab) => {
      activeTabRef.current = tab;
      setActiveTab(tab);
      markTabSeen(tab);
    },
    [markTabSeen]
  );

  const handleUnauthorized = useCallback(() => {
    setIsAuthorized(false);
    setAnalytics(null);
    setInquiries([]);
    setAdminOrders([]);
  }, []);

  const loadAnalyticsOnly = useCallback(
    async (days: PeriodDays, forceRefresh = false) => {
      setAnalyticsLoading(true);
      setErrorMsg(null);
      try {
        const refreshQuery = forceRefresh ? "&refresh=1" : "";
        const anaRes = await fetch(
          `/api/admin/analytics?days=${days}${refreshQuery}`,
          { cache: "no-store" }
        );
        if (anaRes.status === 401 || anaRes.status === 403) {
          handleUnauthorized();
          return;
        }
        const anaData = (await anaRes.json()) as AnalyticsData;
        if (anaRes.ok && anaData.ok) {
          setAnalytics(anaData);
          if (
            activeTabRef.current === "insights" ||
            activeTabRef.current === "utm"
          ) {
            markTabSeen(activeTabRef.current, {
              analyticsData: anaData,
              days,
            });
          }
        } else {
          setErrorMsg("분석 데이터를 불러오는 데 일부 실패했습니다.");
        }
      } catch {
        setErrorMsg("네트워크 오류가 발생했습니다.");
      } finally {
        setAnalyticsLoading(false);
      }
    },
    [handleUnauthorized, markTabSeen]
  );

  const loadAllData = useCallback(
    async (days: PeriodDays, forceRefresh = false) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const refreshQuery = forceRefresh ? "&refresh=1" : "";
        const [inqRes, anaRes, ordRes] = await Promise.all([
          fetch("/api/inquiries?admin=1", { cache: "no-store" }),
          fetch(`/api/admin/analytics?days=${days}${refreshQuery}`, {
            cache: "no-store",
          }),
          fetch("/api/admin/orders?limit=300", { cache: "no-store" }),
        ]);

        if (
          inqRes.status === 401 ||
          inqRes.status === 403 ||
          anaRes.status === 401 ||
          anaRes.status === 403 ||
          ordRes.status === 401 ||
          ordRes.status === 403
        ) {
          handleUnauthorized();
          return;
        }

        const inqData = (await inqRes.json()) as {
          ok: boolean;
          error?: string;
          inquiries?: AdminInquiry[];
        };
        const anaData = (await anaRes.json()) as AnalyticsData;
        const ordData = (await ordRes.json()) as {
          ok?: boolean;
          orders?: AdminOrderItem[];
        };

        setIsAuthorized(true);
        inquiriesLoadedRef.current = true;
        const loadedOrders =
          ordRes.ok && ordData.ok && Array.isArray(ordData.orders)
            ? ordData.orders
            : null;
        if (loadedOrders) {
          setAdminOrders(loadedOrders);
        }
        if (inqRes.ok && inqData.ok) {
          const list = inqData.inquiries || [];
          setInquiries(list);
          const replies: Record<string, string> = {};
          const statuses: Record<string, string> = {};
          for (const item of list) {
            const parsed =
              item.type === "refund" ? parseRefundContent(item.content) : null;
            replies[item.id] = item.admin_reply || parsed?.draftReply || "";
            statuses[item.id] = item.status || "접수 완료";
          }
          setReplyDrafts(replies);
          setStatusDrafts(statuses);
        }

        const loadedAna = anaRes.ok && anaData.ok ? anaData : null;
        if (loadedAna) {
          setAnalytics(loadedAna);
        } else {
          setErrorMsg("분석 데이터를 불러오는 데 일부 실패했습니다.");
        }

        if (
          activeTabRef.current === "orders" ||
          activeTabRef.current === "insights" ||
          activeTabRef.current === "utm"
        ) {
          markTabSeen(activeTabRef.current, {
            orders: loadedOrders ?? undefined,
            analyticsData: loadedAna ?? undefined,
            days,
          });
        }
      } catch {
        setErrorMsg("네트워크 오류가 발생했습니다.");
      } finally {
        setLoading(false);
      }
    },
    [handleUnauthorized, markTabSeen]
  );

  useEffect(() => {
    if (!isAuthorized) {
      inquiriesLoadedRef.current = false;
    }
  }, [isAuthorized]);

  useEffect(() => {
    if (!inquiriesLoadedRef.current) {
      void loadAllData(periodDays);
    } else {
      void loadAnalyticsOnly(periodDays);
    }
  }, [loadAllData, loadAnalyticsOnly, periodDays]);

  const handleLogout = async () => {
    await fetch("/api/admin/login", { method: "DELETE" });
    handleUnauthorized();
    showToast("관리자 로그아웃되었습니다.");
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearchQuery.trim().toLowerCase();
    const digitsQ = q.replace(/\D/g, "");
    return adminOrders.filter((o) => {
      if (orderPinFilter === "pin" && !o.hasPin) return false;
      if (orderPinFilter === "legacy" && o.hasPin) return false;
      if (orderPinFilter === "locked" && !o.isLocked) return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.userName.toLowerCase().includes(q) ||
        o.keeperPhone.toLowerCase().includes(q) ||
        (digitsQ.length > 0 && o.phoneDigits.includes(digitsQ)) ||
        (MENU_KR[o.menu] || o.menu).toLowerCase().includes(q)
      );
    });
  }, [adminOrders, orderSearchQuery, orderPinFilter]);

  const handleRegenerateOrder = async (order: AdminOrderItem) => {
    const ok = window.confirm(
      `주문 ${order.orderCode} (${order.userName}님 · ${MENU_KR[order.menu] || order.menu})의 사주 결과지를 AI로 새로 생성해 덮어쓰시겠습니까?`
    );
    if (!ok) return;
    setRegeneratingOrderCode(order.orderCode);
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(order.orderCode)}/regenerate`,
        { method: "POST" }
      );
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        model?: string;
        estimatedCostKrw?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || "AI 결과지 재생성에 실패했습니다.");
        return;
      }
      showToast(
        `주문 ${order.orderCode} AI 재생성 완료 (${data.model || "fallback"} · ₩${data.estimatedCostKrw ?? 0})`
      );
      await loadAnalyticsOnly(periodDays, true);
    } catch {
      showToast("네트워크 오류로 AI 재생성에 실패했습니다.");
    } finally {
      setRegeneratingOrderCode(null);
    }
  };

  const handleResetOrderPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTargetOrder) return;
    if (!/^\d{4}$/.test(resetNewPin)) {
      setResetPinError("새 PIN은 숫자 4자리로 입력해 주세요.");
      return;
    }
    setResettingPin(true);
    setResetPinError(null);
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(resetTargetOrder.orderCode)}/reset-pin`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ newPin: resetNewPin }),
        }
      );
      if (res.status === 401 || res.status === 403) {
        setResetTargetOrder(null);
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setResetPinError(data.error || "PIN 재설정에 실패했습니다.");
        return;
      }
      const targetCode = resetTargetOrder.orderCode;
      setAdminOrders((prev) =>
        prev.map((item) =>
          item.orderCode === targetCode
            ? {
                ...item,
                hasPin: true,
                isLegacy: false,
                isLocked: false,
                failedCount: 0,
                lockedUntil: null,
              }
            : item
        )
      );
      setResetTargetOrder(null);
      setResetNewPin("");
      showToast(
        `주문 ${targetCode}의 PIN이 재설정되었습니다. (기존 토큰 무효화 · 입력 잠금 해제 완료)`
      );
    } catch {
      setResetPinError("네트워크 오류가 발생했습니다.");
    } finally {
      setResettingPin(false);
    }
  };

  const filteredInquiries = useMemo(() => {
    let list =
      filterType === "all"
        ? inquiries.filter((i) => i.type !== "refund")
        : inquiries.filter((i) => i.type === filterType);
    if (filterType === "error" || filterType === "refund") {
      if (resolutionFilter === "unresolved") {
        list = list.filter((i) => i.status !== "답변 완료");
      } else if (resolutionFilter === "resolved") {
        list = list.filter((i) => i.status === "답변 완료");
      }
    } else if (filterType === "sns_event") {
      if (resolutionFilter === "unresolved") {
        list = list.filter((i) => !isSnsEventInquiryPaid(i));
      } else if (resolutionFilter === "resolved") {
        list = list.filter((i) => isSnsEventInquiryPaid(i));
      }
    }
    const q = inquiryQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.content.toLowerCase().includes(q) ||
          (i.user_email || "").toLowerCase().includes(q) ||
          (i.contact || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [inquiries, filterType, resolutionFilter, inquiryQuery]);

  const filteredWorries = useMemo(() => {
    const list = analytics?.recentWorries || [];
    const q = worryQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (w) =>
        w.worry.toLowerCase().includes(q) ||
        w.menu.toLowerCase().includes(q) ||
        (MENU_KR[w.menu] || "").toLowerCase().includes(q) ||
        w.ageGroup.includes(q) ||
        w.gender.includes(q)
    );
  }, [analytics, worryQuery]);

  const generatedMarketingCopy = useMemo(() => {
    const topWords = (analytics?.worryKeywords || [])
      .slice(0, 5)
      .map((k) => k.word);
    const k1 = topWords[0] || "연애";
    const k2 = topWords[1] || "재물";
    const k3 = topWords[2] || "이직";
    const peak = analytics?.charts.peakHour || "21시";
    const targetAge = analytics?.charts.ageBreakdown[0]?.name || "20대";
    const targetGender = analytics?.charts.genderBreakdown[0]?.name || "여성";

    if (marketingChannel === "reels") {
      return `[릴스/틱톡/쇼츠 훅 카피]\n1) "요즘 ${targetAge}들이 사주 볼 때 제일 많이 물어보는 '${k1}'... 당신 사주엔 답이 이미 나와있어요 🐇"\n2) "${k1}·${k2} 때문에 밤잠 설치는 중이라면? 달토사주에서 30초 만에 확인해보세요."\n3) "타겟 추천: ${targetAge} ${targetGender} / 업로드 최적 시간: ${peak} 전후"`;
    }
    if (marketingChannel === "push") {
      return `[푸시/알림톡 문구]\n제목: 요즘 '${k1}' 고민이 많으시죠? 🌙\n본문: 오늘 유독 '${k1}', '${k2}' 질문이 폭주하고 있어요. 달토사주에서 내 사주 속 해답과 오늘의 행운 카드를 확인해보세요! (추천 발송 시각: ${peak})`;
    }
    return `[신규 상품/테마 기획안]\n• 핵심 수요 키워드: #${k1} #${k2} #${k3}\n• 주요 고객층: ${targetAge} ${targetGender}\n• 제안 기획: <'${k1}' 집중 딥다이브 리포트> 또는 <당근 2개 전용 '${k1}·${k2}' 긴급 처방전> 테마 출시 추천`;
  }, [analytics, marketingChannel]);

  const counts = useMemo(() => {
    const unconfirmed = computeUnconfirmedInquiryCounts(inquiries);
    return {
      all: inquiries.filter((i) => i.type !== "refund").length,
      error: inquiries.filter((i) => i.type === "error").length,
      unresolvedError: unconfirmed.unresolvedError,
      feedback: unconfirmed.unconfirmedFeedback,
      review: unconfirmed.unconfirmedReview,
      snsEvent: unconfirmed.unconfirmedSnsEvent,
      unresolvedAll: unconfirmed.unresolvedAll,
      refund: inquiries.filter((i) => i.type === "refund").length,
      pendingRefund: inquiries.filter((i) => {
        if (i.type !== "refund") return false;
        const storedSteps =
          i.refund_steps ?? extractStoredRefundSteps(i.selected_report_labels);
        const preReclaim =
          i.pre_reclaim ??
          extractStoredReclaimRecordFromLabels(i.selected_report_labels);
        return !computeRefundChecklistState({
          status: i.status,
          adminReply: i.admin_reply,
          storedSteps,
          preReclaim,
          linkedChargeStatus: i.linked_charge?.status ?? null,
          linkedRefundedCoins: i.linked_charge?.refundedCoins ?? 0,
          hasLinkedCharge: Boolean(i.linked_charge),
        }).isComplete;
      }).length,
    };
  }, [inquiries]);

  const unseenTabCounts = useMemo(() => {
    return {
      orders: computeUnseenTimestampCount(
        adminOrders,
        tabSeenState.ordersLastSeenAt
      ),
      utm: computeUnseenUtmPaidCount({
        paidOrders: analytics?.utmAnalytics?.summary.paidOrders ?? 0,
        byContent: analytics?.utmAnalytics?.byContent ?? [],
        periodKey: periodDays,
        seenState: tabSeenState,
      }),
      insights: computeUnseenTimestampCount(
        analytics?.recentWorries ?? [],
        tabSeenState.insightsLastSeenAt
      ),
    };
  }, [adminOrders, analytics, periodDays, tabSeenState]);

  const getRefundItemChecklist = (item: AdminInquiry) => {
    const storedSteps =
      item.refund_steps ?? extractStoredRefundSteps(item.selected_report_labels);
    const preReclaim =
      item.pre_reclaim ??
      extractStoredReclaimRecordFromLabels(item.selected_report_labels);
    return {
      storedSteps,
      preReclaim,
      checklist: computeRefundChecklistState({
        status: item.status,
        adminReply: item.admin_reply,
        storedSteps,
        preReclaim,
        linkedChargeStatus: item.linked_charge?.status ?? null,
        linkedRefundedCoins: item.linked_charge?.refundedCoins ?? 0,
        hasLinkedCharge: Boolean(item.linked_charge),
      }),
    };
  };

  const handleToggleCardStep = async (
    item: AdminInquiry,
    stepId: RefundStepId
  ) => {
    const { storedSteps, checklist } = getRefundItemChecklist(item);
    const currentlyChecked = checklist.checkedMap[stepId];
    if (
      currentlyChecked &&
      checklist.autoDetectedMap[stepId] &&
      !storedSteps.includes(stepId)
    ) {
      showToast("시스템(웹훅/답변 저장)으로 자동 완료된 단계입니다.");
      return;
    }
    const nextSteps: RefundStepId[] = currentlyChecked
      ? storedSteps.filter((s) => s !== stepId)
      : Array.from(new Set([...storedSteps, stepId]));

    const busyKey = `${item.id}:${stepId}`;
    setSavingRefundStepKey(busyKey);
    setInquiries((prev) =>
      prev.map((it) =>
        it.id === item.id ? { ...it, refund_steps: nextSteps } : it
      )
    );
    try {
      const res = await fetch("/api/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          refund_steps: nextSteps,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      if (!res.ok) {
        setInquiries((prev) =>
          prev.map((it) =>
            it.id === item.id ? { ...it, refund_steps: storedSteps } : it
          )
        );
        showToast("단계 체크 저장에 실패했습니다.");
      }
    } catch {
      setInquiries((prev) =>
        prev.map((it) =>
          it.id === item.id ? { ...it, refund_steps: storedSteps } : it
        )
      );
      showToast("네트워크 오류로 단계 체크 저장에 실패했습니다.");
    } finally {
      setSavingRefundStepKey(null);
    }
  };

  const refundTabData = useMemo(() => {
    const refundItems = inquiries.filter((i) => i.type === "refund");
    const withChecklist = refundItems.map((item) => {
      const storedSteps =
        item.refund_steps ?? extractStoredRefundSteps(item.selected_report_labels);
      const preReclaim =
        item.pre_reclaim ??
        extractStoredReclaimRecordFromLabels(item.selected_report_labels);
      const checklist = computeRefundChecklistState({
        status: item.status,
        adminReply: item.admin_reply,
        storedSteps,
        preReclaim,
        linkedChargeStatus: item.linked_charge?.status ?? null,
        linkedRefundedCoins: item.linked_charge?.refundedCoins ?? 0,
        hasLinkedCharge: Boolean(item.linked_charge),
      });
      return { item, storedSteps, preReclaim, checklist };
    });

    const pendingRefunds = withChecklist.filter((x) => !x.checklist.isComplete);
    const completedRefunds = withChecklist.filter(
      (x) => x.item.status === "환불 완료"
    );
    const rejectedRefunds = withChecklist.filter(
      (x) => x.item.status === "환불 불가"
    );

    const baseList =
      refundSubTab === "pending"
        ? pendingRefunds
        : refundSubTab === "completed"
          ? completedRefunds
          : refundSubTab === "rejected"
            ? rejectedRefunds
            : withChecklist;

    const q = refundQuery.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    const visibleRefunds = q
      ? baseList.filter(({ item }) => {
          const contactDigits = (item.contact || "").replace(/\D/g, "");
          return (
            item.title.toLowerCase().includes(q) ||
            item.content.toLowerCase().includes(q) ||
            (item.user_email || "").toLowerCase().includes(q) ||
            (item.contact || "").toLowerCase().includes(q) ||
            (item.matched_wallet_id || "").toLowerCase().includes(q) ||
            (item.linked_charge?.grobleOrderId || "").toLowerCase().includes(q) ||
            (qDigits.length >= 3 && contactDigits.includes(qDigits))
          );
        })
      : baseList;

    return {
      totalCount: withChecklist.length,
      pendingCount: pendingRefunds.length,
      completedCount: completedRefunds.length,
      rejectedCount: rejectedRefunds.length,
      visibleRefunds,
    };
  }, [inquiries, refundSubTab, refundQuery]);

  const handleConfirmInquiry = async (id: string) => {
    setSavingId(id);
    try {
      const res = await fetch("/api/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "확인 완료" }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (res.ok && data.ok) {
        setInquiries((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, status: "확인 완료" } : item
          )
        );
        showToast("확인 완료 처리되었습니다.");
      } else {
        showToast(data.error || "처리에 실패했습니다.");
      }
    } catch {
      showToast("네트워크 오류로 처리에 실패했습니다.");
    } finally {
      setSavingId(null);
    }
  };

  const handleGrantSnsReward = async (item: AdminInquiry) => {
    const detectedPhone =
      item.sns_phone_digits ||
      extractPhoneDigitsForSnsReward({
        contact: item.contact,
        content: item.content,
        userEmail: item.user_email,
        selectedReportLabels: item.selected_report_labels,
      });

    let phoneOverride: string | undefined;
    if (detectedPhone && isValidKoreanMobileDigits(detectedPhone)) {
      const ok = window.confirm(
        `${formatPhoneNumber(detectedPhone)} 지갑에 인스타 스토리 인증 무상 당근 ${SNS_EVENT_REWARD_COINS}개를 지급할까요?\n(계정당 1회 한정 · 환불 제외 프로모션 당근)`
      );
      if (!ok) return;
    } else {
      const entered = window.prompt(
        `게시글에서 휴대폰 번호를 찾지 못했습니다.\n당근 ${SNS_EVENT_REWARD_COINS}개를 지급할 고객 휴대폰 번호를 입력해 주세요 (예: 010-1234-5678):`
      );
      if (!entered || !entered.trim()) return;
      phoneOverride = entered.trim();
    }

    setRewardingSnsId(item.id);
    try {
      const res = await fetch("/api/inquiries/sns-reward", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inquiryId: item.id,
          ...(phoneOverride ? { phoneOverride } : {}),
        }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        inquiry?: Partial<AdminInquiry>;
      };
      if (res.ok && data.ok) {
        setInquiries((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? {
                  ...row,
                  status: data.inquiry?.status || "지급 완료",
                  admin_reply:
                    data.inquiry?.admin_reply ?? row.admin_reply,
                  contact: data.inquiry?.contact ?? row.contact,
                  selected_report_labels:
                    data.inquiry?.selected_report_labels ??
                    row.selected_report_labels,
                  sns_reward_paid:
                    data.inquiry?.sns_reward_paid ?? row.sns_reward_paid,
                  sns_phone_digits:
                    data.inquiry?.sns_phone_digits ?? row.sns_phone_digits,
                }
              : row
          )
        );
        showToast(data.message || `당근 ${SNS_EVENT_REWARD_COINS}개가 지급되었습니다 🥕`);
      } else {
        showToast(data.error || "당근 지급에 실패했습니다.");
      }
    } catch {
      showToast("네트워크 오류로 당근 지급에 실패했습니다.");
    } finally {
      setRewardingSnsId(null);
    }
  };

  const handleConfirmAll = async (targetType: "feedback" | "review") => {
    const targets = inquiries.filter(
      (i) => i.type === targetType && i.status !== "확인 완료"
    );
    if (targets.length === 0) return;
    setSavingId(`all-${targetType}`);
    try {
      const results = await Promise.all(
        targets.map(async (item) => {
          const res = await fetch("/api/inquiries", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: item.id, status: "확인 완료" }),
          });
          return { id: item.id, status: res.status, ok: res.ok };
        })
      );
      if (results.some((r) => r.status === 401 || r.status === 403)) {
        handleUnauthorized();
        return;
      }
      const succeededIds = new Set(results.filter((r) => r.ok).map((r) => r.id));
      if (succeededIds.size > 0) {
        setInquiries((prev) =>
          prev.map((item) =>
            succeededIds.has(item.id) ? { ...item, status: "확인 완료" } : item
          )
        );
      }
      if (succeededIds.size === targets.length) {
        showToast(`${targets.length}건이 모두 확인 처리되었습니다.`);
      } else if (succeededIds.size > 0) {
        showToast(
          `${succeededIds.size}/${targets.length}건만 처리되었고 일부 실패했습니다.`
        );
      } else {
        showToast("일괄 확인 처리에 실패했습니다.");
      }
    } catch {
      showToast("네트워크 오류로 일괄 확인 처리에 실패했습니다.");
    } finally {
      setSavingId(null);
    }
  };

  const handleSave = async (id: string) => {
    setSavingId(id);
    try {
      const res = await fetch("/api/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          status: statusDrafts[id] || "접수 완료",
          admin_reply: replyDrafts[id] || "",
        }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (res.ok && data.ok) {
        setInquiries((prev) =>
          prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: statusDrafts[id] || item.status,
                  admin_reply: replyDrafts[id] ?? item.admin_reply,
                }
              : item
          )
        );
        showToast("저장되었습니다.");
      } else {
        showToast(data.error || "저장에 실패했습니다.");
      }
    } catch {
      showToast("네트워크 오류로 저장에 실패했습니다.");
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePaymentStatus = async (
    paymentId: string,
    planLabel: string,
    amount: number,
    isCurrentlyRefunded: boolean
  ) => {
    const nextStatus = isCurrentlyRefunded ? "paid" : "refunded";
    const actionLabel = isCurrentlyRefunded ? "결제완료로 복구" : "환불 처리";
    const ok = window.confirm(
      `[${planLabel} · ${amount.toLocaleString()}원] 결제건을 ${actionLabel}하시겠습니까?`
    );
    if (!ok) return;

    setBusyPaymentId(paymentId);
    try {
      const res = await fetch("/api/admin/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: paymentId, status: nextStatus }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        showToast(`결제건이 ${actionLabel}되었습니다.`);
        await loadAnalyticsOnly(periodDays, true);
      } else {
        showToast(data.error || "결제 상태 변경에 실패했습니다.");
      }
    } catch {
      showToast("네트워크 오류가 발생했습니다.");
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleExportWorries = () => {
    if (!analytics) return;
    downloadCsv(
      `daltosaju-worries-${periodDays}d-${new Date().toISOString().slice(0, 10)}.csv`,
      ["날짜", "메뉴", "성별", "연령대", "고객 고민 내용"],
      filteredWorries.map((w) => [
        new Date(w.createdAt).toLocaleString("ko-KR"),
        MENU_KR[w.menu] || w.menu,
        w.gender,
        w.ageGroup,
        w.worry,
      ])
    );
  };

  const handleExportSummary = () => {
    if (!analytics) return;
    const o = analytics.overview;
    downloadCsv(
      `daltosaju-summary-${periodDays}d-${new Date().toISOString().slice(0, 10)}.csv`,
      ["지표", "값"],
      [
        ["조회 기간", periodDays === "all" ? "전체" : `최근 ${periodDays}일`],
        ["기간 신규 사용자", String(o.totalUsers)],
        ["누적 전체 사용자", String(o.allTimeUsers)],
        ["기간 사주 리포트", String(o.totalReports)],
        ["누적 전체 리포트", String(o.allTimeReports)],
        ["유료 리포트 수", String(o.paidReportCount)],
        ["유료 전환율(%)", String(o.conversionRate)],
        ["기간 매출(원)", String(o.totalRevenue)],
        ["기간 AI 원가(원)", String(analytics.sales?.periodAiCostKrw ?? 0)],
        ["기간 순수익(원)", String(analytics.sales?.netProfitKrw ?? o.totalRevenue)],
        ["총 보유 당근", String(o.totalCoinsAll)],
        ["기간 해금(당근 사용) 건수", String(o.totalUnlockedEvents)],
        ["기간 AI 상담 메시지", String(o.totalChatMessages)],
        ["기간 접수 문의", String(o.totalInquiries)],
        ["평균 별점", o.avgRating !== null ? String(o.avgRating) : "-"],
      ]
    );
  };

  const handleExportInquiries = () => {
    downloadCsv(
      `daltosaju-inquiries-${new Date().toISOString().slice(0, 10)}.csv`,
      ["접수일시", "유형", "제목", "내용", "별점", "상태", "관리자답변", "작성자"],
      filteredInquiries.map((i) => [
        new Date(i.created_at).toLocaleString("ko-KR"),
        TYPE_LABEL[i.type]?.label || i.type,
        i.title,
        i.content,
        i.rating ? String(i.rating) : "",
        i.status,
        i.admin_reply || "",
        i.user_email || i.contact || "비로그인",
      ])
    );
  };

  if (loading && !isAuthorized) {
    return (
      <div className="moonlight-atelier-bg min-h-screen flex items-center justify-center p-4 text-white">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-amber-200" />
          <p className="text-xs font-semibold text-purple-100/80">
            관리자 인증 상태를 확인하는 중입니다...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <AdminLoginView
        onLoginSuccess={async () => {
          await loadAllData(periodDays, true);
        }}
      />
    );
  }

  const ov = analytics?.overview;
  const meta = analytics?.runtimeMeta;
  const maxDaily = Math.max(
    1,
    ...(analytics?.charts.dailyTrend.map((d) => Math.max(d.reports, d.users)) || [
      1,
    ])
  );
  const maxHourly = Math.max(
    1,
    ...(analytics?.charts.hourlyDistribution.map((h) => h.count) || [1])
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] text-[#261e3c] pb-16">
      <AdminHeader
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        generatedAt={analytics?.generatedAt}
        meta={meta}
        isRefreshing={loading || analyticsLoading}
        onRefresh={() => void loadAllData(periodDays, true)}
        onLogout={() => void handleLogout()}
        unseenOrdersCount={unseenTabCounts.orders}
        lockedOrdersCount={adminOrders.filter((o) => o.isLocked).length}
        unseenUtmCount={unseenTabCounts.utm}
        unseenInsightsCount={unseenTabCounts.insights}
        unresolvedInquiriesCount={counts.unresolvedAll}
        pendingRefundCount={counts.pendingRefund}
      />

      <main className="mx-auto max-w-6xl px-4 py-6">
        {(activeTab === "analytics" ||
          activeTab === "sales" ||
          activeTab === "utm" ||
          activeTab === "insights") && (
          <div className="glass-card mb-5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[#261e3c]">
                📅 조회 기간
              </span>
              {analyticsLoading && (
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  갱신 중
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {PERIOD_OPTIONS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPeriodDays(p.key)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                    periodDays === p.key
                      ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-xs"
                      : "border border-violet-200/80 bg-white/85 text-slate-600 hover:bg-violet-50 hover:text-[#261e3c]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {toast && (
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/95 px-4 py-3 text-xs font-bold text-emerald-800 shadow-sm">
            <span>✓ {toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-emerald-700/70 underline hover:text-emerald-900"
            >
              닫기
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            {errorMsg}
          </div>
        )}

        {activeTab === "orders" ? (
          <div className="space-y-4">
            {/* 주문 · PIN 관리 상단 요약 & 검색바 */}
            <div className="glass-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-serif text-base font-black text-[#261e3c]">
                    🔐 비로그인 주문 · PIN 보호 및 재설정 관리
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    관리자 세션으로 고객 PIN 없이 모든 결과지를 즉시 열람할 수 있으며, 분실 시 새 4자리 PIN으로 재설정(기존 토큰 무효화 + 잠금 해제)할 수 있습니다.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  {(
                    [
                      {
                        key: "all",
                        label: "전체",
                      },
                      {
                        key: "pin",
                        label: "🔒 PIN 보호",
                      },
                      {
                        key: "legacy",
                        label: "🔓 PIN 미설정",
                      },
                      {
                        key: "locked",
                        label: formatUnseenTabLabel(
                          "⛔ 입력 잠금",
                          adminOrders.filter((o) => o.isLocked).length
                        ),
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setOrderPinFilter(f.key)}
                      className={`rounded-full px-3 py-1 transition ${
                        orderPinFilter === f.key
                          ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-xs"
                          : "bg-violet-50 text-slate-600 hover:bg-violet-100"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={orderSearchQuery}
                  onChange={(e) => setOrderSearchQuery(e.target.value)}
                  placeholder="주문번호, 고객명, 휴대폰 번호, 메뉴 검색..."
                  className="flex-1 min-w-[220px] rounded-xl border border-violet-200 bg-white/90 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-violet-100 text-[11px] text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">주문번호 · 일시</th>
                      <th className="py-2.5 pr-3 font-medium">고객 · 연락처</th>
                      <th className="py-2.5 pr-3 font-medium">상품 · 결제</th>
                      <th className="py-2.5 pr-3 font-medium">PIN 보안 상태</th>
                      <th className="py-2.5 font-medium text-right">운영 액션</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-violet-100/70">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-10 text-center text-slate-400"
                        >
                          조건에 맞는 주문이 없습니다.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-violet-50/40">
                          <td className="py-3 pr-3 align-top">
                            <p className="font-mono font-bold text-[#261e3c]">
                              {o.orderCode}
                            </p>
                            {o.parentOrderCode && (
                              <p className="text-[10.5px] font-semibold text-violet-600">
                                ↪ 추가주문 (기준: {o.parentOrderCode})
                              </p>
                            )}
                            <p className="text-[10.5px] text-slate-400 mt-0.5">
                              {new Date(o.createdAt).toLocaleString("ko-KR")}
                            </p>
                          </td>
                          <td className="py-3 pr-3 align-top">
                            <p className="font-semibold text-slate-900">
                              {o.userName}{" "}
                              <span className="font-normal text-slate-500">
                                ({o.birthDate})
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              {o.keeperPhone || "연락처 미기재"}
                            </p>
                          </td>
                          <td className="py-3 pr-3 align-top">
                            <p className="font-semibold text-slate-800">
                              {MENU_KR[o.menu] || o.menu}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {o.paidPlan
                                ? PLAN_KR[o.paidPlan] || o.paidPlan
                                : "미결제/무료"}
                              {typeof o.amount === "number"
                                ? ` · ${o.amount.toLocaleString()}원`
                                : ""}
                            </p>
                          </td>
                          <td className="py-3 pr-3 align-top">
                            <div className="flex flex-col items-start gap-1">
                              {o.hasPin ? (
                                <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                                  🔒 PIN 보호
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800">
                                  🔓 PIN 미설정
                                </span>
                              )}
                              {o.isLocked && (
                                <span className="inline-flex items-center rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                  ⛔ 잠금 중 ({o.failedCount}회 오입력)
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 text-right align-top">
                            <div className="inline-flex items-center gap-1.5">
                              <Link
                                href={`/result/${encodeURIComponent(o.orderCode)}`}
                                target="_blank"
                                className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[11px] font-bold text-violet-800 hover:bg-violet-100 whitespace-nowrap"
                              >
                                결과지 열람 ↗
                              </Link>
                              <button
                                type="button"
                                disabled={regeneratingOrderCode !== null}
                                onClick={() => void handleRegenerateOrder(o)}
                                className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 whitespace-nowrap disabled:opacity-50"
                              >
                                {regeneratingOrderCode === o.orderCode
                                  ? "재생성 중..."
                                  : "AI 재생성"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTargetOrder(o);
                                  setResetNewPin("");
                                  setShowResetPin(false);
                                  setResetPinError(null);
                                }}
                                className="rounded-lg bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-2.5 py-1.5 text-[11px] font-bold text-white hover:brightness-110 whitespace-nowrap"
                              >
                                PIN 재설정
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 어드민 PIN 재설정 모달 */}
            {resetTargetOrder && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1b1334]/50 backdrop-blur-xs p-4"
                onClick={() => setResetTargetOrder(null)}
              >
                <form
                  onSubmit={(e) => void handleResetOrderPin(e)}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-violet-100 space-y-4 text-left"
                >
                  <div className="space-y-1">
                    <span className="inline-block rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10px] font-extrabold">
                      관리자 PIN 재설정
                    </span>
                    <h3 className="font-serif text-base font-black text-[#261e3c]">
                      {resetTargetOrder.userName}님 주문 PIN 지정
                    </h3>
                    <p className="text-xs text-slate-500">
                      주문번호:{" "}
                      <span className="font-mono font-bold text-slate-800">
                        {resetTargetOrder.orderCode}
                      </span>
                    </p>
                  </div>

                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11.5px] text-amber-900 leading-relaxed">
                    • 새 4자리 PIN을 저장하면 <strong>기존 기기에 저장된 열람 토큰이 즉시 무효화</strong>됩니다.
                    <br />• 5회 오입력으로 인한 10분 잠금 상태도 함께 해제됩니다.
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      새 열람 비밀번호 (숫자 4자리)
                    </label>
                    <div className="relative">
                      <input
                        type={showResetPin ? "text" : "password"}
                        inputMode="numeric"
                        maxLength={4}
                        autoComplete="off"
                        value={resetNewPin}
                        onChange={(e) => {
                          setResetNewPin(
                            e.target.value.replace(/\D/g, "").slice(0, 4)
                          );
                          setResetPinError(null);
                        }}
                        placeholder="숫자 4자리 입력"
                        className="w-full rounded-xl border border-violet-200 px-3.5 py-2.5 pr-16 text-sm font-black tracking-[0.3em] text-slate-900 placeholder:tracking-normal placeholder:font-normal focus:border-violet-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPin((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-500 hover:bg-slate-100"
                      >
                        {showResetPin ? "숨기기" : "보기"}
                      </button>
                    </div>
                  </div>

                  {resetPinError && (
                    <p className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">
                      ⚠️ {resetPinError}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setResetTargetOrder(null)}
                      className="rounded-xl bg-slate-100 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
                    >
                      취소
                    </button>
                    <button
                      type="submit"
                      disabled={resettingPin || resetNewPin.length < 4}
                      className="rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] py-2.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                    >
                      {resettingPin ? "저장 중..." : "PIN 재설정 완료"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        ) : activeTab === "analytics" && analytics && ov ? (
          <div className="space-y-6">
            {/* Auto Business Insights Banner */}
            {analytics.businessInsights.length > 0 && (
              <div className="glass-card rounded-3xl border-violet-200/80 bg-gradient-to-r from-violet-50/80 via-[#fffcf9]/90 to-[#fff8f0]/90 p-5">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-violet-600" />
                    자동 요약 리포트 (
                    {periodDays === "all" ? "전체 기간" : `최근 ${periodDays}일`}
                    )
                  </h2>
                  <button
                    type="button"
                    onClick={handleExportSummary}
                    className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-white/90 px-3 py-1 text-[11px] font-bold text-[#261e3c] transition hover:bg-violet-50"
                  >
                    <Download className="h-3.5 w-3.5 text-violet-600" />
                    핵심 지표 CSV
                  </button>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {analytics.businessInsights.map((line, i) => (
                    <p
                      key={i}
                      className="text-xs leading-relaxed text-slate-700"
                    >
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
              <div className="glass-card rounded-3xl border-violet-200/80 p-4">
                <p className="text-[11px] font-bold text-[#4e3a8f]">
                  기간 방문자 (UV)
                </p>
                <p className="mt-1.5 text-2xl font-black text-[#261e3c]">
                  {(ov.uniqueVisitors ?? 0).toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {ov.visitsSchemaReady === false
                    ? "site_visits SQL 대기"
                    : `조회 ${(ov.totalPageviews ?? 0).toLocaleString()} PV · 오늘 ${(ov.todayUniqueVisitors ?? 0).toLocaleString()}`}
                </p>
              </div>
              <div className="glass-card rounded-3xl p-4">
                <p className="text-[11px] font-bold text-slate-500">
                  기간 신규 지갑
                </p>
                <p className="mt-1.5 text-2xl font-black text-[#261e3c]">
                  {ov.totalUsers.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  전체 누적 {ov.allTimeUsers.toLocaleString()}명
                </p>
              </div>
              <div className="glass-card rounded-3xl p-4">
                <p className="text-[11px] font-bold text-slate-500">
                  기간 리포트
                </p>
                <p className="mt-1.5 text-2xl font-black text-[#261e3c]">
                  {ov.totalReports.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  전체 누적 {ov.allTimeReports.toLocaleString()}건
                </p>
              </div>
              <div className="glass-card rounded-3xl border-orange-200/70 bg-[#fff4e8]/80 p-4">
                <p className="text-[11px] font-bold text-orange-700">
                  🥕 당근 해금
                </p>
                <p className="mt-1.5 text-2xl font-black text-orange-600">
                  {ov.totalUnlockedEvents.toLocaleString()}회
                </p>
                <p className="mt-1 text-[11px] text-slate-600">
                  총 {ov.totalCoinsAll.toLocaleString()}개 (평균 {ov.avgCoins})
                </p>
              </div>
              <div className="glass-card rounded-3xl p-4">
                <p className="text-[11px] font-bold text-slate-500">
                  유료 전환율
                </p>
                <p className="mt-1.5 text-2xl font-black text-violet-700">
                  {ov.conversionRate}%
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  유료 {ov.paidReportCount}건
                </p>
              </div>
              <div className="glass-card rounded-3xl p-4">
                <p className="text-[11px] font-bold text-slate-500">
                  기간 매출
                </p>
                <p className="mt-1.5 text-2xl font-black text-[#261e3c]">
                  {ov.totalRevenue.toLocaleString()}원
                </p>
                <p className="mt-1 text-[11px] text-emerald-700 font-semibold">
                  결제 {ov.paidPaymentCount}건 · AI{" "}
                  {(analytics.sales?.periodAiCostKrw ?? 0).toLocaleString()}원
                </p>
              </div>
              <div className="glass-card rounded-3xl p-4">
                <p className="text-[11px] font-bold text-slate-500">
                  상담 · 만족도
                </p>
                <p className="mt-1.5 text-2xl font-black text-[#261e3c]">
                  {ov.avgRating !== null
                    ? `★ ${ov.avgRating}`
                    : `${ov.userChatCount}건`}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  채팅 {ov.totalChatMessages} · 미처리 {ov.pendingInquiries}건
                </p>
              </div>
            </div>

            {/* Daily Trend + Hourly Distribution */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="glass-card min-w-0 overflow-hidden rounded-3xl p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-sm font-black text-[#261e3c]">
                      일별 사주 리포트 & 신규 유저 추이
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      좌우로 넘겨 확인하세요 (보라: 리포트 / 당근: 신규 유저)
                    </p>
                  </div>
                </div>
                <div className="mt-4 overflow-x-auto pb-2">
                  <div className="flex h-48 w-max items-end gap-2">
                    {analytics.charts.dailyTrend.map((d) => {
                      const rH =
                        d.reports > 0
                          ? Math.max(8, Math.round((d.reports / maxDaily) * 100))
                          : 2;
                      const uH =
                        d.users > 0
                          ? Math.max(8, Math.round((d.users / maxDaily) * 100))
                          : 2;
                      return (
                        <div
                          key={d.date}
                          className="flex w-9 shrink-0 flex-col items-center gap-1"
                        >
                          <div className="flex h-36 w-full items-end justify-center gap-1">
                            <div className="flex h-full flex-col items-center justify-end">
                              {d.reports > 0 && (
                                <span className="mb-0.5 text-[10px] font-bold text-violet-800">
                                  {d.reports}
                                </span>
                              )}
                              <div
                                className="w-3 rounded-t bg-gradient-to-t from-[#4e3a8f] to-[#6d42c7] transition-all"
                                style={{ height: `${rH}%` }}
                              />
                            </div>
                            <div className="flex h-full flex-col items-center justify-end">
                              {d.users > 0 && (
                                <span className="mb-0.5 text-[10px] font-bold text-orange-600">
                                  {d.users}
                                </span>
                              )}
                              <div
                                className="w-2.5 rounded-t bg-amber-400 transition-all"
                                style={{ height: `${uH}%` }}
                              />
                            </div>
                          </div>
                          <span className="whitespace-nowrap text-[10px] font-medium text-slate-500">
                            {d.date}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="glass-card min-w-0 overflow-hidden rounded-3xl p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-sm font-black text-[#261e3c]">
                      시간대별 이용 집중도 (KST 00~23시)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      좌우로 넘겨 시간대별 건수를 확인하세요
                    </p>
                  </div>
                  {analytics.charts.peakHour && (
                    <span className="shrink-0 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-extrabold text-violet-700">
                      피크 {analytics.charts.peakHour}
                    </span>
                  )}
                </div>
                <div className="mt-4 overflow-x-auto pb-2">
                  <div className="flex h-48 w-max items-end gap-1.5">
                    {analytics.charts.hourlyDistribution.map((h) => {
                      const pct =
                        h.count > 0
                          ? Math.max(8, Math.round((h.count / maxHourly) * 100))
                          : 2;
                      const isPeak = h.hour === analytics.charts.peakHour;
                      return (
                        <div
                          key={h.hour}
                          className="flex w-7 shrink-0 flex-col items-center gap-1"
                        >
                          <div className="flex h-36 w-full flex-col items-center justify-end">
                            {h.count > 0 && (
                              <span
                                className={`mb-0.5 text-[10px] font-bold ${
                                  isPeak ? "text-rose-600" : "text-slate-600"
                                }`}
                              >
                                {h.count}
                              </span>
                            )}
                            <div
                              className={`w-4 rounded-t transition-all ${
                                isPeak
                                  ? "bg-gradient-to-t from-[#4e3a8f] to-[#b54872]"
                                  : "bg-violet-400/80"
                              }`}
                              style={{ height: `${pct}%` }}
                            />
                          </div>
                          <span className="whitespace-nowrap text-[10px] text-slate-500">
                            {h.hour.slice(0, 2)}시
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Carrot Usage + Product & Target Breakdown */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <BreakdownCard
                title="🥕 기능별 당근(해금) 사용 현황"
                subtitle="선택한 기간 내 기능별 해금/사용 횟수"
                items={analytics.charts.carrotUsageByFeature}
                barColor="bg-gradient-to-r from-orange-500 to-amber-400"
                unit="회"
              />
              <BreakdownCard
                title="메뉴별 인기도 (상품 수요)"
                subtitle="가장 많이 조회되는 사주 카테고리"
                items={analytics.charts.menuPopularity}
                labelMap={MENU_KR}
                barColor="bg-gradient-to-r from-[#4e3a8f] to-[#6d42c7]"
              />
              <BreakdownCard
                title="성별 분포 (타겟 마케팅)"
                subtitle="리포트 생성 기준 성별 비중"
                items={analytics.charts.genderBreakdown}
                barColor="bg-gradient-to-r from-rose-500 to-pink-400"
              />
              <BreakdownCard
                title="연령대 분포 (핵심 타겟층)"
                subtitle="생년월일 기준 세대별 비중"
                items={analytics.charts.ageBreakdown}
                barColor="bg-gradient-to-r from-indigo-600 to-violet-500"
              />
              <BreakdownCard
                title="오행 분포 (콘텐츠 기획)"
                subtitle="유저 사주 내 주요 오행 비중"
                items={analytics.charts.elementBreakdown}
                labelMap={ELEMENT_KR}
                barColor="bg-gradient-to-r from-emerald-600 to-teal-400"
              />
              <BreakdownCard
                title="결제 상품별 결제 건수"
                subtitle="당근 1개 · 당근 3개 · 당근 10개 등 상품별 결제"
                items={analytics.charts.paidPlans}
                labelMap={PLAN_KR}
                barColor="bg-gradient-to-r from-violet-600 to-fuchsia-500"
              />
            </div>

            {/* Top VIP / Active Users */}
            <div className="glass-card rounded-3xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-sm font-black text-[#261e3c]">
                    🏆 활성 · VIP 사용자 Top 12
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    해금 횟수 및 보유 당근 기준 상위 사용자 현황 (우측 버튼으로 바로 당근 지급/차감 가능)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWalletSearchSeed("");
                    setActiveTab("wallets");
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-[11px] font-bold text-violet-800 hover:bg-violet-100"
                >
                  <Users className="h-3.5 w-3.5" />
                  전체 유저 지갑 관리
                </button>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[580px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-violet-100 text-slate-500">
                      <th className="py-2 font-semibold">이름</th>
                      <th className="py-2 font-semibold">성별 · 연령</th>
                      <th className="py-2 font-semibold">보유 당근</th>
                      <th className="py-2 font-semibold">해금 횟수</th>
                      <th className="py-2 font-semibold">가입일</th>
                      <th className="py-2 text-right font-semibold">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-violet-50">
                    {analytics.topUsers.map((u, idx) => (
                      <tr key={u.walletId || idx} className="hover:bg-white/60">
                        <td className="py-2.5 font-bold text-[#261e3c]">
                          {u.name}
                        </td>
                        <td className="py-2.5 text-slate-600">
                          {u.gender} · {u.ageGroup}
                        </td>
                        <td className="py-2.5 font-extrabold text-orange-600">
                          🥕 {u.coins}
                        </td>
                        <td className="py-2.5 font-bold text-violet-700">
                          {u.unlockedCount}회
                        </td>
                        <td className="py-2.5 text-slate-400">
                          {new Date(u.createdAt).toLocaleDateString("ko-KR")}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setWalletSearchSeed(u.walletId || u.name);
                              setActiveTab("wallets");
                            }}
                            className="inline-flex items-center gap-0.5 rounded-full border border-violet-200 bg-white/90 px-2.5 py-1 text-[11px] font-bold text-violet-700 hover:bg-violet-50"
                          >
                            지갑 관리
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : activeTab === "sales" && analytics && ov ? (
          (() => {
            const s = analytics.sales;
            const ai = analytics.aiUsage;
            const dailyRev = s?.dailyRevenue ?? [];
            const maxDailyRev = Math.max(1, ...dailyRev.map((d) => d.revenue));
            const hourlyRev = s?.hourlyRevenue ?? [];
            const maxHourlyRev = Math.max(
              1,
              ...hourlyRev.map((h) => h.revenue)
            );
            const planBreakdown = s?.planBreakdown ?? [];
            const payMethods = [...(analytics.charts.payMethods ?? [])].sort(
              (a, b) => b.amount - a.amount
            );
            const totalMethodAmt = Math.max(
              1,
              payMethods.reduce((acc, m) => acc + m.amount, 0)
            );

            const qPay = paymentQuery.trim().toLowerCase();
            const recentPayments = (s?.recentPayments ?? []).filter((p) => {
              const st = (p.status || "").toLowerCase();
              const isFullRef =
                st === "refunded" || st === "cancelled" || st === "canceled";
              const isPartialRef =
                !isFullRef &&
                (st === "partial_refunded" || (p.refundedAmount ?? 0) > 0);
              if (salesStatusFilter === "paid" && isFullRef) return false;
              if (salesStatusFilter === "refunded" && !isFullRef && !isPartialRef) {
                return false;
              }
              if (qPay) {
                const hay = [
                  p.id,
                  p.merchantUid || "",
                  p.reportId || "",
                  p.plan,
                  PLAN_KR[p.plan] || "",
                  p.payMethod,
                ]
                  .join(" ")
                  .toLowerCase();
                if (!hay.includes(qPay)) return false;
              }
              return true;
            });

            const periodRevenue = s?.totalRevenue ?? ov.totalRevenue;
            const periodAiCost = s?.periodAiCostKrw ?? 0;
            const netProfit = s?.netProfitKrw ?? periodRevenue - periodAiCost;
            const aiCostRatio = s?.aiCostRatioPct ?? 0;

            const handleDownloadCsv = () => {
              downloadCsv(
                `daltosaju-sales-${periodDays}d-${new Date().toISOString().slice(0, 10)}.csv`,
                ["일시", "주문번호", "상품명", "결제수단", "결제금액(원)", "환불금액(원)", "상태"],
                recentPayments.map((p) => [
                  new Date(p.createdAt).toLocaleString("ko-KR"),
                  p.merchantUid || p.id,
                  PLAN_KR[p.plan] || p.plan,
                  p.payMethod,
                  String(p.amount),
                  String(p.refundedAmount ?? 0),
                  p.status,
                ])
              );
            };

            return (
              <div className="space-y-5">
                {/* Sales & AI Margin KPI Cards (Inspired by ToonS) */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  <div className="glass-card rounded-3xl p-4">
                    <p className="text-[11px] font-bold text-slate-500">
                      총 매출 ({periodDays === "all" ? "전체" : `${periodDays}일`}
                      )
                    </p>
                    <p className="mt-1.5 text-xl sm:text-2xl font-black text-[#261e3c]">
                      {periodRevenue.toLocaleString()}원
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                      오늘 {(s?.todayRevenue ?? 0).toLocaleString()}원 (
                      {s?.todayPaymentCount ?? 0}건)
                    </p>
                  </div>

                  <div className="glass-card rounded-3xl border-orange-200/80 bg-[#fff4e8]/85 p-4">
                    <p className="text-[11px] font-bold text-orange-800 flex items-center gap-1">
                      <Cpu className="h-3.5 w-3.5 text-orange-500" />
                      기간 AI 실제 원가
                    </p>
                    <p className="mt-1.5 text-xl sm:text-2xl font-black text-orange-700">
                      {periodAiCost.toLocaleString()}원
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      {ai?.periodCalls ?? 0}건 (평균 ₩
                      {ai?.periodAvgCostKrw ?? 0}) · 누적 ₩
                      {(ai?.totalCostKrw ?? 0).toLocaleString()}
                    </p>
                  </div>

                  <div className="glass-card rounded-3xl p-4">
                    <p className="text-[11px] font-bold text-slate-500">
                      기간 순수익 (매출-AI)
                    </p>
                    <p
                      className={`mt-1.5 text-xl sm:text-2xl font-black ${
                        netProfit >= 0 ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {netProfit >= 0 ? "+" : ""}
                      {netProfit.toLocaleString()}원
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      매출 대비 AI 원가율{" "}
                      <strong className="text-[#261e3c]">{aiCostRatio}%</strong>
                    </p>
                  </div>

                  <div className="glass-card rounded-3xl p-4">
                    <p className="text-[11px] font-bold text-slate-500">
                      평균 객단가 (AOV)
                    </p>
                    <p className="mt-1.5 text-xl sm:text-2xl font-black text-violet-700">
                      {(s?.avgOrderValue ?? 0).toLocaleString()}원
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      결제 {(s?.paidPaymentCount ?? 0).toLocaleString()}건 · 피크{" "}
                      {s?.peakRevenueHour ?? "-"}
                    </p>
                  </div>

                  <div className="glass-card col-span-2 sm:col-span-1 rounded-3xl p-4">
                    <p className="text-[11px] font-bold text-slate-500">
                      취소 · 환불
                    </p>
                    <p className="mt-1.5 text-xl sm:text-2xl font-black text-rose-600">
                      {(s?.refundedAmount ?? 0).toLocaleString()}원
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      총 {s?.refundedCount ?? 0}건
                    </p>
                  </div>
                </div>

                {/* Daily Revenue Chart + Daily Revenue vs AI Cost Table */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
                  <div className="glass-card rounded-3xl p-5 lg:col-span-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-serif text-sm font-black text-[#261e3c]">
                          📈 일별 매출 추이
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          선택한 기간의 일자별 결제 매출액입니다.
                        </p>
                      </div>
                      <span className="rounded-full bg-violet-50 border border-violet-200/80 px-2.5 py-1 text-[11px] font-bold text-violet-700">
                        총 {dailyRev.length}일 데이터
                      </span>
                    </div>

                    {dailyRev.length === 0 ? (
                      <p className="py-10 text-center text-xs text-slate-400">
                        선택한 기간에 매출/AI 데이터가 없습니다.
                      </p>
                    ) : (
                      <div className="mt-4 flex h-44 items-end gap-1.5 overflow-x-auto pb-2">
                        {dailyRev.map((d) => {
                          const pct =
                            d.revenue > 0
                              ? Math.max(
                                  6,
                                  Math.round((d.revenue / maxDailyRev) * 100)
                                )
                              : 3;
                          return (
                            <div
                              key={d.date}
                              className="group relative flex h-full min-w-[28px] flex-1 flex-col items-center justify-end"
                            >
                              <div className="pointer-events-none absolute -top-1 z-10 hidden whitespace-nowrap rounded-lg bg-[#261e3c] px-2 py-1 text-[10px] text-white shadow group-hover:block">
                                {d.date}: 매출 {d.revenue.toLocaleString()}원 (
                                {d.count}건) · AI{" "}
                                {(d.aiCostKrw ?? 0).toLocaleString()}원
                              </div>
                              <div
                                className={`w-full max-w-[32px] rounded-t-md transition-all ${
                                  d.revenue > 0
                                    ? "bg-gradient-to-t from-[#4e3a8f] via-[#6d42c7] to-[#b54872]"
                                    : "bg-violet-100"
                                }`}
                                style={{ height: `${pct}%` }}
                              />
                              <span className="mt-1.5 text-[10px] text-slate-400">
                                {d.date.slice(5)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* ToonS-inspired Daily Revenue vs AI Cost Comparison Table */}
                  <div className="glass-card rounded-3xl p-5 lg:col-span-2">
                    <h2 className="font-serif text-sm font-black text-[#261e3c]">
                      최근 일별 매출 · AI 원가
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      일자별 매출과 AI 생성 원가, 순수익 비교
                    </p>
                    {dailyRev.length === 0 ? (
                      <p className="py-10 text-center text-xs text-slate-400">
                        집계 데이터가 없습니다.
                      </p>
                    ) : (
                      <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                        {[...dailyRev].reverse().map((d) => {
                          const net = d.netProfitKrw ?? d.revenue - (d.aiCostKrw ?? 0);
                          return (
                            <div
                              key={d.date}
                              className="flex items-center justify-between gap-2 rounded-xl border border-violet-100/80 bg-white/75 px-3 py-2 text-[11.5px]"
                            >
                              <span className="font-mono font-bold text-[#261e3c]">
                                {d.date.slice(5)}
                              </span>
                              <span className="text-slate-500">
                                {d.count}건
                              </span>
                              <span className="font-bold text-[#261e3c]">
                                {d.revenue.toLocaleString()}원
                              </span>
                              <span className="font-semibold text-orange-700">
                                AI {(d.aiCostKrw ?? 0).toLocaleString()}원
                              </span>
                              <span
                                className={`font-extrabold ${
                                  net >= 0
                                    ? "text-emerald-700"
                                    : "text-rose-600"
                                }`}
                              >
                                {net >= 0 ? "+" : ""}
                                {net.toLocaleString()}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Product Breakdown & Payment Methods */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="glass-card rounded-3xl p-5">
                    <h2 className="font-serif text-sm font-black text-[#261e3c]">
                      🥕 상품별 매출 비중
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      어떤 상품이 매출을 견인하고 있는지 확인합니다.
                    </p>
                    <div className="mt-4 space-y-3">
                      {planBreakdown.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-400">
                          상품별 결제 데이터가 없습니다.
                        </p>
                      ) : (
                        planBreakdown.map((item) => (
                          <div key={item.name} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[#261e3c]">
                                {PLAN_KR[item.name] || item.name}
                              </span>
                              <span className="text-slate-600">
                                <strong className="text-[#261e3c]">
                                  {item.revenue.toLocaleString()}원
                                </strong>{" "}
                                · {item.count}건 ({item.sharePct}%)
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-violet-100/70">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872]"
                                style={{
                                  width: `${Math.max(3, item.sharePct)}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="glass-card rounded-3xl p-5">
                    <h2 className="font-serif text-sm font-black text-[#261e3c]">
                      💳 결제수단별 매출
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      고객이 선호하는 결제 수단 분포입니다.
                    </p>
                    <div className="mt-4 space-y-3">
                      {payMethods.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-400">
                          결제수단 데이터가 없습니다.
                        </p>
                      ) : (
                        payMethods.map((m) => {
                          const pct = Number(
                            ((m.amount / totalMethodAmt) * 100).toFixed(1)
                          );
                          return (
                            <div key={m.name} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-[#261e3c]">
                                  {m.name}
                                </span>
                                <span className="text-slate-600">
                                  <strong className="text-[#261e3c]">
                                    {m.amount.toLocaleString()}원
                                  </strong>{" "}
                                  · {m.count}건 ({pct}%)
                                </span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-violet-100/70">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400"
                                  style={{ width: `${Math.max(3, pct)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>

                {/* Hourly Revenue Distribution */}
                <div className="glass-card rounded-3xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-serif text-sm font-black text-[#261e3c]">
                        ⏰ 시간대별 결제 분포 (KST)
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        결제가 가장 활발한 시간대를 파악해 푸시/마케팅 타이밍에 활용하세요.
                      </p>
                    </div>
                    {s?.peakRevenueHour && (
                      <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700">
                        피크: {s.peakRevenueHour}
                      </span>
                    )}
                  </div>
                  <div className="mt-4 grid grid-cols-12 gap-1.5 sm:grid-cols-[repeat(24,minmax(0,1fr))]">
                    {hourlyRev.map((h) => {
                      const pct =
                        h.revenue > 0
                          ? Math.max(
                              10,
                              Math.round((h.revenue / maxHourlyRev) * 100)
                            )
                          : 4;
                      return (
                        <div
                          key={h.hour}
                          className="group relative flex h-24 flex-col items-center justify-end"
                        >
                          <div className="pointer-events-none absolute -top-2 z-10 hidden whitespace-nowrap rounded bg-[#261e3c] px-1.5 py-0.5 text-[10px] text-white shadow group-hover:block">
                            {h.hour}: {h.revenue.toLocaleString()}원 ({h.count}
                            건)
                          </div>
                          <div
                            className={`w-full rounded-t ${
                              h.revenue > 0 ? "bg-amber-400" : "bg-violet-100/80"
                            }`}
                            style={{ height: `${pct}%` }}
                          />
                          <span className="mt-1 text-[9px] text-slate-400">
                            {h.hour.replace("시", "")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Searchable Recent Payments Table (No full-page reload!) */}
                <div className="glass-card rounded-3xl p-5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <h2 className="font-serif text-sm font-black text-[#261e3c]">
                        🧾 최근 결제 내역 ({recentPayments.length}건)
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        주문번호·상품명·결제수단 검색 및 안전한 환불/복구 상태 전환
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={paymentQuery}
                          onChange={(e) => setPaymentQuery(e.target.value)}
                          placeholder="주문번호 / 상품 / 수단 검색"
                          className="w-48 rounded-full border border-violet-200/80 bg-white/90 py-1.5 pl-8 pr-3 text-xs text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1 rounded-full bg-violet-100/70 p-0.5">
                        {(
                          [
                            { key: "all", label: "전체" },
                            { key: "paid", label: "결제완료" },
                            { key: "refunded", label: "취소·환불" },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => setSalesStatusFilter(f.key)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                              salesStatusFilter === f.key
                                ? "bg-white text-[#261e3c] shadow-xs"
                                : "text-slate-500 hover:text-[#261e3c]"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadCsv}
                        className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white/90 px-3 py-1.5 text-[11px] font-bold text-[#261e3c] hover:bg-violet-50"
                      >
                        <Download className="h-3 w-3" />
                        CSV
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[620px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-violet-100 text-[11px] text-slate-400">
                          <th className="py-2 pr-3 font-semibold">결제 일시</th>
                          <th className="py-2 pr-3 font-semibold">주문/상품</th>
                          <th className="py-2 pr-3 font-semibold">결제수단</th>
                          <th className="py-2 pr-3 text-right font-semibold">
                            결제금액
                          </th>
                          <th className="py-2 text-right font-semibold">상태</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-violet-50">
                        {recentPayments.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-8 text-center text-slate-400"
                            >
                              조건에 맞는 결제 내역이 없습니다.
                            </td>
                          </tr>
                        ) : (
                          recentPayments.map((p) => {
                            const st = (p.status || "").toLowerCase();
                            const isRef =
                              st === "refunded" ||
                              st === "cancelled" ||
                              st === "canceled";
                            const refundedAmt = p.refundedAmount ?? 0;
                            const isPartialRef =
                              !isRef &&
                              (st === "partial_refunded" || refundedAmt > 0);
                            const busy = busyPaymentId === p.id;
                            const planLabel = PLAN_KR[p.plan] || p.plan;
                            return (
                              <tr key={p.id} className="hover:bg-white/60">
                                <td className="whitespace-nowrap py-2.5 pr-3 text-slate-500">
                                  {new Date(p.createdAt).toLocaleString(
                                    "ko-KR"
                                  )}
                                </td>
                                <td className="py-2.5 pr-3">
                                  <div className="font-bold text-[#261e3c]">
                                    {planLabel}
                                  </div>
                                  {p.merchantUid && (
                                    <div className="font-mono text-[10px] text-slate-400">
                                      {p.merchantUid}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-600">
                                  {p.payMethod}
                                </td>
                                <td className="py-2.5 pr-3 text-right font-bold text-[#261e3c]">
                                  <div>{p.amount.toLocaleString()}원</div>
                                  {isPartialRef && refundedAmt > 0 && (
                                    <div className="text-[10px] font-bold text-amber-700">
                                      부분환불 -{refundedAmt.toLocaleString()}원
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <span
                                      className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                        isRef
                                          ? "border-rose-200 bg-rose-50 text-rose-700"
                                          : isPartialRef
                                            ? "border-amber-200 bg-amber-50 text-amber-800"
                                            : "border-emerald-200 bg-emerald-50 text-emerald-700"
                                      }`}
                                    >
                                      {isRef
                                        ? "전액 환불"
                                        : isPartialRef
                                          ? "부분 환불"
                                          : "결제완료"}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleTogglePaymentStatus(
                                          p.id,
                                          planLabel,
                                          p.amount,
                                          isRef
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-2 py-0.5 text-[10px] font-bold text-[#261e3c] transition hover:bg-violet-50 disabled:opacity-50"
                                    >
                                      {busy ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : isRef ? (
                                        "복구"
                                      ) : (
                                        "전액환불"
                                      )}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* AI Token Usage & Cost */}
                {ai && (
                  <div className="glass-card space-y-4 rounded-3xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-sm font-black text-[#261e3c]">
                          🤖 AI 토큰 사용량 및 예상 원가 (누적)
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          상품별 모델 라우팅(저비용/프리미엄) · 사주 분석 + 1:1 상담 + 재생성 원가 추적{" "}
                          {ai.usingDedicatedLogTable ? (
                            <span className="ml-1 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                              전용 원장 활성
                            </span>
                          ) : (
                            <span className="ml-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                              리포트 폴백 집계
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full border border-slate-200 bg-white/80 px-3 py-1 font-bold text-slate-700">
                          누적 호출 {ai.totalCalls.toLocaleString()}건
                        </span>
                        <span className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 font-bold text-violet-700">
                          총 {ai.totalTokens.toLocaleString()} 토큰
                        </span>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-extrabold text-emerald-700">
                          누적 원가 ₩{ai.totalCostKrw.toLocaleString()} (평균 ₩
                          {ai.avgCostKrw}/건)
                        </span>
                        {((ai.validationFailedCount ?? 0) > 0 ||
                          (ai.errorCount ?? 0) > 0) && (
                          <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-bold text-rose-700">
                            재시도·오류 {(ai.validationFailedCount ?? 0) + (ai.errorCount ?? 0)}건
                          </span>
                        )}
                      </div>
                    </div>

                    {ai.byOperation && ai.byOperation.length > 0 && (
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        {ai.byOperation.map((op) => {
                          const opLabel =
                            op.operation === "chat"
                              ? "💬 1:1 상담"
                              : op.operation === "regenerate"
                              ? "🔄 관리자 재생성"
                              : "🔮 사주 분석";
                          return (
                            <span
                              key={op.operation}
                              className="rounded-full border border-violet-200/80 bg-violet-50/70 px-3 py-1 font-bold text-[#4c3787]"
                            >
                              {opLabel}: {op.calls.toLocaleString()}건 · ₩
                              {op.costKrw.toLocaleString()}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {ai.byModel.length > 0 && (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {ai.byModel.map((m) => (
                          <div
                            key={m.model}
                            className="rounded-2xl border border-violet-100 bg-white/80 px-3.5 py-2.5 text-xs"
                          >
                            <div className="truncate font-bold text-[#261e3c]">
                              {m.model}
                            </div>
                            <div className="mt-1 flex items-center justify-between text-slate-600">
                              <span>
                                {m.calls}건 · {m.totalTokens.toLocaleString()}{" "}
                                tok
                              </span>
                              <span className="font-extrabold text-emerald-700">
                                ₩{m.costKrw.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[540px] text-left text-xs">
                        <thead>
                          <tr className="border-b border-violet-100 text-slate-400">
                            <th className="py-2 pr-3 font-semibold">일시</th>
                            <th className="py-2 pr-3 font-semibold">유저</th>
                            <th className="py-2 pr-3 font-semibold">상품</th>
                            <th className="py-2 pr-3 font-semibold">모델</th>
                            <th className="py-2 pr-3 font-semibold">
                              토큰 (입/출)
                            </th>
                            <th className="py-2 pr-3 text-right font-semibold">
                              예상 원가
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-violet-50">
                          {ai.recentLogs.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-6 text-center text-slate-400"
                              >
                                아직 기록된 AI 원가 로그가 없습니다.
                              </td>
                            </tr>
                          ) : (
                            ai.recentLogs.map((log) => (
                              <tr key={log.id} className="hover:bg-white/60">
                                <td className="whitespace-nowrap py-2 pr-3 text-slate-500">
                                  {new Date(log.createdAt).toLocaleString(
                                    "ko-KR",
                                    {
                                      month: "2-digit",
                                      day: "2-digit",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    }
                                  )}
                                </td>
                                <td className="py-2 pr-3 font-medium text-slate-700">
                                  {log.userName || "익명"}
                                </td>
                                <td className="py-2 pr-3 font-bold text-[#261e3c]">
                                  {MENU_KR[log.menu] || log.menu}
                                </td>
                                <td className="py-2 pr-3 text-slate-600">
                                  {log.model}
                                  {log.attempts > 1
                                    ? ` (${log.attempts}차)`
                                    : ""}
                                </td>
                                <td className="whitespace-nowrap py-2 pr-3 text-slate-600">
                                  {log.promptTokens.toLocaleString()} /{" "}
                                  {log.outputTokens.toLocaleString()}
                                </td>
                                <td className="whitespace-nowrap py-2 pr-3 text-right font-extrabold text-emerald-700">
                                  ₩{log.estimatedCostKrw}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        ) : activeTab === "utm" && analytics ? (
          <AdminUtmTab data={analytics.utmAnalytics} />
        ) : activeTab === "wallets" ? (
          <AdminWalletsTab
            key={walletSearchSeed}
            initialQuery={walletSearchSeed}
            onUnauthorized={handleUnauthorized}
            onToast={showToast}
            onWalletMutated={() => void loadAnalyticsOnly(periodDays, true)}
          />
        ) : activeTab === "insights" && analytics ? (
          <div className="space-y-5">
            {/* Korean Keyword Cloud */}
            <div className="glass-card rounded-3xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-sm font-black text-[#261e3c]">
                    🔥 실시간 한글 고민 키워드 Top{" "}
                    {analytics.worryKeywords.length}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    키워드를 클릭하면 아래 고민 목록이 바로 필터링됩니다.
                  </p>
                </div>
                {worryQuery && (
                  <button
                    type="button"
                    onClick={() => setWorryQuery("")}
                    className="rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-800 hover:bg-violet-200"
                  >
                    필터 초기화 ({worryQuery})
                  </button>
                )}
              </div>

              {analytics.worryKeywords.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  수집된 한글 키워드가 없습니다.
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {analytics.worryKeywords.map((kw) => {
                    const active = worryQuery === kw.word;
                    return (
                      <button
                        key={kw.word}
                        type="button"
                        onClick={() => setWorryQuery(active ? "" : kw.word)}
                        className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                          active
                            ? "border-transparent bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white"
                            : "border-violet-200/80 bg-white/85 text-[#261e3c] hover:bg-violet-50"
                        }`}
                      >
                        #{kw.word}{" "}
                        <span className="opacity-70">({kw.count})</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Marketing & BD Copy Generator */}
            <div className="glass-card rounded-3xl border-violet-200/80 bg-gradient-to-br from-violet-50/75 via-white/85 to-rose-50/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-sm font-black text-[#261e3c]">
                    ✨ 키워드 기반 마케팅 · 사업개발 활용 툴
                  </h3>
                  <p className="mt-0.5 text-xs text-violet-700">
                    수집된 상위 키워드와 피크 시간대 데이터를 바탕으로 바로 쓸 수 있는 문구를 생성합니다.
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {(
                    [
                      { key: "reels", label: "릴스/숏폼 훅" },
                      { key: "push", label: "푸시/알림톡" },
                      { key: "product", label: "신규 상품 기획" },
                    ] as const
                  ).map((ch) => (
                    <button
                      key={ch.key}
                      type="button"
                      onClick={() => setMarketingChannel(ch.key)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                        marketingChannel === ch.key
                          ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white"
                          : "border border-violet-200 bg-white text-violet-800 hover:bg-violet-50"
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              </div>
              <pre className="mt-3 whitespace-pre-wrap rounded-2xl border border-violet-100 bg-white/90 p-4 text-xs leading-relaxed text-slate-800">
                {generatedMarketingCopy}
              </pre>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(generatedMarketingCopy);
                    showToast("마케팅 문구가 클립보드에 복사되었습니다.");
                  }}
                  className="rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110"
                >
                  📋 문구 복사하기
                </button>
              </div>
            </div>

            {/* Search & Export Bar */}
            <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
              <p className="text-xs font-bold text-[#261e3c]">
                고민 원문 목록 ({filteredWorries.length}건)
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={worryQuery}
                  onChange={(e) => setWorryQuery(e.target.value)}
                  placeholder="키워드 검색 (연애, 이직, 돈...)"
                  className="rounded-full border border-violet-200/80 bg-white/90 px-3.5 py-1.5 text-xs text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleExportWorries}
                  className="inline-flex items-center gap-1 rounded-full bg-[#261e3c] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#3f3160]"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
              </div>
            </div>

            {filteredWorries.length === 0 ? (
              <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-500">
                조건에 맞는 고민 데이터가 없습니다.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {filteredWorries.map((w) => (
                  <div key={w.id} className="glass-card rounded-3xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-violet-100/80 px-2.5 py-0.5 font-bold text-violet-800">
                          {MENU_KR[w.menu] || w.menu}
                        </span>
                        <span className="rounded-full bg-[#fff4e8] border border-orange-200/70 px-2.5 py-0.5 font-semibold text-orange-700">
                          {w.gender} · {w.ageGroup}
                        </span>
                      </div>
                      <span className="text-slate-400">
                        {new Date(w.createdAt).toLocaleDateString("ko-KR")}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#261e3c]">
                      “{w.worry}”
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === "inquiries" ? (
          <>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    {
                      key: "all",
                      label: formatUnseenTabLabel("전체", counts.unresolvedAll),
                    },
                    {
                      key: "sns_event",
                      label: formatUnseenTabLabel("SNS 인증", counts.snsEvent),
                    },
                    {
                      key: "error",
                      label: formatUnseenTabLabel(
                        "오류 문의",
                        counts.unresolvedError
                      ),
                    },
                    {
                      key: "feedback",
                      label: formatUnseenTabLabel("피드백", counts.feedback),
                    },
                    {
                      key: "review",
                      label: formatUnseenTabLabel("리뷰 남기기", counts.review),
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setFilterType(tab.key);
                      setResolutionFilter("all");
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      filterType === tab.key
                        ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white"
                        : "border border-violet-200/80 bg-white/85 text-slate-600 hover:bg-violet-50"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                {(filterType === "feedback" || filterType === "review") &&
                  counts[filterType] > 0 && (
                    <button
                      type="button"
                      disabled={savingId === `all-${filterType}`}
                      onClick={() => void handleConfirmAll(filterType)}
                      className="rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {savingId === `all-${filterType}`
                        ? "처리 중..."
                        : `전체 확인 (${counts[filterType]})`}
                    </button>
                  )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={inquiryQuery}
                    onChange={(e) => setInquiryQuery(e.target.value)}
                    placeholder="제목 / 내용 / 작성자 검색"
                    className="w-48 rounded-full border border-violet-200/80 bg-white/90 py-1.5 pl-8 pr-3 text-xs text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                {filteredInquiries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportInquiries}
                    className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white/90 px-3 py-1.5 text-xs font-bold text-[#261e3c] hover:bg-violet-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    문의 CSV
                  </button>
                )}
              </div>
            </div>

            {(filterType === "error" ||
              filterType === "refund" ||
              filterType === "sns_event") && (
              <div className="mb-4 flex items-center gap-1.5">
                {(
                  [
                    { key: "all", label: "전체" },
                    {
                      key: "unresolved",
                      label: filterType === "sns_event" ? "미지급" : "미해결",
                    },
                    {
                      key: "resolved",
                      label: filterType === "sns_event" ? "지급완료" : "해결",
                    },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => setResolutionFilter(sub.key)}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                      resolutionFilter === sub.key
                        ? "bg-violet-700 text-white"
                        : "border border-violet-200/80 bg-white/85 text-slate-600 hover:bg-violet-50"
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            )}

            {filterType === "review" &&
              (() => {
                const reviewItems = inquiries.filter(
                  (i) => i.type === "review"
                );
                const rated = reviewItems.filter(
                  (i) => typeof i.rating === "number"
                );
                const avgRating =
                  rated.length > 0
                    ? (
                        rated.reduce((sum, i) => sum + (i.rating ?? 0), 0) /
                        rated.length
                      ).toFixed(1)
                    : "0.0";
                const marketingCount = reviewItems.filter(
                  (i) => i.marketing_agreed
                ).length;

                return (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-orange-200/80 bg-gradient-to-r from-[#fff4e8] via-amber-50/70 to-rose-50/70 p-4">
                    <div className="space-y-0.5">
                      <p className="font-serif text-xs font-black text-[#261e3c]">
                        💬 달토사주 이용자 후기 구성용 요약
                      </p>
                      <p className="text-[11px] text-slate-600">
                        마케팅 활용 동의된 후기를 복사해 메인 후기 카드에 바로 반영할 수 있어요.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span className="rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-amber-900">
                        ★ 만족도 {avgRating}/5.0
                      </span>
                      <span className="rounded-full border border-violet-200 bg-white px-3 py-1 text-slate-700">
                        총 {reviewItems.length}건 · 동의 {marketingCount}건
                      </span>
                    </div>
                  </div>
                );
              })()}

            {filteredInquiries.length === 0 ? (
              <div className="glass-card rounded-3xl p-8 text-center text-sm text-slate-500">
                접수된 내역이 없습니다.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredInquiries.map((item) => {
                  const metaLabel =
                    TYPE_LABEL[item.type] || TYPE_LABEL.feedback;
                  return (
                    <div
                      key={item.id}
                      className="glass-card rounded-3xl p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${metaLabel.cls}`}
                          >
                            {metaLabel.label}
                          </span>
                          <span className="text-xs text-slate-400">
                            {new Date(item.created_at).toLocaleString("ko-KR")}
                          </span>
                          {typeof item.rating === "number" && (
                            <span className="text-xs font-bold text-amber-600">
                              ★ {item.rating}점
                            </span>
                          )}
                        </div>
                        <div className="w-full min-w-0 space-y-0.5 break-all text-left text-xs text-slate-500 sm:w-auto sm:text-right">
                          <div>{formatAdminUserLabel(item.user_email)}</div>
                          {item.contact && (
                            <div className="break-all font-semibold text-slate-700">
                              연락처: {item.contact}
                            </div>
                          )}
                        </div>
                      </div>

                      <h2 className="mt-2.5 font-serif text-base font-black text-[#261e3c]">
                        {item.title}
                      </h2>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                        {item.content}
                      </p>

                      {item.images && item.images.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {item.images.map((src, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setPreviewImageSrc(src)}
                              title="클릭하여 원본 크기로 보기"
                              className="group relative overflow-hidden rounded-2xl border border-violet-200/80 hover:border-violet-400 transition"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element -- base64 data URL attachment preview */}
                              <img
                                src={src}
                                alt={`첨부 이미지 ${idx + 1}`}
                                data-allow-save="true"
                                className="h-28 w-24 object-cover group-hover:scale-105 transition"
                              />
                              <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-[10px] font-bold text-white opacity-0 group-hover:opacity-100 transition">
                                크게 보기
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {item.type === "feedback" ||
                      item.type === "review" ||
                      item.type === "sns_event" ? (
                        <div className="mt-4 space-y-3 border-t border-violet-100/80 pt-3">
                          {item.type === "review" &&
                            (() => {
                              const reviewBadge =
                                item.selected_report_labels?.[0] ||
                                "달토사주 이용자 후기";
                              const reviewAuthor =
                                item.title && !item.title.startsWith("별점 ")
                                  ? item.title.replace(/\s*\(\d+점\)$/, "")
                                  : item.user_email
                                    ? `${item.user_email.split("@")[0].slice(0, 1)}** · 이용자`
                                    : "달토사주 이용자";
                              return (
                                <div className="space-y-2 rounded-2xl border border-violet-100 bg-gradient-to-b from-[#fdf6f0] to-[#fff9f3] p-3.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-amber-500">
                                      {"★".repeat(item.rating ?? 5)}
                                      {"☆".repeat(
                                        Math.max(0, 5 - (item.rating ?? 5))
                                      )}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <span className="rounded-full border border-amber-200 bg-amber-100/90 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                                        {reviewBadge}
                                      </span>
                                      <span
                                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                          item.marketing_agreed
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                            : "border-slate-200 bg-slate-100 text-slate-500"
                                        }`}
                                      >
                                        {item.marketing_agreed
                                          ? "마케팅 활용 동의"
                                          : "마케팅 미동의"}
                                      </span>
                                    </div>
                                  </div>
                                  <p className="text-xs font-bold text-[#261e3c]">
                                    {reviewAuthor}
                                  </p>
                                  <p className="text-xs leading-relaxed text-slate-700">
                                    “{item.content}”
                                  </p>
                                </div>
                              );
                            })()}
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {(item.type === "sns_event" ||
                              item.type === "feedback") &&
                              (() => {
                                const paidRecord =
                                  item.sns_reward_paid ??
                                  extractSnsRewardPaidRecord(
                                    item.selected_report_labels
                                  );
                                const isPaid = isSnsEventInquiryPaid(item);
                                const targetPhoneDigits =
                                  paidRecord?.phoneDigits ||
                                  item.sns_phone_digits ||
                                  extractPhoneDigitsForSnsReward({
                                    contact: item.contact,
                                    content: item.content,
                                    userEmail: item.user_email,
                                    selectedReportLabels:
                                      item.selected_report_labels,
                                  });

                                if (isPaid) {
                                  return (
                                    <>
                                      <span className="rounded-xl border border-orange-200 bg-[#fff4e8] px-3 py-1.5 text-xs font-extrabold text-[#c2410c]">
                                        🥕 당근 {paidRecord?.coins ?? SNS_EVENT_REWARD_COINS}개 지급 완료
                                        {paidRecord?.phoneDigits
                                          ? ` (${formatPhoneNumber(paidRecord.phoneDigits)})`
                                          : ""}
                                      </span>
                                      {targetPhoneDigits && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setWalletSearchSeed(targetPhoneDigits);
                                            setActiveTab("wallets");
                                          }}
                                          className="rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-bold text-[#4e3a8f] hover:bg-violet-50"
                                        >
                                          지갑 보기
                                        </button>
                                      )}
                                    </>
                                  );
                                }

                                return (
                                  <button
                                    type="button"
                                    disabled={rewardingSnsId === item.id}
                                    onClick={() =>
                                      void handleGrantSnsReward(item)
                                    }
                                    className="rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:brightness-110 disabled:opacity-50"
                                  >
                                    {rewardingSnsId === item.id
                                      ? "지급 중..."
                                      : `🥕 당근 ${SNS_EVENT_REWARD_COINS}개 지급`}
                                  </button>
                                );
                              })()}
                            {item.type === "review" && (
                              <button
                                type="button"
                                onClick={() => {
                                  const reviewBadge =
                                    item.selected_report_labels?.[0] ||
                                    "달토사주 이용자 후기";
                                  const reviewAuthor =
                                    item.title &&
                                    !item.title.startsWith("별점 ")
                                      ? item.title.replace(/\s*\(\d+점\)$/, "")
                                      : item.user_email
                                        ? `${item.user_email.split("@")[0].slice(0, 1)}** · 이용자`
                                        : "달토사주 이용자";
                                  const snippet = JSON.stringify(
                                    {
                                      rating: item.rating ?? 5,
                                      badge: reviewBadge,
                                      author: reviewAuthor,
                                      text: item.content,
                                    },
                                    null,
                                    2
                                  );
                                  void navigator.clipboard.writeText(snippet);
                                  setCopiedReviewId(item.id);
                                  showToast("후기 카드 JSON이 복사되었습니다.");
                                  setTimeout(
                                    () => setCopiedReviewId(null),
                                    1800
                                  );
                                }}
                                className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-100"
                              >
                                {copiedReviewId === item.id
                                  ? "✓ 복사됨"
                                  : "후기 카드 복사"}
                              </button>
                            )}
                            {item.status === "지급 완료" ? null : item.status ===
                              "확인 완료" ? (
                              <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                                ✓ 확인 완료
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={savingId === item.id}
                                onClick={() =>
                                  void handleConfirmInquiry(item.id)
                                }
                                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                {savingId === item.id ? "처리 중..." : "확인"}
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 flex flex-col gap-2 border-t border-violet-100/80 pt-3 sm:flex-row sm:items-center">
                          <select
                            value={statusDrafts[item.id] || "접수 완료"}
                            onChange={(e) =>
                              setStatusDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            className="rounded-xl border border-violet-200/80 bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-[#261e3c]"
                          >
                            {STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={replyDrafts[item.id] ?? ""}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder="관리자 메모 또는 답변 입력..."
                            className="flex-1 rounded-xl border border-violet-200/80 bg-white/90 px-3 py-1.5 text-xs text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingId === item.id}
                            onClick={() => void handleSave(item.id)}
                            className="rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-4 py-1.5 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-50"
                          >
                            {savingId === item.id ? "저장 중..." : "저장"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : activeTab === "coupons" ? (
          <AdminCouponsTab
            onToast={showToast}
            onUnauthorized={handleUnauthorized}
            onJumpToWallet={(walletSearch) => {
              setWalletSearchSeed(walletSearch);
              setActiveTab("wallets");
            }}
          />
        ) : activeTab === "reviews" ? (
          <AdminReviewsTab
            onToast={showToast}
            onUnauthorized={handleUnauthorized}
          />
        ) : (
          <div className="space-y-4">
            {/* 그로블 전액·부분 환불 운영 가이드 배너 + 바로가기 */}
            <div className="glass-card rounded-3xl border-violet-200/80 p-4 text-xs text-slate-600 leading-relaxed flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="font-serif text-sm font-black text-[#261e3c]">
                  🐇 환불 원스톱 관리 · 4단계 체크리스트로 누락 방지
                </p>
                <p>
                  <span className="font-bold text-rose-600">붉은색 테두리 카드</span>는 아직 완료되지 않은(또는 단계가 누락된) 환불 건입니다. 카드를 누르면 결제·사용내역·첨부사진·그로블 바로가기를 한 번에 보고 처리할 수 있습니다.
                </p>
              </div>
              <a
                href="https://www.groble.im"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:brightness-110 transition"
              >
                그로블 판매관리
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            {/* 상태 필터 탭 + 검색 */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    {
                      key: "pending",
                      label: formatUnseenTabLabel(
                        "미완료",
                        refundTabData.pendingCount
                      ),
                    },
                    {
                      key: "completed",
                      label: "환불 완료",
                    },
                    {
                      key: "rejected",
                      label: "환불 불가",
                    },
                    {
                      key: "all",
                      label: "전체",
                    },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => setRefundSubTab(sub.key)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      refundSubTab === sub.key
                        ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-xs"
                        : "border border-violet-200/80 bg-white/85 text-slate-600 hover:bg-violet-50"
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={refundQuery}
                  onChange={(e) => setRefundQuery(e.target.value)}
                  placeholder="번호·이름·주문번호·내용 검색"
                  className="w-full sm:w-56 rounded-full border border-violet-200/80 bg-white/90 py-1.5 pl-8 pr-3 text-xs text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>

            {refundTabData.visibleRefunds.length === 0 ? (
              <div className="glass-card rounded-3xl p-10 text-center text-sm text-slate-500">
                표시할 환불 내역이 없습니다.
              </div>
            ) : (
              <div className="space-y-3">
                {refundTabData.visibleRefunds.map(
                  ({ item, preReclaim, checklist }) => {
                  const { userContent } = parseRefundContent(item.content);
                  const isIncomplete = !checklist.isComplete;
                  const linked = item.linked_charge ?? null;
                  const est = linked?.liveEstimate ?? null;
                  const imgCount = Array.isArray(item.images)
                    ? item.images.length
                    : 0;
                  const isWebhookRefunded =
                    linked?.status === "refunded" ||
                    linked?.status === "partial_refunded";
                  const statusBadgeCls =
                    item.status === "환불 완료"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : item.status === "환불 불가"
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : item.status === "확인 중"
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : item.status === "답변 완료"
                            ? "border-slate-200 bg-slate-100 text-slate-600"
                            : "border-sky-200 bg-sky-50 text-sky-700";

                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedRefundId(item.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedRefundId(item.id);
                        }
                      }}
                      className={`glass-card w-full cursor-pointer rounded-3xl p-4 sm:p-5 text-left transition ${
                        isIncomplete
                          ? "!border-2 !border-rose-500/90 ring-2 ring-rose-200/80 bg-gradient-to-br from-[#fff7f8] via-[#fffcf9] to-[#fff4f6] shadow-[0_10px_28px_rgba(190,18,60,0.14)] hover:ring-rose-300"
                          : "hover:border-violet-300 hover:shadow-[0_12px_32px_rgba(78,58,143,0.12)]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${statusBadgeCls}`}
                          >
                            {item.status}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-black ${
                              isIncomplete
                                ? "border-rose-300 bg-rose-100 text-rose-700"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {isIncomplete
                              ? `미완료 ${checklist.completedCount}/${checklist.totalCount}`
                              : `✓ ${checklist.totalCount}/${checklist.totalCount} 완료`}
                          </span>
                          <span className="text-xs text-slate-500">
                            {new Date(item.created_at).toLocaleString("ko-KR")}
                          </span>
                          {imgCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10.5px] font-bold text-violet-700">
                              <ImageIcon className="h-3 w-3" />
                              사진 {imgCount}장
                            </span>
                          )}
                        </div>

                        <div className="w-full min-w-0 space-y-0.5 break-all text-left text-xs text-slate-500 sm:w-auto sm:text-right">
                          <div className="font-semibold text-slate-700">
                            {formatAdminUserLabel(item.user_email)}
                          </div>
                          {item.contact && (
                            <div className="font-mono text-[11px] text-slate-600">
                              연락처: {item.contact}
                            </div>
                          )}
                        </div>
                      </div>

                      <h2 className="mt-2 font-serif text-base font-black text-[#261e3c]">
                        {item.title}
                      </h2>
                      <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs sm:text-sm leading-relaxed text-slate-600">
                        {userContent}
                      </p>

                      {/* 4단계 완료 체크박스 바 (카드에서 즉시 체크 가능) */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`mt-3 grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-2xl border p-2 ${
                          isIncomplete
                            ? "border-rose-200/90 bg-white/90"
                            : "border-emerald-200/70 bg-emerald-50/40"
                        }`}
                      >
                        {REFUND_STEPS.map((step) => {
                          const checked = checklist.checkedMap[step.id];
                          const busy =
                            savingRefundStepKey === `${item.id}:${step.id}`;
                          return (
                            <label
                              key={step.id}
                              className={`flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] font-bold cursor-pointer transition select-none ${
                                checked
                                  ? "border-emerald-200 bg-emerald-50/80 text-emerald-800"
                                  : "border-rose-200/80 bg-rose-50/50 text-rose-700 hover:bg-rose-50"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={busy}
                                onChange={() =>
                                  void handleToggleCardStep(item, step.id)
                                }
                                className="h-3.5 w-3.5 rounded accent-[#6d42c7] shrink-0 cursor-pointer"
                              />
                              <span className="truncate">
                                S{step.stepNo}. {step.shortLabel}
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      {/* 핵심 요약 배지 바 */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {linked && (
                          <span className="rounded-full bg-violet-100/90 px-2.5 py-0.5 font-extrabold text-violet-900">
                            {linked.packName} ·{" "}
                            {linked.paidAmount.toLocaleString("ko-KR")}원
                          </span>
                        )}
                        {linked && linked.liveWalletCoins !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-[#fff4e8] px-2.5 py-0.5 font-extrabold text-[#c2410c]">
                            <Coins className="h-3 w-3 text-amber-500" />
                            보유 {linked.liveWalletCoins}개
                          </span>
                        )}
                        {!linked && item.matched_wallet_id && (
                          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[10.5px] text-slate-600">
                            지갑 {item.matched_wallet_id}
                          </span>
                        )}
                        {preReclaim && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-extrabold text-emerald-800">
                            🥕 -{preReclaim.actualDeductedCoins}개 선회수 완료 ·
                            그로블{" "}
                            {preReclaim.refundKind === "full" ? "전액" : "부분"}{" "}
                            {preReclaim.confirmedRefundAmount.toLocaleString(
                              "ko-KR"
                            )}
                            원
                          </span>
                        )}
                        {linked && isWebhookRefunded && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-extrabold text-emerald-700">
                            <Check className="h-3 w-3" />
                            웹훅 환불 반영 (-
                            {linked.refundedAmount.toLocaleString("ko-KR")}원)
                          </span>
                        )}
                        {linked && !isWebhookRefunded && est && (
                          <span
                            className={`rounded-full border px-2.5 py-0.5 font-extrabold ${
                              est.eligible
                                ? est.refundKind === "full"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-amber-200 bg-amber-50 text-amber-800"
                                : "border-rose-200 bg-rose-50 text-rose-700"
                            }`}
                          >
                            {est.eligible
                              ? `권장 ${est.finalRefundAmount.toLocaleString("ko-KR")}원 (${
                                  est.refundKind === "full"
                                    ? "전액"
                                    : est.feeApplied
                                      ? "부분·10%공제"
                                      : "부분·0%"
                                })`
                              : est.reasonCode === "window_7d_expired"
                                ? "약관 검토: 7일 경과·환불 불가"
                                : "약관 검토: 환불 불가"}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-violet-100/80 pt-2.5 text-[11.5px] font-bold text-[#5c489b]">
                        <span className="truncate text-slate-500 font-medium">
                          {item.admin_reply
                            ? `최근 답변: ${item.admin_reply.slice(0, 60)}${item.admin_reply.length > 60 ? "..." : ""}`
                            : "아직 등록된 안내 답변이 없습니다."}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[#4e3a8f]">
                          결제·사용내역 · 처리 열기
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {selectedRefundId && (
        <AdminRefundDetailModal
          key={selectedRefundId}
          inquiryId={selectedRefundId}
          onClose={() => setSelectedRefundId(null)}
          onUnauthorized={handleUnauthorized}
          onToast={showToast}
          onJumpToWallet={(walletSearch) => {
            setWalletSearchSeed(walletSearch);
            setActiveTab("wallets");
          }}
          onUpdated={({ id, status, adminReply, refundSteps, preReclaim }) => {
            setInquiries((prev) =>
              prev.map((it) =>
                it.id === id
                  ? {
                      ...it,
                      status,
                      admin_reply: adminReply,
                      ...(refundSteps ? { refund_steps: refundSteps } : {}),
                      ...(preReclaim !== undefined
                        ? { pre_reclaim: preReclaim }
                        : {}),
                    }
                  : it
              )
            );
            setStatusDrafts((prev) => ({ ...prev, [id]: status }));
            setReplyDrafts((prev) => ({ ...prev, [id]: adminReply }));
          }}
        />
      )}
      {previewImageSrc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewImageSrc(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-[92vw] rounded-3xl bg-white p-2 shadow-2xl"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- admin full-size attachment inspection */}
            <img
              src={previewImageSrc}
              alt="첨부 이미지 원본 보기"
              data-allow-save="true"
              className="max-h-[82vh] max-w-[86vw] rounded-2xl object-contain"
            />
            <button
              type="button"
              onClick={() => setPreviewImageSrc(null)}
              className="mt-2 w-full rounded-xl bg-[#261e3c] py-2 text-xs font-extrabold text-white hover:brightness-110"
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
