import { calculateTodayFortune } from "@/lib/saju-constants";
import { buildCompatibilityReport, getDayMasterElement } from "@/lib/saju-engine";
import type { ChatMessage, ChatPersonaId, PaymentPlan, SajuReport } from "@/lib/saju-types";
import { maskPhoneNumber, normalizePhoneDigits } from "@/lib/order-security";

export interface OrderDbRow {
  id: string;
  order_code?: string | null;
  user_name: string;
  gender: "female" | "male";
  birth_date: string;
  calendar_type: "solar" | "lunar";
  birth_hour: string;
  worry: string;
  menu: string;
  dominant_element: string;
  report_json: SajuReport;
  paid_plan: PaymentPlan | null;
  keeper_phone: string | null;
  phone_digits?: string | null;
  pin_hash?: string | null;
  parent_order_code?: string | null;
  order_status?: string | null;
  amount?: number | null;
  pay_method?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface SanitizedOrder {
  orderCode: string;
  id: string;
  userName: string;
  gender: "female" | "male";
  birthDate: string;
  calendarType: "solar" | "lunar";
  birthHour: string;
  menu: string;
  dominantElement: string;
  paidPlan: PaymentPlan | null;
  keeperPhone: string;
  phoneMasked: string;
  hasPin: boolean;
  isLegacy: boolean;
  parentOrderCode: string | null;
  orderStatus: string;
  amount: number | null;
  payMethod: string | null;
  createdAt: string;
  updatedAt: string;
  report: SajuReport;
}

export interface OrderChatRow {
  id: string;
  wallet_id: string;
  order_code?: string | null;
  persona_id?: string | null;
  role: "user" | "assistant";
  content: string;
  suggestions?: string[] | null;
  created_at: string;
}

export function getSupabaseConfig() {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return { supabaseUrl, supabaseKey };
}

export function refreshReportDaily(report: SajuReport): SajuReport {
  try {
    const now = new Date();
    const todayReport = calculateTodayFortune(
      report.input,
      report.dayMasterHanja,
      report.dayBranchHanja || "午",
      report.weakestElement,
      now
    );
    let nextCompatibility = report.compatibility;
    if (report.compatibility) {
      const freshCompat = buildCompatibilityReport(
        report.input.name || "회원",
        report.input.birthDate || "1996-05-14",
        report.compatibility.partnerName || report.input.partnerName || "상대방",
        report.compatibility.partnerBirthDate ||
          report.input.partnerBirthDate ||
          "1995-08-20",
        getDayMasterElement(report.dayMasterHanja, report.dominantElement),
        report.compatibility.relationLabel ||
          report.input.partnerRelation ||
          "연인",
        now,
        report.compatibility.partnerBirthHour ||
          report.input.partnerBirthHour ||
          "unknown",
        report.dayBranchHanja
      );
      nextCompatibility = {
        ...report.compatibility,
        todayCompat: freshCompat.todayCompat,
        tomorrowCompat: freshCompat.tomorrowCompat,
      };
    }
    return {
      ...report,
      todayReport,
      ...(nextCompatibility ? { compatibility: nextCompatibility } : {}),
    };
  } catch {
    return report;
  }
}

/**
 * 클라이언트 응답용 주문 객체 정제:
 * pin_hash는 절대 포함하지 않으며 hasPin: boolean만 노출합니다.
 */
export function sanitizeOrderRow(row: OrderDbRow): SanitizedOrder {
  const orderCode = row.order_code || row.id;
  const refreshed = row.report_json
    ? refreshReportDaily({ ...row.report_json, id: orderCode })
    : row.report_json;

  return {
    orderCode,
    id: row.id,
    userName: row.user_name,
    gender: row.gender,
    birthDate: row.birth_date,
    calendarType: row.calendar_type,
    birthHour: row.birth_hour,
    menu: row.menu,
    dominantElement: row.dominant_element,
    paidPlan: row.paid_plan ?? null,
    keeperPhone: row.keeper_phone ?? "",
    phoneMasked: maskPhoneNumber(row.phone_digits || row.keeper_phone),
    hasPin: Boolean(row.pin_hash),
    isLegacy: !row.pin_hash,
    parentOrderCode: row.parent_order_code ?? null,
    orderStatus: row.order_status || "paid",
    amount: typeof row.amount === "number" ? row.amount : null,
    payMethod: row.pay_method ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
    report: refreshed,
  };
}

const ORDER_SELECT_COLS =
  "id,order_code,user_name,gender,birth_date,calendar_type,birth_hour,worry,menu,dominant_element,report_json,paid_plan,keeper_phone,phone_digits,pin_hash,parent_order_code,order_status,amount,pay_method,created_at,updated_at";

const LEGACY_ORDER_SELECT_COLS =
  "id,user_name,gender,birth_date,calendar_type,birth_hour,worry,menu,dominant_element,report_json,paid_plan,keeper_phone,created_at,updated_at";

export async function findOrderByCode(
  orderCode: string
): Promise<{ row: OrderDbRow | null; schemaError?: string }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { row: null, schemaError: "Supabase 환경변수가 설정되지 않았습니다." };
  }

  const trimmed = orderCode.trim();
  if (!trimmed) return { row: null };

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  // order_code 또는 id로 조회 (PostgREST 안전 인코딩)
  const filter = `or=(order_code.eq."${trimmed.replace(/"/g, "")}",id.eq."${trimmed.replace(/"/g, "")}")`;
  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_reports?${encodeURI(filter)}&select=${ORDER_SELECT_COLS}&limit=1`,
    { headers, cache: "no-store" }
  );

  if (res.ok) {
    const rows = (await res.json()) as OrderDbRow[];
    return { row: rows[0] ?? null };
  }

  // 마이그레이션 미적용 레거시 스키마 폴백 (읽기 전용 레거시 호환)
  const fallbackRes = await fetch(
    `${supabaseUrl}/rest/v1/saju_reports?id=eq.${encodeURIComponent(trimmed)}&select=${LEGACY_ORDER_SELECT_COLS}&limit=1`,
    { headers, cache: "no-store" }
  );
  if (fallbackRes.ok) {
    const rows = (await fallbackRes.json()) as OrderDbRow[];
    return { row: rows[0] ?? null };
  }

  return { row: null };
}

export async function findOrdersByPhoneDigits(
  phoneDigits: string
): Promise<OrderDbRow[]> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return [];

  const clean = normalizePhoneDigits(phoneDigits);
  if (!clean) return [];

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_reports?phone_digits=eq.${encodeURIComponent(clean)}&select=${ORDER_SELECT_COLS}&order=created_at.desc&limit=50`,
    { headers, cache: "no-store" }
  );

  if (res.ok) {
    return (await res.json()) as OrderDbRow[];
  }

  return [];
}

