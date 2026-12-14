import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { fetchAiUsageLogs, type AiUsageLogRow } from "@/lib/ai-usage-db";
import { getGeminiModelConfig } from "@/lib/ai-utils";
import { getGrobleConfiguredPackageCount } from "@/lib/carrot-packages";
import {
  aggregateSiteVisitsAndFunnel,
  isFunnelEventPathname,
} from "@/lib/funnel-analytics";
import { getSolapiConfigStatus } from "@/lib/solapi";
import { getDaltoPillarLabel, sanitizeUtmPayload } from "@/lib/utm";

export const maxDuration = 30;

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
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return [];
    return (await res.json()) as T[];
  } catch {
    return [];
  } finally {
    clearTimeout(tid);
  }
}

async function fetchTableWithFallback<T>(
  supabaseUrl: string,
  serviceKey: string,
  primaryPath: string,
  fallbackPath: string
): Promise<{ rows: T[]; usedFallback: boolean }> {
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${primaryPath}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (res.ok) {
      return { rows: (await res.json()) as T[], usedFallback: false };
    }
    const fallbackRows = await fetchTable<T>(supabaseUrl, serviceKey, fallbackPath);
    return { rows: fallbackRows, usedFallback: true };
  } catch {
    return { rows: [], usedFallback: true };
  } finally {
    clearTimeout(tid);
  }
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
  const currentYear = new Date().getFullYear();
  if (year < 1920 || year > currentYear) return "미상";
  const age = currentYear - year;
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

const KOREAN_STOPWORDS = new Set([
  "내가",
  "제가",
  "저는",
  "나는",
  "우리",
  "요즘",
  "최근",
  "앞으로",
  "어떻게",
  "언제",
  "무엇",
  "왜",
  "정말",
  "너무",
  "진짜",
  "조금",
  "많이",
  "계속",
  "이번",
  "올해",
  "내년",
  "지금",
  "혹시",
  "궁금",
  "궁금해요",
  "알고",
  "싶어요",
  "좋을까요",
  "할까요",
  "될까요",
  "있을까요",
  "없을까요",
  "때문에",
  "대해",
  "대한",
  "해서",
  "하고",
  "그리고",
  "그런데",
  "하지만",
]);

function extractKoreanKeywords(texts: string[]): Array<{ word: string; count: number }> {
  const counts: Record<string, number> = {};
  for (const raw of texts) {
    const tokens = raw
      .replace(/[^\uAC00-\uD7A3a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);

    for (let token of tokens) {
      // Strip common trailing Korean particles
      token = token.replace(
        /(에서|으로|에게|한테|까지|부터|처럼|보다|라고|이랑|랑|은|는|이|가|을|를|에|의|로|와|과|도|만|요)$/,
        ""
      );
      if (token.length < 2) continue;
      if (!/[\uAC00-\uD7A3]/.test(token)) continue;
      if (KOREAN_STOPWORDS.has(token)) continue;
      counts[token] = (counts[token] || 0) + 1;
    }
  }
  return Object.entries(counts)
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 24);
}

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

const WORRY_KR: Record<string, string> = {
  relationship: "연애·대인관계",
  wealth: "재물·금전",
  money: "재물·금전",
  career: "직장·이직",
  job: "직장·이직",
  health: "건강",
  exam: "시험·학업",
  study: "시험·학업",
  love: "연애·사랑",
  marriage: "결혼·배우자",
  business: "사업·창업",
  family: "가족·가정",
  general: "전반적 운세",
  etc: "기타 고민",
};

function translateWorry(raw: string): string {
  const key = raw.trim().toLowerCase();
  return WORRY_KR[key] || raw;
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
  pay_method?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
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
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  created_at: string;
  updated_at: string | null;
}

interface ChargeIntentRow {
  ref_code: string;
  wallet_id: string | null;
  pack_id: string | null;
  expected_amount: number | null;
  paid_amount: number | null;
  refunded_amount?: number | null;
  status: string | null;
  groble_order_id?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_raw?: Record<string, unknown> | null;
  refund_ledger?: { totalRefundedAmount?: number } | null;
  created_at: string;
  completed_at?: string | null;
}

interface PaymentRow {
  id: string;
  report_id?: string | null;
  merchant_uid?: string | null;
  plan: string | null;
  amount: number | null;
  refunded_amount?: number | null;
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

interface SiteVisitRow {
  id: number;
  visitor_id: string;
  session_id?: string | null;
  pathname: string;
  landing_path?: string | null;
  start_param?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  referrer_host?: string | null;
  device_type?: string | null;
  created_at: string;
}

async function fetchOptionalTable<T>(
  supabaseUrl: string,
  serviceKey: string,
  path: string
): Promise<{ rows: T[]; schemaReady: boolean }> {
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      return { rows: [], schemaReady: false };
    }
    return { rows: (await res.json()) as T[], schemaReady: true };
  } catch {
    return { rows: [], schemaReady: false };
  } finally {
    clearTimeout(tid);
  }
}

