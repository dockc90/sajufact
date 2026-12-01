"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

type InquiryType = "error" | "feedback" | "review" | "refund";

interface AdminInquiry {
  id: string;
  user_id: string | null;
  user_email: string | null;
  type: InquiryType;
  title: string;
  content: string;
  status: string;
  admin_reply: string | null;
  rating: number | null;
  marketing_agreed: boolean | null;
  contact: string | null;
  selected_report_labels: string[] | null;
  images: string[] | null;
  created_at: string;
}

const TYPE_LABEL: Record<InquiryType, { label: string; cls: string }> = {
  error: { label: "오류 문의", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  feedback: { label: "피드백", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  review: { label: "리뷰", cls: "bg-violet-50 text-violet-700 border-violet-200" },
  refund: { label: "환불 요청", cls: "bg-sky-50 text-sky-700 border-sky-200" },
};

const STATUS_OPTIONS = ["접수 완료", "확인 중", "답변 완료"] as const;

export default function AdminPage() {
  const [loading, setLoading] = useState(true);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inquiries, setInquiries] = useState<AdminInquiry[]>([]);
  const [filterType, setFilterType] = useState<"all" | InquiryType>("all");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const loadAdminInquiries = useCallback(async (token: string | null) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/inquiries?admin=1", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        inquiries?: AdminInquiry[];
      };
      if (!res.ok || !data.ok) {
        setIsAuthorized(false);
        setErrorMsg(data.error || "관리자 권한이 필요합니다.");
        setInquiries([]);
      } else {
        setIsAuthorized(true);
        const list = data.inquiries || [];
        setInquiries(list);
        const replies: Record<string, string> = {};
        const statuses: Record<string, string> = {};
        for (const item of list) {
          replies[item.id] = item.admin_reply || "";
          statuses[item.id] = item.status || "접수 완료";
        }
        setReplyDrafts(replies);
        setStatusDrafts(statuses);
      }
    } catch {
      setIsAuthorized(false);
      setErrorMsg("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      void loadAdminInquiries(null);
      return;
    }

    void supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      const token = session?.access_token ?? null;
      setAccessToken(token);
      setUserEmail(session?.user?.email ?? null);
      void loadAdminInquiries(token);
    });
  }, [loadAdminInquiries]);

  const filtered = useMemo(() => {
    if (filterType === "all") return inquiries;
    return inquiries.filter((i) => i.type === filterType);
  }, [inquiries, filterType]);

  const counts = useMemo(() => {
    return {
      all: inquiries.length,
      error: inquiries.filter((i) => i.type === "error").length,
      feedback: inquiries.filter((i) => i.type === "feedback").length,
      review: inquiries.filter((i) => i.type === "review").length,
      refund: inquiries.filter((i) => i.type === "refund").length,
    };
  }, [inquiries]);

  const handleSave = async (id: string) => {
    setSavingId(id);
    try {
      const res = await fetch("/api/inquiries", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          id,
          status: statusDrafts[id] || "접수 완료",
          admin_reply: replyDrafts[id] || "",
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (res.ok && data.ok) {
        setInquiries((prev) =>
          prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: statusDrafts[id] || item.status,
                  admin_reply: replyDrafts[id] ?? item.admin_reply,
                }
              : item
          )
        );
        setToast("저장되었습니다.");
        setTimeout(() => setToast(null), 2500);
      } else {
        setToast(data.error || "저장에 실패했습니다.");
        setTimeout(() => setToast(null), 2500);
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              달토사주 관리자 센터
            </h1>
            <p className="text-xs text-slate-500">
              오류 문의 · 피드백 · 리뷰 · 환불 요청 관리
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isAuthorized && (
              <button
                type="button"
                onClick={() => void loadAdminInquiries(accessToken)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                새로고침
              </button>
            )}
            <Link
              href="/"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              홈으로
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {toast && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
            {toast}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            불러오는 중입니다...
          </div>
        ) : !isAuthorized ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-base font-semibold text-slate-800">
              관리자 로그인이 필요합니다
            </p>
            <p className="mt-1.5 text-sm text-slate-500">
              관리자 계정(dockc90@naver.com)으로 네이버 로그인을 다시 진행해 주세요.
            </p>
            {userEmail && (
              <p className="mt-1 text-xs text-rose-600">
                현재 로그인 계정: {userEmail}
              </p>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <a
                href="/api/auth/naver"
                className="inline-block rounded-xl bg-[#03C75A] px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
              >
                네이버로 관리자 로그인
              </a>
              <Link
                href="/"
                className="inline-block rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                홈으로 가기
              </Link>
            </div>
          </div>
        ) : errorMsg ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
            <p className="text-sm font-semibold text-rose-800">{errorMsg}</p>
          </div>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap gap-2">
              {(
                [
                  { key: "all", label: `전체 (${counts.all})` },
                  { key: "error", label: `오류 문의 (${counts.error})` },
                  { key: "feedback", label: `피드백 (${counts.feedback})` },
                  { key: "review", label: `리뷰 (${counts.review})` },
                  { key: "refund", label: `환불 요청 (${counts.refund})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterType(tab.key)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    filterType === tab.key
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                접수된 내역이 없습니다.
              </div>
            ) : (
              <div className="space-y-4">
                {filtered.map((item) => {
                  const meta = TYPE_LABEL[item.type] || TYPE_LABEL.feedback;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-xs text-slate-400">
                            {new Date(item.created_at).toLocaleString("ko-KR")}
                          </span>
                          {typeof item.rating === "number" && (
                            <span className="text-xs font-semibold text-amber-600">
                              ★ {item.rating}점
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-500">
                          {item.user_email || item.contact || "비로그인/이메일 없음"}
                        </span>
                      </div>

                      <h2 className="mt-2.5 text-base font-bold text-slate-900">
                        {item.title}
                      </h2>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                        {item.content}
                      </p>

                      {item.images && item.images.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {item.images.map((src, idx) => (
                            <img
                              key={idx}
                              src={src}
                              alt={`첨부 이미지 ${idx + 1}`}
                              className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
                            />
                          ))}
                        </div>
                      )}

                      <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                        <select
                          value={statusDrafts[item.id] || "접수 완료"}
                          onChange={(e) =>
                            setStatusDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={replyDrafts[item.id] ?? ""}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="관리자 메모 또는 답변 입력..."
                          className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400"
                        />
                        <button
                          type="button"
                          disabled={savingId === item.id}
                          onClick={() => void handleSave(item.id)}
                          className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          {savingId === item.id ? "저장 중..." : "저장"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
