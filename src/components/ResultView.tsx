"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  CalendarPlus,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Compass,
  Heart,
  Lock,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  UserPlus,
} from "lucide-react";
import {
  BIRTH_HOUR_OPTIONS,
  ELEMENT_THEMES,
  MENU_ITEMS,
  calculateTodayFortune,
  toShortCardFact,
} from "@/lib/saju-constants";
import { ELEMENT_BADGE_STYLES } from "@/lib/elementVisuals";
import { buildNatureStory, buildTodayCardStory } from "@/lib/nature-story";
import type { ElementKey, PaymentPlan, SajuReport } from "@/lib/saju-types";
import { preventKoreanWidow } from "@/lib/text-balance";
import { upsertLocalArchive } from "@/lib/client-storage";
import { FiveElementRadarSvg, TalismanSealSvg } from "./OrientalArtSvg";
import { InteractiveReflectionCut } from "./InteractiveReflectionCut";
import { buildOrderAuthHeaders } from "@/lib/order-client";
import { withParticle } from "@/lib/korean";
import { LEGAL_NOTICES } from "@/lib/legal";
import { LOCKED_PREVIEW_NOTICE } from "@/lib/paywall-policy";

const ShareCardStudio = dynamic(
  () => import("./ShareCardStudio").then((m) => m.ShareCardStudio),
  {
    loading: () => (
      <div
        aria-hidden="true"
        className="glass-card min-h-[420px] rounded-[28px] border border-[#e9dff2] animate-pulse"
      />
    ),
  }
);

const MonthlyWaveChart = dynamic(
  () => import("./MonthlyWaveChart").then((m) => m.MonthlyWaveChart),
  { ssr: false }
);
const DestinyMatchCard = dynamic(
  () => import("./DestinyMatchCard").then((m) => m.DestinyMatchCard),
  { ssr: false }
);
const LuckyWallpaperCard = dynamic(
  () => import("./LuckyWallpaperCard").then((m) => m.LuckyWallpaperCard),
  { ssr: false }
);

interface ResultViewProps {
  initialReport: SajuReport;
  initialPaidPlan?: PaymentPlan | null;
  initialTodayCardUnlocked?: boolean;
  initialSajuCardUnlocked?: boolean;
  initialTab?: MainTab;
  initialScrollToSajuCard?: boolean;
  initialPhone?: string;
  existingOrderCode?: string | null;
  isInvitedFriendMode?: boolean;
  walletCoins?: number;
  freeChatTickets?: number;
  onUnlockWithCoins?: (
    reportId: string,
    coinCost: number,
    report?: SajuReport
  ) => boolean;
  onTodayCardUnlocked?: (reportId: string) => void;
  onRedrawCard?: (kind: "today" | "saju", cost?: number) => boolean;
  onOpenChargeModal?: (requiredCoins?: number, contextLabel?: string) => void;
  onOpenChat?: (contextText?: string) => void;
  onPaidPlanChange?: (plan: PaymentPlan, phone?: string) => void;
  onOpenArchive?: () => void;
  onOpenNewCompat?: () => void;
  onResetHome: () => void;
  onGoDeepTab?: () => void;
}

const TAEKIL_OPTIMAL_TIME_BY_ELEMENT: Record<ElementKey, string> = {
  wood: "오전 09:00 ~ 11:00",
  fire: "오전 11:00 ~ 오후 13:00",
  earth: "오후 13:00 ~ 15:00",
  metal: "오후 15:00 ~ 17:00",
  water: "오후 17:00 ~ 19:00",
};

type MainTab = "deep" | "today" | "core" | "card" | "flow";
type DeepSubTab =
  | "risk"
  | "temperament"
  | "health"
  | "flow"
  | "talisman"
  | "compat"
  | "daeun"
  | "yeonun"
  | "taekil"
  | "exam"
  | "love";