const ANALYTICS_CACHE_TTL_MS = 30_000;
let ANALYTICS_RAW_CACHE: {
  fetchedAt: number;
  allReports: ReportRow[];
  allWallets: WalletRow[];
  allPayments: PaymentRow[];
  allChargeIntents: ChargeIntentRow[];
  utmSchemaReady: boolean;
  allChats: ChatRow[];
  allInquiries: InquiryRow[];
  allAiLogs: AiUsageLogRow[] | null;
  allVisits: SiteVisitRow[];
  visitsSchemaReady: boolean;
} | null = null;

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

  const { searchParams } = new URL(req.url);
  const daysParam = searchParams.get("days") || "15";
  const forceRefresh = searchParams.get("refresh") === "1";

  scheduleAdminAuditLog(req, {
    action: "analytics.view",
    targetType: "dashboard",
    detail: { days: daysParam, forceRefresh },
  });
  const days =
    daysParam === "all"
      ? null
      : Math.max(1, Math.min(90, Number(daysParam) || 15));

  const now = Date.now();
  let allReports: ReportRow[];
  let allWallets: WalletRow[];
  let allPayments: PaymentRow[];
  let allChargeIntents: ChargeIntentRow[];
  let utmSchemaReady: boolean;
  let allChats: ChatRow[];
  let allInquiries: InquiryRow[];
  let allAiLogs: AiUsageLogRow[] | null;
  let allVisits: SiteVisitRow[];
  let visitsSchemaReady: boolean;

  if (
    !forceRefresh &&
    ANALYTICS_RAW_CACHE &&
    now - ANALYTICS_RAW_CACHE.fetchedAt < ANALYTICS_CACHE_TTL_MS
  ) {
    ({
      allReports,
      allWallets,
      allPayments,
      allChargeIntents,
      utmSchemaReady,
      allChats,
      allInquiries,
      allAiLogs,
      allVisits,
      visitsSchemaReady,
    } = ANALYTICS_RAW_CACHE);
  } else {
    const [
      reportsRes,
      walletsRes,
      fetchedPayments,
      intentsRes,
      fetchedChats,
      fetchedInquiries,
      fetchedAiLogs,
      visitsRes,
    ] = await Promise.all([
      fetchTableWithFallback<ReportRow & { ai_usage?: Record<string, unknown> | null }>(
        supabaseUrl,
        serviceKey,
        "saju_reports?select=id,user_name,gender,birth_date,menu,dominant_element,worry,paid_plan,pay_method,utm_source,utm_medium,utm_campaign,utm_content,created_at,ai_usage:report_json->aiUsage&order=created_at.desc&limit=2000",
        "saju_reports?select=id,user_name,gender,birth_date,menu,dominant_element,worry,paid_plan,created_at,ai_usage:report_json->aiUsage&order=created_at.desc&limit=2000"
      ),
      fetchTableWithFallback<WalletRow>(
        supabaseUrl,
        serviceKey,
        "saju_wallets?select=wallet_id,user_name,gender,birth_date,coins,free_chat_tickets,unlocked_themes,utm_source,utm_medium,utm_campaign,utm_content,created_at,updated_at&order=created_at.desc&limit=2000",
        "saju_wallets?select=wallet_id,user_name,gender,birth_date,coins,free_chat_tickets,unlocked_themes,created_at,updated_at&order=created_at.desc&limit=2000"
      ),
      fetchTableWithFallback<PaymentRow>(
        supabaseUrl,
        serviceKey,
        "saju_payments?select=id,report_id,merchant_uid,plan,amount,refunded_amount,pay_method,status,created_at&order=created_at.desc&limit=2000",
        "saju_payments?select=id,report_id,merchant_uid,plan,amount,pay_method,status,created_at&order=created_at.desc&limit=2000"
      ),
      fetchTableWithFallback<ChargeIntentRow>(
        supabaseUrl,
        serviceKey,
        "carrot_charge_intents?select=ref_code,wallet_id,pack_id,expected_amount,paid_amount,refunded_amount,status,groble_order_id,utm_source,utm_medium,utm_campaign,utm_content,utm_raw:raw_payload->utm,refund_ledger:raw_payload->refundLedger,created_at,completed_at&order=created_at.desc&limit=2000",
        "carrot_charge_intents?select=ref_code,wallet_id,pack_id,expected_amount,paid_amount,status,groble_order_id,utm_raw:raw_payload->utm,refund_ledger:raw_payload->refundLedger,created_at,completed_at&order=created_at.desc&limit=2000"
      ),
      fetchTable<ChatRow>(
        supabaseUrl,
        serviceKey,
        "saju_chat_messages?select=id,wallet_id,role,created_at&order=created_at.desc&limit=2000"
      ),
      fetchTable<InquiryRow>(
        supabaseUrl,
        serviceKey,
        "saju_inquiries?select=id,type,status,rating,marketing_agreed,created_at&order=created_at.desc&limit=1000"
      ),
      fetchAiUsageLogs(2000),
      fetchOptionalTable<SiteVisitRow>(
        supabaseUrl,
        serviceKey,
        "site_visits?select=id,visitor_id,session_id,pathname,landing_path,start_param,utm_source,utm_medium,utm_campaign,utm_content,referrer_host,device_type,created_at&order=created_at.desc&limit=5000"
      ),
    ]);
    allReports = reportsRes.rows;
    allWallets = walletsRes.rows;
    allPayments = fetchedPayments.rows;
    allChargeIntents = intentsRes.rows;
    utmSchemaReady = !intentsRes.usedFallback && !walletsRes.usedFallback && !reportsRes.usedFallback;
    allChats = fetchedChats;
    allInquiries = fetchedInquiries;
    allAiLogs = fetchedAiLogs;
    allVisits = visitsRes.rows;
    visitsSchemaReady = visitsRes.schemaReady;
    ANALYTICS_RAW_CACHE = {
      fetchedAt: now,
      allReports,
      allWallets,
      allPayments,
      allChargeIntents,
      utmSchemaReady,
      allChats,
      allInquiries,
      allAiLogs,
      allVisits,
      visitsSchemaReady,
    };
  }

  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const todayKey = nowKst.toISOString().slice(0, 10);

  // Build allowed date set when days !== null
  const activeDateSet = new Set<string>();
  const chartDays = days ?? 15;
  const dailyMap = new Map<
    string,
    { date: string; reports: number; users: number }
  >();

  for (let i = chartDays - 1; i >= 0; i--) {
    const d = new Date(nowKst.getTime() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    activeDateSet.add(key);
    dailyMap.set(key, { date: key.slice(5).replace("-", "/"), reports: 0, users: 0 });
  }

  const inPeriod = (iso?: string | null): boolean => {
    if (days === null) return true;
    if (!iso) return false;
    return activeDateSet.has(toKstDateKey(iso));
  };

  // Report lookup for cross-referencing unlocked_themes
  const reportById = new Map<string, ReportRow>();
  for (const r of allReports) {
    reportById.set(r.id, r);
  }

  const reports = allReports.filter((r) => inPeriod(r.created_at));
  const wallets = allWallets.filter((w) => inPeriod(w.created_at));
  const payments = allPayments.filter((p) => inPeriod(p.created_at));
  const chats = allChats.filter((c) => inPeriod(c.created_at));
  const inquiries = allInquiries.filter((i) => inPeriod(i.created_at));

  // If days === null ('all'), populate dailyMap with last 15 days from allReports/allWallets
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

  const worryTexts: string[] = [];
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

    const rawWorry = (r.worry || "").trim();
    if (rawWorry) {
      const worry = translateWorry(rawWorry);
      worryTexts.push(worry);
      if (recentWorries.length < 50) {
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
  }

  for (const w of wallets) {
    const dk = toKstDateKey(w.created_at);
    const dayEntry = dailyMap.get(dk);
    if (dayEntry) dayEntry.users++;
  }

  // Carrot usage by feature (cross-referencing allWallets.unlocked_themes + period)
  const carrotFeatureCounts: Record<string, number> = {};
  let totalUnlockedEvents = 0;

  for (const w of allWallets) {
    if (!Array.isArray(w.unlocked_themes)) continue;
    for (const key of w.unlocked_themes) {
      if (key === "basic") continue;

      if (key.startsWith("today_card_")) {
        const dateMatch = key.match(/^today_card_(\d{4}-\d{2}-\d{2})_(.+)$/);
        const eventDate = dateMatch ? dateMatch[1] : toKstDateKey(w.updated_at || w.created_at);
        if (days === null || activeDateSet.has(eventDate)) {
          carrotFeatureCounts["오늘의 운세 카드"] =
            (carrotFeatureCounts["오늘의 운세 카드"] || 0) + 1;
          totalUnlockedEvents++;
        }
      } else if (key.startsWith("unlock_today_")) {
        const rid = key.replace("unlock_today_", "");
        const rep = reportById.get(rid);
        const eventDate = rep
          ? toKstDateKey(rep.created_at)
          : toKstDateKey(w.updated_at || w.created_at);
        if (days === null || activeDateSet.has(eventDate)) {
          carrotFeatureCounts["오늘의 운세 상세"] =
            (carrotFeatureCounts["오늘의 운세 상세"] || 0) + 1;
          totalUnlockedEvents++;
        }
      } else {
        const rep = reportById.get(key);
        const eventDate = rep
          ? toKstDateKey(rep.created_at)
          : toKstDateKey(w.updated_at || w.created_at);
        if (days === null || activeDateSet.has(eventDate)) {
          const menuName = rep?.menu
            ? `${MENU_KR[rep.menu] || rep.menu} 해금`
            : "사주 리포트 해금";
          carrotFeatureCounts[menuName] =
            (carrotFeatureCounts[menuName] || 0) + 1;
          totalUnlockedEvents++;
        }
      }
    }
  }

  const userChatCount = chats.filter((c) => c.role === "user").length;
  if (userChatCount > 0) {
    carrotFeatureCounts["AI 사주 상담 채팅"] = userChatCount;
  }

  // Overall wallet stats (allWallets for total coins, period wallets for new users)
  let totalCoinsAll = 0;
  let totalFreeTicketsAll = 0;
  for (const w of allWallets) {
    totalCoinsAll += w.coins ?? 0;
    totalFreeTicketsAll += w.free_chat_tickets ?? 0;
  }

  const topUsers = [...allWallets]
    .sort((a, b) => {
      const aScore = (a.unlocked_themes?.length || 0) * 10 + (a.coins || 0);
      const bScore = (b.unlocked_themes?.length || 0) * 10 + (b.coins || 0);
      return bScore - aScore;
    })
    .slice(0, 12)
    .map((w) => ({
      walletId: w.wallet_id,
      name: w.user_name || "익명",
      gender: normalizeGender(w.gender),
      ageGroup: getAgeGroup(w.birth_date),
      coins: w.coins ?? 0,
      freeChatTickets: w.free_chat_tickets ?? 0,
      unlockedCount: (w.unlocked_themes || []).filter((t) => t !== "basic").length,
      createdAt: w.created_at,
      updatedAt: w.updated_at || w.created_at,
    }));

  // Payments aggregation
  let totalRevenue = 0;
  let paidPaymentCount = 0;
  let refundedCount = 0;
  let refundedAmount = 0;
  let todayRevenue = 0;
  let todayPaymentCount = 0;
  const todayKst = toKstDateKey(new Date().toISOString());

  const payMethodCounts: Record<string, { count: number; amount: number }> = {};
  const paymentProductCounts: Record<string, number> = {};
  const planRevenueMap: Record<string, { count: number; revenue: number }> = {};
  const dailyRevenueMap: Record<string, { revenue: number; count: number }> = {};
  const hourlyRevenueArr = Array.from({ length: 24 }, (_, h) => ({
    hour: `${String(h).padStart(2, "0")}시`,
    revenue: 0,
    count: 0,
  }));

  // carrot_charge_intents 환불 원장 보조 맵 (부분 환불 SQL 마이그레이션 적용 전에도 정확한 부분 환불액 반영)
  const intentRefundedByKey = new Map<string, number>();
  for (const intent of allChargeIntents) {
    const colRef = Math.max(0, Number(intent.refunded_amount ?? 0));
    const ledgerRef = Math.max(
      0,
      Number(intent.refund_ledger?.totalRefundedAmount ?? 0)
    );
    const refAmt = Math.max(colRef, ledgerRef);
    if (refAmt > 0) {
      if (intent.ref_code) intentRefundedByKey.set(intent.ref_code, refAmt);
      if (intent.groble_order_id) {
        intentRefundedByKey.set(intent.groble_order_id, refAmt);
      }
    }
  }

  const resolvePaymentRefundedAmount = (p: PaymentRow): number => {
    const amt = Math.max(0, Number(p.amount ?? 0));
    const st = (p.status || "").toLowerCase();
    if (st === "refunded" || st === "cancelled" || st === "canceled") {
      return amt;
    }
    const colRef = Math.max(0, Number(p.refunded_amount ?? 0));
    const intentRef =
      (p.report_id ? intentRefundedByKey.get(p.report_id) : undefined) ??
      (p.merchant_uid ? intentRefundedByKey.get(p.merchant_uid) : undefined) ??
      0;
    return Math.min(amt, Math.max(colRef, intentRef));
  };

  for (const p of payments) {
    const amt = p.amount ?? 0;
    const methodLower = (p.pay_method || "").toLowerCase();
    // 광고 무료계정(0원/ad_free) 결제는 실제 매출 통계에서 제외
    if (methodLower === "ad_free" || amt <= 0) continue;
    const status = (p.status || "").toLowerCase();
    const refundedAmt = resolvePaymentRefundedAmount(p);
    const isFullRefund =
      status === "refunded" ||
      status === "cancelled" ||
      status === "canceled" ||
      refundedAmt >= amt;
    const isPartialRefund =
      !isFullRefund &&
      (status === "partial_refunded" || refundedAmt > 0);
    const isSuccess =
      !status ||
      status === "paid" ||
      status === "completed" ||
      isPartialRefund;

    if (isFullRefund) {
      refundedCount++;
      refundedAmount += amt;
    } else if (isSuccess) {
      const netAmt = Math.max(0, amt - refundedAmt);
      if (isPartialRefund) {
        refundedCount++;
        refundedAmount += refundedAmt;
      }
      totalRevenue += netAmt;
      paidPaymentCount++;
      const product = (p.plan || "기타 상품").trim();
      paymentProductCounts[product] = (paymentProductCounts[product] || 0) + 1;

      if (!planRevenueMap[product]) {
        planRevenueMap[product] = { count: 0, revenue: 0 };
      }
      planRevenueMap[product].count++;
      planRevenueMap[product].revenue += netAmt;

      const dKey = toKstDateKey(p.created_at);
      if (dKey) {
        if (!dailyRevenueMap[dKey]) {
          dailyRevenueMap[dKey] = { revenue: 0, count: 0 };
        }
        dailyRevenueMap[dKey].revenue += netAmt;
        dailyRevenueMap[dKey].count++;
        if (dKey === todayKst) {
          todayRevenue += netAmt;
          todayPaymentCount++;
        }
      }

      const h = toKstHour(p.created_at);
      if (h >= 0 && h < 24) {
        hourlyRevenueArr[h].revenue += netAmt;
        hourlyRevenueArr[h].count++;
      }
    }

    const method = p.pay_method || "기타";
    if (!payMethodCounts[method]) {
      payMethodCounts[method] = { count: 0, amount: 0 };
    }
    payMethodCounts[method].count++;
    payMethodCounts[method].amount += Math.max(0, amt - refundedAmt);
  }

  const avgOrderValue =
    paidPaymentCount > 0 ? Math.round(totalRevenue / paidPaymentCount) : 0;

  const planBreakdown = Object.entries(planRevenueMap)
    .map(([name, v]) => ({
      name,
      count: v.count,
      revenue: v.revenue,
      sharePct:
        totalRevenue > 0
          ? Number(((v.revenue / totalRevenue) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const peakRevenueHour =
    hourlyRevenueArr.reduce(
      (best, cur) => (cur.revenue > best.revenue ? cur : best),
      hourlyRevenueArr[0]
    )?.revenue > 0
      ? hourlyRevenueArr.reduce(
          (best, cur) => (cur.revenue > best.revenue ? cur : best),
          hourlyRevenueArr[0]
        ).hour
      : null;

  const recentPayments = payments.slice(0, 100).map((p) => {
    const amt = p.amount ?? 0;
    const refAmt = resolvePaymentRefundedAmount(p);
    const rawStatus = (p.status || "paid").toLowerCase();
    const effectiveStatus =
      rawStatus === "refunded" || rawStatus === "cancelled" || rawStatus === "canceled" || (amt > 0 && refAmt >= amt)
        ? "refunded"
        : refAmt > 0
          ? "partial_refunded"
          : p.status || "paid";
    return {
      id: p.id,
      reportId: p.report_id || null,
      merchantUid: p.merchant_uid || null,
      plan: (p.plan || "기타 상품").trim(),
      amount: amt,
      refundedAmount: refAmt,
      payMethod: p.pay_method || "기타",
      status: effectiveStatus,
      createdAt: p.created_at,
    };
  });

  const uniqueChatWallets = new Set(
    chats.map((c) => c.wallet_id).filter(Boolean)
  ).size;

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
  const marketingAgreedCount = inquiries.filter((i) => i.marketing_agreed).length;
  const pendingInquiries = allInquiries.filter(
    (i) => i.status === "접수 완료"
  ).length;
  const pendingRefunds = allInquiries.filter(
    (i) =>
      i.type === "refund" &&
      i.status !== "환불 완료" &&
      i.status !== "환불 불가"
  ).length;
  const unresolvedErrors = allInquiries.filter(
    (i) => i.type === "error" && i.status !== "답변 완료"
  ).length;

  const sortRecord = (rec: Record<string, number>) =>
    Object.entries(rec)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

  const menuPopularity = sortRecord(menuCounts);
  const genderBreakdown = sortRecord(genderCounts);
  const ageBreakdown = sortRecord(ageCounts);
  const carrotUsageByFeature = sortRecord(carrotFeatureCounts);
  const worryKeywords = extractKoreanKeywords(worryTexts);

  // Peak hour calculation
  const peakHourObj = [...hourCounts].sort((a, b) => b.count - a.count)[0];

  // Auto-generated executive insights
  const businessInsights: string[] = [];
  if (menuPopularity[0]) {
    const pct = Math.round(
      (menuPopularity[0].count / Math.max(1, reports.length)) * 100
    );
    businessInsights.push(
      `🔥 가장 수요가 높은 메뉴는 '${MENU_KR[menuPopularity[0].name] || menuPopularity[0].name}'(${pct}%)입니다.`
    );
  }
  if (ageBreakdown[0] && genderBreakdown[0]) {
    businessInsights.push(
      `🎯 핵심 타겟층은 '${ageBreakdown[0].name} · ${genderBreakdown[0].name}' 그룹입니다.`
    );
  }
  if (peakHourObj && peakHourObj.count > 0) {
    businessInsights.push(
      `⏰ 이용 피크 시간대는 ${peakHourObj.hour}(${peakHourObj.count}건)로, 광고/푸시 발송에 가장 유리합니다.`
    );
  }
  if (carrotUsageByFeature[0]) {
    businessInsights.push(
      `🥕 당근(해금) 소비가 가장 활발한 기능은 '${carrotUsageByFeature[0].name}'(${carrotUsageByFeature[0].count}회)입니다.`
    );
  }

  const usingDedicatedLogTable = Array.isArray(allAiLogs) && allAiLogs.length > 0;
  const aiUsageRows = usingDedicatedLogTable
    ? allAiLogs!.map((log) => ({
        id: log.id,
        userName: log.user_name,
        operation: log.operation || "analyze",
        status: log.status || "success",
        menu: log.menu || log.operation || "analyze",
        model: log.model || "unknown",
        promptTokens: Number(log.prompt_tokens) || 0,
        outputTokens: Number(log.output_tokens) || 0,
        thinkingTokens: Number(log.thinking_tokens) || 0,
        totalTokens: Number(log.total_tokens) || 0,
        estimatedCostUsd: Number(log.estimated_cost_usd) || 0,
        estimatedCostKrw: Number(log.estimated_cost_krw) || 0,
        attempts: Number(log.attempt) || 1,
        createdAt: log.created_at,
      }))
    : (
        allReports as Array<
          ReportRow & { ai_usage?: Record<string, unknown> | null }
        >
      )
        .filter((r) => r.ai_usage && typeof r.ai_usage === "object")
        .map((r) => {
          const u = r.ai_usage as {
            model?: string;
            menu?: string;
            promptTokens?: number;
            outputTokens?: number;
            thinkingTokens?: number;
            totalTokens?: number;
            estimatedCostUsd?: number;
            estimatedCostKrw?: number;
            attempts?: number;
            loggedAt?: string;
          };
          return {
            id: r.id,
            userName: r.user_name,
            operation: "analyze",
            status: "success",
            menu: u.menu || r.menu || "lifetime",
            model: u.model || "unknown",
            promptTokens: Number(u.promptTokens) || 0,
            outputTokens: Number(u.outputTokens) || 0,
            thinkingTokens: Number(u.thinkingTokens) || 0,
            totalTokens: Number(u.totalTokens) || 0,
            estimatedCostUsd: Number(u.estimatedCostUsd) || 0,
            estimatedCostKrw: Number(u.estimatedCostKrw) || 0,
            attempts: Number(u.attempts) || 1,
            createdAt: u.loggedAt || r.created_at,
          };
        });

  const aiOpMap = new Map<
    string,
    { operation: string; calls: number; costKrw: number; totalTokens: number }
  >();
  let aiValidationFailedCount = 0;
  let aiErrorCount = 0;
  for (const row of aiUsageRows) {
    if (row.status === "validation_failed") aiValidationFailedCount += 1;
    if (row.status === "error") aiErrorCount += 1;
    const prev = aiOpMap.get(row.operation) || {
      operation: row.operation,
      calls: 0,
      costKrw: 0,
      totalTokens: 0,
    };
    prev.calls += 1;
    prev.totalTokens += row.totalTokens;
    prev.costKrw = Math.round((prev.costKrw + row.estimatedCostKrw) * 100) / 100;
    aiOpMap.set(row.operation, prev);
  }

  const periodAiUsageRows = aiUsageRows.filter((row) => inPeriod(row.createdAt));
  const aiPeriodCalls = periodAiUsageRows.length;
  const aiPeriodTokens = periodAiUsageRows.reduce((s, r) => s + r.totalTokens, 0);
  const aiPeriodCostUsd = Number(
    periodAiUsageRows.reduce((s, r) => s + r.estimatedCostUsd, 0).toFixed(4)
  );
  const aiPeriodCostKrw = Math.round(
    periodAiUsageRows.reduce((s, r) => s + r.estimatedCostKrw, 0)
  );
  const aiPeriodAvgCostKrw =
    aiPeriodCalls > 0
      ? Math.round((aiPeriodCostKrw / aiPeriodCalls) * 10) / 10
      : 0;

  const dailyAiCostMap: Record<
    string,
    { costKrw: number; calls: number; tokens: number }
  > = {};
  for (const row of periodAiUsageRows) {
    const dk = toKstDateKey(row.createdAt);
    if (!dk) continue;
    if (!dailyAiCostMap[dk]) {
      dailyAiCostMap[dk] = { costKrw: 0, calls: 0, tokens: 0 };
    }
    dailyAiCostMap[dk].costKrw += row.estimatedCostKrw;
    dailyAiCostMap[dk].calls += 1;
    dailyAiCostMap[dk].tokens += row.totalTokens;
  }

  const allDailySalesKeys = Array.from(
    new Set([...Object.keys(dailyRevenueMap), ...Object.keys(dailyAiCostMap)])
  ).sort((a, b) => a.localeCompare(b));

  const dailyRevenueWithCost = allDailySalesKeys.map((date) => {
    const rev = dailyRevenueMap[date] || { revenue: 0, count: 0 };
    const ai = dailyAiCostMap[date] || { costKrw: 0, calls: 0, tokens: 0 };
    const aiCostKrw = Math.round(ai.costKrw);
    return {
      date,
      revenue: rev.revenue,
      count: rev.count,
      avgOrderValue: rev.count > 0 ? Math.round(rev.revenue / rev.count) : 0,
      aiCostKrw,
      aiCalls: ai.calls,
      netProfitKrw: rev.revenue - aiCostKrw,
    };
  });

  const netProfitKrw = totalRevenue - aiPeriodCostKrw;
  const aiCostRatioPct =
    totalRevenue > 0
      ? Number(((aiPeriodCostKrw / totalRevenue) * 100).toFixed(1))
      : 0;

  const aiTotalCalls = aiUsageRows.length;
  const aiTotalTokens = aiUsageRows.reduce((s, r) => s + r.totalTokens, 0);
  const aiTotalCostUsd = Number(
    aiUsageRows.reduce((s, r) => s + r.estimatedCostUsd, 0).toFixed(4)
  );
  const aiTotalCostKrw = Math.round(aiUsageRows.reduce((s, r) => s + r.estimatedCostKrw, 0));
  const aiAvgCostKrw = aiTotalCalls > 0 ? Math.round((aiTotalCostKrw / aiTotalCalls) * 10) / 10 : 0;

  const aiModelMap = new Map<
    string,
    { model: string; calls: number; totalTokens: number; costKrw: number }
  >();
  for (const row of aiUsageRows) {
    const prev = aiModelMap.get(row.model) || {
      model: row.model,
      calls: 0,
      totalTokens: 0,
      costKrw: 0,
    };
    prev.calls += 1;
    prev.totalTokens += row.totalTokens;
    prev.costKrw = Math.round((prev.costKrw + row.estimatedCostKrw) * 100) / 100;
    aiModelMap.set(row.model, prev);
  }

  // --- 1st-Party Site Visit (PV / UV) & Conversion Funnel Aggregation ---
  const periodVisits = allVisits.filter((v) => inPeriod(v.created_at));
  const periodIntents = allChargeIntents.filter((i) => inPeriod(i.created_at));
  const periodPaidIntentCount = periodIntents.filter((intent) => {
    const status = (intent.status || "").toLowerCase();
    const grossAmt = Number(intent.paid_amount ?? intent.expected_amount ?? 0);
    const refAmt = Math.max(
      Number(intent.refunded_amount ?? 0),
      Number(intent.refund_ledger?.totalRefundedAmount ?? 0)
    );
    return (
      (status === "completed" || status === "partial_refunded") &&
      grossAmt - refAmt > 0
    );
  }).length;

  const aggregatedVisits = aggregateSiteVisitsAndFunnel({
    visits: periodVisits,
    chargeIntentCount: periodIntents.length,
    paidOrderCount: periodPaidIntentCount,
  });

  const uniqueVisitorSet = new Set<string>();
  const todayVisitorSet = new Set<string>();
  let todayPageviews = 0;

  const visitByPathMap = new Map<
    string,
    { pageviews: number; visitors: Set<string>; startParams: Map<string, number> }
  >();
  const visitDeviceCounts: Record<string, number> = { mobile: 0, desktop: 0, tablet: 0 };

  for (const v of allVisits) {
    if (isFunnelEventPathname(v.pathname)) continue;
    if (toKstDateKey(v.created_at) === todayKey) {
      todayPageviews += 1;
      if (v.visitor_id) todayVisitorSet.add(v.visitor_id);
    }
  }

  // --- SNS / UTM Attribution Aggregation (7-day window tracked across visits, wallets, reports, charge intents) ---

  interface UtmBucket {
    visits: number;
    visitorSet: Set<string>;
    wallets: number;
    reports: number;
    intents: number;
    paidOrders: number;
    revenue: number;
  }

  const newUtmBucket = (): UtmBucket => ({
    visits: 0,
    visitorSet: new Set<string>(),
    wallets: 0,
    reports: 0,
    intents: 0,
    paidOrders: 0,
    revenue: 0,
  });

  const utmBySourceMap = new Map<string, UtmBucket>();
  const utmByCampaignMap = new Map<string, UtmBucket>();
  const utmByContentMap = new Map<
    string,
    UtmBucket & { source: string; campaign: string; lastSeenAt: string }
  >();

  let utmTrackedWallets = 0;
  let utmTrackedReports = 0;
  let utmChargeIntents = 0;
  let utmPaidOrders = 0;
  let utmPaidRevenue = 0;

  const resolveRowUtm = (row: {
    utm_source?: string | null;
    utm_medium?: string | null;
    utm_campaign?: string | null;
    utm_content?: string | null;
    utm_raw?: Record<string, unknown> | null;
  }) => {
    const fallbackRaw = row.utm_raw ? sanitizeUtmPayload(row.utm_raw) : null;
    const source = (row.utm_source || fallbackRaw?.utm_source || "").trim().toLowerCase();
    const medium = (row.utm_medium || fallbackRaw?.utm_medium || "").trim().toLowerCase();
    const campaign = (row.utm_campaign || fallbackRaw?.utm_campaign || "").trim();
    const content = (row.utm_content || fallbackRaw?.utm_content || "").trim();
    if (!source && !campaign && !content) return null;
    return {
      source: source || "direct",
      medium: medium || "organic",
      campaign: campaign || "(미분류)",
      content: content || "",
    };
  };

  const bumpUtm = (
    utm: { source: string; campaign: string; content: string },
    kind: "visit" | "wallet" | "report" | "intent" | "paid",
    revenueDelta: number,
    createdAt: string,
    visitorId?: string
  ) => {
    const sBucket = utmBySourceMap.get(utm.source) || newUtmBucket();
    const cBucket = utmByCampaignMap.get(utm.campaign) || newUtmBucket();
    const targets: UtmBucket[] = [sBucket, cBucket];

    if (utm.content) {
      const pBucket = utmByContentMap.get(utm.content) || {
        ...newUtmBucket(),
        source: utm.source,
        campaign: utm.campaign,
        lastSeenAt: createdAt,
      };
      if (createdAt > pBucket.lastSeenAt) pBucket.lastSeenAt = createdAt;
      targets.push(pBucket);
      utmByContentMap.set(utm.content, pBucket);
    }

    for (const b of targets) {
      if (kind === "visit") {
        b.visits += 1;
        if (visitorId) b.visitorSet.add(visitorId);
      } else if (kind === "wallet") b.wallets += 1;
      else if (kind === "report") b.reports += 1;
      else if (kind === "intent") b.intents += 1;
      else if (kind === "paid") {
        b.paidOrders += 1;
        b.revenue += revenueDelta;
      }
    }

    utmBySourceMap.set(utm.source, sBucket);
    utmByCampaignMap.set(utm.campaign, cBucket);
  };

  for (const v of aggregatedVisits.pageVisits) {
    if (v.visitor_id) uniqueVisitorSet.add(v.visitor_id);
    const dev = (v.device_type || "mobile").toLowerCase();
    if (dev === "desktop" || dev === "tablet" || dev === "mobile") {
      visitDeviceCounts[dev] += 1;
    }

    const pathKey = (v.pathname || "/").trim() || "/";
    const pathBucket = visitByPathMap.get(pathKey) || {
      pageviews: 0,
      visitors: new Set<string>(),
      startParams: new Map<string, number>(),
    };
    pathBucket.pageviews += 1;
    if (v.visitor_id) pathBucket.visitors.add(v.visitor_id);
    if (v.start_param) {
      pathBucket.startParams.set(
        v.start_param,
        (pathBucket.startParams.get(v.start_param) || 0) + 1
      );
    }
    visitByPathMap.set(pathKey, pathBucket);

    const utm = resolveRowUtm(v) ?? {
      source: "direct",
      medium: "direct",
      campaign: "(직접 유입)",
      content: "",
    };
    bumpUtm(utm, "visit", 0, v.created_at, v.visitor_id);
  }

  for (const w of wallets) {
    const utm = resolveRowUtm(w);
    if (!utm) continue;
    utmTrackedWallets += 1;
    bumpUtm(utm, "wallet", 0, w.created_at);
  }

  for (const r of reports) {
    if ((r.pay_method || "").toLowerCase() === "ad_free") continue;
    const utm = resolveRowUtm(r);
    if (!utm) continue;
    utmTrackedReports += 1;
    bumpUtm(utm, "report", 0, r.created_at);
  }

  for (const intent of periodIntents) {
    const utm = resolveRowUtm(intent);
    if (!utm) continue;
    utmChargeIntents += 1;
    bumpUtm(utm, "intent", 0, intent.created_at);

    const status = (intent.status || "").toLowerCase();
    const grossAmt = Number(intent.paid_amount ?? intent.expected_amount ?? 0);
    const refAmt = Math.max(
      Number(intent.refunded_amount ?? 0),
      Number(intent.refund_ledger?.totalRefundedAmount ?? 0)
    );
    const netAmt = Math.max(0, grossAmt - refAmt);
    if ((status === "completed" || status === "partial_refunded") && netAmt > 0) {
      utmPaidOrders += 1;
      utmPaidRevenue += netAmt;
      bumpUtm(utm, "paid", netAmt, intent.completed_at || intent.created_at);
    }
  }

  const utmBySource = Array.from(utmBySourceMap.entries())
    .map(([source, b]) => ({
      source,
      visits: b.visits,
      uniqueVisitors: b.visitorSet.size,
      wallets: b.wallets,
      reports: b.reports,
      intents: b.intents,
      paidOrders: b.paidOrders,
      revenue: b.revenue,
      conversionPct:
        b.intents > 0 ? Number(((b.paidOrders / b.intents) * 100).toFixed(1)) : 0,
    }))
    .sort(
      (a, b) =>
        b.revenue - a.revenue ||
        b.paidOrders - a.paidOrders ||
        b.intents - a.intents ||
        b.visits - a.visits
    );

  const utmByCampaign = Array.from(utmByCampaignMap.entries())
    .map(([campaign, b]) => ({
      campaign,
      label: getDaltoPillarLabel(campaign),
      visits: b.visits,
      uniqueVisitors: b.visitorSet.size,
      wallets: b.wallets,
      reports: b.reports,
      intents: b.intents,
      paidOrders: b.paidOrders,
      revenue: b.revenue,
      conversionPct:
        b.intents > 0 ? Number(((b.paidOrders / b.intents) * 100).toFixed(1)) : 0,
    }))
    .sort(
      (a, b) =>
        b.revenue - a.revenue ||
        b.paidOrders - a.paidOrders ||
        b.intents - a.intents ||
        b.visits - a.visits
    );

  const utmByContentRaw = Array.from(utmByContentMap.entries())
    .map(([content, b]) => ({
      content,
      source: b.source,
      campaign: b.campaign,
      campaignLabel: getDaltoPillarLabel(b.campaign),
      visits: b.visits,
      uniqueVisitors: b.visitorSet.size,
      wallets: b.wallets,
      reports: b.reports,
      intents: b.intents,
      paidOrders: b.paidOrders,
      revenue: b.revenue,
      lastSeenAt: b.lastSeenAt,
    }))
    .sort(
      (a, b) =>
        b.revenue - a.revenue ||
        b.paidOrders - a.paidOrders ||
        b.intents - a.intents ||
        b.wallets - a.wallets ||
        b.visits - a.visits
    )
    .slice(0, 50);

  const utmByContent = utmByContentRaw.map((item, idx) => ({
    ...item,
    isWinningHook:
      item.paidOrders >= 2 ||
      (idx < 3 && (item.revenue > 0 || item.intents >= 2 || item.wallets >= 3)),
  }));

  const topLandingPaths = Array.from(visitByPathMap.entries())
    .map(([pathname, b]) => ({
      pathname,
      pageviews: b.pageviews,
      uniqueVisitors: b.visitors.size,
    }))
    .sort((a, b) => b.pageviews - a.pageviews)
    .slice(0, 20);

  const utmAnalytics = {
    schemaReady: utmSchemaReady,
    visitsSchemaReady,
    summary: {
      totalPageviews: aggregatedVisits.totalPageviews,
      uniqueVisitors: uniqueVisitorSet.size,
      todayPageviews,
      todayUniqueVisitors: todayVisitorSet.size,
      trackedWallets: utmTrackedWallets,
      trackedReports: utmTrackedReports,
      chargeIntents: utmChargeIntents,
      paidOrders: utmPaidOrders,
      paidRevenue: utmPaidRevenue,
      avgOrderValue:
        utmPaidOrders > 0 ? Math.round(utmPaidRevenue / utmPaidOrders) : 0,
      intentToPaidRatePct:
        utmChargeIntents > 0
          ? Number(((utmPaidOrders / utmChargeIntents) * 100).toFixed(1))
          : 0,
      utmShareOfRevenuePct:
        totalRevenue > 0
          ? Number(((utmPaidRevenue / totalRevenue) * 100).toFixed(1))
          : 0,
    },
    funnel: aggregatedVisits.funnel,
    bySource: utmBySource,
    byCampaign: utmByCampaign,
    byContent: utmByContent,
    topLandingPaths,
    deviceBreakdown: visitDeviceCounts,
  };

  return NextResponse.json({
    ok: true,
    days: days ?? "all",
    todayKey,
    generatedAt: new Date().toISOString(),
    runtimeMeta: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      geminiModel: getGeminiModelConfig().standard,
      deepseekConfigured: Boolean(process.env.DEEPSEEK_API_KEY),
      deepseekModel: process.env.DEEPSEEK_MODEL || "deepseek-flash",
      grobleWebhookConfigured: Boolean(process.env.GROBLE_WEBHOOK_SECRET),
      groblePackagesConfiguredCount: getGrobleConfiguredPackageCount(),
      solapiOtpMode: getSolapiConfigStatus().mode,
      supabaseMode: process.env.SUPABASE_SERVICE_ROLE_KEY ? "service_role" : "anon",
      ga4Configured: Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim()),
      visitsSchemaReady,
      region: process.env.VERCEL_REGION || "local",
    },
    overview: {
      totalPageviews: periodVisits.length,
      uniqueVisitors: uniqueVisitorSet.size,
      todayPageviews,
      todayUniqueVisitors: todayVisitorSet.size,
      visitsSchemaReady,
      totalUsers: wallets.length,
      allTimeUsers: allWallets.length,
      totalReports: reports.length,
      allTimeReports: allReports.length,
      paidReportCount,
      conversionRate:
        reports.length > 0
          ? Number(((paidReportCount / reports.length) * 100).toFixed(1))
          : 0,
      totalRevenue,
      paidPaymentCount,
      totalCoinsAll,
      avgCoins:
        allWallets.length > 0 ? Math.round(totalCoinsAll / allWallets.length) : 0,
      totalFreeTicketsAll,
      totalUnlockedEvents,
      totalChatMessages: chats.length,
      userChatCount,
      uniqueChatWallets,
      totalInquiries: inquiries.length,
      pendingInquiries,
      pendingRefunds,
      unresolvedErrors,
      avgRating,
      marketingAgreedCount,
    },
    charts: {
      dailyTrend: Array.from(dailyMap.values()),
      hourlyDistribution: hourCounts,
      peakHour: peakHourObj?.count > 0 ? peakHourObj.hour : null,
      menuPopularity,
      genderBreakdown,
      ageBreakdown,
      elementBreakdown: sortRecord(elementCounts),
      carrotUsageByFeature,
      paidPlans: sortRecord(paymentProductCounts),
      payMethods: Object.entries(payMethodCounts).map(([name, v]) => ({
        name,
        count: v.count,
        amount: v.amount,
      })),
    },
    worryKeywords,
    recentWorries,
    topUsers,
    businessInsights,
    sales: {
      totalRevenue,
      paidPaymentCount,
      avgOrderValue,
      refundedCount,
      refundedAmount,
      todayRevenue,
      todayPaymentCount,
      peakRevenueHour,
      periodAiCostKrw: aiPeriodCostKrw,
      netProfitKrw,
      aiCostRatioPct,
      dailyRevenue: dailyRevenueWithCost,
      hourlyRevenue: hourlyRevenueArr,
      planBreakdown,
      recentPayments,
    },
    aiUsage: {
      usingDedicatedLogTable,
      validationFailedCount: aiValidationFailedCount,
      errorCount: aiErrorCount,
      byOperation: Array.from(aiOpMap.values()).sort((a, b) => b.calls - a.calls),
      totalCalls: aiTotalCalls,
      totalTokens: aiTotalTokens,
      totalCostUsd: aiTotalCostUsd,
      totalCostKrw: aiTotalCostKrw,
      avgCostKrw: aiAvgCostKrw,
      periodCalls: aiPeriodCalls,
      periodTokens: aiPeriodTokens,
      periodCostUsd: aiPeriodCostUsd,
      periodCostKrw: aiPeriodCostKrw,
      periodAvgCostKrw: aiPeriodAvgCostKrw,
      byModel: Array.from(aiModelMap.values()).sort((a, b) => b.calls - a.calls),
      recentLogs: aiUsageRows.slice(0, 30),
    },
    utmAnalytics,
  });
}
