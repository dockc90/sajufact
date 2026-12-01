"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import type { AccountSession } from "@/lib/saju-types";

const SESSION_STORAGE_KEY = "sajufact_account_session_v1";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [statusText, setStatusText] = useState(
    "달토사주 로그인을 마무리하고 있어요... 🐇✨"
  );

  useEffect(() => {
    let cancelled = false;

    const finalize = async () => {
      const params = new URLSearchParams(window.location.search);
      const providerParam = params.get("provider");

      // 1. 네이버 커스텀 OAuth 콜백 처리
      if (providerParam === "naver") {
        const uid = params.get("uid")?.trim();
        const name = params.get("name")?.trim() || "네이버 회원";
        if (!uid) {
          router.replace("/?auth_error=naver_failed");
          return;
        }
        const session: AccountSession = {
          loggedIn: true,
          provider: "naver",
          label: name,
          accountKey: `naver_${uid}`,
        };
        try {
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
        } catch {}
        if (!cancelled) router.replace("/?auth=ok");
        return;
      }

      // 2. 카카오 / 구글 Supabase Auth 콜백 처리
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        router.replace("/?auth_error=supabase_not_configured");
        return;
      }

      const code = params.get("code");
      if (code) {
        await supabase.auth.exchangeCodeForSession(code).catch(() => {});
      }

      const { data, error } = await supabase.auth.getUser();
      if (error || !data?.user) {
        if (!cancelled) {
          setStatusText("로그인 세션을 확인하지 못했어요. 홈으로 이동합니다.");
          router.replace("/?auth_error=oauth_failed");
        }
        return;
      }

      const user = data.user;
      const rawProvider =
        (user.app_metadata?.provider as string | undefined) ||
        providerParam ||
        "google";
      const provider: AccountSession["provider"] =
        rawProvider === "kakao" ? "kakao" : "google";
      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const label =
        (typeof meta.name === "string" && meta.name) ||
        (typeof meta.full_name === "string" && meta.full_name) ||
        (typeof meta.preferred_username === "string" && meta.preferred_username) ||
        user.email?.split("@")[0] ||
        (provider === "kakao" ? "카카오 회원" : "구글 회원");

      const session: AccountSession = {
        loggedIn: true,
        provider,
        label,
        accountKey: `${provider}_${user.id}`,
      };
      try {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } catch {}

      if (!cancelled) {
        router.replace("/?auth=ok");
      }
    };

    void finalize();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#fdf6f0] via-[#fdf4fc] to-[#fff9f3] px-4">
      <div className="rounded-3xl bg-white/90 border border-violet-100 shadow-xl px-8 py-7 text-center space-y-2 max-w-sm w-full">
        <p className="text-2xl">🌕</p>
        <p className="font-serif text-base font-bold text-slate-900">
          {statusText}
        </p>
        <p className="text-xs text-slate-500">잠시만 기다려 주세요.</p>
      </div>
    </div>
  );
}