export function ResultView({
  initialReport,
  initialPaidPlan = null,
  initialTodayCardUnlocked: _initialTodayCardUnlocked = false,
  initialSajuCardUnlocked = false,
  initialTab,
  initialScrollToSajuCard = false,
  initialPhone = "",
  existingOrderCode = null,
  isInvitedFriendMode = false,
  walletCoins = 1,
  freeChatTickets = 0,
  onUnlockWithCoins,
  onTodayCardUnlocked,
  onRedrawCard,
  onOpenChargeModal,
  onOpenChat,
  onPaidPlanChange,
  onOpenNewCompat,
  onResetHome,
  onGoDeepTab,
}: ResultViewProps) {
  const [pendingCompatState, setPendingCompatState] = useState<{
    preview: NonNullable<SajuReport["compatibility"]>;
    awaitingAi: boolean;
    baselineCompat: SajuReport["compatibility"] | undefined;
  } | null>(null);
  const persistedCompatRef = useRef<SajuReport["compatibility"] | undefined>(
    initialReport.compatibility
  );

  const hasFreshServerCompat = Boolean(
    pendingCompatState &&
      initialReport.compatibility &&
      initialReport.compatibility !== pendingCompatState.baselineCompat
  );
  const compatAiPending = Boolean(
    pendingCompatState?.awaitingAi && !hasFreshServerCompat
  );
  const activeCompatOverride =
    pendingCompatState && !hasFreshServerCompat
      ? pendingCompatState.preview
      : undefined;

  // 서버 AI 정밀 궁합(unlock_compat)이 도착해 initialReport.compatibility가 갱신되면 주문 DB에 반영
  useEffect(() => {
    const nextCompat = initialReport.compatibility;
    if (
      hasFreshServerCompat &&
      nextCompat &&
      nextCompat !== persistedCompatRef.current
    ) {
      persistedCompatRef.current = nextCompat;
      if (existingOrderCode) {
        void fetch(`/api/orders/${encodeURIComponent(existingOrderCode)}`, {
          method: "PATCH",
          headers: buildOrderAuthHeaders(existingOrderCode, {
            "Content-Type": "application/json",
          }),
          credentials: "include",
          body: JSON.stringify({ compatibility: nextCompat }),
        }).catch(() => {});
      }
    }
  }, [hasFreshServerCompat, initialReport.compatibility, existingOrderCode]);

  const report = useMemo<SajuReport>(
    () =>
      activeCompatOverride
        ? { ...initialReport, compatibility: activeCompatOverride }
        : initialReport,
    [initialReport, activeCompatOverride]
  );
  const [localPaidPlan, setLocalPaidPlan] = useState<PaymentPlan | null>(null);
  const paidPlan = onPaidPlanChange
    ? initialPaidPlan
    : (localPaidPlan ?? initialPaidPlan);
  const hasRedactedContent = Boolean(
    report.compatibility?.dynamicRole === LOCKED_PREVIEW_NOTICE ||
      report.criticalMistake2027.detail === LOCKED_PREVIEW_NOTICE ||
      report.daeunReport?.headline === LOCKED_PREVIEW_NOTICE ||
      report.examReport?.headline === LOCKED_PREVIEW_NOTICE ||
      report.taekilReport?.avoidDatesNote === LOCKED_PREVIEW_NOTICE
  );
  const isAwaitingAiUnlock = Boolean(paidPlan && hasRedactedContent);
  const isSajuCardLocked = !paidPlan && !initialSajuCardUnlocked;
  void _initialTodayCardUnlocked;
  const [keeperPhone] = useState<string>(initialPhone);
  const [collectionSyncKey, setCollectionSyncKey] = useState(0);
  const unlockingGuardRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sajuCardSectionRef = useRef<HTMLDivElement | null>(null);
  const didAutoScrollToSajuCardRef = useRef(false);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const getInitialSubTab = (): DeepSubTab => {
    switch (initialReport.input.menu) {
      case "daeun":
        return "daeun";
      case "yeonun":
        return "yeonun";
      case "taekil":
        return "taekil";
      case "exam":
        return "exam";
      case "love":
        return "love";
      case "health":
        return "health";
      case "lifetime":
        return "temperament";
      case "compatibility":
        return "compat";
      default:
        return "risk";
    }
  };

  const reportTabKey = `${initialReport.id}:${initialReport.input.menu}`;
  const defaultMainTab: MainTab =
    initialTab ?? (report.input.menu === "today" ? "today" : "deep");
  const primarySubTab = getInitialSubTab();
  const [tabOverride, setTabOverride] = useState<{
    reportKey: string;
    mainTab: MainTab;
    subTab: DeepSubTab;
  } | null>(null);
  const activeTab: MainTab =
    tabOverride?.reportKey === reportTabKey
      ? tabOverride.mainTab
      : defaultMainTab;
  const deepSubTab: DeepSubTab =
    tabOverride?.reportKey === reportTabKey
      ? tabOverride.subTab
      : primarySubTab;
  const selectResultView = (mainTab: MainTab, subTab: DeepSubTab = primarySubTab) => {
    setTabOverride({ reportKey: reportTabKey, mainTab, subTab });
  };

  useEffect(() => {
    if (
      !initialScrollToSajuCard ||
      didAutoScrollToSajuCardRef.current ||
      report.input.menu !== "lifetime" ||
      activeTab !== "deep"
    ) {
      return;
    }
    let rafId = 0;
    const timer = setTimeout(() => {
      rafId = requestAnimationFrame(() => {
        const el = sajuCardSectionRef.current;
        if (!el) return;
        didAutoScrollToSajuCardRef.current = true;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }, 120);
    return () => {
      clearTimeout(timer);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [initialScrollToSajuCard, report.input.menu, activeTab]);
  const [selectedMonth, setSelectedMonth] = useState<number>(4);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [extraPartnerName, setExtraPartnerName] = useState("");
  const [extraPartnerBirth, setExtraPartnerBirth] = useState("1995-08-20");
  const [extraPartnerBirthHour, setExtraPartnerBirthHour] = useState("unknown");

  const theme = ELEMENT_THEMES[report.dominantElement];
  const nature = useMemo(() => buildNatureStory(report), [report]);
  const activeMenuMeta =
    MENU_ITEMS.find((m) => m.id === report.input.menu) ?? MENU_ITEMS[1];
  const coinCost = Math.max(1, activeMenuMeta.coinCost || 1);

  const liveToday = useMemo(
    () =>
      report.todayReport ??
      calculateTodayFortune(
        report.input,
        report.dayMasterHanja,
        report.dayBranchHanja || "午",
        report.weakestElement
      ),
    [report]
  );
  const todayStory = useMemo(
    () => buildTodayCardStory(report, liveToday),
    [report, liveToday]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2800);
  };

  const renderPreviewSafe = (
    text: string | undefined,
    lockedHint = "전체 열기 시 AI 맞춤 상세 풀이가 공개됩니다."
  ) => {
    if (!paidPlan && text === LOCKED_PREVIEW_NOTICE) {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg bg-violet-100/80 text-[#5c489b] px-2 py-0.5 text-[11px] font-bold">
          🔒 {lockedHint}
        </span>
      );
    }
    return text ?? "";
  };

  const taekilLuckyTime =
    TAEKIL_OPTIMAL_TIME_BY_ELEMENT[report.weakestElement] ?? "오전 09:00 ~ 11:00";

  const getTodayKstDateKey = (): string => {
    const kst = new Date(Date.now() + 9 * 3600000);
    return `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(
      2,
      "0"
    )}-${String(kst.getUTCDate()).padStart(2, "0")}`;
  };

  const handleUnlockTodayCard = () => {
    if (!onUnlockWithCoins) {
      onOpenChargeModal?.(1, "오늘의 스페셜 행운카드");
      return;
    }
    const todayKey = getTodayKstDateKey();
    const unlocked = onUnlockWithCoins(`today_card_${todayKey}_${report.id}`, 1);
    if (!unlocked) {
      showToast("🥕 당근이 부족해요! 당근을 충전하고 바로 열어보세요.");
      onOpenChargeModal?.(1, "오늘의 스페셜 행운카드");
      return;
    }
    onTodayCardUnlocked?.(report.id);
    upsertLocalArchive(report, paidPlan, keeperPhone || undefined);
    showToast(
      "🥕 당근 1개로 오늘의 행운카드가 열렸습니다! (보관함 전체 기록에 저장됨)"
    );
  };

  const handleUnlockByCoins = () => {
    if (unlockingGuardRef.current || paidPlan) return;
    const unlockKey =
      report.input.menu === "today" ? `unlock_today_${report.id}` : report.id;
    if (!onUnlockWithCoins || walletCoins < coinCost) {
      showToast(
        `🥕 당근 ${coinCost}개가 필요해요! 당근을 충전하면 바로 잠금이 해제됩니다.`
      );
      onOpenChargeModal?.(coinCost, "정밀 사주 전체 열람");
      return;
    }
    unlockingGuardRef.current = true;
    const unlocked = onUnlockWithCoins(unlockKey, coinCost, report);
    if (!unlocked) {
      unlockingGuardRef.current = false;
      onOpenChargeModal?.(coinCost, "정밀 사주 전체 열람");
      return;
    }
    setLocalPaidPlan("allinone");
    onPaidPlanChange?.("allinone", keeperPhone || undefined);
    // 서버 AI 원문이 아직 도착하지 않은 마스킹 본문은 로컬에 allinone으로 덮어쓰지 않음 (도착 시 page.tsx에서 저장)
    if (!hasRedactedContent) {
      upsertLocalArchive(report, "allinone", keeperPhone || undefined);
    }
    showToast(
      `🥕 당근 ${coinCost}개로 전체 리포트 잠금이 해제되었습니다! (보관함 전체 기록에 저장됨)`
    );
    setTimeout(() => {
      unlockingGuardRef.current = false;
    }, 1500);
  };

  const handleRunCompatWithCoins = async () => {
    if (compatAiPending) return;
    const cleanPartner = extraPartnerName.trim();
    if (!cleanPartner) {
      showToast("상대방 이름을 입력해 주세요.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(extraPartnerBirth)) {
      showToast("상대방 생년월일을 정확히 입력해 주세요.");
      return;
    }
    if (walletCoins < 1) {
      showToast("🥕 당근 1개가 필요해요! 충전 후 인연 궁합을 스캔해 보세요.");
      onOpenChargeModal?.(1, "인연 궁합 스캔");
      return;
    }
    const compatKey = `compat-${report.id}-${cleanPartner}-${extraPartnerBirth}${extraPartnerBirthHour !== "unknown" ? `-${extraPartnerBirthHour}` : ""}`;
    const compatInputReport: SajuReport = {
      ...report,
      input: {
        ...report.input,
        menu: "compatibility",
        partnerName: cleanPartner,
        partnerBirthDate: extraPartnerBirth,
        partnerBirthHour: extraPartnerBirthHour,
        partnerRelation: "연인",
      },
    };
    if (onUnlockWithCoins) {
      const ok = onUnlockWithCoins(compatKey, 1, compatInputReport);
      if (!ok) {
        onOpenChargeModal?.(1, "인연 궁합 스캔");
        return;
      }
    }
    const { buildCompatibilityReport, getDayMasterElement } = await import("@/lib/saju-engine");
    const compat = buildCompatibilityReport(
      report.input.name,
      report.input.birthDate,
      cleanPartner,
      extraPartnerBirth,
      getDayMasterElement(report.dayMasterHanja, report.dominantElement),
      "연인",
      new Date(),
      extraPartnerBirthHour,
      report.dayBranchHanja
    );
    const nextReport = { ...report, compatibility: compat };
    setPendingCompatState({
      preview: compat,
      awaitingAi: Boolean(onUnlockWithCoins),
      baselineCompat: initialReport.compatibility,
    });
    upsertLocalArchive(nextReport, paidPlan, keeperPhone || undefined);
    if (existingOrderCode && !onUnlockWithCoins) {
      void fetch(`/api/orders/${encodeURIComponent(existingOrderCode)}`, {
        method: "PATCH",
        headers: buildOrderAuthHeaders(existingOrderCode, {
          "Content-Type": "application/json",
        }),
        credentials: "include",
        body: JSON.stringify({ compatibility: compat }),
      }).catch(() => {});
    }
    selectResultView("deep", "compat");
    showToast(
      onUnlockWithCoins
        ? `🥕 당근 1개로 ${compat.partnerName}님과의 AI 정밀 궁합 스캔을 시작했어요!`
        : `🥕 당근 1개로 ${compat.partnerName}님과의 오행 보완 궁합 스캔 완료!`
    );
  };

  const activeMonthObj =
    report.monthlyFlow.find((m) => m.month === selectedMonth) ??
    report.monthlyFlow[3];
  const rawShortFact = toShortCardFact(report.oneLineFact, Number.MAX_SAFE_INTEGER);
  const shortSummaryFact = rawShortFact;
  const dayPillarLabel = `${report.dayMasterHangul}${report.dayBranchHangul ?? ""}(${report.dayMasterHanja}${report.dayBranchHanja ?? ""})`;
  const safeSubHook =
    !paidPlan && report.input.menu !== "today"
      ? report.subHook.split(dayPillarLabel).join(nature.stemShortName)
      : report.subHook;
  const isPrimarySubTab = deepSubTab === primarySubTab;

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-16 space-y-4">
      {/* 상단 네비게이션 */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onResetHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full glass-pill text-xs font-bold text-slate-700 hover:bg-white transition whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          홈으로
        </button>
        {report.input.menu === "compatibility" && onOpenNewCompat && (
          <button
            type="button"
            onClick={onOpenNewCompat}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-[13px] font-extrabold ring-2 ring-white/85 shadow-[0_8px_20px_rgba(109,66,199,0.32)] transition whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span>다른 상대 궁합 보기</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-90" />
          </button>
        )}
      </div>

      {/* 토스트 알림 */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-slide fixed top-16 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[398px] z-50 rounded-2xl moonlight-atelier-bg text-white text-xs sm:text-sm font-bold px-4 py-3 shadow-xl border border-violet-300/25 flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 중앙 단일 컬럼 레이아웃 */}
      <div className="max-w-3xl mx-auto">
        <div className="space-y-4">
          {/* 행운카드 / 사주카드 진입 시 카드를 최상단에 배치 */}
          {activeTab === "today" && (
            <div>
              <ShareCardStudio
                mode="today"
                report={report}
                liveToday={liveToday}
                isTodayCardLocked={false}
                walletCoins={walletCoins}
                coinCost={1}
                syncVersion={collectionSyncKey}
                onCollectionChange={() => setCollectionSyncKey((v) => v + 1)}
                onUnlockTodayCard={handleUnlockTodayCard}
                onRedrawCard={onRedrawCard}
                onOpenChargeModal={
                  onOpenChargeModal
                    ? () => onOpenChargeModal(1, "스페셜 달토 카드 뽑기")
                    : undefined
                }
              />
            </div>
          )}

          {activeTab === "card" && (
            <div>
              <ShareCardStudio
                mode="saju"
                report={report}
                liveToday={liveToday}
                isTodayCardLocked={false}
                isSajuCardLocked={isSajuCardLocked}
                walletCoins={walletCoins}
                coinCost={coinCost}
                syncVersion={collectionSyncKey}
                onCollectionChange={() => setCollectionSyncKey((v) => v + 1)}
                onUnlockTodayCard={handleUnlockTodayCard}
                onUnlockSajuCard={handleUnlockByCoins}
                onRedrawCard={onRedrawCard}
                onOpenChargeModal={
                  onOpenChargeModal
                    ? () => onOpenChargeModal(1, "스페셜 달토 카드 뽑기")
                    : undefined
                }
              />
            </div>
          )}

          {/* ① 상단 히어로 요약 카드 (행운카드/사주카드 탭에서는 카드가 최상단에 바로 보이도록 생략) */}
          {activeTab !== "today" && activeTab !== "card" && (
          <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-amber-200 text-[11px] font-extrabold whitespace-nowrap">
                  {activeTab === "flow"
                    ? "📈 2027 12개월 운세 흐름"
                    : `${activeMenuMeta.emoji} ${activeMenuMeta.title}`}
                </span>
                {paidPlan ? (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap ${theme.badgeBg}`}
                  >
                    ✨ 전체 해제 완료
                  </span>
                ) : activeTab === "flow" ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-extrabold whitespace-nowrap">
                    ✨ 흐름 무료 · 상세 부분유료
                  </span>
                ) : report.input.menu === "today" ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold whitespace-nowrap">
                    ☀️ 무료 오늘 운세
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[11px] font-extrabold whitespace-nowrap">
                    ✨ 핵심 30% 무료 미리보기
                  </span>
                )}
              </div>
            </div>

            <div className="text-left space-y-2">
              {report.compatibility ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-violet-50/75 border border-violet-100 px-3 py-2 space-y-0.5">
                      <p className="text-xs font-bold text-slate-600">
                        {report.input.name}님 ·{" "}
                        {paidPlan ? (
                          <span className="text-violet-700 font-extrabold">
                            {nature.stemEmoji} {nature.stemShortName} ({report.dayMasterHangul}
                            {report.dayBranchHangul ?? ""}일주)
                          </span>
                        ) : (
                          <span className="text-violet-700 font-extrabold">
                            {nature.stemEmoji} {nature.stemShortName} 기운
                          </span>
                        )}
                      </p>
                      <p className="text-[11.5px] font-semibold text-slate-700 leading-snug break-keep">
                        “{shortSummaryFact}”
                      </p>
                    </div>
                    <div className="rounded-2xl bg-rose-50/75 border border-rose-100 px-3 py-2 space-y-0.5">
                      <p className="text-xs font-bold text-slate-600">
                        {report.compatibility.partnerName}님(
                        {report.compatibility.relationLabel ?? "상대방"}) ·{" "}
                        <span className="text-rose-600 font-extrabold">
                          {report.compatibility.partnerElementKo ?? "오행"} 기운
                        </span>
                      </p>
                      {report.compatibility.partnerSummary && (
                        <p className="text-[11.5px] font-semibold text-slate-700 leading-snug break-keep">
                          “{report.compatibility.partnerSummary}”
                        </p>
                      )}
                    </div>
                  </div>
                  <h1 className="text-[15px] sm:text-base font-bold text-slate-800 leading-relaxed break-keep text-balance pt-0.5">
                    “{preventKoreanWidow(report.compatibility.gradeLabel)}”
                  </h1>
                </>
              ) : (
                <>
                  <p className="text-xs font-bold text-slate-500">
                    {report.input.name}님 ·{" "}
                    {paidPlan ? (
                      <span className="text-violet-700 font-extrabold">
                        {nature.stemEmoji} {nature.stemShortName} ({report.dayMasterHangul}
                        {report.dayBranchHangul ?? ""}일주 · {theme.nameKo}{" "}
                        {nature.dominantPct}%)
                      </span>
                    ) : (
                      <span className="text-violet-700 font-extrabold">
                        {nature.stemEmoji} {nature.stemShortName} 기운
                      </span>
                    )}
                  </p>
                  <h1 className="text-[15px] sm:text-base font-bold text-slate-800 leading-relaxed break-keep text-balance">
                    “{preventKoreanWidow(shortSummaryFact)}”
                  </h1>
                </>
              )}
              <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed break-keep">
                {safeSubHook}
              </p>
            </div>

            {!paidPlan && report.input.menu !== "today" && activeTab !== "flow" && (
              <button
                type="button"
                onClick={handleUnlockByCoins}
                className="w-full rounded-2xl bg-violet-50/90 hover:bg-violet-100/80 border border-violet-200/80 px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition"
              >
                <span className="text-[11px] font-bold text-[#4c3787] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                  <span>
                    {report.input.menu === "lifetime"
                      ? "나머지 70% 전체 사주 원국 풀이 한 번에 열기"
                      : "나머지 70% 전체 정밀 풀이 한 번에 열기"}
                  </span>
                </span>
                <span className="text-[10.5px] font-black text-[#c2410c] shrink-0 whitespace-nowrap">
                  🥕 {coinCost}개로 열기 →
                </span>
              </button>
            )}

            {(isInvitedFriendMode || report.input.menu === "compatibility") &&
              report.compatibility && (
                <div className="rounded-2xl bg-gradient-to-r from-pink-50 to-rose-50 border border-pink-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-extrabold text-pink-700">
                        💕 {report.input.name} × {report.compatibility.partnerName} 궁합
                      </span>
                      {report.compatibility.relationLabel && (
                        <span className="rounded-full bg-white/90 border border-pink-200 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                          {report.compatibility.relationLabel}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold text-slate-700 leading-snug break-keep block mt-0.5">
                      {report.compatibility.gradeLabel}
                    </span>
                  </div>
                  <span className="text-2xl font-black text-rose-600 shrink-0">
                    {report.compatibility.score}점
                  </span>
                </div>
              )}

            {/* 달토 수다방 락인 CTA */}
            {onOpenChat && (
              <button
                type="button"
                onClick={() =>
                  onOpenChat(`[${activeMenuMeta.title}] ${report.oneLineFact}`)
                }
                className="w-full rounded-2xl bg-gradient-to-r from-[#fff3e8] via-[#fdf0f6] to-[#f4eeff] border border-orange-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2 hover:brightness-98 transition"
              >
                <div className="min-w-0 text-left">
                  <p className="text-xs font-extrabold text-slate-900 leading-snug break-keep">
                    💬 이 결과로 달토에게 1:1 질문하기
                  </p>
                  <p className="text-[10.5px] text-slate-600 leading-snug break-keep">
                    {freeChatTickets > 0
                      ? "무료 수다권으로 궁금한 점을 바로 물어볼 수 있어요"
                      : "궁금한 점을 달토에게 바로 물어보세요"}
                  </p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#c2410c] to-[#b54872] text-white px-2.5 py-1 text-[10px] font-extrabold whitespace-nowrap">
                  {freeChatTickets > 0
                    ? `🎫 무료 수다권 ${freeChatTickets}장`
                    : "질문하기 →"}
                </span>
              </button>
            )}
          </section>
          )}

          {/* ② 결과지 섹션 스위처 (핵심 풀이 · 사주 원국 · 12개월 흐름 · 개운 부적) */}
          {report.input.menu !== "today" &&
            activeTab !== "today" &&
            activeTab !== "card" && (
              <nav
                aria-label="결과지 섹션 선택"
                className="grid grid-cols-4 gap-1 p-1.5 rounded-2xl bg-white/90 backdrop-blur-xl border border-[#e9dff2] shadow-[0_6px_18px_rgba(42,29,79,0.06)]"
              >
                {(
                  [
                    {
                      id: "primary",
                      label: "핵심 풀이",
                      active: activeTab === "deep" && deepSubTab === primarySubTab,
                      onClick: () => selectResultView("deep", primarySubTab),
                    },
                    {
                      id: "core",
                      label: "사주 원국",
                      active: activeTab === "core",
                      onClick: () => selectResultView("core", primarySubTab),
                    },
                    {
                      id: "flow",
                      label: "12개월 흐름",
                      active: activeTab === "flow",
                      onClick: () => selectResultView("flow", primarySubTab),
                    },
                    {
                      id: "talisman",
                      label: "개운·부적",
                      active: activeTab === "deep" && deepSubTab === "talisman",
                      onClick: () => selectResultView("deep", "talisman"),
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    aria-current={item.active ? "page" : undefined}
                    className={`min-h-[38px] rounded-xl px-1.5 py-2 text-[11px] sm:text-xs font-extrabold transition whitespace-nowrap ${
                      item.active
                        ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white shadow-xs"
                        : "text-[#4c435e] hover:bg-violet-50/80 hover:text-[#261e3c]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            )}

          {/* ③ 탭별 콘텐츠 영역 */}
          {activeTab === "deep" && (
            <div className="space-y-4">
              {isAwaitingAiUnlock ? (
                <section className="glass-card rounded-3xl p-6 sm:p-7 border border-violet-200/85 text-center space-y-3">
                  <Sparkles className="w-7 h-7 text-[#6d42c7] mx-auto animate-spin" />
                  <p className="font-serif text-base font-black text-[#261e3c]">
                    {report.input.menu === "compatibility"
                      ? "달토 AI가 두 분의 정밀 궁합 해설을 작성하고 있어요..."
                      : "달토 AI가 정밀 사주 해설을 작성하고 있어요..."}
                  </p>
                  <p className="text-xs text-[#6a5f7d] leading-relaxed break-keep">
                    사주 원국·일간 오행·상생/상극 흐름을 대조해 맞춤 풀이를 불러오는 중이에요. 잠시만 기다려 주세요!
                  </p>
                </section>
              ) : (
              <div className="space-y-3">
                {/* 실제 전체 콘텐츠 렌더링 — 미해제 시 상단 ~30%는 선명하게, 아래 ~70%는 블러 처리 */}
                <div
                  className={
                    !paidPlan
                      ? `relative rounded-3xl overflow-hidden min-h-[340px] ${
                          isPrimarySubTab ? "max-h-[520px]" : "max-h-[420px]"
                        }`
                      : "space-y-3"
                  }
                >
                  <div
                    className={
                      !paidPlan
                        ? "space-y-3 select-none pointer-events-none"
                        : "space-y-3"
                    }
                  >

                  {deepSubTab === "daeun" && report.daeunReport && (
                    <section className="glass-card rounded-3xl p-5 space-y-3.5 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900">
                        🌌 인생 10년 대운 흐름 · 황금기{" "}
                        {!paidPlan &&
                        report.daeunReport.goldenAge.includes("잠금 해제 후 공개")
                          ? "🔒"
                          : report.daeunReport.goldenAge}
                      </h3>
                      <p className="text-xs font-semibold text-amber-900 bg-amber-50 p-3 rounded-xl border border-amber-200 leading-relaxed">
                        {renderPreviewSafe(
                          report.daeunReport.headline,
                          "10년 대운 핵심 흐름 요약은 전체 열기 후 공개됩니다."
                        )}
                      </p>
                      <div className="space-y-2">
                        {report.daeunReport.decades.map((d) => (
                          <div
                            key={d.ageRange}
                            className="rounded-2xl bg-white/85 border border-slate-200/70 p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between text-xs font-extrabold">
                              <span className="text-slate-900">
                                {d.ageRange} · {d.ganZhi} ({d.elementKo})
                              </span>
                              <span className="rounded-full bg-slate-900 text-amber-200 px-2 py-0.5 text-[10px]">
                                {d.keyword} {d.score > 0 ? `${d.score}점` : "🔒"}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {renderPreviewSafe(d.summary)}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="rounded-2xl bg-violet-50/90 border border-violet-200 p-3.5 space-y-1 text-xs">
                        <p className="font-extrabold text-[#4c3787]">
                          💡 10년 대운에서 가장 먼저 챙겨야 할 1가지
                        </p>
                        <p className="text-slate-700 leading-relaxed break-keep">
                          황금 대운({report.daeunReport.goldenAge})이 열릴 때 기회를 온전히 내 자산으로 굳히려면, 지금 부족한{" "}
                          <strong className="text-slate-900">{nature.missingNameKo}({nature.missingPct}%)</strong> 기운을{" "}
                          {withParticle(nature.missingCarryShort, "과/와")} 숫자 {nature.missingNumbers} 루틴으로 미리 채워 두세요.
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white/95 border border-violet-100 p-4 space-y-2.5 text-xs">
                        <p className="font-extrabold text-slate-900">
                          🧭 황금 대운({report.daeunReport.goldenAge}) 대비 3단계 심층 전략
                        </p>
                        <div className="space-y-2 text-slate-700 leading-relaxed break-keep">
                          <div className="rounded-xl bg-slate-50 p-3 space-y-0.5">
                            <p className="font-extrabold text-violet-800">1단계 · 지금 당장 다질 기반</p>
                            <p>{report.input.name}님의 핵심 무기인 {nature.dominantNameKo}({nature.dominantPct}%) 기운을 살려, 내 이름 석 자로 설명할 수 있는 대표 실적 1가지를 문서·포트폴리오로 남기세요.</p>
                          </div>
                          <div className="rounded-xl bg-slate-50 p-3 space-y-0.5">
                            <p className="font-extrabold text-emerald-800">2단계 · 황금기 직전 포지션 선점</p>
                            <p>대운이 바뀌는 교운기에는 환경 변화가 크게 찾아옵니다. {report.windfallTiming.moneyRoute} 쪽으로 인맥과 기회를 먼저 열어두면 상승 폭이 2배로 커집니다.</p>
                          </div>
                          <div className="rounded-xl bg-rose-50/80 p-3 space-y-0.5">
                            <p className="font-extrabold text-rose-800">3단계 · 대운 상승기에 꼭 피할 함정</p>
                            <p>{report.criticalMistake2027.title} — 운이 좋을수록 과속·무리한 확장을 경계하고, 현금 흐름과 건강 루틴을 함께 지켜야 전성기가 10년 내내 이어집니다.</p>
                          </div>
                        </div>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "yeonun" && report.yeonunReport && (
                    <section className="glass-card rounded-3xl p-5 space-y-3.5 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900">
                        📆 2026~2028 3년 연운 스캔
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{report.yeonunReport.headline}</p>
                      <div className="space-y-2.5">
                        {report.yeonunReport.years.map((y) => (
                          <div
                            key={y.year}
                            className="rounded-2xl bg-white/85 border border-slate-200/70 p-3.5 space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-black text-slate-900">
                                {y.year}년 {y.ganZhi}
                              </span>
                              <span className="rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 text-[11px] font-bold">
                                {y.badge} · {y.score}점
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed">
                              {y.summary}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="rounded-2xl bg-indigo-50/90 border border-indigo-200 p-3.5 space-y-1 text-xs">
                        <p className="font-extrabold text-indigo-900">
                          🎯 3개년 핵심 승부 전략
                        </p>
                        <p className="text-slate-700 leading-relaxed break-keep">
                          2026년엔 새 판을 위한 기반·포트폴리오를 정리하고, {report.windfallTiming.bestMonth} 피크에{" "}
                          <strong className="text-slate-900">{report.windfallTiming.moneyRoute}</strong> 승부수를 던진 뒤 2028년 수확기에 수익을 장기 자산으로 잠그는 3단 흐름이 가장 승률이 높습니다.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="rounded-2xl bg-white/95 border border-emerald-100 p-3.5 space-y-1">
                          <span className="font-extrabold text-emerald-700 block">💰 3년 재물 핵심</span>
                          <p className="text-slate-700 leading-relaxed break-keep">
                            단기 투기보다 <strong className="text-slate-900">{report.windfallTiming.moneyRoute}</strong>에서 안정적 수익이 터집니다. 피크 월({report.windfallTiming.bestMonth})에 단가·조건을 과감히 협상하세요.
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/95 border border-indigo-100 p-3.5 space-y-1">
                          <span className="font-extrabold text-indigo-700 block">💼 커리어·이직 포인트</span>
                          <p className="text-slate-700 leading-relaxed break-keep">
                            {nature.stemShortName} 기운이 강해 주도권을 쥘수록 성과가 납니다. 3년 안에 ‘대체 불가능한 나만의 전문 영역’을 1개 확정하세요.
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/95 border border-rose-100 p-3.5 space-y-1">
                          <span className="font-extrabold text-rose-700 block">🤝 귀인·인간관계</span>
                          <p className="text-slate-700 leading-relaxed break-keep">
                            부족한 {nature.missingNameKo} 기운을 채워주는 차분한 실무형 인연이 3년 흐름의 핵심 귀인이 됩니다.
                          </p>
                        </div>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "taekil" && report.taekilReport && (
                    <section className="glass-card rounded-3xl p-5 space-y-3.5 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900 flex items-center gap-1.5 break-keep">
                        <CalendarCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="text-balance">중요 계약·이직·연애 대박 길일</span>
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {renderPreviewSafe(report.taekilReport.headline)}
                      </p>
                      <div className="space-y-2.5">
                        {report.taekilReport.recommendedDates.map((item, idx) => (
                          <div
                            key={`${item.dateLabel}-${idx}`}
                            className="rounded-2xl bg-emerald-50/75 border border-emerald-200 p-3.5 space-y-1"
                          >
                            <div className="flex items-center justify-between text-xs font-extrabold">
                              <span className="text-emerald-900">
                                {item.dateLabel} ({item.ganZhi})
                              </span>
                              <span className="rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[10px]">
                                {item.purpose}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed">
                              {renderPreviewSafe(item.reason)}
                            </p>
                          </div>
                        ))}
                      </div>
                      <p className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-900">
                        ⚠️ 피할 날: {renderPreviewSafe(report.taekilReport.avoidDatesNote)}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (!paidPlan) {
                            handleUnlockByCoins();
                            return;
                          }
                          void import("@/lib/ics-generator").then(
                            ({ downloadTaekilDatesIcs }) => {
                              downloadTaekilDatesIcs(report);
                            }
                          );
                        }}
                        className="w-full py-2.5 px-3.5 rounded-2xl bg-gradient-to-r from-[#fff4e8] via-[#fdf3fa] to-[#f5efff] hover:brightness-98 border border-emerald-200/90 text-emerald-900 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-2xs transition"
                      >
                        <CalendarPlus className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>📅 추천 길일 3선 폰 캘린더(.ics)에 원터치 저장</span>
                      </button>
                      <div className="rounded-2xl bg-white/90 border border-emerald-200/80 p-3.5 space-y-1 text-xs">
                        <p className="font-extrabold text-emerald-800">
                          📋 길일 당일 실행 체크리스트
                        </p>
                        <p className="text-slate-700 leading-relaxed break-keep">
                          길일 당일에는 {nature.missingColorShort} 컬러 포인트나 {withParticle(nature.missingCarryShort, "을/를")} 몸에 지니고, 가장 좋은 시간({taekilLuckyTime})에 첫 메일·계약·고백 메시지를 보내면 운의 체결력이 배가됩니다.
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white/95 border border-emerald-100 p-4 space-y-2 text-xs">
                        <p className="font-extrabold text-slate-900">
                          ⏰ 목적별 길일 실전 활용 가이드
                        </p>
                        <ul className="space-y-1.5 text-slate-700 leading-relaxed break-keep">
                          <li>• <strong className="text-emerald-800">계약·이직·협상:</strong> 서명·이력서 제출은 오전에 초안을 정리하고 {taekilLuckyTime}에 최종 발송하면 유리한 조건을 이끌어냅니다.</li>
                          <li>• <strong className="text-rose-700">고백·만남·연락:</strong> {report.talisman.luckyDirection} 방향의 밝은 공간이나 산책 코스에서 먼저 가볍게 말을 꺼내면 호감도가 높아집니다.</li>
                          <li>• <strong className="text-indigo-700">금전·결제·큰 지출:</strong> 피할 날에는 계약금 이체를 하루 미루고, 길일에 맞춰 결제·청약을 진행하는 것이 안전합니다.</li>
                        </ul>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "love" && report.loveReport && (
                    <section className="glass-card rounded-3xl p-5 border border-[#b54872]/30 space-y-3 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900">
                        💘 {report.loveReport.patternTitle}
                      </h3>
                      <p className="text-[13px] text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">✨ 끌리는 포인트:</strong>{" "}
                        {report.loveReport.attractionTrigger}
                      </p>
                      <p className="text-[13px] text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">📅 도화 타이밍:</strong>{" "}
                        {renderPreviewSafe(
                          report.loveReport.goldenTiming,
                          "도화·인연 피크 시기는 전체 열기 후 공개됩니다."
                        )}
                      </p>
                      <div className="rounded-xl bg-pink-50 border border-pink-200 p-3 text-xs font-bold text-rose-900 leading-relaxed">
                        💌 달토의 연애 처방:{" "}
                        {renderPreviewSafe(
                          report.loveReport.lovePrescription,
                          "맞춤 연애 처방전은 전체 열기 후 공개됩니다."
                        )}
                      </div>
                      <div className="rounded-2xl bg-white/90 border border-pink-100 p-3.5 space-y-1 text-xs">
                        <p className="font-extrabold text-pink-700">
                          💬 관계 급진전 대화·데이트 팁
                        </p>
                        <p className="text-slate-700 leading-relaxed break-keep">
                          내 원국에 부족한 <strong className="text-slate-900">{nature.missingNameKo}</strong> 기운을 지닌 차분하고 배려 깊은 타입과 만날 때 긴장이 풀려요. 데이트 땐 {nature.missingColorShort} 계열 아이템으로 인상을 부드럽게 만들어 보세요.
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white/95 border border-pink-100 p-4 space-y-2.5 text-xs">
                        <p className="font-extrabold text-slate-900">
                          💞 상황별 연애 심층 가이드 (솔로 · 썸 · 연애 중)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-700 leading-relaxed break-keep">
                          <div className="rounded-xl bg-pink-50/70 p-3 space-y-0.5">
                            <span className="font-extrabold text-rose-700 block">🌱 솔로 · 새 인연</span>
                            <p>소개팅보다 취미·스터디·지인 모임처럼 자연스럽게 대화하는 자리에서 {nature.stemShortName} 매력이 가장 돋보입니다.</p>
                          </div>
                          <div className="rounded-xl bg-violet-50/70 p-3 space-y-0.5">
                            <span className="font-extrabold text-violet-700 block">💓 썸 · 짝사랑</span>
                            <p>밀당보다 솔직한 호감 표현이 승률이 높아요. 도화·인연 피크 시기에 맞춰 먼저 가벼운 약속을 제안해 보세요.</p>
                          </div>
                          <div className="rounded-xl bg-amber-50/70 p-3 space-y-0.5">
                            <span className="font-extrabold text-amber-800 block">💑 연애 중 · 장기</span>
                            <p>서운함을 혼자 삭이지 말고 짧게라도 바로 표현해야 오해가 쌓이지 않습니다. 주 1회 둘만의 산책 데이트가 특효약이에요.</p>
                          </div>
                        </div>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "love" && report.loveReport && (
                    <div className="space-y-3">
                      <DestinyMatchCard report={report} />
                      <InteractiveReflectionCut
                        variant="love"
                        userName={report.input.name}
                        missingElementKo={nature.missingNameKo}
                        bestMonthLabel={
                          [...report.monthlyFlow].sort((a, b) => b.score - a.score)[0]
                            ?.label || "올해"
                        }
                        onAskDalto={onOpenChat}
                      />
                    </div>
                  )}

                  {deepSubTab === "exam" && report.examReport && (
                    <section className="glass-card rounded-3xl p-5 border border-sky-200/90 space-y-3.5 text-left">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h3 className="font-serif text-base font-black text-slate-900">
                          🎓 {report.input.name}님 시험·합격운 정밀 스캔
                        </h3>
                        <span className="rounded-full bg-sky-100 text-sky-800 border border-sky-200 px-2.5 py-0.5 text-[11px] font-black">
                          {paidPlan
                            ? `합격 지수 ${report.examReport.passScore}점 · ${report.examReport.passGradeLabel}`
                            : "🔒 합격 지수 ??점"}
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-sky-950 bg-sky-50/90 p-3 rounded-xl border border-sky-200 leading-relaxed break-keep">
                        {renderPreviewSafe(
                          report.examReport.headline,
                          "맞춤 시험·합격 전략 요약은 전체 열기 후 공개됩니다."
                        )}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="rounded-2xl bg-white/90 border border-sky-100 p-3.5 space-y-1">
                          <span className="text-[11px] font-extrabold text-sky-700 block">
                            📚 타고난 공부·암기 스타일
                          </span>
                          <p className="text-xs text-slate-700 leading-relaxed break-keep">
                            {report.examReport.strengthStudyStyle}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/90 border border-emerald-200/80 p-3.5 space-y-1">
                          <span className="text-[11px] font-extrabold text-emerald-700 block">
                            📅 2027 합격 피크 타이밍
                          </span>
                          <p className="text-xs text-slate-700 leading-relaxed break-keep">
                            {renderPreviewSafe(report.examReport.bestExamMonths)}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-rose-50/90 border border-rose-200/80 p-3.5 space-y-1 text-xs">
                        <p className="font-extrabold text-rose-800">
                          ⚠️ 시험 직전·당일 꼭 피할 실수 함정
                        </p>
                        <p className="text-slate-700 leading-relaxed break-keep">
                          {renderPreviewSafe(report.examReport.cautionTrap)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-violet-50/85 border border-violet-200/80 p-3.5 space-y-1 text-xs">
                        <p className="font-extrabold text-[#4c3787]">
                          🧭 집중력·운기 끌어올리는 개운 공부 환경
                        </p>
                        <p className="text-slate-700 leading-relaxed break-keep">
                          {renderPreviewSafe(report.examReport.luckyStudySetup)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white/95 border border-sky-100 p-3.5 space-y-1.5 text-xs">
                        <p className="font-extrabold text-slate-900">
                          ✅ D-7 ~ 시험 당일 3단계 합격 체크리스트
                        </p>
                        <ul className="space-y-1 text-slate-700 leading-snug break-keep">
                          {report.examReport.dDayChecklist.map((stepText) => (
                            <li key={stepText}>• {stepText}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-2xl bg-sky-50/75 border border-sky-200/80 p-4 space-y-2 text-xs">
                        <p className="font-extrabold text-sky-900">
                          🧠 {report.input.name}님 맞춤 D-30 · D-7 · D-1 멘탈 &amp; 집중 전략
                        </p>
                        <ul className="space-y-1.5 text-slate-700 leading-relaxed break-keep">
                          <li>• <strong className="text-sky-800">D-30 (약점 압축):</strong> 새 문제집을 늘리기보다 틀린 문제 20%를 반복 회독할 때 {nature.dominantNameKo} 기운의 암기 효율이 극대화됩니다.</li>
                          <li>• <strong className="text-indigo-800">D-7 (컨디션 고정):</strong> 취침·기상 시간을 시험 시간표에 맞추고, {nature.missingColorShort} 톤 필기구·노트로 심리적 안정감을 높이세요.</li>
                          <li>• <strong className="text-emerald-800">D-1 (실전 마인드):</strong> 밤샘 암기 대신 7시간 숙면을 챙기고, 시험장에서는 쉬운 문제부터 빠르게 풀어 초반 리듬을 잡으세요.</li>
                        </ul>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "risk" && (
                    <div className="space-y-3">
                      <section className="glass-card rounded-3xl p-5 border border-rose-200/90 space-y-3 text-left">
                        <div className="flex items-center gap-1.5 text-rose-700 text-xs font-extrabold">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{report.criticalMistake2027.dangerMonth} 주의보</span>
                        </div>
                        <h3 className="font-serif text-base font-black text-slate-900">
                          {report.criticalMistake2027.title}
                        </h3>
                        <p className="text-[13px] text-slate-700 leading-relaxed">
                          {renderPreviewSafe(
                            report.criticalMistake2027.detail,
                            "리스크 상세 원인 분석은 전체 열기 후 공개됩니다."
                          )}
                        </p>
                        <div className="rounded-xl bg-rose-50 border border-rose-200/80 p-3 text-xs font-bold text-rose-900 leading-relaxed">
                          💡{" "}
                          {renderPreviewSafe(
                            report.criticalMistake2027.actionRule,
                            "맞춤 방어 행동 가이드는 전체 열기 후 공개됩니다."
                          )}
                        </div>
                        <div className="rounded-2xl bg-white/90 border border-rose-100 p-3.5 space-y-1.5 text-xs">
                          <p className="font-extrabold text-rose-800">
                            🛡️ {report.criticalMistake2027.dangerMonth} 리스크 방어 3단계 체크리스트
                          </p>
                          <ul className="space-y-1 text-slate-700 leading-snug break-keep">
                            <li>1) 서명·송금·이직 통보 전 하루(24시간) 이상 반드시 보류하기</li>
                            <li>2) 조건이 애매한 구두 약속은 카톡·메모 3줄 요약을 남긴 뒤 수락하기</li>
                            <li>3) {nature.dominantNameKo} 과열이 올라올 땐 {nature.missingNameKo} 보완 루틴({nature.missingCarryShort})으로 속도 낮추기</li>
                          </ul>
                        </div>
                      </section>

                      <section className="glass-card rounded-3xl p-5 border border-emerald-200/90 space-y-3 text-left">
                        <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-extrabold">
                          <Coins className="w-4 h-4 shrink-0" />
                          <span>횡재 피크: {report.windfallTiming.bestMonth}</span>
                        </div>
                        <h3 className="font-serif text-base font-black text-slate-900">
                          {report.windfallTiming.moneyRoute}
                        </h3>
                        <p className="text-[13px] text-slate-700 leading-relaxed">
                          {report.windfallTiming.detail}
                        </p>
                        <div className="rounded-2xl bg-emerald-50/85 border border-emerald-200/80 p-3.5 space-y-1.5 text-xs">
                          <p className="font-extrabold text-emerald-800">
                            💰 횡재수 실현 3단계 액션 로드맵
                          </p>
                          <ul className="space-y-1 text-slate-700 leading-snug break-keep">
                            <li>1) [피크 1개월 전] 기존 실적·포트폴리오·제안서를 최신 단가 기준으로 재정비하기</li>
                            <li>2) [{report.windfallTiming.bestMonth}] 먼저 연락·협상안을 던져 유리한 조건 선점하기</li>
                            <li>3) [수익 잠금] 들어온 목돈·보너스의 30%는 즉시 별도 예·적금 계좌로 분리하기</li>
                          </ul>
                        </div>
                      </section>

                      <section className="glass-card rounded-3xl p-5 space-y-3 text-left">
                        <h3 className="font-serif text-base font-black text-slate-900">
                          💎 2027년 재물 · 커리어 · 귀인 심층 풀이
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                          <div className="rounded-2xl bg-white/95 border border-emerald-100 p-3.5 space-y-1">
                            <span className="font-extrabold text-emerald-700 block">💵 돈이 모이는 통로</span>
                            <p className="text-slate-700 leading-relaxed break-keep">
                              {report.coreFactReport.moneyLeakHabit} 올해는 <strong className="text-slate-900">{report.windfallTiming.moneyRoute}</strong>에 집중하고, 고정비만 10% 줄여도 체감 수익이 크게 달라집니다.
                            </p>
                          </div>
                          <div className="rounded-2xl bg-white/95 border border-violet-100 p-3.5 space-y-1">
                            <span className="font-extrabold text-violet-700 block">🚀 올해 커리어 승부수</span>
                            <p className="text-slate-700 leading-relaxed break-keep">
                              {nature.stemShortName} 기운이 강해 남의 방식을 따르기보다 직접 기획·제안할 때 평가가 오릅니다. {report.windfallTiming.bestMonth} 전후로 주도권을 잡으세요.
                            </p>
                          </div>
                          <div className="rounded-2xl bg-white/95 border border-rose-100 p-3.5 space-y-1">
                            <span className="font-extrabold text-rose-700 block">🤝 귀인 &amp; 주의할 사람</span>
                            <p className="text-slate-700 leading-relaxed break-keep">
                              부족한 {nature.missingNameKo} 기운을 채워주는 차분한 조력자가 올해의 귀인입니다. 반대로 말만 앞서고 근거가 없는 제안은 단호히 거절하세요.
                            </p>
                          </div>
                        </div>
                      </section>
                      <InteractiveReflectionCut
                        variant="risk"
                        userName={report.input.name}
                        missingElementKo={nature.missingNameKo}
                        bestMonthLabel={
                          [...report.monthlyFlow].sort((a, b) => b.score - a.score)[0]
                            ?.label || "올해"
                        }
                        onAskDalto={onOpenChat}
                      />
                    </div>
                  )}

                  {deepSubTab === "temperament" && (
                    <section className="glass-card rounded-3xl p-5 space-y-3 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900 flex items-center gap-1.5 break-keep">
                        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="text-balance">타고난 본성 · 소비 습관 · 인간관계</span>
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="rounded-2xl bg-violet-50/85 border border-violet-100 p-3 space-y-1">
                          <span className="text-[10.5px] font-extrabold text-violet-700 block">
                            🎭 남에게 비치는 모습
                          </span>
                          <p className="text-slate-700 leading-relaxed break-keep">
                            {nature.metaphorDesc}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-emerald-50/85 border border-emerald-100 p-3 space-y-1">
                          <span className="text-[10.5px] font-extrabold text-emerald-700 block">
                            💎 나를 먹여 살리는 진짜 무기
                          </span>
                          <p className="text-slate-700 leading-relaxed break-keep">
                            {nature.strengthNote}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2.5 text-[13px] text-slate-700 leading-relaxed">
                        <div className="p-3.5 rounded-2xl bg-white/85 border border-white space-y-1">
                          <p className="text-xs font-extrabold text-slate-900">
                            1. 본성 &amp; 기질 입체 분석
                          </p>
                          <p>{report.coreFactReport.temperament}</p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-white/85 border border-white space-y-1.5">
                          <p className="text-xs font-extrabold text-slate-900">
                            2. 돈 새는 소비 습관 &amp; 방어 룰
                          </p>
                          <p>{report.coreFactReport.moneyLeakHabit}</p>
                          <p className="text-xs font-bold text-amber-900 bg-amber-50/90 rounded-xl px-3 py-2 border border-amber-200/70">
                            💳 실천 룰: 결제 전 10분 장바구니 대기 + 숫자 {nature.missingNumbers} 기준일에 고정비·구독 자동점검하기
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-white/85 border border-white space-y-1.5">
                          <p className="text-xs font-extrabold text-slate-900">
                            3. 피해야 할 상극 유형 &amp; 내 편 되는 귀인 유형
                          </p>
                          <p>{report.coreFactReport.toxicRelationWarning}</p>
                          <p className="text-xs font-bold text-indigo-900 bg-indigo-50/90 rounded-xl px-3 py-2 border border-indigo-200/70">
                            🤝 나를 키우는 귀인: 내게 부족한 {nature.missingNameKo} 기운처럼 {nature.missingColorShort} 분위기·차분한 실행력을 지닌 실무형 인연이 가장 잘 맞아요.
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-white/85 border border-white space-y-1.5">
                          <p className="text-xs font-extrabold text-slate-900">
                            4. 평생 돈이 모이는 직업·재물 그릇 &amp; 개운 루틴
                          </p>
                          <p>
                            {report.input.name}님은 <strong className="text-slate-900">{report.windfallTiming.moneyRoute}</strong> 영역에서 재물 그릇이 가장 크게 열립니다. 내 사주에 부족한 <strong className="text-slate-900">{nature.missingNameKo}({nature.missingPct}%)</strong> 기운을 일상에서 채우면 성과가 오래 유지됩니다.
                          </p>
                          <p className="text-xs font-bold text-emerald-900 bg-emerald-50/90 rounded-xl px-3 py-2 border border-emerald-200/70">
                            🍀 평생 개운 루틴: {nature.missingColorShort} 컬러 포인트 · 행운 숫자 {nature.missingNumbers} · {nature.missingCarryShort} 가까이 두기
                          </p>
                        </div>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "temperament" && (
                    <InteractiveReflectionCut
                      variant="temperament"
                      userName={report.input.name}
                      missingElementKo={nature.missingNameKo}
                      bestMonthLabel={
                        [...report.monthlyFlow].sort((a, b) => b.score - a.score)[0]
                          ?.label || "올해"
                      }
                      onAskDalto={onOpenChat}
                    />
                  )}

                  {deepSubTab === "health" && (
                    <section className="glass-card rounded-3xl p-5 border border-teal-200/90 space-y-3 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900 flex items-center gap-1.5 break-keep">
                        <Activity className="w-4 h-4 text-teal-600 shrink-0" />
                        <span className="text-balance">오행 체질 &amp; 2027 건강·번아웃 진단</span>
                      </h3>
                      <div className="rounded-2xl bg-teal-50 border border-teal-200/80 p-3 space-y-1">
                        <p className="text-[11px] font-extrabold text-teal-800">
                          🩺 취약 신체 부위
                        </p>
                        <p className="text-xs font-bold text-slate-900">
                          {report.healthReport.vulnerableOrgans}
                        </p>
                      </div>
                      <p className="text-[13px] text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">⚡ 번아웃 신호:</strong>{" "}
                        {report.healthReport.burnoutPattern}
                      </p>
                      <p className="text-[13px] text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">📅 주의 시기:</strong>{" "}
                        {report.healthReport.cautionSeason2027}
                      </p>
                      <div className="rounded-xl bg-white/90 border border-teal-200/70 p-3 text-xs font-semibold text-slate-800 leading-relaxed">
                        💊 처방전: {report.healthReport.dailyPrescription}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div className="rounded-2xl bg-white/85 border border-teal-100 p-3 space-y-0.5">
                          <span className="text-[10.5px] font-extrabold text-amber-700 block">
                            🌅 아침 루틴
                          </span>
                          <p className="text-slate-700 leading-snug break-keep">
                            기상 직후 물 1컵과 5분 스트레칭으로 {nature.dominantNameKo} 긴장 풀기
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/85 border border-teal-100 p-3 space-y-0.5">
                          <span className="text-[10.5px] font-extrabold text-teal-700 block">
                            ☀️ 낮 루틴
                          </span>
                          <p className="text-slate-700 leading-snug break-keep">
                            식후 15분 햇볕·걷기로 부족한 {nature.missingNameKo} 순환 깨우기
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/85 border border-teal-100 p-3 space-y-0.5">
                          <span className="text-[10.5px] font-extrabold text-indigo-700 block">
                            🌙 밤 루틴
                          </span>
                          <p className="text-slate-700 leading-snug break-keep">
                            잠들기 1시간 전 화면 끄고 깊은 호흡으로 멘탈 비우기
                          </p>
                        </div>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "compat" && report.compatibility && (
                    <section className="glass-card rounded-3xl p-5 border border-[#b54872]/30 space-y-4 text-left">
                      {compatAiPending && (
                        <div className="rounded-2xl bg-violet-50/90 border border-violet-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-[#4c3787]">
                          <Sparkles className="w-4 h-4 text-[#6d42c7] shrink-0 animate-spin" />
                          <span>달토 AI가 두 분의 사주 원국으로 정밀 궁합 해설을 업데이트하고 있어요...</span>
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {report.compatibility.relationLabel && (
                              <span className="rounded-full bg-pink-100 text-pink-800 px-2.5 py-0.5 text-[10.5px] font-black">
                                {report.compatibility.relationLabel} 궁합
                              </span>
                            )}
                            {report.compatibility.userElementKo &&
                              report.compatibility.partnerElementKo && (
                                <span className="rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10.5px] font-extrabold">
                                  {report.compatibility.userElementKo} ×{" "}
                                  {report.compatibility.partnerElementKo}
                                </span>
                              )}
                          </div>
                          <h3 className="font-serif text-base sm:text-lg font-black text-slate-900 flex items-center gap-1.5">
                            <Heart className="w-4 h-4 text-rose-500 shrink-0" />
                            {report.input.name} × {report.compatibility.partnerName} 정밀 궁합
                          </h3>
                        </div>
                        <span className="text-xl font-black text-rose-600 shrink-0">
                          {report.compatibility.score}점
                        </span>
                      </div>

                      <p className="text-xs sm:text-[13px] font-bold text-slate-900 bg-rose-50/80 p-3.5 rounded-2xl leading-relaxed break-keep">
                        {report.compatibility.headline}
                      </p>

                      {(report.compatibility.todayCompat ||
                        report.compatibility.tomorrowCompat) && (
                        <div className="space-y-2">
                          <p className="text-xs font-extrabold text-slate-800">
                            📅 오늘 · 내일 두 사람의 궁합 흐름
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {report.compatibility.todayCompat && (
                              <div className="rounded-2xl bg-gradient-to-br from-amber-50/90 to-rose-50/70 border border-amber-200/80 p-3.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-black text-amber-800">
                                    ☀️ 오늘 · {report.compatibility.todayCompat.dateLabel}
                                  </span>
                                  <span className="text-sm font-black text-rose-600">
                                    {report.compatibility.todayCompat.score}점
                                  </span>
                                </div>
                                <p className="text-xs font-extrabold text-slate-900">
                                  {report.compatibility.todayCompat.keyword}
                                </p>
                                <p className="text-[11.5px] text-slate-700 leading-relaxed break-keep">
                                  {report.compatibility.todayCompat.tip}
                                </p>
                              </div>
                            )}
                            {report.compatibility.tomorrowCompat && (
                              <div className="rounded-2xl bg-[#fffcf9] border border-[#e9dff2] p-3.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-black text-violet-800">
                                    🌙 내일 · {report.compatibility.tomorrowCompat.dateLabel}
                                  </span>
                                  <span className="text-sm font-black text-violet-700">
                                    {paidPlan
                                      ? `${report.compatibility.tomorrowCompat.score}점`
                                      : "🔒 ??점"}
                                  </span>
                                </div>
                                <p className="text-xs font-extrabold text-slate-900">
                                  {report.compatibility.tomorrowCompat.keyword}
                                </p>
                                <p className="text-[11.5px] text-slate-700 leading-relaxed break-keep">
                                  {report.compatibility.tomorrowCompat.tip}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {report.compatibility.actionMissions &&
                        report.compatibility.actionMissions.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-extrabold text-rose-800">
                              🎯 {report.compatibility.partnerName}님과 꼭 해보세요! (이유 + 추천 행동)
                            </p>
                            <div className="space-y-2">
                              {report.compatibility.actionMissions.map((m) => (
                                <div
                                  key={m.title}
                                  className="rounded-2xl bg-white/95 border border-pink-200/80 p-3.5 space-y-1.5"
                                >
                                  <p className="text-xs font-black text-slate-900">
                                    {m.title}
                                  </p>
                                  <p className="text-[11.5px] text-slate-600 leading-relaxed break-keep">
                                    <strong className="text-violet-700">왜 좋을까?</strong>{" "}
                                    {m.reason}
                                  </p>
                                  <p className="text-[11.5px] font-semibold text-rose-900 bg-pink-50/80 rounded-xl px-2.5 py-1.5 leading-relaxed break-keep">
                                    💡 이렇게 해보세요: {m.action}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      <div className="space-y-2 pt-1">
                        <p className="text-[13px] text-slate-700 leading-relaxed break-keep">
                          <strong>⚡ 에너지 역학:</strong> {report.compatibility.dynamicRole}
                        </p>
                        <p className="text-[13px] text-slate-700 leading-relaxed break-keep">
                          <strong>💣 갈등 주의 포인트:</strong> {report.compatibility.conflictPoint}
                        </p>
                        <div className="rounded-xl bg-white/90 border border-pink-200 p-3 text-xs font-bold text-rose-900 leading-relaxed break-keep">
                          💘 핵심 솔루션: {report.compatibility.solutionTip}
                        </div>
                        <div className="rounded-2xl bg-violet-50/80 border border-violet-100 p-3.5 space-y-1.5 text-xs">
                          <p className="font-extrabold text-violet-900">
                            💬 {report.compatibility.partnerName}님과 바로 써먹는 대화 치트키
                          </p>
                          <ul className="space-y-1 text-slate-700 leading-relaxed break-keep">
                            <li>
                              • <strong className="text-rose-700">호감도 급상승 한마디:</strong>{" "}
                              {report.compatibility.cheatKeys?.charmLine ||
                                `${report.compatibility.partnerElementKo ?? "상대방"} 기운은 진심 어린 인정을 받을 때 마음이 열립니다. 상대가 신경 쓴 과정을 구체적으로 짚어 고마움을 전해보세요.`}
                            </li>
                            <li>
                              • <strong className="text-violet-700">가장 빠른 화해 시그널:</strong>{" "}
                              {report.compatibility.cheatKeys?.reconcileSignal ||
                                "어색해졌을 땐 긴 변명보다 상대의 입장을 먼저 한 문장으로 인정하며 부드럽게 대화를 여는 게 가장 효과적입니다."}
                            </li>
                          </ul>
                        </div>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "flow" && (
                    <>
                        {(() => {
                          const bestMonthObj = [...report.monthlyFlow].sort(
                            (a, b) => b.score - a.score
                          )[0];
                          const worstMonthObj = [...report.monthlyFlow].sort(
                            (a, b) => a.score - b.score
                          )[0];
                          const firstHalfAvg = Math.round(
                            report.monthlyFlow
                              .slice(0, 6)
                              .reduce((sum, m) => sum + m.score, 0) / 6
                          );
                          const secondHalfAvg = Math.round(
                            report.monthlyFlow
                              .slice(6)
                              .reduce((sum, m) => sum + m.score, 0) / 6
                          );
                          const quarters = [
                            {
                              q: "1분기 (1~3월)",
                              months: report.monthlyFlow.slice(0, 3),
                              focus: "기반 점검 · 불필요한 지출·관계 정리기",
                            },
                            {
                              q: "2분기 (4~6월)",
                              months: report.monthlyFlow.slice(3, 6),
                              focus: "변동성 방어 후 반등 기회 포착기",
                            },
                            {
                              q: "3분기 (7~9월)",
                              months: report.monthlyFlow.slice(6, 9),
                              focus: "핵심 수익·인연 횡재수 집중 구간",
                            },
                            {
                              q: "4분기 (10~12월)",
                              months: report.monthlyFlow.slice(9, 12),
                              focus: "성과 결실 수확 및 자산 굳히기",
                            },
                          ];
                          const selectedActionRule =
                            activeMonthObj.score >= 82
                              ? "적극 확장 구간: 미뤄둔 협상·이직 지원·단가 인상과 새로운 제안을 과감히 실행하기 좋습니다."
                              : activeMonthObj.score <= 60
                              ? "리스크 방어 구간: 큰 금액 계약·동업·감정적 충돌을 피하고 현금 보유 및 체력 관리에 집중하세요."
                              : "내실 다지기 구간: 무리한 베팅보다 기존 업무 완성도를 높이고 다음 상승 월을 준비하기 좋습니다.";

                          return (
                            <div className="space-y-4">
                              {/* 연간 요약 3카드 */}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                                <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200/80 p-3 sm:p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-1.5">
                                  <div className="space-y-0.5">
                                    <span className="text-xs font-extrabold text-[#047857] block">
                                      최고 상승 월
                                    </span>
                                    <span className="text-xs text-emerald-900 font-semibold block">
                                      {bestMonthObj.tag}
                                    </span>
                                  </div>
                                  <strong className="text-sm sm:text-base font-black text-[#261e3c] shrink-0 tabular-nums">
                                    {bestMonthObj.label} ({bestMonthObj.score}점)
                                  </strong>
                                </div>
                                <div className="rounded-2xl bg-rose-50/90 border border-rose-200/80 p-3 sm:p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-1.5">
                                  <div className="space-y-0.5">
                                    <span className="text-xs font-extrabold text-[#be123c] block">
                                      최대 주의 월
                                    </span>
                                    <span className="text-xs text-rose-900 font-semibold block">
                                      {worstMonthObj.tag}
                                    </span>
                                  </div>
                                  <strong className="text-sm sm:text-base font-black text-[#261e3c] shrink-0 tabular-nums">
                                    {worstMonthObj.label} ({worstMonthObj.score}점)
                                  </strong>
                                </div>
                                <div className="rounded-2xl bg-[#f3edf8] border border-[#e9dff2] p-3 sm:p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-1.5">
                                  <div className="space-y-0.5">
                                    <span className="text-xs font-extrabold text-[#4e3a8f] block">
                                      상·하반기 흐름
                                    </span>
                                    <span className="text-xs text-[#4c435e] font-semibold block">
                                      {secondHalfAvg >= firstHalfAvg
                                        ? "하반기 상승세"
                                        : "상반기 강세"}
                                    </span>
                                  </div>
                                  <strong className="text-sm sm:text-base font-black text-[#261e3c] shrink-0 tabular-nums">
                                    {firstHalfAvg} → {secondHalfAvg}점
                                  </strong>
                                </div>
                              </div>

                              {/* 12개월 SVG 파동 곡선 + .ics 캘린더 + 선택 월 심층 브리핑 */}
                              <MonthlyWaveChart
                                report={report}
                                selectedMonth={selectedMonth}
                                onSelectMonth={setSelectedMonth}
                                badgeText="월을 눌러 상세 보기"
                                isPaid={Boolean(paidPlan)}
                                onRequireUnlock={handleUnlockByCoins}
                              />

                              <div className="rounded-2xl moonlight-atelier-bg text-white p-4 sm:p-5 text-left space-y-2 border border-violet-300/20">
                                <div className="flex items-center justify-between text-xs sm:text-sm">
                                  <span className="font-extrabold text-[#f7d78c]">
                                    2027년 {activeMonthObj.label} · {activeMonthObj.tag}
                                  </span>
                                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-extrabold text-amber-200 tabular-nums">
                                    {activeMonthObj.score}점
                                  </span>
                                </div>
                                <p className="text-[13.5px] sm:text-sm text-violet-100 leading-[1.7] break-keep">
                                  {activeMonthObj.note}
                                </p>
                                <p className="text-[11px] text-amber-200/95 bg-white/10 rounded-xl px-3 py-2 leading-relaxed">
                                  💡 <strong>실행 가이드:</strong> {selectedActionRule}
                                </p>
                              </div>

                              {/* 분기별 운세 요약 */}
                              <section className="glass-card rounded-3xl p-5 space-y-3 text-left">
                                <h3 className="font-serif text-sm sm:text-base font-black text-slate-900">
                                  📆 2027년 분기별 핵심 흐름 요약
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  {quarters.map((qt) => {
                                    const avg = Math.round(
                                      qt.months.reduce((s, m) => s + m.score, 0) /
                                        qt.months.length
                                    );
                                    return (
                                      <div
                                        key={qt.q}
                                        className="rounded-2xl bg-white/85 border border-violet-100/80 p-3 space-y-1"
                                      >
                                        <div className="flex items-center justify-between text-xs">
                                          <strong className="text-[#4c3787]">
                                            {qt.q}
                                          </strong>
                                          <span className="rounded-full bg-violet-100 text-violet-800 px-2 py-0.5 text-[10px] font-black">
                                            평균 {avg}점
                                          </span>
                                        </div>
                                        <p className="text-[11.5px] text-slate-600 leading-snug break-keep">
                                          {qt.focus}
                                        </p>
                                      </div>
                                    );
                                  })}
                                </div>
                              </section>

                              {/* 12개월 한눈에 보는 전체 타임라인 */}
                              <section className="glass-card rounded-3xl p-5 space-y-2.5 text-left">
                                <h3 className="font-serif text-sm sm:text-base font-black text-slate-900">
                                  🗓️ 월별 상세 타임라인
                                </h3>
                                <div className="space-y-2">
                                  {report.monthlyFlow.map((m) => (
                                    <button
                                      key={m.month}
                                      type="button"
                                      onClick={() => setSelectedMonth(m.month)}
                                      className={`w-full text-left rounded-2xl p-3 border transition flex items-start justify-between gap-2.5 ${
                                        m.month === selectedMonth
                                          ? "bg-violet-50/90 border-violet-300"
                                          : "bg-white/80 border-slate-200/70 hover:bg-white"
                                      }`}
                                    >
                                      <div className="space-y-0.5 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-black text-slate-900">
                                            {m.label}
                                          </span>
                                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                            {m.tag}
                                          </span>
                                        </div>
                                        <p className="text-[11.5px] text-slate-600 leading-snug break-keep">
                                          {m.note}
                                        </p>
                                      </div>
                                      <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-black ${
                                          m.score >= 85
                                            ? "bg-emerald-100 text-emerald-800"
                                            : m.score <= 55
                                            ? "bg-rose-100 text-rose-800"
                                            : "bg-slate-100 text-slate-700"
                                        }`}
                                      >
                                        {m.score}점
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </section>
                            </div>
                          );
                        })()}
                    </>
                  )}

                  {deepSubTab === "talisman" && (
                    <>
                        <div className="space-y-4">
                          {/* 맞춤 부적 비주얼 카드 */}
                          <section className="rounded-3xl p-5 moonlight-atelier-bg text-white shadow-xl border border-amber-300/30 space-y-3.5 text-left">
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-xs font-bold text-[#f7d78c]">
                                  맞춤 개운 부적 · {nature.missingNameKo} 보완
                                </span>
                                <h3 className="font-serif text-lg font-extrabold text-amber-100 mt-0.5">
                                  {report.talisman.talismanTitle}
                                </h3>
                              </div>
                              <TalismanSealSvg
                                hanja={ELEMENT_THEMES[report.talisman.missingElement].hanja}
                                className="w-14 h-14 shrink-0"
                              />
                            </div>
                            <p className="text-[13.5px] sm:text-sm text-violet-100 leading-[1.7] bg-white/10 rounded-2xl p-3.5 break-keep">
                              부족한{" "}
                              <strong className="text-[#f7d78c]">
                                {report.talisman.missingElementKo} ({nature.missingPct}%)
                              </strong>{" "}
                              기운을 채워 {report.talisman.talismanMantra}
                            </p>
                            <div className="grid grid-cols-2 gap-2.5 text-xs">
                              <div className="rounded-xl bg-white/10 p-3">
                                <span className="text-amber-200/90 block mb-0.5">행운 컬러</span>
                                <strong className="text-sm">{report.talisman.luckyColor}</strong>
                              </div>
                              <div className="rounded-xl bg-white/10 p-3">
                                <span className="text-amber-200/90 block mb-0.5">길방위 · 행운 숫자</span>
                                <strong className="text-sm">
                                  {report.talisman.luckyDirection} · {nature.missingNumbers}
                                </strong>
                              </div>
                            </div>
                          </section>

                          {/* 오행 불균형 심층 진단 & 개운 사물 처방 */}
                          <section className="glass-card rounded-3xl p-5 space-y-3 border border-orange-200/90 text-left">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <h3 className="font-serif text-sm sm:text-base font-black text-slate-900">
                                🔮 왜 이 부적과 사물이 필요한가요?
                              </h3>
                              <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[10px] font-extrabold">
                                {nature.dominantNameKo} {nature.dominantPct}% ↔{" "}
                                {nature.missingNameKo} {nature.missingPct}%
                              </span>
                            </div>
                            <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed break-keep">
                              {nature.balanceStory}
                            </p>
                            <div className="rounded-2xl bg-[#fff4e8] border border-orange-200/80 p-3.5 space-y-1">
                              <p className="text-[11px] font-extrabold text-orange-800">
                                🎒 지니고 다닐 개운 사물 &amp; 활용법
                              </p>
                              <p className="text-xs font-bold text-slate-900">
                                {report.talisman.luckyItem}
                              </p>
                              <p className="text-xs text-slate-600 leading-relaxed break-keep">
                                {nature.carryAdviceLong}
                              </p>
                            </div>
                          </section>

                          {/* 상황별 부적·개운 활용 루틴 3가지 */}
                          <section className="glass-card rounded-3xl p-5 space-y-3 text-left">
                            <h3 className="font-serif text-sm sm:text-base font-black text-slate-900">
                              ✨ 상황별 부적·개운 기운 활용 루틴
                            </h3>
                            <div className="space-y-2 text-xs">
                              <div className="rounded-2xl bg-white/85 border border-violet-100 p-3 space-y-0.5">
                                <p className="font-extrabold text-[#4c3787]">
                                  1. 중요한 면접·계약·소개팅 당일
                                </p>
                                <p className="text-slate-600 leading-relaxed break-keep">
                                  {nature.missingColorShort} 컬러 포인트 소품이나{" "}
                                  {withParticle(nature.missingCarryShort, "을/를")} 몸에 지니고, 행운 방위(
                                  {report.talisman.luckyDirection}) 쪽 좌석이나 창가 자리를 선택해 기운의 중심을 잡으세요.
                                </p>
                              </div>
                              <div className="rounded-2xl bg-white/85 border border-violet-100 p-3 space-y-0.5">
                                <p className="font-extrabold text-[#4c3787]">
                                  2. 생각이 복잡하고 멘탈이 흔들릴 때
                                </p>
                                <p className="text-slate-600 leading-relaxed break-keep">
                                  원국에서 {nature.dominantNameKo} 기운이 과열될수록 판단이 흐려집니다. {report.talisman.talismanTitle} 이미지를 휴대폰 배경이나 보관함에 두고{" "}
                                  {report.healthReport.dailyPrescription}
                                </p>
                              </div>
                              <div className="rounded-2xl bg-white/85 border border-violet-100 p-3 space-y-0.5">
                                <p className="font-extrabold text-[#4c3787]">
                                  3. 매월 초 운세 리셋 루틴
                                </p>
                                <p className="text-slate-600 leading-relaxed break-keep">
                                  행운 숫자({nature.missingNumbers})와 맞물리는 날짜에 지갑·책상 위 물건을 정돈하면 2027년 횡재 피크 흐름을 안정적으로 끌어당길 수 있습니다.
                                </p>
                              </div>
                            </div>
                          </section>

                          {/* 9:16 감성 개운 잠금화면 배경 미리보기 & 저장 */}
                          <LuckyWallpaperCard report={report} />

                          <section className="glass-card rounded-3xl p-4 sm:p-5 border border-rose-200/80 bg-gradient-to-br from-rose-50/80 via-white to-amber-50/50 space-y-3 text-left">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-700 px-2.5 py-0.5 text-[10px] font-extrabold">
                                  💞 사람으로 부족 오행 채우기 · 🥕 당근 1개
                                </span>
                                <span className="text-[10.5px] font-bold text-orange-700">
                                  보유 🥕 {walletCoins}개
                                </span>
                              </div>
                              <p className="text-sm font-black text-slate-900 break-keep">
                                부족한 {nature.missingNameKo} 기운, ‘귀인·연인’으로도 채울 수 있어요
                              </p>
                              <p className="text-xs text-slate-600 leading-relaxed break-keep">
                                개운 사물과 부적처럼, 내 사주에 비어 있는{" "}
                                <strong className="text-slate-900">{nature.missingNameKo}</strong> 기운을 지닌 사람을 곁에 두는 것이 가장 강력한 생활 개운법입니다. 지금 떠오르는 그 사람이 내 부족한 기운을 채워줄 귀인인지 확인해 보세요.
                              </p>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                placeholder="상대방 이름"
                                value={extraPartnerName}
                                onChange={(e) => setExtraPartnerName(e.target.value)}
                                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
                              />
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={10}
                                placeholder="생년월일 8자리 (1995-08-20)"
                                value={extraPartnerBirth}
                                onChange={(e) => {
                                  const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
                                  const formatted =
                                    digits.length <= 4
                                      ? digits
                                      : digits.length <= 6
                                        ? `${digits.slice(0, 4)}-${digits.slice(4)}`
                                        : `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
                                  setExtraPartnerBirth(formatted);
                                }}
                                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold tabular-nums"
                              />
                            </div>
                            <select
                              value={extraPartnerBirthHour}
                              onChange={(e) => setExtraPartnerBirthHour(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
                            >
                              {BIRTH_HOUR_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  상대방 출생시간: {opt.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={compatAiPending}
                              onClick={handleRunCompatWithCoins}
                              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#9f2d5e] to-[#b54872] hover:brightness-105 text-white text-xs font-extrabold transition shadow-sm disabled:opacity-60"
                            >
                              {compatAiPending
                                ? "AI 정밀 궁합 분석 중..."
                                : walletCoins >= 1
                                  ? `🥕 당근 1개로 오행 보완 궁합 스캔하기`
                                  : "🥕 당근 충전하고 인연 궁합 스캔하기"}
                            </button>
                          </section>
                        </div>
                    </>
                  )}
                </div>
                {!paidPlan && (
                  <div
                    className={`absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end p-4 sm:p-5 bg-gradient-to-b ${
                      isPrimarySubTab
                        ? "top-[160px] from-white/5 via-white/75 to-[#fdfaff]/95 backdrop-blur-[7px]"
                        : "top-[84px] from-white/40 via-white/85 to-[#fdfaff]/95 backdrop-blur-[9px]"
                    }`}
                  >
                    <div className="rounded-2xl bg-white/95 border border-violet-200/90 p-4 shadow-xl text-center space-y-2.5 max-w-md mx-auto w-full">
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10px] font-extrabold">
                        <Lock className="w-3 h-3" />
                        앞부분 30% 무료 미리보기 · 나머지 70% 잠금
                      </span>
                      <p className="text-xs sm:text-sm font-black text-slate-900 break-keep text-balance">
                        {preventKoreanWidow(
                          report.input.menu === "lifetime"
                            ? "전체 핵심 사주 풀이와 고화질 내 사주 카드 저장까지 한 번에 열까요?"
                            : "뒤에 이어지는 나머지 70% 전체 정밀 풀이를 바로 보시겠어요?"
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={handleUnlockByCoins}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-md transition"
                      >
                        {walletCoins >= coinCost
                          ? `🥕 당근 ${coinCost}개로 나머지 70% 전체 열기`
                          : `🥕 당근 충전하고 전체 열기 (${coinCost}개 필요)`}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
              )}

              {/* 990원 정밀사주: 사주풀이 내용 최하단에 내 사주 카드 배치 (미결제 시 블러 미리보기·저장 잠금, 결제 시 자동 해금) */}
              {report.input.menu === "lifetime" && (
                <div ref={sajuCardSectionRef} className="scroll-mt-20">
                  <ShareCardStudio
                    mode="saju"
                    report={report}
                    liveToday={liveToday}
                    isTodayCardLocked={false}
                    isSajuCardLocked={isSajuCardLocked}
                    walletCoins={walletCoins}
                    coinCost={coinCost}
                    syncVersion={collectionSyncKey}
                    onCollectionChange={() => setCollectionSyncKey((v) => v + 1)}
                    onUnlockTodayCard={handleUnlockTodayCard}
                    onUnlockSajuCard={handleUnlockByCoins}
                    onRedrawCard={onRedrawCard}
                    onOpenChargeModal={
                      onOpenChargeModal
                        ? () => onOpenChargeModal(1, "스페셜 달토 카드 뽑기")
                        : undefined
                    }
                  />
                </div>
              )}
            </div>
          )}

          {activeTab === "flow" && isAwaitingAiUnlock && (
            <section className="glass-card rounded-3xl p-6 sm:p-7 border border-violet-200/85 text-center space-y-3">
              <Sparkles className="w-7 h-7 text-[#6d42c7] mx-auto animate-spin" />
              <p className="font-serif text-base font-black text-[#261e3c]">
                달토 AI가 12개월 정밀 운세 흐름을 작성하고 있어요...
              </p>
              <p className="text-xs text-[#6a5f7d] leading-relaxed break-keep">
                월별 핵심 포인트와 실행 가이드를 불러오는 중이에요. 잠시만 기다려 주세요!
              </p>
            </section>
          )}

          {activeTab === "flow" && !isAwaitingAiUnlock && (
            (() => {
              const bestMonthObj = [...report.monthlyFlow].sort(
                (a, b) => b.score - a.score
              )[0];
              const worstMonthObj = [...report.monthlyFlow].sort(
                (a, b) => a.score - b.score
              )[0];
              const firstHalfAvg = Math.round(
                report.monthlyFlow
                  .slice(0, 6)
                  .reduce((sum, m) => sum + m.score, 0) / 6
              );
              const secondHalfAvg = Math.round(
                report.monthlyFlow
                  .slice(6)
                  .reduce((sum, m) => sum + m.score, 0) / 6
              );
              const quarters = [
                {
                  q: "1분기 (1~3월)",
                  months: report.monthlyFlow.slice(0, 3),
                  focus: "기반 점검 · 불필요한 지출·관계 정리기",
                },
                {
                  q: "2분기 (4~6월)",
                  months: report.monthlyFlow.slice(3, 6),
                  focus: "변동성 방어 후 반등 기회 포착기",
                },
                {
                  q: "3분기 (7~9월)",
                  months: report.monthlyFlow.slice(6, 9),
                  focus: "핵심 수익·인연 횡재수 집중 구간",
                },
                {
                  q: "4분기 (10~12월)",
                  months: report.monthlyFlow.slice(9, 12),
                  focus: "성과 결실 수확 및 자산 굳히기",
                },
              ];
              const selectedActionRule =
                activeMonthObj.score >= 82
                  ? "적극 확장 구간: 미뤄둔 협상·이직 지원·단가 인상과 새로운 제안을 과감히 실행하기 좋습니다."
                  : activeMonthObj.score <= 60
                  ? "리스크 방어 구간: 큰 금액 계약·동업·감정적 충돌을 피하고 현금 보유 및 체력 관리에 집중하세요."
                  : "내실 다지기 구간: 무리한 베팅보다 기존 업무 완성도를 높이고 다음 상승 월을 준비하기 좋습니다.";

              return (
                <div className="space-y-4">
                  {/* 무료 영역: 연간 요약 3카드 + 12개월 운세 흐름 막대 차트 */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                    <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200/80 p-3 sm:p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-1.5">
                      <div className="space-y-0.5">
                        <span className="text-xs font-extrabold text-[#047857] block">
                          최고 상승 월
                        </span>
                        <span className="text-xs text-emerald-900 font-semibold block">
                          {bestMonthObj.tag}
                        </span>
                      </div>
                      <strong className="text-sm sm:text-base font-black text-[#261e3c] shrink-0 tabular-nums">
                        {bestMonthObj.label} ({bestMonthObj.score}점)
                      </strong>
                    </div>
                    <div className="rounded-2xl bg-rose-50/90 border border-rose-200/80 p-3 sm:p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-1.5">
                      <div className="space-y-0.5">
                        <span className="text-xs font-extrabold text-[#be123c] block">
                          최대 주의 월
                        </span>
                        <span className="text-xs text-rose-900 font-semibold block">
                          {worstMonthObj.tag}
                        </span>
                      </div>
                      <strong className="text-sm sm:text-base font-black text-[#261e3c] shrink-0 tabular-nums">
                        {worstMonthObj.label} ({worstMonthObj.score}점)
                      </strong>
                    </div>
                    <div className="rounded-2xl bg-[#f3edf8] border border-[#e9dff2] p-3 sm:p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-1.5">
                      <div className="space-y-0.5">
                        <span className="text-xs font-extrabold text-[#4e3a8f] block">
                          상·하반기 흐름
                        </span>
                        <span className="text-xs text-[#4c435e] font-semibold block">
                          {secondHalfAvg >= firstHalfAvg
                            ? "하반기 상승세"
                            : "상반기 강세"}
                        </span>
                      </div>
                      <strong className="text-sm sm:text-base font-black text-[#261e3c] shrink-0 tabular-nums">
                        {firstHalfAvg} → {secondHalfAvg}점
                      </strong>
                    </div>
                  </div>

                  <MonthlyWaveChart
                    report={report}
                    selectedMonth={selectedMonth}
                    onSelectMonth={setSelectedMonth}
                    badgeText={paidPlan ? "월을 눌러 상세 보기" : "무료 공개 · 월을 눌러 확인"}
                    isPaid={Boolean(paidPlan)}
                    onRequireUnlock={handleUnlockByCoins}
                  />

                  {/* 부분유료 영역: 월별 상세 브리핑 · 분기별 요약 · 전체 타임라인 */}
                  <div
                    className={
                      !paidPlan
                        ? "relative rounded-3xl overflow-hidden min-h-[300px] max-h-[380px]"
                        : "space-y-4"
                    }
                  >
                    <div
                      className={
                        !paidPlan
                          ? "space-y-4 select-none pointer-events-none"
                          : "space-y-4"
                      }
                    >
                      <div className="rounded-2xl moonlight-atelier-bg text-white p-4 sm:p-5 text-left space-y-2 border border-violet-300/20">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-extrabold text-amber-300">
                            2027년 {activeMonthObj.label} · {activeMonthObj.tag}
                          </span>
                          <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-extrabold text-amber-200">
                            {activeMonthObj.score}점
                          </span>
                        </div>
                        <p className="text-xs text-slate-100 leading-relaxed">
                          {renderPreviewSafe(
                            activeMonthObj.note,
                            "월별 상세 해설은 전체 열기 후 공개됩니다."
                          )}
                        </p>
                        <p className="text-[11px] text-amber-200/95 bg-white/10 rounded-xl px-3 py-2 leading-relaxed">
                          💡 <strong>실행 가이드:</strong> {selectedActionRule}
                        </p>
                      </div>

                      <section className="glass-card rounded-3xl p-5 space-y-3 text-left">
                        <h3 className="font-serif text-sm sm:text-base font-black text-slate-900">
                          📆 2027년 분기별 핵심 흐름 요약
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {quarters.map((qt) => {
                            const avg = Math.round(
                              qt.months.reduce((s, m) => s + m.score, 0) /
                                qt.months.length
                            );
                            return (
                              <div
                                key={qt.q}
                                className="rounded-2xl bg-white/85 border border-violet-100/80 p-3 space-y-1"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <strong className="text-[#4c3787]">
                                    {qt.q}
                                  </strong>
                                  <span className="rounded-full bg-violet-100 text-violet-800 px-2 py-0.5 text-[10px] font-black">
                                    평균 {avg}점
                                  </span>
                                </div>
                                <p className="text-[11.5px] text-slate-600 leading-snug break-keep">
                                  {qt.focus}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </section>

                      <section className="glass-card rounded-3xl p-5 space-y-2.5 text-left">
                        <h3 className="font-serif text-sm sm:text-base font-black text-slate-900">
                          🗓️ 월별 상세 타임라인
                        </h3>
                        <div className="space-y-2">
                          {report.monthlyFlow.map((m) => (
                            <button
                              key={m.month}
                              type="button"
                              onClick={() => setSelectedMonth(m.month)}
                              className={`w-full text-left rounded-2xl p-3 border transition flex items-start justify-between gap-2.5 ${
                                m.month === selectedMonth
                                  ? "bg-violet-50/90 border-violet-300"
                                  : "bg-white/80 border-slate-200/70 hover:bg-white"
                              }`}
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-black text-slate-900">
                                    {m.label}
                                  </span>
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                    {m.tag}
                                  </span>
                                </div>
                                <p className="text-[11.5px] text-slate-600 leading-snug break-keep">
                                  {m.note}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-black ${
                                  m.score >= 85
                                    ? "bg-emerald-100 text-emerald-800"
                                    : m.score <= 55
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {m.score}점
                              </span>
                            </button>
                          ))}
                        </div>
                      </section>
                    </div>

                    {!paidPlan && (
                      <div className="absolute inset-x-0 bottom-0 top-[80px] z-10 flex flex-col justify-end p-4 sm:p-5 bg-gradient-to-b from-white/30 via-white/85 to-[#fdfaff]/95 backdrop-blur-[8px]">
                        <div className="rounded-2xl bg-white/95 border border-indigo-200/90 p-4 shadow-xl text-center space-y-2.5 max-w-md mx-auto w-full">
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 text-indigo-800 px-2.5 py-0.5 text-[10px] font-extrabold">
                            <Lock className="w-3 h-3" />
                            12개월 흐름 무료 · 월별 상세 풀이는 부분유료
                          </span>
                          <p className="text-xs sm:text-sm font-black text-slate-900 break-keep text-balance">
                            {preventKoreanWidow(
                              "월별 상세 조언 · 분기별 전략 · 전체 타임라인을 열어볼까요?"
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={handleUnlockByCoins}
                            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-md transition"
                          >
                            {walletCoins >= coinCost
                              ? `🥕 당근 ${coinCost}개로 월별 상세 풀이 전체 열기`
                              : `🥕 당근 충전하고 상세 풀이 열기 (${coinCost}개 필요)`}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          )}

          {activeTab === "today" && (
            <section className="glass-card rounded-3xl p-5 space-y-4 border border-amber-200/80 bg-gradient-to-br from-amber-50/75 via-white/90 to-orange-50/50 text-left">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-amber-700 text-xs font-extrabold">
                    <Sun className="w-4 h-4" />
                    <span>{liveToday.dateLabel}</span>
                  </div>
                  <h2 className="font-serif text-base sm:text-lg font-black text-slate-900 mt-0.5 break-keep text-balance">
                    오늘 일진 {liveToday.todayGanZhiHangul}({liveToday.todayGanZhiHanja}) ·{" "}
                    <span className="text-amber-700 inline-block">{liveToday.relationBadge}</span>
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] font-bold text-slate-500 block">
                    오늘 지수
                  </span>
                  <span className="text-2xl font-black text-slate-900">
                    {liveToday.score}점
                  </span>
                </div>
              </div>

              {(() => {
                const allSignals = [
                  { title: "재물", item: liveToday.signals.wealth },
                  { title: "연애·대인", item: liveToday.signals.love },
                  { title: "일·직장", item: liveToday.signals.work },
                  { title: "컨디션", item: liveToday.signals.condition },
                ] as const;

                return (
                  <div className="space-y-4">
                    {/* 오늘 일진 전체 100% 무료 공개 */}
                    <div className="rounded-2xl bg-white border border-amber-200/80 p-3.5 space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[10.5px] font-extrabold">
                          {todayStory.todayElementEmoji} 오늘 기운 상호작용 · {todayStory.scoreGradeLabel}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          “{todayStory.cardTitle}”
                        </span>
                      </div>
                      <p className="text-[13px] font-bold text-slate-900 leading-relaxed break-keep">
                        {todayStory.storyBody}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed break-keep border-t border-amber-100 pt-2">
                        “{liveToday.headline}”
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                        <div className="rounded-xl bg-[#eefbf5] border border-emerald-200/80 px-3 py-2 space-y-0.5">
                          <span className="text-[10.5px] font-extrabold text-emerald-800 block">
                            ✅ 오늘 꼭 체크할 행동
                          </span>
                          <p className="text-xs font-bold text-slate-800 leading-snug break-keep">
                            {todayStory.checkText}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#fff3f5] border border-rose-200/80 px-3 py-2 space-y-0.5">
                          <span className="text-[10.5px] font-extrabold text-rose-800 block">
                            ⚠️ 오늘 조심할 포인트
                          </span>
                          <p className="text-xs font-bold text-slate-800 leading-snug break-keep">
                            {todayStory.cautionText}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* 4대 운세 신호 카드 (무료) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {allSignals.map(({ title, item }) => (
                        <div
                          key={title}
                          className="rounded-2xl bg-white/95 border border-[#e9dff2] p-3.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#4c435e]">
                              {title}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${
                                item.tone === "good"
                                  ? "bg-[#ecfdf5] text-[#047857]"
                                  : item.tone === "caution"
                                  ? "bg-[#fff4e8] text-[#925b0c]"
                                  : "bg-[#fff1f2] text-[#be123c]"
                              }`}
                            >
                              {item.label}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#4c435e] leading-relaxed break-keep">
                            {item.summary}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2 text-[13px]">
                      <div className="rounded-xl bg-white/90 px-3.5 py-2.5 border border-[#e9dff2] flex gap-2.5">
                        <span className="shrink-0 font-extrabold text-[#925b0c]">오전</span>
                        <span className="text-[#4c435e] leading-relaxed">{liveToday.timeFlow.morning}</span>
                      </div>
                      <div className="rounded-xl bg-white/90 px-3.5 py-2.5 border border-[#e9dff2] flex gap-2.5">
                        <span className="shrink-0 font-extrabold text-[#c2410c]">오후</span>
                        <span className="text-[#4c435e] leading-relaxed">{liveToday.timeFlow.afternoon}</span>
                      </div>
                      <div className="rounded-xl bg-white/90 px-3.5 py-2.5 border border-[#e9dff2] flex gap-2.5">
                        <span className="shrink-0 font-extrabold text-[#4e3a8f]">밤</span>
                        <span className="text-[#4c435e] leading-relaxed">{liveToday.timeFlow.evening}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="rounded-xl moonlight-atelier-bg text-white px-3.5 py-3 flex items-center gap-2.5 border border-violet-300/20">
                        <Clock className="w-4 h-4 text-[#f7d78c] shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold text-[#f7d78c] block">
                            오늘의 행운 시간
                          </span>
                          <span className="text-xs sm:text-sm font-extrabold text-white">
                            {liveToday.luckyTime}
                          </span>
                        </div>
                      </div>
                      <div className="rounded-xl moonlight-atelier-bg text-white px-3.5 py-3 flex items-center gap-2.5 border border-violet-300/20">
                        <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold text-emerald-200 block">
                            오늘의 행운 방위
                          </span>
                          <span className="text-xs sm:text-sm font-extrabold text-white">
                            {liveToday.luckyDirection}
                          </span>
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#fff1f2] border border-rose-200/80 text-rose-950 px-3.5 py-3 space-y-0.5">
                        <span className="text-[11px] font-extrabold text-[#be123c] block">
                          오늘 피해야 할 행동
                        </span>
                        <span className="text-xs sm:text-sm font-bold block">
                          {liveToday.avoidAction}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

            </section>
          )}

          {activeTab === "core" && isAwaitingAiUnlock && (
            <section className="glass-card rounded-3xl p-6 sm:p-7 border border-violet-200/85 text-center space-y-3">
              <Sparkles className="w-7 h-7 text-[#6d42c7] mx-auto animate-spin" />
              <p className="font-serif text-base font-black text-[#261e3c]">
                달토 AI가 사주 원국 정밀 풀이를 작성하고 있어요...
              </p>
              <p className="text-xs text-[#6a5f7d] leading-relaxed break-keep">
                만세력 4기둥과 오행 균형 분석을 불러오는 중이에요. 잠시만 기다려 주세요!
              </p>
            </section>
          )}

          {activeTab === "core" && !isAwaitingAiUnlock && (
            <div
              className={
                !paidPlan
                  ? "relative rounded-3xl overflow-hidden max-h-[540px]"
                  : "space-y-4"
              }
            >
              <div
                className={
                  !paidPlan
                    ? "space-y-4 select-none pointer-events-none"
                    : "space-y-4"
                }
              >
                  {/* A. 나의 사주 자연 물상 풀이 */}
                  <section className="glass-card rounded-3xl p-5 space-y-3 border border-[#6d42c7]/25 text-left">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10.5px] font-extrabold">
                        {nature.stemEmoji} 나의 사주 물상 풀이
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        {nature.dominantNameKo} {nature.dominantPct}% 강세
                      </span>
                    </div>
                    <h2 className="font-serif text-base sm:text-lg font-black text-slate-900 leading-snug break-keep text-balance">
                      {report.input.name}님은{" "}
                      <span className="text-[#5c489b]">‘{nature.stemObjectName}’</span>
                      &nbsp;사주예요
                    </h2>
                    <p className="text-[13px] text-slate-700 leading-relaxed break-keep">
                      {nature.metaphorDesc}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/80 p-3 space-y-1">
                        <p className="text-[11px] font-extrabold text-emerald-800">
                          ✨ 타고난 강점
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed break-keep">
                          {nature.strengthNote}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-amber-50/80 border border-amber-200/80 p-3 space-y-1">
                        <p className="text-[11px] font-extrabold text-amber-800">
                          ⚠️ 넘칠 때 주의할 점
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed break-keep">
                          {nature.cautionNote}
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* B. 만세력 4기둥 & 오행 비율 + 기둥별 상세 사주 풀이 */}
                  <section className="glass-card rounded-3xl p-5 space-y-4 text-left">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h2 className="font-serif text-base font-black text-slate-900">
                        만세력 사주 원국 &amp; 오행 비율
                      </h2>
                      <div className="flex flex-wrap gap-1">
                        {report.hashtags.map((tag) => (
                          <span
                            key={tag}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center">
                      {report.pillars.map((p) => {
                        const pillarBadge = ELEMENT_BADGE_STYLES[p.stemElement];
                        return (
                          <div
                            key={p.label}
                            className={`rounded-2xl py-2.5 px-1 shadow-xs ${pillarBadge.soft}`}
                          >
                            <span className="block text-[10px] font-bold opacity-80">
                              {p.label}
                            </span>
                            <span className="block font-serif text-lg font-extrabold mt-0.5">
                              {p.hanja}
                            </span>
                            <span className="block text-[11px] font-bold opacity-90">
                              {p.hangul}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center bg-white/60 rounded-2xl p-3.5 border border-white">
                      <div className="sm:col-span-5 flex justify-center">
                        <FiveElementRadarSvg
                          elements={report.elements}
                          strokeColor={theme.goldPrimary}
                          fillColor={`${theme.goldPrimary}40`}
                          className="w-36 h-36"
                        />
                      </div>
                      <div className="sm:col-span-7 space-y-2">
                        {report.elements.map((el) => {
                          const elTheme = ELEMENT_THEMES[el.key];
                          return (
                            <div key={el.key} className="flex items-center gap-2">
                              <span className="w-12 text-[11px] font-bold text-slate-700 shrink-0">
                                {el.nameKo}
                              </span>
                              <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                                <div
                                  style={{ width: `${Math.max(6, el.percentage)}%` }}
                                  className={`h-full rounded-full bg-gradient-to-r ${elTheme.barColor}`}
                                />
                              </div>
                              <span className="w-8 text-right text-[11px] font-extrabold text-slate-800">
                                {el.percentage}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 5원소별 내 사주에서의 실제 역할 */}
                    <div className="space-y-1.5">
                      <p className="text-xs font-black text-slate-900">
                        🌈 오행 균형 &amp; 5원소별 내 사주 역할
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {report.elements.map((el) => {
                          const elBadge = ELEMENT_BADGE_STYLES[el.key];
                          return (
                            <div
                              key={el.key}
                              className="rounded-xl bg-white/85 border border-slate-200/75 px-3 py-2 space-y-0.5"
                            >
                              <div className="flex items-center justify-between text-[11px] font-extrabold">
                                <span className="text-slate-900">
                                  {el.nameKo}({el.hanja})
                                </span>
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${elBadge.soft}`}>
                                  {el.percentage}%
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 leading-snug break-keep">
                                {nature.elementRoleNotes[el.key]}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 기둥별 쉬운 사주풀이 */}
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-black text-slate-900">
                        📜 내 사주 4기둥 한눈에 풀어보기
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {nature.pillarReadings.map((pr) => (
                          <div
                            key={pr.label}
                            className="rounded-2xl bg-white/85 border border-violet-100/80 p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-[11px] font-extrabold text-[#4c3787]">
                                {pr.roleTitle}
                              </span>
                              <span className="rounded-md bg-violet-50 border border-violet-100 px-1.5 py-0.5 text-[10px] font-serif font-black text-slate-800 shrink-0">
                                {pr.hanja}({pr.hangul})
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed break-keep">
                              {pr.summary}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>

                  {/* C. 부족한 기운 보완 & 개운 사물 처방전 */}
                  <section className="glass-card rounded-3xl p-5 space-y-3 border border-orange-200/90 text-left">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 text-orange-800 px-2.5 py-0.5 text-[10.5px] font-extrabold">
                        {nature.missingEmoji} 부족한 {nature.missingShortKo} 보완 처방
                      </span>
                      <span className="text-[11px] font-bold text-rose-600">
                        현재 {nature.missingNameKo} {nature.missingPct}%
                      </span>
                    </div>
                    <h3 className="font-serif text-base font-black text-slate-900 leading-snug break-keep text-balance">
                      {preventKoreanWidow(nature.balanceStory)}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="rounded-2xl bg-[#fff4e8] border border-orange-200/70 p-3 space-y-0.5">
                        <span className="text-[10.5px] font-bold text-orange-700 block">
                          🎨 보완 컬러
                        </span>
                        <strong className="text-xs font-black text-slate-900 break-keep">
                          {nature.missingColorShort}
                        </strong>
                      </div>
                      <div className="rounded-2xl bg-[#fff5f8] border border-rose-200/70 p-3 space-y-0.5">
                        <span className="text-[10.5px] font-bold text-rose-700 block">
                          🔢 행운 숫자
                        </span>
                        <strong className="text-xs font-black text-slate-900">
                          {nature.missingNumbers}
                        </strong>
                      </div>
                      <div className="rounded-2xl bg-[#f5f3ff] border border-violet-200/70 p-3 space-y-0.5">
                        <span className="text-[10.5px] font-bold text-violet-700 block">
                          🎒 지닐 사물
                        </span>
                        <strong className="text-xs font-black text-slate-900 break-keep">
                          {nature.missingCarryShort}
                        </strong>
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white/90 border border-orange-100 p-3.5 text-xs text-slate-700 leading-relaxed break-keep">
                      <strong className="text-slate-900">💡 달토의 일상 개운 팁:</strong>{" "}
                      {nature.carryAdviceLong}
                    </div>
                  </section>

                  {/* D. 타고난 본성 & 2027년 핵심 해석 */}
                  <section className="glass-card rounded-3xl p-5 space-y-2.5 text-left">
                    <h3 className="font-serif text-sm sm:text-base font-black text-slate-900">
                      🧭 {report.input.name}님의 타고난 기질 종합 풀이
                    </h3>
                    <p className="text-[13.5px] sm:text-sm text-[#4c435e] leading-[1.75] break-keep">
                      {report.coreFactReport.temperament}
                    </p>
                    <p className="rounded-xl bg-white/90 border border-[#e9dff2] px-3.5 py-2.5 text-[13px] font-semibold text-[#4c435e] leading-[1.7] break-keep">
                      {report.elementDiagnosis}
                    </p>
                  </section>
              </div>
              {!paidPlan && (
                <div className="absolute inset-x-0 top-[190px] bottom-0 z-10 flex flex-col justify-end p-4 sm:p-5 bg-gradient-to-b from-white/5 via-white/80 to-[#fdfaff]/95 backdrop-blur-[7px]">
                  <div className="rounded-2xl bg-white/95 border border-violet-200/90 p-4 shadow-xl text-center space-y-2.5 max-w-md mx-auto w-full">
                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10px] font-extrabold">
                      <Lock className="w-3 h-3" />
                      앞부분 30% 무료 미리보기 · 나머지 70% 잠금
                    </span>
                    <p className="text-xs sm:text-sm font-black text-slate-900 break-keep text-balance">
                      {preventKoreanWidow(
                        "사주 원국 4기둥 · 오행 균형 · 부족 오행 개운 처방까지 전체 열기"
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={handleUnlockByCoins}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-md transition"
                    >
                      {walletCoins >= coinCost
                        ? `🥕 당근 ${coinCost}개로 나머지 70% 전체 열기`
                        : `🥕 당근 충전하고 전체 열기 (${coinCost}개 필요)`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      <div className="flex flex-col items-center gap-3 pt-4 pb-6">
        <p className="text-[11px] text-slate-400 text-center px-4 break-keep text-balance">
          ※ 본 서비스는 자정(00:00) 기준으로 일주를 변경하며, 출생 지역({report.input.birthRegion || "서울"})에 따른 진태양시 보정이 적용됩니다.
        </p>
        <p className="text-[10.5px] text-slate-400 text-center px-4 max-w-xl leading-relaxed break-keep">
          {LEGAL_NOTICES.aiDisclosureShort} {LEGAL_NOTICES.fortuneDisclaimerShort}
        </p>
        <p className="text-[11px] font-medium text-slate-500 text-center px-4 break-keep text-balance">
          990원 기본사주 · 2027 신년운세 · 연애·궁합 · 10년 대운 · 재물·직업·시험운
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {report.input.menu === "compatibility" && onOpenNewCompat && (
            <button
              type="button"
              onClick={onOpenNewCompat}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-110 active:scale-[0.98] px-5 py-2.5 text-xs font-extrabold text-white ring-2 ring-white/85 shadow-[0_8px_20px_rgba(109,66,199,0.28)] transition whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>다른 상대 궁합 보기</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-90" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (onGoDeepTab) {
                onGoDeepTab();
              } else {
                onResetHome();
              }
              if (typeof window !== "undefined") {
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            className="glass-card group inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-[#5c489b] hover:text-[#3d2c70] hover:bg-white/90 transition-all shadow-sm hover:shadow active:scale-[0.98]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#8b5cf6] transition-transform duration-300 group-hover:-rotate-45" />
            <span>정밀 사주 8종 보기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
