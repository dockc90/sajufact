import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { isAdminSession, normalizePhoneDigits } from "@/lib/order-security";
import { getSupabaseConfig } from "@/lib/order-db";
import {
  fetchAllActivePinLocks,
  orderAttemptScope,
  phoneAttemptScope,
} from "@/lib/pin-attempts";

interface AdminOrderRow {
  id: string;
  order_code?: string | null;
  user_name: string;
  gender: string;
  birth_date: string;
  menu: string;
  paid_plan: string | null;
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

export async function GET(req: NextRequest) {
  if (!isAdminSession(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const q = req.nextUrl.searchParams.get("q")?.trim().toLowerCase() || "";
  const limit = Math.max(
    1,
    Math.min(500, Number(req.nextUrl.searchParams.get("limit")) || 200)
  );

  scheduleAdminAuditLog(req, {
    action: "orders.list",
    targetType: "saju_reports",
    detail: { hasQuery: Boolean(q), limit },
  });

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  let res = await fetch(
    `${supabaseUrl}/rest/v1/saju_reports?select=id,order_code,user_name,gender,birth_date,menu,paid_plan,keeper_phone,phone_digits,pin_hash,parent_order_code,order_status,amount,pay_method,created_at,updated_at&order=created_at.desc&limit=${limit}`,
    { headers, cache: "no-store" }
  );

  if (!res.ok) {
    // 마이그레이션 전 레거시 스키마 폴백
    res = await fetch(
      `${supabaseUrl}/rest/v1/saju_reports?select=id,user_name,gender,birth_date,menu,paid_plan,keeper_phone,created_at,updated_at&order=created_at.desc&limit=${limit}`,
      { headers, cache: "no-store" }
    );
  }

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: "주문 목록을 불러오지 못했습니다." },
      { status: 500 }
    );
  }

  const [rows, locksMap] = await Promise.all([
    res.json() as Promise<AdminOrderRow[]>,
    fetchAllActivePinLocks(),
  ]);

  const mapped = rows
    .map((r) => {
      const orderCode = r.order_code || r.id;
      const phoneDigits = normalizePhoneDigits(r.phone_digits || r.keeper_phone);
      const orderLock = locksMap[orderAttemptScope(orderCode)];
      const phoneLock = phoneDigits
        ? locksMap[phoneAttemptScope(phoneDigits)]
        : undefined;
      const isLocked = Boolean(orderLock?.locked || phoneLock?.locked);
      const failedCount = Math.max(
        orderLock?.failedCount ?? 0,
        phoneLock?.failedCount ?? 0
      );
      const lockedUntil =
        orderLock?.lockedUntil || phoneLock?.lockedUntil || null;

      return {
        orderCode,
        id: r.id,
        userName: r.user_name,
        gender: r.gender,
        birthDate: r.birth_date,
        menu: r.menu,
        paidPlan: r.paid_plan,
        keeperPhone: r.keeper_phone || "",
        phoneDigits,
        hasPin: Boolean(r.pin_hash),
        isLegacy: !r.pin_hash,
        parentOrderCode: r.parent_order_code ?? null,
        orderStatus: r.order_status || "paid",
        amount: typeof r.amount === "number" ? r.amount : null,
        payMethod: r.pay_method ?? null,
        createdAt: r.created_at,
        updatedAt: r.updated_at || r.created_at,
        isLocked,
        failedCount,
        lockedUntil,
      };
    })
    .filter((item) => {
      if (!q) return true;
      return (
        item.orderCode.toLowerCase().includes(q) ||
        item.userName.toLowerCase().includes(q) ||
        item.keeperPhone.toLowerCase().includes(q) ||
        item.phoneDigits.includes(q.replace(/\D/g, "") || q) ||
        item.menu.toLowerCase().includes(q)
      );
    });

  return NextResponse.json({
    ok: true,
    total: mapped.length,
    orders: mapped,
  });
}
