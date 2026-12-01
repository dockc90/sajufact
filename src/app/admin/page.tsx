"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type InquiryType = "error" | "feedback" | "review" | "refund";
type AdminTab = "analytics" | "insights" | "inquiries";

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
  generatedAt: string;
  overview: {
    totalUsers: number;
    todayUsers: number;
    last7Users: number;
    totalReports: number;
    todayReports: number;
    last7Reports: number;
    paidReportCount: number;
    conversionRate: number;
    totalRevenue: number;
    paidPaymentCount: number;
    totalCoins: number;
    avgCoins: number;
    totalFreeTickets: number;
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
    menuPopularity: NameCount[];
    genderBreakdown: NameCount[];
    ageBreakdown: NameCount[];
    elementBreakdown: NameCount[];
    unlockedThemes: NameCount[];
    paidPlans: NameCount[];
    payMethods: Array<{ name: string; count: number; amount: number }>;
  };
  recentWorries: Array<{
    id: string;
    menu: string;
    gender: string;
    ageGroup: string;
    worry: string;
    createdAt: string;
  }>;
}

const TYPE_LABEL: Record<InquiryType, { label: string; cls: string }> = {
  error: { label: "오류 문의", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  feedback: { label: "피드백", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  review: { label: "리뷰", cls: "bg-violet-50 text-violet-700 border-violet-200" },
  refund: { label: "환불 요청", cls: "bg-sky-50 text-sky-700 border-sky-200" },
};

const MENU_KR: Record<string, string> = {
  today: "오늘의 운세",
  love: "연애·궁합운",
  wealth: "재물·사업운",
  newyear: "신년운세",
  lifetime: "평생사주",
  career: "직장·진로운",
  health: "건강운",
  tarot: "타로",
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
}: {
  title: string;
  subtitle?: string;
  items: NameCount[];
  labelMap?: Record<string, string>;
  barColor?: string;
}) {
  const total = items.reduce((sum, i) => sum + i.count, 0) || 1;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-400">데이터가 없습니다.</p>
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
                    {item.count.toLocaleString()}건 ({pct}%)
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
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("analytics");

  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [inquiries, setInquiries] = useState<AdminInquiry[]>([]);
  const [filterType, setFilterType] = useState<"all" | InquiryType>("all");
  const [worryQuery, setWorryQuery] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [inqRes, anaRes] = await Promise.all([
        fetch("/api/inquiries?admin=1", { cache: "no-store" }),
        fetch("/api/admin/analytics", { cache: "no-store" }),
      ]);

      if (inqRes.status === 403 || anaRes.status === 403) {
        setIsAuthorized(false);
        setInquiries([]);
        setAnalytics(null);
        return;
      }

      const inqData = (await inqRes.json()) as {
        ok: boolean;
        error?: string;
        inquiries?: AdminInquiry[];
      };
      const anaData = (await anaRes.json()) as AnalyticsData;

      setIsAuthorized(true);
      if (inqRes.ok && inqData.ok) {
        const list = inqData.inquiries || [];
        setInquiries(list);
        const replies: Record<string, string> = {};
        const statuses: Record<string, string> = {};
        for (const item of list) {
          replies[item.id] = item.admin_reply || "";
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
  }, []);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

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
        await loadAllData();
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
  };

  const filteredInquiries = useMemo(() => {
    if (filterType === "all") return inquiries;
    return inquiries.filter((i) => i.type === filterType);
  }, [inquiries, filterType]);

  const filteredWorries = useMemo(() => {
    const list = analytics?.recentWorries || [];
    const q = worryQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (w) =>
        w.worry.toLowerCase().includes(q) ||
        w.menu.toLowerCase().includes(q) ||
        w.ageGroup.includes(q)
    );
  }, [analytics, worryQuery]);

  const counts = useMemo(() => {
    return {
      all: inquiries.length,
      error: inquiries.filter((i) => i.type === "error").length,
      feedback: inquiries.filter((i) => i.type === "feedback").length,
      review: inquiries.filter((i) => i.type === "review").length,
      refund: inquiries.filter((i) => i.type === "refund").length,
    };
  }, [inquiries]);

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
        setToast("저장되었습니다.");
        setTimeout(() => setToast(null), 2500);
      } else {
        setToast(data.error || "저장에 실패했습니다.");
        setTimeout(() => setToast(null), 2500);
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleExportWorries = () => {
    if (!analytics) return;
    downloadCsv(
      `daltosaju-worries-${new Date().toISOString().slice(0, 10)}.csv`,
      ["날짜", "메뉴", "성별", "연령대", "고객 고민 내용"],
      analytics.recentWorries.map((w) => [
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
      `daltosaju-summary-${new Date().toISOString().slice(0, 10)}.csv`,
      ["지표", "값"],
      [
        ["누적 사용자(지갑)", String(o.totalUsers)],
        ["오늘 신규 사용자", String(o.todayUsers)],
        ["최근 7일 신규 사용자", String(o.last7Users)],
        ["누적 사주 리포트", String(o.totalReports)],
        ["오늘 생성 리포트", String(o.todayReports)],
        ["최근 7일 리포트", String(o.last7Reports)],
        ["유료 리포트 수", String(o.paidReportCount)],
        ["유료 전환율(%)", String(o.conversionRate)],
        ["누적 매출(원)", String(o.totalRevenue)],
        ["총 보유 당근", String(o.totalCoins)],
        ["1인 평균 당근", String(o.avgCoins)],
        ["AI 상담 메시지 수", String(o.totalChatMessages)],
        ["접수된 문의/리뷰 수", String(o.totalInquiries)],
        ["평균 별점", o.avgRating !== null ? String(o.avgRating) : "-"],
      ]
    );
  };

  const ov = analytics?.overview;
  const maxDailyReports = Math.max(
    1,
    ...(analytics?.charts.dailyTrend.map((d) => d.reports) || [1])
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
              실시간 사용자 분석 · 마케팅 인사이트 · 고객 문의 통합 관리
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isAuthorized && (
              <>
                <button
                  type="button"
                  onClick={() => void loadAllData()}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  새로고침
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
          <div className="mx-auto flex max-w-6xl gap-1 border-t border-slate-100 px-4">
            {(
              [
                { key: "analytics", label: "📊 분석 · 통계" },
                {
                  key: "insights",
                  label: `💡 고객 고민 (${analytics?.recentWorries.length ?? 0})`,
                },
                {
                  key: "inquiries",
                  label: `📩 문의 · 리뷰 (${inquiries.length})`,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                  activeTab === t.key
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {t.label}
              </button>
            ))}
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
        ) : activeTab === "analytics" && analytics && ov ? (
          <div className="space-y-6">
            {errorMsg && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                기준 시각: {new Date(analytics.generatedAt).toLocaleString("ko-KR")} (Supabase 실시간 집계)
              </p>
              <button
                type="button"
                onClick={handleExportSummary}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                📥 핵심 지표 CSV 다운로드
              </button>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">누적 사용자</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {ov.totalUsers.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-emerald-600">
                  오늘 +{ov.todayUsers} · 7일 +{ov.last7Users}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">누적 리포트</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {ov.totalReports.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-emerald-600">
                  오늘 +{ov.todayReports} · 7일 +{ov.last7Reports}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">유료 전환율</p>
                <p className="mt-1.5 text-2xl font-bold text-indigo-600">
                  {ov.conversionRate}%
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  유료 리포트 {ov.paidReportCount}건
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">누적 매출</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {ov.totalRevenue.toLocaleString()}원
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  결제 {ov.paidPaymentCount}건
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">보유 당근</p>
                <p className="mt-1.5 text-2xl font-bold text-amber-600">
                  {ov.totalCoins.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  1인 평균 {ov.avgCoins}개
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-xs font-medium text-slate-500">상담 · 만족도</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {ov.avgRating !== null ? `★ ${ov.avgRating}` : `${ov.totalChatMessages}건`}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  채팅 {ov.totalChatMessages} · 미처리 {ov.pendingInquiries}건
                </p>
              </div>
            </div>

            {/* Daily Trend + Hourly Distribution */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900">
                  최근 14일 일별 사주 리포트 & 신규 유저 추이
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  진한 막대: 리포트 생성 / 연한 막대: 신규 사용자
                </p>
                <div className="mt-5 flex h-44 items-end gap-1.5">
                  {analytics.charts.dailyTrend.map((d) => {
                    const rH = Math.round((d.reports / maxDailyReports) * 100);
                    const uH = Math.round((d.users / maxDailyReports) * 100);
                    return (
                      <div
                        key={d.date}
                        className="flex flex-1 flex-col items-center gap-1"
                        title={`${d.date}: 리포트 ${d.reports}건, 신규 유저 ${d.users}명`}
                      >
                        <div className="flex h-36 w-full items-end justify-center gap-0.5">
                          <div
                            className="w-2.5 rounded-t bg-slate-900 transition-all"
                            style={{ height: `${Math.max(4, rH)}%` }}
                          />
                          <div
                            className="w-2 rounded-t bg-amber-400 transition-all"
                            style={{ height: `${Math.max(2, uH)}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {d.date.slice(3)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900">
                  시간대별 이용 집중도 (KST 00~23시)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  광고 집행 · 푸시 알림 발송 최적 시간대 파악용
                </p>
                <div className="mt-5 flex h-44 items-end gap-1">
                  {analytics.charts.hourlyDistribution.map((h) => {
                    const pct = Math.round((h.count / maxHourly) * 100);
                    return (
                      <div
                        key={h.hour}
                        className="flex flex-1 flex-col items-center gap-1"
                        title={`${h.hour}: ${h.count}건`}
                      >
                        <div className="flex h-36 w-full items-end justify-center">
                          <div
                            className="w-full rounded-t bg-indigo-500 transition-all"
                            style={{ height: `${Math.max(3, pct)}%` }}
                          />
                        </div>
                        <span className="text-[9px] text-slate-400">
                          {Number(h.hour.slice(0, 2)) % 3 === 0
                            ? h.hour.slice(0, 2)
                            : ""}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Marketing Target & Product Breakdown */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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
                barColor="bg-emerald-600"
              />
              <BreakdownCard
                title="해금된 테마 순위"
                subtitle="지갑 내 당근/유료 해금 테마"
                items={analytics.charts.unlockedThemes}
                labelMap={MENU_KR}
                barColor="bg-amber-500"
              />
              <BreakdownCard
                title="유료 플랜 분포"
                subtitle="결제 완료된 플랜별 비중"
                items={analytics.charts.paidPlans}
                barColor="bg-violet-600"
              />
            </div>
          </div>
        ) : activeTab === "insights" && analytics ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  고객이 직접 입력한 고민 데이터 (VoC)
                </h2>
                <p className="text-xs text-slate-500">
                  마케팅 카피, 숏폼 훅, 신규 사주 상품 기획에 바로 활용할 수 있는 실제 유저 고민입니다.
                </p>
              </div>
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
        ) : (
          <>
            <div className="mb-5 flex flex-wrap gap-2">
              {(
                [
                  { key: "all", label: `전체 (${counts.all})` },
                  { key: "error", label: `오류 문의 (${counts.error})` },
                  { key: "feedback", label: `피드백 (${counts.feedback})` },
                  { key: "review", label: `리뷰 (${counts.review})` },
                  { key: "refund", label: `환불 요청 (${counts.refund})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterType(tab.key)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    filterType === tab.key
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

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
                        <span className="text-xs text-slate-500">
                          {item.user_email || item.contact || "비로그인/이메일 없음"}
                        </span>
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
            )}
          </>
        )}
      </main>
    </div>
  );
}
