"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

type InquiryType = "error" | "feedback" | "review" | "refund";
type AdminTab =
  | "orders"
  | "analytics"
  | "sales"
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
  return raw.replace(/\s*\((?:naver|kakao|google)_[A-Za-z0-9_-]+\)/gi, "").trim() || "비로그인";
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
}

interface NameCount {
  name: string;
  count: number;
}

interface AnalyticsData {
  ok: boolean;
  days: number | "all";
  generatedAt: string;
  overview: {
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
    name: string;
    gender: string;
    ageGroup: string;
    coins: number;
    unlockedCount: number;
    createdAt: string;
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
    dailyRevenue: Array<{
      date: string;
      revenue: number;
      count: number;
      avgOrderValue: number;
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
      plan: string;
      amount: number;
      payMethod: string;
      status: string;
      createdAt: string;
    }>;
  };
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
  feedback: { label: "피드백", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  review: { label: "리뷰", cls: "bg-violet-50 text-violet-700 border-violet-200" },
  refund: { label: "환불 요청", cls: "bg-sky-50 text-sky-700 border-sky-200" },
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
  barColor = "bg-slate-900",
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
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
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
                  <span className="font-medium text-slate-700">{display}</span>
                  <span className="font-semibold text-slate-900">
                    {item.count.toLocaleString()}
                    {unit} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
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
  const [salesStatusFilter, setSalesStatusFilter] = useState<
    "all" | "paid" | "refunded"
  >("all");
  const [refundSubTab, setRefundSubTab] = useState<
    "refund" | "payments" | "refunded"
  >("refund");
  const [periodDays, setPeriodDays] = useState<PeriodDays>("15");
  const [marketingChannel, setMarketingChannel] =
    useState<MarketingChannel>("reels");

  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [adminOrders, setAdminOrders] = useState<AdminOrderItem[]>([]);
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
  const [inquiries, setInquiries] = useState<AdminInquiry[]>([]);
  const [filterType, setFilterType] = useState<"all" | InquiryType>("all");
  const [resolutionFilter, setResolutionFilter] = useState<
    "all" | "unresolved" | "resolved"
  >("all");
  const [worryQuery, setWorryQuery] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedReviewId, setCopiedReviewId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [partialRefundAmounts, setPartialRefundAmounts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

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
        if (anaRes.status === 403) {
          setIsAuthorized(false);
          inquiriesLoadedRef.current = false;
          setAnalytics(null);
          return;
        }
        const anaData = (await anaRes.json()) as AnalyticsData;
        if (anaRes.ok && anaData.ok) {
          setAnalytics(anaData);
        } else {
          setErrorMsg("분석 데이터를 불러오는 데 일부 실패했습니다.");
        }
      } catch {
        setErrorMsg("네트워크 오류가 발생했습니다.");
      } finally {
        setAnalyticsLoading(false);
      }
    },
    []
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
          inqRes.status === 403 ||
          anaRes.status === 403 ||
          ordRes.status === 403
        ) {
          setIsAuthorized(false);
          inquiriesLoadedRef.current = false;
          setInquiries([]);
          setAnalytics(null);
          setAdminOrders([]);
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
        if (ordRes.ok && ordData.ok && Array.isArray(ordData.orders)) {
          setAdminOrders(ordData.orders);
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

        if (anaRes.ok && anaData.ok) {
          setAnalytics(anaData);
        } else {
          setErrorMsg("분석 데이터를 불러오는 데 일부 실패했습니다.");
        }
      } catch {
        setErrorMsg("네트워크 오류가 발생했습니다.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!inquiriesLoadedRef.current) {
      void loadAllData(periodDays);
    } else {
      void loadAnalyticsOnly(periodDays);
    }
  }, [loadAllData, loadAnalyticsOnly, periodDays]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: loginId, password: loginPw }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setLoginError(data.error || "로그인에 실패했습니다.");
      } else {
        setLoginPw("");
        await loadAllData(periodDays);
      }
    } catch {
      setLoginError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/login", { method: "DELETE" });
    setIsAuthorized(false);
    setInquiries([]);
    setAnalytics(null);
    setAdminOrders([]);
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
    }
    return list;
  }, [inquiries, filterType, resolutionFilter]);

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
    const topWords = (analytics?.worryKeywords || []).slice(0, 5).map((k) => k.word);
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
    return {
      all: inquiries.filter((i) => i.type !== "refund").length,
      error: inquiries.filter((i) => i.type === "error").length,
      feedback: inquiries.filter(
        (i) => i.type === "feedback" && i.status !== "확인 완료"
      ).length,
      review: inquiries.filter(
        (i) => i.type === "review" && i.status !== "확인 완료"
      ).length,
      refund: inquiries.filter((i) => i.type === "refund").length,
    };
  }, [inquiries]);

  const handleConfirmInquiry = async (id: string) => {
    setSavingId(id);
    try {
      const res = await fetch("/api/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "확인 완료" }),
      });
      const data = (await res.json()) as { ok: boolean };
      if (res.ok && data.ok) {
        setInquiries((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, status: "확인 완료" } : item
          )
        );
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmAll = async (targetType: "feedback" | "review") => {
    const targets = inquiries.filter(
      (i) => i.type === targetType && i.status !== "확인 완료"
    );
    if (targets.length === 0) return;
    setSavingId(`all-${targetType}`);
    try {
      await Promise.all(
        targets.map((item) =>
          fetch("/api/inquiries", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: item.id, status: "확인 완료" }),
          })
        )
      );
      setInquiries((prev) =>
        prev.map((item) =>
          item.type === targetType ? { ...item, status: "확인 완료" } : item
        )
      );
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
    } finally {
      setSavingId(null);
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

  const ov = analytics?.overview;
  const maxDaily = Math.max(
    1,
    ...(analytics?.charts.dailyTrend.map((d) => Math.max(d.reports, d.users)) || [1])
  );
  const maxHourly = Math.max(
    1,
    ...(analytics?.charts.hourlyDistribution.map((h) => h.count) || [1])
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              달토사주 비즈니스 & 관리자 센터
            </h1>
            <p className="text-xs text-slate-500">
              기간별 사용자 분석 · 한글 고민 키워드 · 당근 사용 현황
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isAuthorized && (
              <>
                <button
                  type="button"
                  onClick={() => void loadAllData(periodDays, true)}
                  disabled={loading || analyticsLoading}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {loading || analyticsLoading ? "불러오는 중..." : "새로고침"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                >
                  로그아웃
                </button>
              </>
            )}
            <Link
              href="/"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              홈으로
            </Link>
          </div>
        </div>

        {isAuthorized && (
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4">
            <div className="flex gap-1">
              {(
                [
                  {
                    key: "orders",
                    label: `🔐 주문 · PIN 관리 (${adminOrders.length})`,
                  },
                  { key: "analytics", label: "📊 분석 · 통계" },
                  {
                    key: "sales",
                    label: "💰 매출분석",
                  },
                  {
                    key: "insights",
                    label: `💡 고객 고민 (${analytics?.recentWorries.length ?? 0})`,
                  },
                  {
                    key: "inquiries",
                    label: `📩 문의 · 리뷰 (${inquiries.filter((i) => i.type !== "refund").length})`,
                  },
                  {
                    key: "refunds",
                    label: `💸 환불 · 결제 (${counts.refund})`,
                  },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`border-b-2 px-3.5 py-2.5 text-xs font-semibold transition ${
                    activeTab === t.key
                      ? "border-slate-900 text-slate-900"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab !== "inquiries" && activeTab !== "orders" && (
              <div className="flex items-center gap-1 py-1.5">
                {analyticsLoading && (
                  <span className="mr-1.5 text-[11px] font-medium text-slate-400">
                    갱신 중...
                  </span>
                )}
                {PERIOD_OPTIONS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setPeriodDays(p.key)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      periodDays === p.key
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {toast && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
            {toast}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            데이터를 분석하는 중입니다...
          </div>
        ) : !isAuthorized ? (
          <form
            onSubmit={handleLogin}
            className="mx-auto max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <h2 className="text-base font-bold text-slate-900">관리자 로그인</h2>
            <p className="mt-1 text-xs text-slate-500">
              관리자 전용 아이디와 비밀번호를 입력해 주세요.
            </p>

            {loginError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {loginError}
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  아이디
                </label>
                <input
                  type="text"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="관리자 아이디"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  비밀번호
                </label>
                <input
                  type="password"
                  required
                  value={loginPw}
                  onChange={(e) => setLoginPw(e.target.value)}
                  placeholder="비밀번호"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {loggingIn ? "확인 중..." : "로그인"}
              </button>
            </div>
          </form>
        ) : activeTab === "orders" ? (
          <div className="space-y-4">
            {/* 주문 · PIN 관리 상단 요약 & 검색바 */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    🔐 비로그인 주문 · PIN 보호 및 재설정 관리
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    관리자 세션으로 고객 PIN 없이 모든 결과지를 즉시 열람할 수 있으며, 분실 시 새 4자리 PIN으로 재설정(기존 토큰 무효화 + 잠금 해제)할 수 있습니다.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  {(
                    [
                      {
                        key: "all",
                        label: `전체 (${adminOrders.length})`,
                      },
                      {
                        key: "pin",
                        label: `🔒 PIN 보호 (${adminOrders.filter((o) => o.hasPin).length})`,
                      },
                      {
                        key: "legacy",
                        label: `🔓 PIN 미설정 (${adminOrders.filter((o) => !o.hasPin).length})`,
                      },
                      {
                        key: "locked",
                        label: `⛔ 입력 잠금 (${adminOrders.filter((o) => o.isLocked).length})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setOrderPinFilter(f.key)}
                      className={`rounded-full px-3 py-1 transition ${
                        orderPinFilter === f.key
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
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
                  className="flex-1 min-w-[220px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">주문번호 · 일시</th>
                      <th className="py-2.5 pr-3 font-medium">고객 · 연락처</th>
                      <th className="py-2.5 pr-3 font-medium">상품 · 결제</th>
                      <th className="py-2.5 pr-3 font-medium">PIN 보안 상태</th>
                      <th className="py-2.5 font-medium text-right">운영 액션</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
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
                        <tr key={o.id} className="hover:bg-slate-50/80">
                          <td className="py-3 pr-3 align-top">
                            <p className="font-mono font-bold text-slate-900">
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
                                onClick={() => {
                                  setResetTargetOrder(o);
                                  setResetNewPin("");
                                  setShowResetPin(false);
                                  setResetPinError(null);
                                }}
                                className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 whitespace-nowrap"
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
                className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
                onClick={() => setResetTargetOrder(null)}
              >
                <form
                  onSubmit={(e) => void handleResetOrderPin(e)}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 text-left"
                >
                  <div className="space-y-1">
                    <span className="inline-block rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10px] font-extrabold">
                      관리자 PIN 재설정
                    </span>
                    <h3 className="text-base font-bold text-slate-900">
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
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pr-16 text-sm font-black tracking-[0.3em] text-slate-900 placeholder:tracking-normal placeholder:font-normal focus:border-slate-900 focus:outline-none"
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
                      className="rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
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
            {errorMsg && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                {errorMsg}
              </div>
            )}

            {/* Auto Business Insights Banner */}
            {analytics.businessInsights.length > 0 && (
              <div className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-amber-50 p-4 shadow-xs">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-bold text-indigo-950">
                    ✨ 자동 요약 리포트 (
                    {periodDays === "all" ? "전체 기간" : `최근 ${periodDays}일`})
                  </h2>
                  <button
                    type="button"
                    onClick={handleExportSummary}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    📥 핵심 지표 CSV
                  </button>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {analytics.businessInsights.map((line, i) => (
                    <p key={i} className="text-xs leading-relaxed text-slate-700">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">기간 신규 유저</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {ov.totalUsers.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  전체 누적 {ov.allTimeUsers.toLocaleString()}명
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">기간 리포트</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {ov.totalReports.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  전체 누적 {ov.allTimeReports.toLocaleString()}건
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">당근 해금</p>
                <p className="mt-1.5 text-2xl font-bold text-amber-600">
                  {ov.totalUnlockedEvents.toLocaleString()}회
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  보유 총 {ov.totalCoinsAll.toLocaleString()}개 (평균 {ov.avgCoins})
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">유료 전환율</p>
                <p className="mt-1.5 text-2xl font-bold text-indigo-600">
                  {ov.conversionRate}%
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  유료 {ov.paidReportCount}건
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">기간 매출</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {ov.totalRevenue.toLocaleString()}원
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  결제 {ov.paidPaymentCount}건
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">상담 · 만족도</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {ov.avgRating !== null ? `★ ${ov.avgRating}` : `${ov.userChatCount}건`}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  채팅 {ov.totalChatMessages} · 미처리 {ov.pendingInquiries}건
                </p>
              </div>
            </div>

            {/* Horizontally Scrollable Daily Trend + Hourly Distribution */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      일별 사주 리포트 & 신규 유저 추이
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      좌우로 넘겨 확인하세요 (검정: 리포트 / 노랑: 신규 유저)
                    </p>
                  </div>
                </div>
                <div className="mt-4 overflow-x-auto pb-2">
                  <div className="flex h-48 w-max items-end gap-2">
                    {analytics.charts.dailyTrend.map((d) => {
                      const rH = d.reports > 0 ? Math.max(8, Math.round((d.reports / maxDaily) * 100)) : 2;
                      const uH = d.users > 0 ? Math.max(8, Math.round((d.users / maxDaily) * 100)) : 2;
                      return (
                        <div
                          key={d.date}
                          className="flex w-9 shrink-0 flex-col items-center gap-1"
                        >
                          <div className="flex h-36 w-full items-end justify-center gap-1">
                            <div className="flex h-full flex-col items-center justify-end">
                              {d.reports > 0 && (
                                <span className="mb-0.5 text-[10px] font-semibold text-slate-700">
                                  {d.reports}
                                </span>
                              )}
                              <div
                                className="w-3 rounded-t bg-slate-900 transition-all"
                                style={{ height: `${rH}%` }}
                              />
                            </div>
                            <div className="flex h-full flex-col items-center justify-end">
                              {d.users > 0 && (
                                <span className="mb-0.5 text-[10px] font-semibold text-amber-600">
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

              <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      시간대별 이용 집중도 (KST 00~23시)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      좌우로 넘겨 시간대별 건수를 확인하세요
                    </p>
                  </div>
                  {analytics.charts.peakHour && (
                    <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700">
                      피크 {analytics.charts.peakHour}
                    </span>
                  )}
                </div>
                <div className="mt-4 overflow-x-auto pb-2">
                  <div className="flex h-48 w-max items-end gap-1.5">
                    {analytics.charts.hourlyDistribution.map((h) => {
                      const pct = h.count > 0 ? Math.max(8, Math.round((h.count / maxHourly) * 100)) : 2;
                      const isPeak = h.hour === analytics.charts.peakHour;
                      return (
                        <div
                          key={h.hour}
                          className="flex w-7 shrink-0 flex-col items-center gap-1"
                        >
                          <div className="flex h-36 w-full flex-col items-center justify-end">
                            {h.count > 0 && (
                              <span
                                className={`mb-0.5 text-[10px] font-semibold ${
                                  isPeak ? "text-indigo-700" : "text-slate-600"
                                }`}
                              >
                                {h.count}
                              </span>
                            )}
                            <div
                              className={`w-4 rounded-t transition-all ${
                                isPeak ? "bg-indigo-600" : "bg-indigo-400"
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
                barColor="bg-amber-500"
                unit="회"
              />
              <BreakdownCard
                title="메뉴별 인기도 (상품 수요)"
                subtitle="가장 많이 조회되는 사주 카테고리"
                items={analytics.charts.menuPopularity}
                labelMap={MENU_KR}
                barColor="bg-slate-900"
              />
              <BreakdownCard
                title="성별 분포 (타겟 마케팅)"
                subtitle="리포트 생성 기준 성별 비중"
                items={analytics.charts.genderBreakdown}
                barColor="bg-rose-500"
              />
              <BreakdownCard
                title="연령대 분포 (핵심 타겟층)"
                subtitle="생년월일 기준 세대별 비중"
                items={analytics.charts.ageBreakdown}
                barColor="bg-indigo-600"
              />
              <BreakdownCard
                title="오행 분포 (콘텐츠 기획)"
                subtitle="유저 사주 내 주요 오행 비중"
                items={analytics.charts.elementBreakdown}
                labelMap={ELEMENT_KR}
                barColor="bg-emerald-600"
              />
              <BreakdownCard
                title="결제 상품별 결제 건수"
                subtitle="당근 1개 · 당근 3개 · 당근 10개 등 상품별 결제"
                items={analytics.charts.paidPlans}
                labelMap={PLAN_KR}
                barColor="bg-violet-600"
              />
            </div>

            {/* Top VIP / Active Users */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">
                🏆 활성 · VIP 사용자 Top 12
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                해금 횟수 및 보유 당근 기준 상위 사용자 현황
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="py-2 font-medium">이름</th>
                      <th className="py-2 font-medium">성별 · 연령</th>
                      <th className="py-2 font-medium">보유 당근</th>
                      <th className="py-2 font-medium">해금 횟수</th>
                      <th className="py-2 font-medium">가입일</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.topUsers.map((u, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 font-semibold text-slate-800">
                          {u.name}
                        </td>
                        <td className="py-2.5 text-slate-600">
                          {u.gender} · {u.ageGroup}
                        </td>
                        <td className="py-2.5 font-semibold text-amber-600">
                          🥕 {u.coins}
                        </td>
                        <td className="py-2.5 font-semibold text-indigo-600">
                          {u.unlockedCount}회
                        </td>
                        <td className="py-2.5 text-slate-400">
                          {new Date(u.createdAt).toLocaleDateString("ko-KR")}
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
            const dailyRev = s?.dailyRevenue ?? [];
            const maxDailyRev = Math.max(1, ...dailyRev.map((d) => d.revenue));
            const hourlyRev = s?.hourlyRevenue ?? [];
            const maxHourlyRev = Math.max(1, ...hourlyRev.map((h) => h.revenue));
            const planBreakdown = s?.planBreakdown ?? [];
            const payMethods = [...(analytics.charts.payMethods ?? [])].sort(
              (a, b) => b.amount - a.amount
            );
            const totalMethodAmt = Math.max(
              1,
              payMethods.reduce((acc, m) => acc + m.amount, 0)
            );
            const recentPayments = (s?.recentPayments ?? []).filter((p) => {
              const st = (p.status || "").toLowerCase();
              const isRef =
                st === "refunded" || st === "cancelled" || st === "canceled";
              if (salesStatusFilter === "paid") return !isRef;
              if (salesStatusFilter === "refunded") return isRef;
              return true;
            });

            const handleDownloadCsv = () => {
              const rows = [
                ["일시", "상품명", "결제수단", "금액(원)", "상태"],
                ...(s?.recentPayments ?? []).map((p) => [
                  new Date(p.createdAt).toLocaleString("ko-KR"),
                  PLAN_KR[p.plan] || p.plan,
                  p.payMethod,
                  String(p.amount),
                  p.status,
                ]),
              ];
              const csv =
                "\uFEFF" +
                rows
                  .map((r) =>
                    r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")
                  )
                  .join("\n");
              const blob = new Blob([csv], {
                type: "text/csv;charset=utf-8;",
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `saju_sales_${periodDays}d.csv`;
              a.click();
              URL.revokeObjectURL(url);
            };

            return (
              <div className="space-y-5">
                {/* Sales KPI Cards */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    <p className="text-[11px] font-semibold text-slate-500">
                      총 매출 ({periodDays === "all" ? "전체" : `${periodDays}일`})
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900">
                      {(s?.totalRevenue ?? ov.totalRevenue).toLocaleString()}원
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-600 font-medium">
                      오늘 {(s?.todayRevenue ?? 0).toLocaleString()}원 (
                      {s?.todayPaymentCount ?? 0}건)
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    <p className="text-[11px] font-semibold text-slate-500">
                      결제 완료 건수
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-900">
                      {(s?.paidPaymentCount ?? ov.paidPaymentCount).toLocaleString()}건
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      리포트 대비 전환율 {ov.conversionRate}%
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    <p className="text-[11px] font-semibold text-slate-500">
                      평균 객단가 (AOV)
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-violet-700">
                      {(s?.avgOrderValue ?? 0).toLocaleString()}원
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      피크 결제: {s?.peakRevenueHour ?? "-"}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    <p className="text-[11px] font-semibold text-slate-500">
                      취소 · 환불
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-rose-600">
                      {(s?.refundedAmount ?? 0).toLocaleString()}원
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      총 {s?.refundedCount ?? 0}건
                    </p>
                  </div>
                </div>

                {/* Daily Revenue Trend */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        📈 일별 매출 추이
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        선택한 기간의 일자별 결제 매출액과 건수입니다.
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                      총 {dailyRev.length}일 데이터
                    </span>
                  </div>

                  {dailyRev.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      선택한 기간에 결제 내역이 없습니다.
                    </p>
                  ) : (
                    <div className="mt-4 flex h-44 items-end gap-1.5 overflow-x-auto pb-2">
                      {dailyRev.map((d) => {
                        const pct = Math.max(
                          6,
                          Math.round((d.revenue / maxDailyRev) * 100)
                        );
                        return (
                          <div
                            key={d.date}
                            className="group relative flex min-w-[28px] flex-1 flex-col items-center justify-end h-full"
                          >
                            <div className="pointer-events-none absolute -top-1 hidden rounded bg-slate-900 px-2 py-1 text-[10px] text-white shadow group-hover:block whitespace-nowrap z-10">
                              {d.date}: {d.revenue.toLocaleString()}원 ({d.count}건)
                            </div>
                            <div
                              className="w-full max-w-[32px] rounded-t-md bg-gradient-to-t from-violet-600 to-fuchsia-400 transition-all group-hover:from-violet-700 group-hover:to-fuchsia-500"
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

                {/* Product Breakdown & Payment Methods */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h2 className="text-sm font-bold text-slate-900">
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
                              <span className="font-semibold text-slate-800">
                                {PLAN_KR[item.name] || item.name}
                              </span>
                              <span className="text-slate-600">
                                <strong className="text-slate-900">
                                  {item.revenue.toLocaleString()}원
                                </strong>{" "}
                                · {item.count}건 ({item.sharePct}%)
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-rose-400"
                                style={{ width: `${Math.max(3, item.sharePct)}%` }}
                              />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h2 className="text-sm font-bold text-slate-900">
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
                                <span className="font-semibold text-slate-800">
                                  {m.name}
                                </span>
                                <span className="text-slate-600">
                                  <strong className="text-slate-900">
                                    {m.amount.toLocaleString()}원
                                  </strong>{" "}
                                  · {m.count}건 ({pct}%)
                                </span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-sky-500"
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
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        ⏰ 시간대별 결제 분포 (KST)
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        결제가 가장 활발한 시간대를 파악해 푸시/마케팅 타이밍에 활용하세요.
                      </p>
                    </div>
                    {s?.peakRevenueHour && (
                      <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 border border-violet-200">
                        피크: {s.peakRevenueHour}
                      </span>
                    )}
                  </div>
                  <div className="mt-4 grid grid-cols-12 gap-1.5 sm:grid-cols-24">
                    {hourlyRev.map((h) => {
                      const pct =
                        h.revenue > 0
                          ? Math.max(10, Math.round((h.revenue / maxHourlyRev) * 100))
                          : 4;
                      return (
                        <div
                          key={h.hour}
                          className="group relative flex h-24 flex-col items-center justify-end"
                        >
                          <div className="pointer-events-none absolute -top-2 hidden rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-white shadow group-hover:block whitespace-nowrap z-10">
                            {h.hour}: {h.revenue.toLocaleString()}원 ({h.count}건)
                          </div>
                          <div
                            className={`w-full rounded-t ${
                              h.revenue > 0 ? "bg-amber-400" : "bg-slate-100"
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

                {/* Recent Payments Table */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        🧾 최근 결제 내역 ({recentPayments.length}건)
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        선택한 기간의 최근 결제 트랜잭션 목록입니다.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 rounded-full bg-slate-100 p-0.5">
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
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                              salesStatusFilter === f.key
                                ? "bg-white text-slate-900 shadow-xs"
                                : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadCsv}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        ⬇ CSV 다운로드
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] text-slate-400">
                          <th className="py-2 pr-3 font-medium">결제 일시</th>
                          <th className="py-2 pr-3 font-medium">상품명</th>
                          <th className="py-2 pr-3 font-medium">결제수단</th>
                          <th className="py-2 pr-3 font-medium text-right">
                            결제금액
                          </th>
                          <th className="py-2 font-medium text-right">상태</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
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
                            return (
                              <tr key={p.id} className="hover:bg-slate-50/70">
                                <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">
                                  {new Date(p.createdAt).toLocaleString("ko-KR")}
                                </td>
                                <td className="py-2.5 pr-3 font-semibold text-slate-800">
                                  {PLAN_KR[p.plan] || p.plan}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-600">
                                  {p.payMethod}
                                </td>
                                <td className="py-2.5 pr-3 text-right font-semibold text-slate-900">
                                  {p.amount.toLocaleString()}원
                                </td>
                                <td className="py-2.5 text-right">
                                  <span
                                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                      isRef
                                        ? "bg-rose-50 text-rose-700 border border-rose-200"
                                        : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    }`}
                                  >
                                    {isRef ? "취소/환불" : "결제완료"}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()
        ) : activeTab === "insights" && analytics ? (
          <div className="space-y-5">
            {/* Korean Keyword Cloud */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    🔥 실시간 한글 고민 키워드 Top {analytics.worryKeywords.length}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    키워드를 클릭하면 아래 고민 목록이 바로 필터링됩니다.
                  </p>
                </div>
                {worryQuery && (
                  <button
                    type="button"
                    onClick={() => setWorryQuery("")}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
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
                        onClick={() =>
                          setWorryQuery(active ? "" : kw.word)
                        }
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                          active
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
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
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-indigo-950">
                    ✨ 키워드 기반 마케팅 · 사업개발 활용 툴
                  </h3>
                  <p className="mt-0.5 text-xs text-indigo-700">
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
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        marketingChannel === ch.key
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-indigo-700 hover:bg-indigo-100"
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              </div>
              <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-indigo-100 bg-white p-3.5 text-xs leading-relaxed text-slate-800">
                {generatedMarketingCopy}
              </pre>
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(generatedMarketingCopy);
                    showToast("마케팅 문구가 클립보드에 복사되었습니다.");
                  }}
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  📋 문구 복사하기
                </button>
              </div>
            </div>

            {/* Search & Export Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-slate-700">
                고민 원문 목록 ({filteredWorries.length}건)
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={worryQuery}
                  onChange={(e) => setWorryQuery(e.target.value)}
                  placeholder="키워드 검색 (연애, 이직, 돈...)"
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={handleExportWorries}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  📥 CSV 다운로드
                </button>
              </div>
            </div>

            {filteredWorries.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                조건에 맞는 고민 데이터가 없습니다.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {filteredWorries.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          {MENU_KR[w.menu] || w.menu}
                        </span>
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700">
                          {w.gender} · {w.ageGroup}
                        </span>
                      </div>
                      <span className="text-slate-400">
                        {new Date(w.createdAt).toLocaleDateString("ko-KR")}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-800">
                      “{w.worry}”
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === "inquiries" ? (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: "all", label: `전체 (${counts.all})` },
                    { key: "error", label: `오류 문의 (${counts.error})` },
                    { key: "feedback", label: `피드백 (${counts.feedback})` },
                    { key: "review", label: `리뷰 남기기 (${counts.review})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setFilterType(tab.key);
                      setResolutionFilter("all");
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      filterType === tab.key
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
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
                      className="ml-auto rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {savingId === `all-${filterType}`
                        ? "처리 중..."
                        : `전체 확인 (${counts[filterType]})`}
                    </button>
                  )}
              </div>
              {filteredInquiries.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportInquiries}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  📥 문의 내역 CSV
                </button>
              )}
            </div>

            {(filterType === "error" || filterType === "refund") && (
              <div className="mb-4 flex items-center gap-1.5">
                {(
                  [
                    { key: "all", label: "전체" },
                    { key: "unresolved", label: "미해결" },
                    { key: "resolved", label: "해결" },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => setResolutionFilter(sub.key)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      resolutionFilter === sub.key
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            )}

            {filterType === "review" && (() => {
              const reviewItems = inquiries.filter((i) => i.type === "review");
              const rated = reviewItems.filter((i) => typeof i.rating === "number");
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
                <div className="mb-4 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50/90 via-orange-50/70 to-rose-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-black text-slate-900">
                      💬 달토사주 이용자 후기 구성용 요약
                    </p>
                    <p className="text-[11px] text-slate-600">
                      마케팅 활용 동의된 후기를 복사해 메인 후기 카드에 바로 반영할 수 있어요.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span className="rounded-full bg-amber-100 border border-amber-300 px-3 py-1 text-amber-900">
                      ★ 만족도 {avgRating}/5.0
                    </span>
                    <span className="rounded-full bg-white border border-slate-200 px-3 py-1 text-slate-700">
                      총 {reviewItems.length}건 · 동의 {marketingCount}건
                    </span>
                  </div>
                </div>
              );
            })()}

            {filteredInquiries.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                접수된 내역이 없습니다.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredInquiries.map((item) => {
                  const meta = TYPE_LABEL[item.type] || TYPE_LABEL.feedback;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-xs text-slate-400">
                            {new Date(item.created_at).toLocaleString("ko-KR")}
                          </span>
                          {typeof item.rating === "number" && (
                            <span className="text-xs font-semibold text-amber-600">
                              ★ {item.rating}점
                            </span>
                          )}
                        </div>
                        <div className="w-full sm:w-auto text-left sm:text-right text-xs text-slate-500 space-y-0.5 min-w-0 break-all">
                          <div>{formatAdminUserLabel(item.user_email)}</div>
                          {item.contact && (
                            <div className="font-semibold text-slate-700 break-all">
                              연락처: {item.contact}
                            </div>
                          )}
                        </div>
                      </div>

                      <h2 className="mt-2.5 text-base font-bold text-slate-900">
                        {item.title}
                      </h2>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                        {item.content}
                      </p>

                      {item.images && item.images.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {item.images.map((src, idx) => (
                            <img
                              key={idx}
                              src={src}
                              alt={`첨부 이미지 ${idx + 1}`}
                              className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
                            />
                          ))}
                        </div>
                      )}

                      {(item.type === "feedback" || item.type === "review") ? (
                        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                          {item.type === "review" && (() => {
                            const reviewBadge =
                              item.selected_report_labels?.[0] || "달토사주 이용자 후기";
                            const reviewAuthor =
                              item.title && !item.title.startsWith("별점 ")
                                ? item.title.replace(/\s*\(\d+점\)$/, "")
                                : item.user_email
                                  ? `${item.user_email.split("@")[0].slice(0, 1)}** · 이용자`
                                  : "달토사주 이용자";
                            return (
                              <div className="rounded-xl border border-violet-100 bg-gradient-to-b from-[#fdf6f0] to-[#fff9f3] p-3.5 space-y-2">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-xs text-amber-500 font-bold">
                                    {"★".repeat(item.rating ?? 5)}
                                    {"☆".repeat(Math.max(0, 5 - (item.rating ?? 5)))}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <span className="rounded-full bg-amber-100/90 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                                      {reviewBadge}
                                    </span>
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                        item.marketing_agreed
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                          : "bg-slate-100 text-slate-500 border-slate-200"
                                      }`}
                                    >
                                      {item.marketing_agreed
                                        ? "마케팅 활용 동의"
                                        : "마케팅 미동의"}
                                    </span>
                                  </div>
                                </div>
                                <p className="text-xs font-bold text-slate-900">
                                  {reviewAuthor}
                                </p>
                                <p className="text-xs text-slate-700 leading-relaxed">
                                  “{item.content}”
                                </p>
                              </div>
                            );
                          })()}
                          <div className="flex items-center justify-end gap-2">
                            {item.type === "review" && (
                              <button
                                type="button"
                                onClick={() => {
                                  const reviewBadge =
                                    item.selected_report_labels?.[0] || "달토사주 이용자 후기";
                                  const reviewAuthor =
                                    item.title && !item.title.startsWith("별점 ")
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
                                  setTimeout(() => setCopiedReviewId(null), 1800);
                                }}
                                className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                              >
                                {copiedReviewId === item.id
                                  ? "✓ 복사됨"
                                  : "후기 카드 복사"}
                              </button>
                            )}
                            {item.status === "확인 완료" ? (
                              <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                                ✓ 확인 완료
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={savingId === item.id}
                                onClick={() => void handleConfirmInquiry(item.id)}
                                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                {savingId === item.id ? "처리 중..." : "확인"}
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                        <select
                          value={statusDrafts[item.id] || "접수 완료"}
                          onChange={(e) =>
                            setStatusDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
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
                          className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400"
                        />
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() => void handleSave(item.id)}
                          className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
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
        ) : (() => {
          const refundItems = inquiries.filter((i) => i.type === "refund");
          const pendingRefunds = refundItems.filter(
            (i) => i.status !== "환불 완료"
          );
          const completedRefunds = refundItems.filter(
            (i) => i.status === "환불 완료"
          );

          const handleApproveRefund = async (
            id: string,
            partialAmount?: number
          ) => {
            setSavingId(id);
            const targetItem = refundItems.find((r) => r.id === id);
            const { autoReview } = targetItem
              ? parseRefundContent(targetItem.content)
              : { autoReview: null };
            const estMatch = autoReview?.match(
              /\[환불 예정 금액\]\s*([0-9,]+원)/
            );
            const estimatedText = estMatch ? estMatch[1] : null;

            const approvalReply =
              typeof partialAmount === "number" && partialAmount > 0
                ? `안녕하세요, 달토사주입니다. 요청하신 결제건에 대해 부분 환불(${partialAmount.toLocaleString("ko-KR")}원)이 완료되었습니다.\n` +
                  `[환불 근거] 결제하신 유료 당근 중 사용하신 수량을 차감한 잔여 유료 당근 기준으로 산정되었습니다. (무상 보너스 당근은 환불 대상에서 제외)\n` +
                  `영업일 기준 2~3일 내 기존 결제 수단으로 입금/취소 처리될 예정입니다. 이용해 주셔서 감사합니다.`
                : `안녕하세요, 달토사주입니다. 요청하신 결제건의 환불 처리가 완료되었습니다.${
                    estimatedText ? ` (환불 금액: ${estimatedText})` : ""
                  }\n` +
                  `[환불 근거] 구매일로부터 7일 이내 청약철회 요건 및 미사용 유료 당근 잔여분이 확인되어 정상 승인되었습니다.\n` +
                  `영업일 기준 2~3일 내 기존 결제 수단으로 환불 처리될 예정입니다. 이용해 주셔서 감사합니다.`;
            try {
              const res = await fetch("/api/inquiries", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id,
                  status: "환불 완료",
                  admin_reply: approvalReply,
                }),
              });
              const data = (await res.json()) as { ok: boolean };
              if (res.ok && data.ok) {
                setInquiries((prev) =>
                  prev.map((it) =>
                    it.id === id
                      ? { ...it, status: "환불 완료", admin_reply: approvalReply }
                      : it
                  )
                );
                setStatusDrafts((prev) => ({ ...prev, [id]: "환불 완료" }));
                setReplyDrafts((prev) => ({ ...prev, [id]: approvalReply }));
              }
            } finally {
              setSavingId(null);
            }
          };

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: "refund", label: `환불 요청 (${pendingRefunds.length})` },
                    { key: "payments", label: `결제 내역 (${refundItems.length})` },
                    { key: "refunded", label: `환불 내역 (${completedRefunds.length})` },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => setRefundSubTab(sub.key)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      refundSubTab === sub.key
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {refundSubTab === "refund" ? (
                pendingRefunds.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                    대기 중인 환불 요청이 없습니다.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {pendingRefunds.map((item) => {
                      const { userContent, autoReview } = parseRefundContent(
                        item.content
                      );
                      return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border px-2 py-0.5 text-xs font-semibold bg-sky-50 text-sky-700 border-sky-200">
                              환불 요청
                            </span>
                            <span className="text-xs text-slate-500">
                              {new Date(item.created_at).toLocaleString("ko-KR")}
                            </span>
                          </div>
                          <div className="w-full sm:w-auto text-left sm:text-right text-xs text-slate-500 space-y-0.5 min-w-0 break-all">
                            <div>{formatAdminUserLabel(item.user_email)}</div>
                            {item.contact && (
                              <div className="font-semibold text-slate-700 break-all">
                                연락처: {item.contact}
                              </div>
                            )}
                          </div>
                        </div>

                        <h2 className="mt-2.5 text-base font-bold text-slate-900">
                          {item.title}
                        </h2>
                        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                          {userContent}
                        </p>

                        {autoReview && (
                          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-950 whitespace-pre-wrap">
                            {autoReview}
                          </div>
                        )}

                        <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                          <select
                            value={statusDrafts[item.id] || "접수 완료"}
                            onChange={(e) =>
                              setStatusDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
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
                            className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400"
                          />
                          <button
                            type="button"
                            disabled={savingId === item.id}
                            onClick={() => void handleSave(item.id)}
                            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            {savingId === item.id ? "저장 중..." : "저장"}
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )
              ) : refundSubTab === "payments" ? (
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    결제 내역 · 환불 허가 ({refundItems.length}건)
                  </h3>
                  {refundItems.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      표시할 결제 내역이 없습니다.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {refundItems.map((item) => {
                        const isApproved = item.status === "환불 완료";
                        return (
                          <div
                            key={item.id}
                            className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="space-y-0.5">
                              <p className="font-bold text-slate-900">{item.title}</p>
                              <p className="text-slate-500 break-all">
                                {formatAdminUserLabel(item.user_email)}
                                {item.contact ? ` · 연락처: ${item.contact}` : ""} ·{" "}
                                {new Date(item.created_at).toLocaleString("ko-KR")}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                                {item.status}
                              </span>
                              {isApproved ? (
                                <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 font-semibold text-emerald-700">
                                  ✓ 환불 완료됨
                                </span>
                              ) : (
                                <>
                                  <input
                                    type="number"
                                    min={100}
                                    step={10}
                                    placeholder="부분환불 금액(원)"
                                    value={partialRefundAmounts[item.id] ?? ""}
                                    onChange={(e) =>
                                      setPartialRefundAmounts((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    className="w-32 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-violet-400 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={
                                      savingId === item.id ||
                                      !partialRefundAmounts[item.id] ||
                                      Number(partialRefundAmounts[item.id]) <= 0
                                    }
                                    onClick={() =>
                                      void handleApproveRefund(
                                        item.id,
                                        Number(partialRefundAmounts[item.id])
                                      )
                                    }
                                    className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700 disabled:opacity-40"
                                  >
                                    {savingId === item.id ? "처리 중..." : "부분 환불"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingId === item.id}
                                    onClick={() => void handleApproveRefund(item.id)}
                                    className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                                  >
                                    {savingId === item.id ? "처리 중..." : "전액 환불"}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    환불 완료 내역 ({completedRefunds.length}건)
                  </h3>
                  {completedRefunds.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      환불 처리된 내역이 없습니다.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {completedRefunds.map((item) => (
                        <div
                          key={item.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <p className="font-bold text-slate-900">{item.title}</p>
                            <p className="text-slate-500 break-all">
                              {formatAdminUserLabel(item.user_email)}
                              {item.contact ? ` · 연락처: ${item.contact}` : ""} ·{" "}
                              {new Date(item.created_at).toLocaleString("ko-KR")}
                            </p>
                            {item.admin_reply && (
                              <p className="text-slate-600 pt-0.5">
                                답변: {item.admin_reply}
                              </p>
                            )}
                          </div>
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-700">
                            환불 완료
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </main>
    </div>
  );
}
