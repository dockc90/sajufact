"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar,
  Check,
  Copy,
  FolderOpen,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ELEMENT_THEMES, MENU_ITEMS } from "@/lib/saju-engine";
import type { ElementKey, PaymentPlan, SajuReport } from "@/lib/saju-types";

export interface SavedReportRecord {
  report: SajuReport;
  paidPlan: PaymentPlan | null;
  keeperPhone?: string;
  savedAt: string;
}

const STORAGE_KEY_PREFIX = "sajufact_reports_v1";
let currentArchiveAccountKey: string | null = null;

export function setArchiveAccountKey(accountKey: string | null) {
  currentArchiveAccountKey = accountKey;
}

export function clearGuestArchive() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${STORAGE_KEY_PREFIX}_guest`);
    window.localStorage.removeItem(STORAGE_KEY_PREFIX);
  } catch {
    // ignore
  }
}

function getArchiveStorageKey(): string {
  return currentArchiveAccountKey
    ? `${STORAGE_KEY_PREFIX}_${currentArchiveAccountKey}`
    : `${STORAGE_KEY_PREFIX}_guest`;
}

export function loadLocalArchive(): SavedReportRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(getArchiveStorageKey());
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<
      string,
      { report: SajuReport; plan?: PaymentPlan | null; paidPlan?: PaymentPlan | null; keeperPhone?: string; savedAt?: string }
    >;
    return Object.values(map)
      .filter((v) => v && v.report && v.report.id)
      .map((v) => ({
        report: v.report,
        paidPlan: v.paidPlan ?? v.plan ?? null,
        keeperPhone: v.keeperPhone,
        savedAt: v.savedAt || v.report.createdAt || new Date().toISOString(),
      }))
      .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
  } catch {
    return [];
  }
}

export function upsertLocalArchive(
  report: SajuReport,
  paidPlan: PaymentPlan | null,
  keeperPhone?: string
) {
  if (typeof window === "undefined") return;
  try {
    const key = getArchiveStorageKey();
    const raw = window.localStorage.getItem(key);
    const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    map[report.id] = {
      report,
      plan: paidPlan,
      paidPlan,
      keeperPhone,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(getArchiveStorageKey(), JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function removeFromLocalArchive(id: string) {
  if (typeof window === "undefined") return;
  try {
    const key = getArchiveStorageKey();
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, unknown>;
    delete map[id];
    window.localStorage.setItem(getArchiveStorageKey(), JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function unsaveFromLocalArchive(id: string) {
  if (typeof window === "undefined") return;
  try {
    const key = getArchiveStorageKey();
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, Record<string, unknown>>;
    const entry = map[id];
    if (!entry) return;
    const nextEntry = { ...entry };
    delete nextEntry.paidPlan;
    delete nextEntry.plan;
    map[id] = nextEntry;
    window.localStorage.setItem(getArchiveStorageKey(), JSON.stringify(map));
  } catch {
    // ignore
  }
}

type DateFilter = "all" | "today" | "7d" | "30d" | "custom";

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function matchesDateFilter(
  savedAt: string,
  filter: DateFilter,
  customDate: string
): boolean {
  if (filter === "all") return true;
  const parsed = new Date(savedAt);
  if (Number.isNaN(parsed.getTime())) return false;

  if (filter === "today") {
    return toLocalDateKey(parsed) === toLocalDateKey(new Date());
  }
  if (filter === "7d") {
    return Date.now() - parsed.getTime() <= 7 * 24 * 60 * 60 * 1000;
  }
  if (filter === "30d") {
    return Date.now() - parsed.getTime() <= 30 * 24 * 60 * 60 * 1000;
  }
  if (filter === "custom") {
    if (!customDate) return true;
    return toLocalDateKey(parsed) === customDate;
  }
  return true;
}

interface ArchiveModalProps {
  open: boolean;
  onClose: () => void;
  onSelectReport: (report: SajuReport, paidPlan: PaymentPlan | null, keeperPhone?: string) => void;
  currentReportId?: string;
  unlockedReportIds?: string[];
}

export function ArchiveModal({
  open,
  onClose,
  onSelectReport,
  currentReportId,
  unlockedReportIds = [],
}: ArchiveModalProps) {
  const [localItems, setLocalItems] = useState<SavedReportRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [cloudItems, setCloudItems] = useState<SavedReportRecord[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedUserFilter, setSelectedUserFilter] = useState<string>("all");
  const [selectedDateFilter, setSelectedDateFilter] = useState<DateFilter>("all");
  const [customDate, setCustomDate] = useState<string>("");
  const [archiveScope, setArchiveScope] = useState<"paid" | "all">("paid");

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setLocalItems(loadLocalArchive());
    });
  }, [open]);

  const isFullPaid = (item: SavedReportRecord): boolean => {
    if (unlockedReportIds.includes(item.report.id)) return true;
    if (unlockedReportIds.includes(`unlock_today_${item.report.id}`)) return true;
    return false;
  };

  const isTodayCardPaid = (item: SavedReportRecord): boolean =>
    unlockedReportIds.some(
      (k) =>
        k === `today_card_${item.report.id}` ||
        (k.startsWith("today_card_") && k.endsWith(`_${item.report.id}`))
    );

  const isAnyPaid = (item: SavedReportRecord): boolean =>
    isFullPaid(item) || isTodayCardPaid(item);

  const paidItems = localItems.filter(isAnyPaid);
  const scopedItems = archiveScope === "paid" ? paidItems : localItems;

  const userNames = Array.from(
    new Set(scopedItems.map((item) => item.report.input.name || "익명"))
  );

  const filteredLocalItems = scopedItems.filter((item) => {
    const matchesUser =
      selectedUserFilter === "all" ||
      (item.report.input.name || "익명") === selectedUserFilter;
    const matchesDate = matchesDateFilter(
      item.savedAt,
      selectedDateFilter,
      customDate
    );
    return matchesUser && matchesDate;
  });

  const handleCloudSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setIsSearching(true);
    setHasSearched(true);
    try {
      const res = await fetch(`/api/reports?user=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = (await res.json()) as {
          ok: boolean;
          items?: Array<{
            id: string;
            paidPlan: PaymentPlan | null;
            keeperPhone?: string;
            createdAt: string;
            report: SajuReport | null;
          }>;
        };
        const mapped = (data.items || [])
          .filter((x): x is typeof x & { report: SajuReport } => Boolean(x.report))
          .map((x) => ({
            report: x.report,
            paidPlan: x.paidPlan,
            keeperPhone: x.keeperPhone,
            savedAt: x.createdAt,
          }));
        setCloudItems(mapped);
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleCopyUrl = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const url = `${window.location.origin}/?saved=${encodeURIComponent(id)}`;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDeleteLocal = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (archiveScope === "paid") {
      unsaveFromLocalArchive(id);
    } else {
      removeFromLocalArchive(id);
    }
    setLocalItems(loadLocalArchive());
  };

  const getItemBadge = (item: SavedReportRecord, isCloud = false) => {
    if (isFullPaid(item) || (isCloud && item.paidPlan)) {
      return (
        <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
          ✨ 소장 중
        </span>
      );
    }
    if (isTodayCardPaid(item)) {
      return (
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 whitespace-nowrap">
          ☀️ 행운카드 소장
        </span>
      );
    }
    return (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 whitespace-nowrap">
        무료 기록
      </span>
    );
  };

  const getMenuLabel = (menu: string) =>
    MENU_ITEMS.find((m) => m.id === menu)?.title ?? "사주 분석";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] border border-white/60 bg-white/95 p-5 shadow-2xl sm:rounded-[2rem] sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-amber-200">
                  <FolderOpen className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">
                    내 사주 보관함
                  </h3>
                  <p className="text-xs text-slate-500">
                    열어본 리포트와 카드는 무료로 평생 보관돼요 · 언제든 다시 불러오기
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 클라우드 검색 폼 */}
            <form onSubmit={handleCloudSearch} className="mb-4 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="다른 기기 기록 찾기: 이름 또는 휴대폰 번호"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs font-medium text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={isSearching}
                className="shrink-0 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {isSearching ? "조회 중..." : "서버 조회"}
              </button>
            </form>

            <div className="flex-1 space-y-5 overflow-y-auto pr-1">
              {/* 서버 조회 결과 */}
              {hasSearched && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-700">
                      ☁️ 서버 보관함 검색 결과 ({cloudItems.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setHasSearched(false);
                        setCloudItems([]);
                      }}
                      className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"
                    >
                      닫기
                    </button>
                  </div>
                  {cloudItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                      일치하는 서버 기록이 없습니다. 결제 시 입력한 번호나 정확한 이름을 확인해 주세요.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {cloudItems.map((item) => {
                        const elTheme =
                          ELEMENT_THEMES[
                            (item.report.dominantElement as ElementKey) || "fire"
                          ];
                        return (
                          <div
                            key={`cloud-${item.report.id}`}
                            onClick={() => {
                              upsertLocalArchive(
                                item.report,
                                item.paidPlan,
                                item.keeperPhone
                              );
                              onSelectReport(
                                item.report,
                                item.paidPlan,
                                item.keeperPhone
                              );
                              onClose();
                            }}
                            className="cursor-pointer rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 transition hover:border-indigo-400 hover:bg-indigo-50"
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{ backgroundColor: elTheme.accentColor }}
                                />
                                <span className="text-xs font-extrabold text-slate-900">
                                  {item.report.input.name}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {item.report.input.birthDate}
                                </span>
                              </div>
                                {getItemBadge(item, true)}
                            </div>
                            <p className="line-clamp-2 break-keep leading-snug text-xs font-semibold text-slate-700">
                              [{getMenuLabel(item.report.input.menu)}]{" "}
                              {item.report.oneLineFact}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 소장한 리포트 / 전체 기록 전환 탭 + 사용자별 필터 칩 */}
              <div>
                <div className="mb-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveScope("paid");
                      setSelectedUserFilter("all");
                      setSelectedDateFilter("all");
                      setCustomDate("");
                    }}
                    className={`rounded-lg py-1.5 text-xs font-extrabold transition ${
                      archiveScope === "paid"
                        ? "bg-slate-900 text-amber-200 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    ✨ 소장한 리포트 ({paidItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveScope("all");
                      setSelectedUserFilter("all");
                      setSelectedDateFilter("all");
                      setCustomDate("");
                    }}
                    className={`rounded-lg py-1.5 text-xs font-extrabold transition ${
                      archiveScope === "all"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    🕒 전체 기록 ({localItems.length})
                  </button>
                </div>

                {/* 날짜별 필터 */}
                {scopedItems.length > 0 && (
                  <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 mr-0.5">
                      <Calendar className="h-3.5 w-3.5" />
                    </span>
                    {(
                      [
                        { key: "all", label: "전체 기간" },
                        { key: "today", label: "오늘" },
                        { key: "7d", label: "최근 7일" },
                        { key: "30d", label: "최근 30일" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setSelectedDateFilter(opt.key);
                          setCustomDate("");
                        }}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                          selectedDateFilter === opt.key
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                    <input
                      type="date"
                      value={customDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomDate(val);
                        setSelectedDateFilter(val ? "custom" : "all");
                      }}
                      aria-label="특정 날짜 선택"
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold outline-none transition ${
                        selectedDateFilter === "custom" && customDate
                          ? "border-slate-900 bg-slate-900 text-white [color-scheme:dark]"
                          : "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    />
                  </div>
                )}

                {userNames.length > 1 && (
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedUserFilter("all")}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        selectedUserFilter === "all"
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      전체 ({scopedItems.length})
                    </button>
                    {userNames.map((uname) => (
                      <button
                        key={uname}
                        type="button"
                        onClick={() => setSelectedUserFilter(uname)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                          selectedUserFilter === uname
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {uname}
                      </button>
                    ))}
                  </div>
                )}

                {filteredLocalItems.length === 0 ? (
                  scopedItems.length > 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center space-y-2">
                      <Calendar className="mx-auto h-5 w-5 text-slate-400" />
                      <p className="text-xs font-semibold text-slate-600">
                        선택한 조건에 해당하는 기록이 없어요.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserFilter("all");
                          setSelectedDateFilter("all");
                          setCustomDate("");
                        }}
                        className="mt-1 inline-flex items-center rounded-full bg-white border border-slate-200 px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        필터 초기화
                      </button>
                    </div>
                  ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center space-y-2">
                    <Sparkles className="mx-auto h-5 w-5 text-slate-400" />
                    <p className="text-xs font-semibold text-slate-600">
                      {archiveScope === "paid"
                        ? "아직 소장한 리포트·카드가 없어요."
                        : "아직 이 기기에 저장된 사주 결과가 없습니다."}
                    </p>
                    <p className="text-[11px] text-slate-400 break-keep">
                      {archiveScope === "paid"
                        ? "정밀 사주 리포트나 오늘의 행운카드를 한 번 열면 이곳에 무료로 자동 보관되어, 다시 결제하지 않고 언제든 불러올 수 있어요."
                        : "사주를 1회만 분석해도 이곳과 전용 URL에 자동 보관됩니다."}
                    </p>
                    {archiveScope === "paid" && localItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setArchiveScope("all")}
                        className="mt-1 inline-flex items-center rounded-full bg-white border border-slate-200 px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        전체 기록 {localItems.length}건 보기 →
                      </button>
                    )}
                  </div>
                  )
                ) : (
                  <div className="space-y-2.5">
                    {filteredLocalItems.map((item) => {
                      const elTheme = ELEMENT_THEMES[item.report.dominantElement];
                      const isCurrent = item.report.id === currentReportId;
                      return (
                        <div
                          key={item.report.id}
                          onClick={() => {
                            onSelectReport(
                              item.report,
                              item.paidPlan,
                              item.keeperPhone
                            );
                            onClose();
                          }}
                          className={`group cursor-pointer rounded-2xl border p-3.5 transition ${
                            isCurrent
                              ? "border-slate-900 bg-amber-50/50"
                              : "border-slate-200 bg-white hover:border-slate-400 hover:shadow-sm"
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: elTheme.accentColor }}
                              />
                              <span className="text-xs font-extrabold text-slate-900">
                                {item.report.input.name}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                ({item.report.input.birthDate})
                              </span>
                              {isCurrent && (
                                <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                  현재 보는 중
                                </span>
                              )}
                            </div>
                            {getItemBadge(item)}
                          </div>

                          <p className="mb-2 line-clamp-2 break-keep leading-snug text-xs font-semibold text-slate-700">
                            [{getMenuLabel(item.report.input.menu)}]{" "}
                            {item.report.oneLineFact}
                          </p>

                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>
                              {item.report.dayMasterHangul}
                              {item.report.dayBranchHangul ?? ""} 일주 ·{" "}
                              {new Date(item.savedAt).toLocaleDateString("ko-KR")}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {!isFullPaid(item) && !isTodayCardPaid(item) && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectReport(
                                      item.report,
                                      item.paidPlan,
                                      item.keeperPhone
                                    );
                                    onClose();
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] px-2 py-1 text-[11px] font-bold text-white shadow-2xs hover:brightness-105 transition"
                                >
                                  ✨ 소장하기
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => handleCopyUrl(e, item.report.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
                              >
                                {copiedId === item.report.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" />{" "}
                                    복사됨
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" /> URL 복사
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeleteLocal(e, item.report.id)}
                                title={
                                  archiveScope === "paid"
                                    ? "소장한 리포트에서 제거 (전체 기록에는 유지)"
                                    : "기기 목록에서 삭제"
                                }
                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
