"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar,
  FolderOpen,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ELEMENT_THEMES, MENU_ITEMS } from "@/lib/saju-constants";
import type { PaymentPlan, SajuReport } from "@/lib/saju-types";
import type { SanitizedWallet } from "@/lib/wallet-db";
import { OrderLookupPanel } from "@/components/OrderLookupPanel";
import { EasyDatePicker } from "@/components/EasyDatePicker";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

import {
  clearDeviceArchive,
  loadLocalArchive,
  removeFromLocalArchive,
  setLocalArchiveKept,
  upsertLocalArchive,
  type SavedReportRecord,
} from "@/lib/client-storage";
export {
  clearDeviceArchive,
  loadLocalArchive,
  removeFromLocalArchive,
  setLocalArchiveKept,
  upsertLocalArchive,
  type SavedReportRecord,
};

export function unsaveFromLocalArchive(id: string) {
  setLocalArchiveKept(id, false);
}

export function keepInLocalArchive(id: string) {
  setLocalArchiveKept(id, true);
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
  onBeforeRouteNavigate?: () => void;
  onWalletRestored?: (wallet: SanitizedWallet, phoneMasked?: string) => void;
  onSessionCleared?: () => void;
  onSelectReport: (report: SajuReport, paidPlan: PaymentPlan | null, keeperPhone?: string) => void;
  currentReportId?: string;
  unlockedReportIds?: string[];
}

