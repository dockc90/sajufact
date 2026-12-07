import { connection, NextRequest, NextResponse } from "next/server";
import { getGeminiModelConfig } from "@/lib/ai-utils";
import { getGrobleConfiguredPackageCount } from "@/lib/carrot-packages";
import { getSupabaseConfig } from "@/lib/order-db";
import { isAdminSession } from "@/lib/order-security";
import { getSolapiConfigStatus } from "@/lib/solapi";

const fallbackDomain =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://daltosaju.vercel.app");

async function pingSupabase(): Promise<{
  dbReady: boolean;
  dbLatencyMs: number | null;
  dbError?: string;
}> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return {
      dbReady: false,
      dbLatencyMs: null,
      dbError: "Supabase env not configured",
    };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_reports?select=id&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        signal: controller.signal,
        cache: "no-store",
      }
    );
    clearTimeout(tid);
    const dbLatencyMs = Date.now() - startedAt;
    if (!res.ok) {
      return {
        dbReady: false,
        dbLatencyMs,
        dbError: `HTTP ${res.status}`,
      };
    }
    return { dbReady: true, dbLatencyMs };
  } catch (err) {
    clearTimeout(tid);
    return {
      dbReady: false,
      dbLatencyMs: Date.now() - startedAt,
      dbError: err instanceof Error ? err.message : "DB ping failed",
    };
  }
}

export async function GET(req: NextRequest) {
  await connection();
  const dbPing = await pingSupabase();
  const isAdmin = isAdminSession(req);

  // 비인증 요청에는 최소 헬스 상태만 반환하고 내부 환경변수/연동 상세 정보는 관리자 세션에만 노출
  if (!isAdmin) {
    return NextResponse.json(
      {
        ok: dbPing.dbReady,
        service: "sajufact",
        dbReady: dbPing.dbReady,
      },
      { status: dbPing.dbReady ? 200 : 503 }
    );
  }

  const groblePackagesConfiguredCount = getGrobleConfiguredPackageCount();
  const solapi = getSolapiConfigStatus();

  return NextResponse.json(
    {
      ok: dbPing.dbReady,
      service: "sajufact",
      domain: fallbackDomain,
      region: process.env.VERCEL_REGION || "local",
      dbReady: dbPing.dbReady,
      dbLatencyMs: dbPing.dbLatencyMs,
      ...(dbPing.dbError ? { dbError: dbPing.dbError } : {}),
      env: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        geminiEndpointMode:
          process.env.GEMINI_USE_VERTEX_EXPRESS?.trim().toLowerCase() === "true"
            ? "vertex-express"
            : "aistudio",
        geminiModels: getGeminiModelConfig(),
        deepseekConfigured: Boolean(process.env.DEEPSEEK_API_KEY),
        supabaseConfigured: Boolean(
          process.env.NEXT_PUBLIC_SUPABASE_URL &&
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        ),
        supabaseServiceRoleConfigured: Boolean(
          process.env.SUPABASE_SERVICE_ROLE_KEY
        ),
        orderTokenSecretConfigured: Boolean(process.env.ORDER_TOKEN_SECRET),
        grobleWebhookConfigured: Boolean(process.env.GROBLE_WEBHOOK_SECRET),
        groblePackagesConfiguredCount,
        solapiKeyConfigured: solapi.apiKeyConfigured,
        solapiReady: solapi.ready,
        solapiSmsConfigured: solapi.smsConfigured,
        solapiAlimtalkConfigured: solapi.alimtalkConfigured,
        solapiOtpMode: solapi.mode,
      },
    },
    { status: dbPing.dbReady ? 200 : 503 }
  );
}
