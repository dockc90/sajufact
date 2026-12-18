"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getKstTodayParts(): { year: number; month: number; day: number; ymd: string } {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  const day = kst.getUTCDate();
  return { year, month, day, ymd: `${year}-${pad2(month)}-${pad2(day)}` };
}

function addDaysYmd(baseYmd: string, delta: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseYmd);
  const base = m
    ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
    : new Date();
  base.setUTCDate(base.getUTCDate() + delta);
  return `${base.getUTCFullYear()}-${pad2(base.getUTCMonth() + 1)}-${pad2(base.getUTCDate())}`;
}

function formatShortKoreanDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ymd || "").trim());
  if (!m) return "날짜 선택";
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dow = WEEKDAYS_KO[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  return `${y}.${pad2(mo)}.${pad2(d)} (${dow})`;
}

interface EasyDatePickerProps {
  value: string;
  onChange: (nextYmd: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
  clearable?: boolean;
}

export function EasyDatePicker({
  value,
  onChange,
  ariaLabel = "특정 날짜 선택",
  placeholder = "날짜 지정",
  className = "",
  clearable = true,
}: EasyDatePickerProps) {
  const [open, setOpen] = useState(false);
  useBodyScrollLock(open);
  const today = useMemo(() => getKstTodayParts(), []);

  const initial = useMemo(() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value || "").trim());
    if (m) return { y: Number(m[1]), mo: Number(m[2]) };
    return { y: today.year, mo: today.month };
  }, [value, today]);

  const [viewYear, setViewYear] = useState(initial.y);
  const [viewMonth, setViewMonth] = useState(initial.mo);

  useEffect(() => {
    if (!open) return;
    setViewYear(initial.y);
    setViewMonth(initial.mo);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, initial.y, initial.mo]);

  const cells = useMemo(() => {
    const firstDow = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const list: Array<{ ymd: string; day: number } | null> = [];
    for (let i = 0; i < firstDow; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ ymd: `${viewYear}-${pad2(viewMonth)}-${pad2(d)}`, day: d });
    }
    return list;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1 cursor-pointer select-none tabular-nums ${className}`}
      >
        <Calendar className="w-3 h-3 shrink-0 opacity-80" />
        <span>{value ? formatShortKoreanDate(value) : placeholder}</span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
            onClick={() => setOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
          >
            <div
              className="w-full sm:max-w-[360px] bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 bg-slate-50">
                <div>
                  <h3 className="text-sm font-black text-slate-900">날짜 선택</h3>
                  <p className="text-[11px] font-semibold text-slate-500">
                    원하는 날짜를 눌러 바로 필터링하세요
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="닫기"
                  className="w-8 h-8 rounded-full flex items-center justify-center bg-white border border-slate-200 text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "오늘", ymd: today.ymd },
                    { label: "어제", ymd: addDaysYmd(today.ymd, -1) },
                    { label: "3일 전", ymd: addDaysYmd(today.ymd, -3) },
                    { label: "7일 전", ymd: addDaysYmd(today.ymd, -7) },
                  ].map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => {
                        onChange(q.ymd);
                        setOpen(false);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                        value === q.ymd
                          ? "bg-[#6d42c7] text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                  {clearable && value && (
                    <button
                      type="button"
                      onClick={() => {
                        onChange("");
                        setOpen(false);
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-rose-50 text-rose-600 hover:bg-rose-100"
                    >
                      초기화
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label="이전 달"
                    className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-black text-slate-900">
                    {viewYear}년 {viewMonth}월
                  </span>
                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="다음 달"
                    className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 text-center">
                  {WEEKDAYS_KO.map((w, idx) => (
                    <span
                      key={w}
                      className={`text-[11px] font-bold py-1 ${
                        idx === 0
                          ? "text-rose-500"
                          : idx === 6
                            ? "text-blue-500"
                            : "text-slate-500"
                      }`}
                    >
                      {w}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {cells.map((cell, i) => {
                    if (!cell) return <div key={`empty-${i}`} className="h-9" />;
                    const isSelected = cell.ymd === value;
                    const isToday = cell.ymd === today.ymd;
                    const dow = i % 7;
                    return (
                      <button
                        key={cell.ymd}
                        type="button"
                        onClick={() => {
                          onChange(cell.ymd);
                          setOpen(false);
                        }}
                        className={`h-9 rounded-xl text-xs font-extrabold transition tabular-nums ${
                          isSelected
                            ? "bg-[#6d42c7] text-white shadow-sm"
                            : isToday
                              ? "bg-violet-50 text-[#291c4d] border border-violet-300"
                              : dow === 0
                                ? "text-rose-600 hover:bg-slate-100"
                                : dow === 6
                                  ? "text-blue-600 hover:bg-slate-100"
                                  : "text-slate-800 hover:bg-slate-100"
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
