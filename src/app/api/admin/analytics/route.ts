import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";

function getSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return { supabaseUrl, serviceKey };
}

async function fetchTable<T>(
  supabaseUrl: string,
  serviceKey: string,
  path: string
): Promise<T[]> {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    cache: "no-store",
  });
  if (!res.ok) return [];
  return (await res.json()) as T[];
}

function toKstDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function toKstHour(iso: string): number {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return -1;
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return kst.getUTCHours();
}

function getAgeGroup(birthDate?: string | null): string {
  if (!birthDate) return "미상";
  const match = birthDate.match(/(\d{4})/);
  if (!match) return "미상";
  const year = Number(match[1]);
  if (year < 1920 || year > 2026) return "미상";
  const age = 2026 - year;
  if (age < 20) return "10대 이하";
  if (age < 30) return "20대";
  if (age < 40) return "30대";
  if (age < 50) return "40대";
  return "50대 이상";
}

function normalizeGender(gender?: string | null): string {
  const g = (gender || "").trim().toLowerCase();
  if (g === "male" || g === "m" || g === "남" || g === "남성") return "남성";
  if (g === "female" || g === "f" || g === "여" || g === "여성") return "여성";
  return "미지정";
}

export async function GET(req: NextRequest) {
  const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminCookieToken(cookieToken)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  interface ReportRow {
    id: string;
    user_name: string | null;
    gender: string | null;
    birth_date: string | null;
    menu: string | null;
    dominant_element: string | null;
    worry: string | null;
    paid_plan: string | null;
    created_at: string;
  }

  interface WalletRow {
    wallet_id: string;
    user_name: string | null;
    gender: string | null;
    birth_date: string | null;
    coins: number | null;
    free_chat_tickets: number | null;
    unlocked_themes: string[] | null;
    created_at: string;
  }

  interface PaymentRow {
    id: string;
    plan: string | null;
    amount: number | null;
    pay_method: string | null;
    status: string | null;
    created_at: string;
  }

  interface ChatRow {
    id: string;
    wallet_id: string | null;
    role: string | null;
    created_at: string;
  }

  interface InquiryRow {
    id: string;
    type: string;
    status: string;
    rating: number | null;
    marketing_agreed: boolean | null;
    created_at: string;
  }

  const [reports, wallets, payments, chats, inquiries] = await Promise.all([
    fetchTable<ReportRow>(
      supabaseUrl,
      serviceKey,
      "saju_reports?select=id,user_name,gender,birth_date,menu,dominant_element,worry,paid_plan,created_at&order=created_at.desc&limit=1000"
    ),
    fetchTable<WalletRow>(
      supabaseUrl,
      serviceKey,
      "saju_wallets?select=wallet_id,user_name,gender,birth_date,coins,free_chat_tickets,unlocked_themes,created_at&order=created_at.desc&limit=1000"
    ),
    fetchTable<PaymentRow>(
      supabaseUrl,
      serviceKey,
      "saju_payments?select=id,plan,amount,pay_method,status,created_at&order=created_at.desc&limit=1000"
    ),
    fetchTable<ChatRow>(
      supabaseUrl,
      serviceKey,
      "saju_chat_messages?select=id,wallet_id,role,created_at&order=created_at.desc&limit=1000"
    ),
    fetchTable<InquiryRow>(
      supabaseUrl,
      serviceKey,
      "saju_inquiries?select=id,type,status,rating,marketing_agreed,created_at&order=created_at.desc&limit=500"
    ),
  ]);

  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const todayKey = nowKst.toISOString().slice(0, 10);
  const last7Keys = new Set<string>();
  const dailyMap = new Map<string, { date: string; reports: number; users: number }>();

  for (let i = 13; i >= 0; i--) {
    const d = new Date(nowKst.getTime() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { date: key.slice(5), reports: 0, users: 0 });
    if (i < 7) last7Keys.add(key);
  }

  // Reports aggregation
  const menuCounts: Record<string, number> = {};
  const genderCounts: Record<string, number> = {};
  const ageCounts: Record<string, number> = {};
  const elementCounts: Record<string, number> = {};
  const hourCounts = Array.from({ length: 24 }, (_, h) => ({
    hour: `${String(h).padStart(2, "0")}시`,
    count: 0,
  }));
  const paidPlanCounts: Record<string, number> = {};
  let paidReportCount = 0;
  let todayReports = 0;
  let last7Reports = 0;

  const recentWorries: Array<{
    id: string;
    menu: string;
    gender: string;
    ageGroup: string;
    worry: string;
    createdAt: string;
  }> = [];

  for (const r of reports) {
    const dk = toKstDateKey(r.created_at);
    if (dk === todayKey) todayReports++;
    if (last7Keys.has(dk)) last7Reports++;
    const dayEntry = dailyMap.get(dk);
    if (dayEntry) dayEntry.reports++;

    const h = toKstHour(r.created_at);
    if (h >= 0 && h < 24) hourCounts[h].count++;

    const menu = r.menu || "기타";
    menuCounts[menu] = (menuCounts[menu] || 0) + 1;

    const gender = normalizeGender(r.gender);
    genderCounts[gender] = (genderCounts[gender] || 0) + 1;

    const ageGroup = getAgeGroup(r.birth_date);
    ageCounts[ageGroup] = (ageCounts[ageGroup] || 0) + 1;

    const elem = r.dominant_element || "미상";
    elementCounts[elem] = (elementCounts[elem] || 0) + 1;

    if (r.paid_plan) {
      paidReportCount++;
      paidPlanCounts[r.paid_plan] = (paidPlanCounts[r.paid_plan] || 0) + 1;
    }

    const worry = (r.worry || "").trim();
    if (worry && recentWorries.length < 30) {
      recentWorries.push({
        id: r.id,
        menu,
        gender,
        ageGroup,
        worry,
        createdAt: r.created_at,
      });
    }
  }

  // Wallets aggregation
  let totalCoins = 0;
  let totalFreeTickets = 0;
  let todayUsers = 0;
  let last7Users = 0;
  const unlockedThemeCounts: Record<string, number> = {};

  for (const w of wallets) {
    const dk = toKstDateKey(w.created_at);
    if (dk === todayKey) todayUsers++;
    if (last7Keys.has(dk)) last7Users++;
    const dayEntry = dailyMap.get(dk);
    if (dayEntry) dayEntry.users++;

    totalCoins += w.coins ?? 0;
    totalFreeTickets += w.free_chat_tickets ?? 0;

    if (Array.isArray(w.unlocked_themes)) {
      for (const theme of w.unlocked_themes) {
        unlockedThemeCounts[theme] = (unlockedThemeCounts[theme] || 0) + 1;
      }
    }
  }

  // Payments aggregation
  let totalRevenue = 0;
  let paidPaymentCount = 0;
  const payMethodCounts: Record<string, { count: number; amount: number }> = {};
  for (const p of payments) {
    const amt = p.amount ?? 0;
    const isSuccess =
      !p.status || p.status === "paid" || p.status === "completed";
    if (isSuccess) {
      totalRevenue += amt;
      paidPaymentCount++;
    }
    const method = p.pay_method || "기타";
    if (!payMethodCounts[method]) {
      payMethodCounts[method] = { count: 0, amount: 0 };
    }
    payMethodCounts[method].count++;
    payMethodCounts[method].amount += amt;
  }

  // Chats aggregation
  const userChatCount = chats.filter((c) => c.role === "user").length;
  const uniqueChatWallets = new Set(
    chats.map((c) => c.wallet_id).filter(Boolean)
  ).size;

  // Inquiries aggregation
  const ratedInquiries = inquiries.filter((i) => typeof i.rating === "number");
  const avgRating =
    ratedInquiries.length > 0
      ? Number(
          (
            ratedInquiries.reduce((acc, i) => acc + (i.rating || 0), 0) /
            ratedInquiries.length
          ).toFixed(2)
        )
      : null;
  const marketingAgreedCount = inquiries.filter(
    (i) => i.marketing_agreed
  ).length;
  const pendingInquiries = inquiries.filter(
    (i) => i.status === "접수 완료"
  ).length;

  const sortRecord = (rec: Record<string, number>) =>
    Object.entries(rec)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

  return NextResponse.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    overview: {
      totalUsers: wallets.length,
      todayUsers,
      last7Users,
      totalReports: reports.length,
      todayReports,
      last7Reports,
      paidReportCount,
      conversionRate:
        reports.length > 0
          ? Number(((paidReportCount / reports.length) * 100).toFixed(1))
          : 0,
      totalRevenue,
      paidPaymentCount,
      totalCoins,
      avgCoins:
        wallets.length > 0 ? Math.round(totalCoins / wallets.length) : 0,
      totalFreeTickets,
      totalChatMessages: chats.length,
      userChatCount,
      uniqueChatWallets,
      totalInquiries: inquiries.length,
      pendingInquiries,
      avgRating,
      marketingAgreedCount,
    },
    charts: {
      dailyTrend: Array.from(dailyMap.values()),
      hourlyDistribution: hourCounts,
      menuPopularity: sortRecord(menuCounts),
      genderBreakdown: sortRecord(genderCounts),
      ageBreakdown: sortRecord(ageCounts),
      elementBreakdown: sortRecord(elementCounts),
      unlockedThemes: sortRecord(unlockedThemeCounts),
      paidPlans: sortRecord(paidPlanCounts),
      payMethods: Object.entries(payMethodCounts).map(([name, v]) => ({
        name,
        count: v.count,
        amount: v.amount,
      })),
    },
    recentWorries,
  });
}