export function ArchiveModal({
  open,
  onClose,
  onBeforeRouteNavigate,
  onWalletRestored,
  onSessionCleared,
  onSelectReport,
  currentReportId,
  unlockedReportIds = [],
}: ArchiveModalProps) {
  const [localItems, setLocalItems] = useState<SavedReportRecord[]>([]);
  const [selectedUserFilter, setSelectedUserFilter] = useState<string>("all");
  const [selectedDateFilter, setSelectedDateFilter] = useState<DateFilter>("all");
  const [customDate, setCustomDate] = useState<string>("");
  const [archiveScope, setArchiveScope] = useState<"saved" | "all">("saved");
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      return;
    }
    queueMicrotask(() => {
      setLocalItems(loadLocalArchive());
      setActionNotice(null);
    });
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showActionNotice = (message: string) => {
    setActionNotice(message);
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = setTimeout(() => {
      setActionNotice(null);
      noticeTimerRef.current = null;
    }, 2200);
  };

  const isKept = (item: SavedReportRecord): boolean => Boolean(item.kept);

  const isFullPaid = (item: SavedReportRecord): boolean => {
    if (item.paidPlan) return true;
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

  const keptItems = localItems.filter(isKept);
  const scopedItems = archiveScope === "saved" ? keptItems : localItems;

  const userNames = Array.from(
    new Set(scopedItems.map((item) => item.report.input.name || "익명"))
  );
  const effectiveUserFilter =
    selectedUserFilter !== "all" && !userNames.includes(selectedUserFilter)
      ? "all"
      : selectedUserFilter;

  const filteredLocalItems = scopedItems.filter((item) => {
    const matchesUser =
      effectiveUserFilter === "all" ||
      (item.report.input.name || "익명") === effectiveUserFilter;
    const matchesDate = matchesDateFilter(
      item.savedAt,
      selectedDateFilter,
      customDate
    );
    return matchesUser && matchesDate;
  });

  const handleKeepLocal = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    keepInLocalArchive(id);
    setLocalItems(loadLocalArchive());
    showActionNotice("✨ 소장한 리포트에 저장했어요.");
  };

  const handleUnkeepLocal = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    unsaveFromLocalArchive(id);
    setLocalItems(loadLocalArchive());
    showActionNotice("소장을 해제했어요. 전체 기록에는 그대로 남아 있어요.");
  };

  const handleDeleteLocal = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    removeFromLocalArchive(id);
    setLocalItems(loadLocalArchive());
  };

  const getItemBadge = (item: SavedReportRecord) => {
    if (isKept(item)) {
      return (
        <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
          ✨ 소장 중
        </span>
      );
    }
    if (isFullPaid(item)) {
      return (
        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-extrabold text-violet-800 whitespace-nowrap">
          🔓 열람 완료
        </span>
      );
    }
    if (isTodayCardPaid(item)) {
      return (
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 whitespace-nowrap">
          ☀️ 카드 오픈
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
          role="dialog"
          aria-modal="true"
          aria-label="내 사주 보관함"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 36, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="flex max-h-[88vh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[2rem] border border-white/60 bg-white/95 p-5 shadow-2xl sm:rounded-[2rem] sm:p-6"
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
                  <p className="text-xs text-slate-500 break-keep">
                    열어본 리포트와 카드는 전체 기록에 보관돼요 · 원하는 항목만 소장해 모아보기
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="보관함 닫기"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {actionNotice && (
              <div className="mb-3 rounded-xl bg-[#291c4d] px-3 py-2 text-center text-[11.5px] font-bold text-amber-100 shadow-xs break-keep">
                {actionNotice}
              </div>
            )}

            <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain pr-1">
              {/* 보안 주문 조회 (휴대폰 문자 인증 / 주문번호) */}
              <OrderLookupPanel
                onNavigateStart={() => onBeforeRouteNavigate?.()}
                onWalletRestored={onWalletRestored}
                onSessionCleared={() => {
                  setLocalItems([]);
                  onSessionCleared?.();
                }}
                compact
              />

              {/* 소장한 리포트 / 전체 기록 전환 탭 + 사용자별 필터 칩 */}
              <div>
                <div className="mb-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveScope("saved");
                      setSelectedUserFilter("all");
                      setSelectedDateFilter("all");
                      setCustomDate("");
                    }}
                    className={`rounded-lg py-1.5 text-xs font-extrabold transition ${
                      archiveScope === "saved"
                        ? "bg-slate-900 text-amber-200 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    ✨ 소장한 리포트 ({keptItems.length})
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
                    <EasyDatePicker
                      value={customDate}
                      onChange={(val) => {
                        setCustomDate(val);
                        setSelectedDateFilter(val ? "custom" : "all");
                      }}
                      ariaLabel="특정 날짜 선택"
                      placeholder="날짜 지정"
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                        selectedDateFilter === "custom" && customDate
                          ? "border-slate-900 bg-slate-900 text-white"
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
                        effectiveUserFilter === "all"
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
                          effectiveUserFilter === uname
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
                    <p className="text-xs font-semibold text-slate-600 break-keep text-balance">
                      {archiveScope === "saved"
                        ? "아직 소장한 리포트·카드가 없어요."
                        : "아직 이 기기에 저장된 사주 결과가 없습니다."}
                    </p>
                    <p className="text-[11px] text-slate-400 break-keep text-balance">
                      {archiveScope === "saved"
                        ? "전체 기록에서 원하는 리포트나 카드의 ‘소장’ 버튼을 누르면 이곳에 따로 저장되어 언제든 모아볼 수 있어요."
                        : "사주 리포트나 카드를 한 번만 열어봐도 이곳 전체 기록에 자동 보관됩니다."}
                    </p>
                    {archiveScope === "saved" && localItems.length > 0 && (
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
                      const kept = isKept(item);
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
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: elTheme.accentColor }}
                              />
                              <span className="text-xs font-extrabold text-slate-900 truncate">
                                {item.report.input.name}
                              </span>
                              <span className="text-[11px] text-slate-500 whitespace-nowrap">
                                ({item.report.input.birthDate})
                              </span>
                              {isCurrent && (
                                <span className="rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 whitespace-nowrap">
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

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                            <span>
                              {item.report.dayMasterHangul}
                              {item.report.dayBranchHangul ?? ""} 일주 ·{" "}
                              {new Date(item.savedAt).toLocaleString("ko-KR", {
                                year: "numeric",
                                month: "2-digit",
                                day: "2-digit",
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: false,
                              })}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {kept ? (
                                <button
                                  type="button"
                                  onClick={(e) => handleUnkeepLocal(e, item.report.id)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition whitespace-nowrap"
                                >
                                  소장 해제
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => handleKeepLocal(e, item.report.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs hover:brightness-105 transition whitespace-nowrap"
                                >
                                  ✨ 소장
                                </button>
                              )}
                              {archiveScope === "all" && (
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteLocal(e, item.report.id)}
                                  title="전체 기록에서 삭제"
                                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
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
