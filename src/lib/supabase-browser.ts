"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  if (cachedClient) return cachedClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  cachedClient = createClient(url, anonKey, {
    auth: {
      flowType: "pkce",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}

export async function signInWithSupabaseOAuth(
  provider: "kakao" | "google"
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return {
      ok: false,
      error: "Supabase 환경변수가 설정되지 않았습니다.",
    };
  }

  const redirectTo = `${window.location.origin}/auth/callback?provider=${provider}`;
  const { error } = await client.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      ...(provider === "kakao"
        ? {
            scopes: "profile_nickname profile_image",
            queryParams: { scope: "profile_nickname profile_image" },
          }
        : {}),
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function signOutSupabase(): Promise<void> {
  const client = getSupabaseBrowserClient();
  if (!client) return;
  await client.auth.signOut().catch(() => {});
}
