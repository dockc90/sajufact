import { NextRequest, NextResponse } from "next/server";
import { AD_ACCOUNT_COOKIE_NAME, verifyAdAccountCookieToken } from "@/lib/ad-account";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import {
  buildFunnelEventPathname,
  isValidFunnelEventName,
} from "@/lib/funnel-analytics";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/rate-limit";
import { extractUtmFromRequest } from "@/lib/utm";

export const maxDuration = 10;

const BOT_UA_PATTERN =
  /(bot\b|crawler|spider|slurp|mediapartners|facebookexternalhit|bingpreview|lighthouse|pagespeed|headlesschrome|puppeteer|playwright|vercel-screenshot|python-requests|curl\/|wget\/|ahrefs|semrush|yandex|yeti|daumoa|kakaotalk-scrap)/i;

function cleanText(val: unknown, maxLen: number, lowercase = false): string | null {
  if (typeof val !== "string") return null;
  const cleaned = val
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
  if (!cleaned) return null;
  return lowercase ? cleaned.toLowerCase() : cleaned;
}

function normalizePathname(raw: unknown): string {
  const cleaned = cleanText(raw, 180);
  if (!cleaned) return "/";
  const pathOnly = cleaned.split("?")[0]?.split("#")[0] || "/";
  if (!pathOnly.startsWith("/")) return `/${pathOnly}`;
  return pathOnly.length > 1 ? pathOnly.replace(/\/+$/, "") : "/";
}

function detectDeviceType(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) {
    return "tablet";
  }
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) {
    return "mobile";
  }
  return "desktop";
}

function getSupabaseConfig() {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();
  return { supabaseUrl, serviceKey };
}

export async function POST(req: NextRequest) {
  const ua = req.headers.get("user-agent") || "";
  if (BOT_UA_PATTERN.test(ua)) {
    return NextResponse.json({ ok: true, skipped: "bot" });
  }

  // 관리자 · 마케팅 테스트 계정의 자체 조회는 실제 방문자 통계에서 제외
  const adminCookie = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (adminCookie && verifyAdminCookieToken(adminCookie)) {
    return NextResponse.json({ ok: true, skipped: "admin" });
  }
  const adCookie = req.cookies.get(AD_ACCOUNT_COOKIE_NAME)?.value;
  if (adCookie && verifyAdAccountCookieToken(adCookie).valid) {
    return NextResponse.json({ ok: true, skipped: "ad_account" });
  }

  const clientIp = getClientIpFromRequest(req);
  const limit = checkRateLimit(`visit:${clientIp}`, {
    max: 60,
    windowMs: 60_000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: true, skipped: "rate_limited" },
      { status: 200 }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = (await req.json()) as unknown;
    if (parsed && typeof parsed === "object") {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const rawPathname = normalizePathname(body.pathname);
  if (rawPathname.startsWith("/admin") || rawPathname.startsWith("/api")) {
    return NextResponse.json({ ok: true, skipped: "internal_path" });
  }

  let pathname = rawPathname;
  if (body.event !== undefined && body.event !== null && body.event !== "") {
    if (!isValidFunnelEventName(body.event)) {
      return NextResponse.json({ ok: true, skipped: "invalid_event" });
    }
    pathname = buildFunnelEventPathname(body.event);
  }

  const visitorId = cleanText(body.visitorId, 64);
  if (!visitorId || !/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)) {
    return NextResponse.json({ ok: true, skipped: "invalid_visitor" });
  }

  const sessionId = cleanText(body.sessionId, 64);
  const startParam = cleanText(
    body.eventDetail !== undefined ? body.eventDetail : body.startParam,
    40,
    true
  );
  const landingPath = cleanText(body.landingPath, 200) || rawPathname;
  const referrerHost = cleanText(body.referrerHost, 200, true);
  const utm = extractUtmFromRequest(req, body.utm);

  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ ok: true, skipped: "no_supabase" });
  }

  const row = {
    visitor_id: visitorId,
    session_id: sessionId,
    pathname,
    landing_path: landingPath,
    start_param: startParam,
    utm_source: utm?.utm_source ?? "direct",
    utm_medium: utm?.utm_medium ?? (utm ? "organic" : "direct"),
    utm_campaign: utm?.utm_campaign ?? null,
    utm_content: utm?.utm_content ?? null,
    referrer_host: referrerHost ?? utm?.referrer ?? null,
    device_type: detectDeviceType(ua),
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5_000);
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/site_visits`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      // 마이그레이션 미적용(404/PGRST205) 등에서도 클라이언트 오류 없이 조용히 스킵
      return NextResponse.json({ ok: true, skipped: "schema_pending" });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true, skipped: "network_error" });
  } finally {
    clearTimeout(timeoutId);
  }
}
