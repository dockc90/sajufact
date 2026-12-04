import { connection, NextResponse } from "next/server";

const fallbackDomain =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://daltosaju.vercel.app");

export async function GET() {
  await connection();
  return NextResponse.json({
    ok: true,
    service: "sajufact",
    domain: fallbackDomain,
    region: process.env.VERCEL_REGION || "local",
    env: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      supabaseConfigured: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ),
      supabaseServiceRoleConfigured: Boolean(
        process.env.SUPABASE_SERVICE_ROLE_KEY
      ),
      orderTokenSecretConfigured: Boolean(process.env.ORDER_TOKEN_SECRET),
      portoneConfigured: Boolean(
        process.env.NEXT_PUBLIC_PORTONE_STORE_ID &&
          process.env.NEXT_PUBLIC_PORTONE_CHANNEL_KEY
      ),
      portoneSecretConfigured: Boolean(process.env.PORTONE_API_SECRET),
    },
  });
}
