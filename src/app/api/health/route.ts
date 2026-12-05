import { connection, NextResponse } from "next/server";
import { getGrobleConfiguredPackageCount } from "@/lib/carrot-packages";
import { getSolapiConfigStatus } from "@/lib/solapi";

const fallbackDomain =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://daltosaju.vercel.app");

export async function GET() {
  await connection();
  const groblePackagesConfiguredCount = getGrobleConfiguredPackageCount();
  const solapi = getSolapiConfigStatus();
  return NextResponse.json({
    ok: true,
    service: "sajufact",
    domain: fallbackDomain,
    region: process.env.VERCEL_REGION || "local",
    env: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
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
      solapiSmsConfigured: solapi.smsConfigured,
      solapiAlimtalkConfigured: solapi.alimtalkConfigured,
      solapiOtpMode: solapi.mode,
    },
  });
}
