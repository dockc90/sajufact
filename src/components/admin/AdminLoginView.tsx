"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Shield } from "lucide-react";

interface AdminLoginViewProps {
  onLoginSuccess: () => Promise<void>;
}

export function AdminLoginView({ onLoginSuccess }: AdminLoginViewProps) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError("비밀번호를 입력해 주세요.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "관리자 비밀번호가 올바르지 않습니다.");
        return;
      }
      setPassword("");
      await onLoginSuccess();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="moonlight-atelier-bg min-h-screen flex items-center justify-center p-4 text-white">
      <div className="w-full max-w-[410px] rounded-[32px] border border-white/15 bg-[#1e1539]/85 backdrop-blur-xl p-7 shadow-[0_24px_60px_rgba(12,8,28,0.52)] space-y-6">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/30 bg-amber-200/10 px-3 py-1 text-[11px] font-extrabold tracking-wide text-amber-200">
            <Shield className="h-3.5 w-3.5" />
            DALTOSAJU ADMIN
          </span>
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            서비스로
          </Link>
        </div>

        <div>
          <h1 className="font-serif text-2xl font-black tracking-tight text-white">
            달토사주 운영 어드민 🌕
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-purple-100/75">
            비밀번호만 입력하면 매출 · AI 원가 · 당근 지갑 · 고객 고민 · 문의/환불을 바로 관리할 수 있습니다.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="admin-password-input"
              className="mb-1.5 block text-[11px] font-bold tracking-wide text-purple-100/80"
            >
              관리자 비밀번호
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-200/60" />
              <input
                id="admin-password-input"
                type={showPassword ? "text" : "password"}
                required
                autoFocus
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="관리자 비밀번호 입력"
                className="w-full rounded-2xl border border-white/15 bg-[#140e29]/85 py-3 pl-10 pr-11 text-sm text-white placeholder:text-purple-200/40 focus:border-amber-200/70 focus:outline-none focus:ring-2 focus:ring-violet-400/30"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-purple-200/65 transition hover:bg-white/10 hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-300/35 bg-rose-500/20 px-3.5 py-2.5 text-xs font-semibold text-rose-100">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !password.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] py-3.5 text-sm font-extrabold text-white shadow-[0_12px_28px_rgba(139,92,246,0.35)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                인증 확인 중...
              </>
            ) : (
              "어드민 입장하기"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