export async function fetchOrderChatMessages(
  orderCode: string,
  personaId?: ChatPersonaId
): Promise<ChatMessage[]> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return [];

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  const personaClause = personaId
    ? `&persona_id=eq.${encodeURIComponent(personaId)}`
    : "";

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_chat_messages?order_code=eq.${encodeURIComponent(orderCode)}${personaClause}&select=id,wallet_id,order_code,persona_id,role,content,suggestions,created_at&order=created_at.asc&limit=100`,
    { headers, cache: "no-store" }
  );

  if (!res.ok) {
    // 레거시 컬럼만 존재하는 경우 wallet_id=orderCode 폴백
    const fallbackRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_chat_messages?wallet_id=eq.${encodeURIComponent(orderCode)}&select=id,wallet_id,role,content,created_at&order=created_at.asc&limit=100`,
      { headers, cache: "no-store" }
    );
    if (!fallbackRes.ok) return [];
    const rows = (await fallbackRes.json()) as OrderChatRow[];
    return rows.map((r) => ({
      id: r.id,
      role: r.role,
      content: r.content,
      createdAt: r.created_at,
    }));
  }

  const rows = (await res.json()) as OrderChatRow[];
  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    createdAt: r.created_at,
    ...(Array.isArray(r.suggestions) ? { suggestions: r.suggestions } : {}),
    ...(r.persona_id ? { personaId: r.persona_id as ChatPersonaId } : {}),
  }));
}

export async function insertOrderChatMessage(params: {
  orderCode: string;
  personaId: ChatPersonaId;
  role: "user" | "assistant";
  content: string;
  suggestions?: string[];
}): Promise<ChatMessage | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return null;

  const res = await fetch(`${supabaseUrl}/rest/v1/saju_chat_messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      wallet_id: params.orderCode,
      order_code: params.orderCode,
      persona_id: params.personaId,
      role: params.role,
      content: params.content,
      suggestions: params.suggestions ?? null,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    // 레거시 컬럼 폴백
    const fallbackRes = await fetch(`${supabaseUrl}/rest/v1/saju_chat_messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        wallet_id: params.orderCode,
        role: params.role,
        content: params.content,
      }),
      cache: "no-store",
    });
    if (!fallbackRes.ok) return null;
    const rows = (await fallbackRes.json()) as OrderChatRow[];
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      role: r.role,
      content: r.content,
      createdAt: r.created_at,
      ...(params.suggestions ? { suggestions: params.suggestions } : {}),
    };
  }

  const rows = (await res.json()) as OrderChatRow[];
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    role: r.role,
    content: r.content,
    createdAt: r.created_at,
    ...(Array.isArray(r.suggestions) ? { suggestions: r.suggestions } : {}),
  };
}
