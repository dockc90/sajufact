"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  Check,
  Clock,
  Coins,
  Compass,
  Copy,
  FolderOpen,
  Heart,
  Link2,
  Lock,
  MessageCircle,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  TrendingUp,
} from "lucide-react";
import {
  ELEMENT_THEMES,
  MENU_ITEMS,
  buildCompatibilityReport,
  calculateTodayFortune,
  toShortCardFact,
} from "@/lib/saju-engine";
import { buildNatureStory, buildTodayCardStory } from "@/lib/nature-story";
import type { MenuCategory, PaymentPlan, SajuReport } from "@/lib/saju-types";
import { upsertLocalArchive } from "./ArchiveModal";
import { PaymentModal } from "./PaymentModal";
import { ShareCardStudio } from "./ShareCardStudio";
import { FiveElementRadarSvg, TalismanSealSvg } from "./OrientalArtSvg";

interface ResultViewProps {
  initialReport: SajuReport;
  initialPaidPlan?: PaymentPlan | null;
  initialTodayCardUnlocked?: boolean;
  initialTab?: MainTab;
  initialPhone?: string;
  isInvitedFriendMode?: boolean;
  walletCoins?: number;
  freeChatTickets?: number;
  onUnlockWithCoins?: (reportId: string, coinCost: number) => boolean;
  onTodayCardUnlocked?: (reportId: string) => void;
  onRedrawCard?: (kind: "today" | "saju", cost?: number) => boolean;
  onOpenChargeModal?: () => void;
  onOpenChat?: (contextText?: string) => void;
  onPaidPlanChange?: (plan: PaymentPlan, phone?: string) => void;
  onOpenArchive?: () => void;
  onOpenNewCompat?: () => void;
  onResetHome: () => void;
}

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
  initialTodayCardUnlocked = false,
  initialTab,
  initialPhone = "",
  isInvitedFriendMode = false,
  walletCoins = 1,
  freeChatTickets = 0,
  onUnlockWithCoins,
  onTodayCardUnlocked,
  onRedrawCard,
  onOpenChargeModal,
  onOpenChat,
  onPaidPlanChange,
  onOpenArchive,
  onOpenNewCompat,
  onResetHome,
}: ResultViewProps) {
  const [report, setReport] = useState<SajuReport>(initialReport);
  const [paidPlan, setPaidPlan] = useState<PaymentPlan | null>(initialPaidPlan);
  const [todayCardUnlocked, setTodayCardUnlocked] = useState<boolean>(
    Boolean(initialTodayCardUnlocked)
  );
  const [keeperPhone, setKeeperPhone] = useState<string>(initialPhone);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [modalInitialPlan, setModalInitialPlan] = useState<PaymentPlan>("allinone");
  const [collectionSyncKey, setCollectionSyncKey] = useState(0);

  useEffect(() => {
    setPaidPlan(initialPaidPlan);
  }, [initialPaidPlan]);

  useEffect(() => {
    setTodayCardUnlocked(Boolean(initialTodayCardUnlocked));
  }, [initialTodayCardUnlocked]);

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

  const activeTab: MainTab =
    initialTab ?? (report.input.menu === "today" ? "today" : "deep");
  const [deepSubTab, setDeepSubTab] = useState<DeepSubTab>(getInitialSubTab);
  const [selectedMonth, setSelectedMonth] = useState<number>(4);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [extraPartnerName, setExtraPartnerName] = useState("");
  const [extraPartnerBirth, setExtraPartnerBirth] = useState("1995-08-20");

  const theme = ELEMENT_THEMES[report.dominantElement];
  const nature = buildNatureStory(report);
  const activeMenuMeta =
    MENU_ITEMS.find((m) => m.id === report.input.menu) ?? MENU_ITEMS[1];
  const coinCost = Math.max(1, activeMenuMeta.coinCost || 1);

  const liveToday =
    report.todayReport ??
    calculateTodayFortune(
      report.input,
      report.dayMasterHanja,
      report.dayBranchHanja || "午",
      report.weakestElement
    );
  const todayStory = buildTodayCardStory(report, liveToday);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2800);
  };

  const openPayModal = (plan: PaymentPlan) => {
    setModalInitialPlan(plan);
    setPayModalOpen(true);
  };

  const getTodayKstDateKey = (): string => {
    const kst = new Date(Date.now() + 9 * 3600000);
    return `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(
      2,
      "0"
    )}-${String(kst.getUTCDate()).padStart(2, "0")}`;
  };

  const handleUnlockTodayCard = () => {
    if (!onUnlockWithCoins) {
      openPayModal("single");
      return;
    }
    const todayKey = getTodayKstDateKey();
    const unlocked = onUnlockWithCoins(`today_card_${todayKey}_${report.id}`, 1);
    if (!unlocked) {
      onOpenChargeModal?.();
      return;
    }
    setTodayCardUnlocked(true);
    onTodayCardUnlocked?.(report.id);
    upsertLocalArchive(report, paidPlan, keeperPhone || undefined);
    showToast(
      "🥕 당근 1개로 오늘의 행운카드가 열렸습니다! (내 보관함에 무료 평생 보관됨)"
    );
  };

  const handleUnlockByCoins = () => {
    if (!onUnlockWithCoins) {
      openPayModal("allinone");
      return;
    }
    // 오늘의 행운카드(무료 진입) 화면에서 열 때는 별도 unlock 키로 당근 차감 강제
    const unlockKey =
      report.input.menu === "today" ? `unlock_today_${report.id}` : report.id;
    const unlocked = onUnlockWithCoins(unlockKey, coinCost);
    if (!unlocked) {
      onOpenChargeModal?.();
      return;
    }
    setPaidPlan("allinone");
    onPaidPlanChange?.("allinone", keeperPhone || undefined);
    upsertLocalArchive(report, "allinone", keeperPhone || undefined);
    void fetch("/api/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: report.id,
        paidPlan: "allinone",
        keeperPhone: keeperPhone || null,
        report,
      }),
    }).catch(() => {});
    showToast(
      report.input.menu === "lifetime"
        ? `🥕 당근 ${coinCost}개로 전체 리포트 & 달토 사주 카드가 열렸습니다!`
        : `🥕 당근 ${coinCost}개로 전체 정밀 리포트가 열렸습니다!`
    );
  };

  const handlePaymentComplete = (
    plan: PaymentPlan,
    phone?: string,
    paidAmount?: 990 | 1910 | 2900,
    payMethod?: "kakao" | "toss" | "naver" | "card"
  ) => {
    setPaidPlan(plan);
    if (phone) setKeeperPhone(phone);
    setPayModalOpen(false);
    onPaidPlanChange?.(plan, phone);

    const nextPhone = phone || keeperPhone || undefined;
    upsertLocalArchive(report, plan, nextPhone);
    try {
      localStorage.setItem(
        `sajufact_report_${report.id}`,
        JSON.stringify({ report, plan, phone: nextPhone })
      );
    } catch {
      // ignore storage quota
    }

    const amount: 990 | 1910 | 2900 =
      paidAmount ?? (plan === "allinone" ? 2900 : 990);
    void fetch("/api/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: report.id,
        paidPlan: plan,
        keeperPhone: nextPhone ?? null,
        report,
        payment: {
          plan,
          amount,
          payMethod: payMethod ?? "kakao",
          merchantUid: `sf-${report.id}-${Date.now()}`,
        },
      }),
    }).catch(() => {});

    showToast(
      amount === 1910
        ? "차액 1,910원 결제로 올인원 업그레이드가 완료되었습니다!"
        : "전체 리포트 잠금이 해제되었습니다!"
    );
  };

  const handleCopyInviteLink = async () => {
    const base =
      typeof window !== "undefined" ? window.location.origin : "https://daltosaju.com";
    const url = `${base}/?inviter=${encodeURIComponent(
      report.input.name
    )}&inviterBirth=${encodeURIComponent(report.input.birthDate)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("궁합 초대 링크가 복사되었습니다!");
    } catch {
      showToast(`초대 링크: ${url}`);
    }
  };

  const handleCopyPermanentUrl = async () => {
    const base =
      typeof window !== "undefined" ? window.location.origin : "https://daltosaju.com";
    const url = `${base}/?saved=${encodeURIComponent(report.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("평생 보관 URL이 클립보드에 복사되었습니다.");
    } catch {
      showToast("결과가 안전하게 보관되었습니다.");
    }
  };

  const handleRunCompatWithCoins = () => {
    const cleanPartner = extraPartnerName.trim();
    if (!cleanPartner) {
      showToast("상대방 이름을 입력해 주세요.");
      return;
    }
    if (walletCoins < 1) {
      showToast("🥕 당근 1개가 필요해요! 충전 후 인연 궁합을 스캔해 보세요.");
      onOpenChargeModal?.();
      return;
    }
    const compatKey = `compat-${report.id}-${cleanPartner}-${extraPartnerBirth}`;
    if (onUnlockWithCoins) {
      const ok = onUnlockWithCoins(compatKey, 1);
      if (!ok) {
        onOpenChargeModal?.();
        return;
      }
    }
    const compat = buildCompatibilityReport(
      report.input.name,
      report.input.birthDate,
      cleanPartner,
      extraPartnerBirth,
      report.dominantElement
    );
    const nextReport = { ...report, compatibility: compat };
    setReport(nextReport);
    upsertLocalArchive(nextReport, paidPlan, keeperPhone || undefined);
    setDeepSubTab("compat");
    showToast(`🥕 당근 1개로 ${compat.partnerName}님과의 오행 보완 궁합 스캔 완료!`);
  };

  const activeMonthObj =
    report.monthlyFlow.find((m) => m.month === selectedMonth) ??
    report.monthlyFlow[3];
  const rawShortFact = toShortCardFact(report.oneLineFact, 56);
  const shortSummaryFact =
    !paidPlan && report.input.menu === "compatibility"
      ? rawShortFact.replace(/\d+점/g, "??점")
      : rawShortFact;
  const dayPillarLabel = `${report.dayMasterHangul}${report.dayBranchHangul ?? ""}(${report.dayMasterHanja}${report.dayBranchHanja ?? ""})`;
  const safeSubHook =
    !paidPlan && report.input.menu !== "today"
      ? report.subHook.split(dayPillarLabel).join(nature.stemShortName)
      : report.subHook;
  const primarySubTab = getInitialSubTab();
  const isPrimarySubTab = deepSubTab === primarySubTab;
  const previewSnippet =
    report.input.menu === "daeun" && report.daeunReport
      ? report.daeunReport.headline
      : report.input.menu === "yeonun" && report.yeonunReport
      ? report.yeonunReport.headline
      : report.input.menu === "taekil" && report.taekilReport
      ? report.taekilReport.headline
      : report.input.menu === "exam" && report.examReport
      ? report.examReport.headline
      : report.input.menu === "love" && report.loveReport
      ? report.loveReport.patternTitle
      : report.criticalMistake2027.detail.slice(0, 75) + "…";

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
        <div className="flex items-center gap-2">
          {onOpenArchive && (
            <button
              type="button"
              onClick={onOpenArchive}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/85 border border-slate-200 text-xs font-bold text-slate-700 hover:bg-white transition whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
              내 보관함
            </button>
          )}
        </div>
      </div>

      {/* 토스트 알림 */}
      {toastMsg && (
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="sticky top-16 z-40 rounded-2xl bg-slate-900 text-white text-xs font-bold px-4 py-3 shadow-xl flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </motion.div>
      )}

      {/* 반응형 2단 그리드 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
        <div className="lg:col-span-7 space-y-4">
          {/* ① 상단 히어로 요약 카드 */}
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
              {report.input.menu === "compatibility" && onOpenNewCompat && (
                <button
                  type="button"
                  onClick={onOpenNewCompat}
                  className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-500 to-pink-500 hover:brightness-105 text-white px-3 py-1 text-[11px] font-extrabold shadow-xs transition whitespace-nowrap"
                >
                  💕 다른 상대 궁합 보기 · 🥕 1
                </button>
              )}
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
                  <h1 className="font-serif text-lg sm:text-xl font-black text-slate-900 leading-snug break-keep text-balance pt-0.5">
                    “{report.compatibility.gradeLabel}”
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
                  <h1 className="font-serif text-lg sm:text-xl font-black text-slate-900 leading-snug break-keep text-balance">
                    “{shortSummaryFact}”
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
                      ? "전체 풀이 · 전용 사주 카드 한 번에 열기"
                      : "나머지 70% 전체 정밀 풀이 한 번에 열기"}
                  </span>
                </span>
                <span className="text-[10.5px] font-black text-orange-600 shrink-0 whitespace-nowrap">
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
                  {paidPlan ? (
                    <span className="text-2xl font-black text-rose-600 shrink-0">
                      {report.compatibility.score}점
                    </span>
                  ) : (
                    <span className="rounded-full bg-rose-100 border border-rose-200 px-2.5 py-1 text-xs font-black text-rose-700 shrink-0">
                      🔒 ??점
                    </span>
                  )}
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
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white px-2.5 py-1 text-[10px] font-extrabold whitespace-nowrap">
                  {freeChatTickets > 0
                    ? `🎫 무료 수다권 ${freeChatTickets}장`
                    : "질문하기 →"}
                </span>
              </button>
            )}
          </section>

          {/* ③ 탭별 콘텐츠 영역 */}
          {activeTab === "deep" && (
            <div className="space-y-4">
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
                    aria-hidden={!paidPlan ? true : undefined}
                    className={
                      !paidPlan ? "space-y-3 select-none pointer-events-none" : "space-y-3"
                    }
                  >

                  {deepSubTab === "daeun" && report.daeunReport && (
                    <section className="glass-card rounded-3xl p-5 space-y-3.5 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900">
                        🌌 인생 10년 대운 흐름 · 황금기 {report.daeunReport.goldenAge}
                      </h3>
                      <p className="text-xs font-semibold text-amber-900 bg-amber-50 p-3 rounded-xl border border-amber-200 leading-relaxed">
                        {report.daeunReport.headline}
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
                                {d.keyword} {d.score}점
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {d.summary}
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
                          {nature.missingCarryShort}와 숫자 {nature.missingNumbers} 루틴으로 미리 채워 두세요.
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
                      <h3 className="font-serif text-base font-black text-slate-900 flex items-center gap-1.5">
                        <CalendarCheck className="w-4 h-4 text-emerald-600" />
                        중요 계약·이직·연애 대박 길일
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{report.taekilReport.headline}</p>
                      <div className="space-y-2.5">
                        {report.taekilReport.recommendedDates.map((item) => (
                          <div
                            key={item.dateLabel}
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
                              {item.reason}
                            </p>
                          </div>
                        ))}
                      </div>
                      <p className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-900">
                        ⚠️ 피할 날: {report.taekilReport.avoidDatesNote}
                      </p>
                      <div className="rounded-2xl bg-white/90 border border-emerald-200/80 p-3.5 space-y-1 text-xs">
                        <p className="font-extrabold text-emerald-800">
                          📋 길일 당일 실행 체크리스트
                        </p>
                        <p className="text-slate-700 leading-relaxed break-keep">
                          길일 당일에는 {nature.missingColorShort} 컬러 포인트나 {nature.missingCarryShort}을 몸에 지니고, 가장 좋은 시간({liveToday.luckyTime})에 첫 메일·계약·고백 메시지를 보내면 운의 체결력이 배가됩니다.
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white/95 border border-emerald-100 p-4 space-y-2 text-xs">
                        <p className="font-extrabold text-slate-900">
                          ⏰ 목적별 길일 실전 활용 가이드
                        </p>
                        <ul className="space-y-1.5 text-slate-700 leading-relaxed break-keep">
                          <li>• <strong className="text-emerald-800">계약·이직·협상:</strong> 서명·이력서 제출은 오전에 초안을 정리하고 {liveToday.luckyTime}에 최종 발송하면 유리한 조건을 이끌어냅니다.</li>
                          <li>• <strong className="text-rose-700">고백·만남·연락:</strong> {liveToday.luckyDirection} 방향의 밝은 공간이나 산책 코스에서 먼저 가볍게 말을 꺼내면 호감도가 높아집니다.</li>
                          <li>• <strong className="text-indigo-700">금전·결제·큰 지출:</strong> 피할 날에는 계약금 이체를 하루 미루고, 길일에 맞춰 결제·청약을 진행하는 것이 안전합니다.</li>
                        </ul>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "love" && report.loveReport && (
                    <section className="glass-card rounded-3xl p-5 border-l-4 border-l-pink-500 space-y-3 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900">
                        💘 {report.loveReport.patternTitle}
                      </h3>
                      <p className="text-[13px] text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">✨ 끌리는 포인트:</strong>{" "}
                        {report.loveReport.attractionTrigger}
                      </p>
                      <p className="text-[13px] text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">📅 도화 타이밍:</strong>{" "}
                        {report.loveReport.goldenTiming}
                      </p>
                      <div className="rounded-xl bg-pink-50 border border-pink-200 p-3 text-xs font-bold text-rose-900 leading-relaxed">
                        💌 달토의 연애 처방: {report.loveReport.lovePrescription}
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
                            <p>밀당보다 솔직한 호감 표현이 승률이 높아요. {report.loveReport.goldenTiming}에 먼저 가벼운 약속을 제안해 보세요.</p>
                          </div>
                          <div className="rounded-xl bg-amber-50/70 p-3 space-y-0.5">
                            <span className="font-extrabold text-amber-800 block">💑 연애 중 · 장기</span>
                            <p>서운함을 혼자 삭이지 말고 짧게라도 바로 표현해야 오해가 쌓이지 않습니다. 주 1회 둘만의 산책 데이트가 특효약이에요.</p>
                          </div>
                        </div>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "exam" && report.examReport && (
                    <section className="glass-card rounded-3xl p-5 border-l-4 border-l-sky-500 space-y-3.5 text-left">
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
                        {report.examReport.headline}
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
                            {report.examReport.bestExamMonths}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-rose-50/90 border border-rose-200/80 p-3.5 space-y-1 text-xs">
                        <p className="font-extrabold text-rose-800">
                          ⚠️ 시험 직전·당일 꼭 피할 실수 함정
                        </p>
                        <p className="text-slate-700 leading-relaxed break-keep">
                          {report.examReport.cautionTrap}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-violet-50/85 border border-violet-200/80 p-3.5 space-y-1 text-xs">
                        <p className="font-extrabold text-[#4c3787]">
                          🧭 집중력·운기 끌어올리는 개운 공부 환경
                        </p>
                        <p className="text-slate-700 leading-relaxed break-keep">
                          {report.examReport.luckyStudySetup}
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
                      <section className="glass-card rounded-3xl p-5 border-l-4 border-l-rose-500 space-y-3 text-left">
                        <div className="flex items-center gap-1.5 text-rose-700 text-xs font-extrabold">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{report.criticalMistake2027.dangerMonth} 주의보</span>
                        </div>
                        <h3 className="font-serif text-base font-black text-slate-900">
                          {report.criticalMistake2027.title}
                        </h3>
                        <p className="text-[13px] text-slate-700 leading-relaxed">
                          {report.criticalMistake2027.detail}
                        </p>
                        <div className="rounded-xl bg-rose-50 border border-rose-200/80 p-3 text-xs font-bold text-rose-900 leading-relaxed">
                          💡 {report.criticalMistake2027.actionRule}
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

                      <section className="glass-card rounded-3xl p-5 border-l-4 border-l-emerald-500 space-y-3 text-left">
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
                    </div>
                  )}

                  {deepSubTab === "temperament" && (
                    <section className="glass-card rounded-3xl p-5 space-y-3 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900 flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-amber-600" />
                        타고난 본성 · 소비 습관 · 인간관계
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

                  {deepSubTab === "health" && (
                    <section className="glass-card rounded-3xl p-5 border-l-4 border-l-teal-500 space-y-3 text-left">
                      <h3 className="font-serif text-base font-black text-slate-900 flex items-center gap-1.5">
                        <Activity className="w-4 h-4 text-teal-600" />
                        오행 체질 &amp; 2027 건강·번아웃 진단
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
                    <section className="glass-card rounded-3xl p-5 border-l-4 border-l-pink-500 space-y-4 text-left">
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
                          {paidPlan ? `${report.compatibility.score}점` : "🔒 ??점"}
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
                              <div className="rounded-2xl bg-gradient-to-br from-violet-50/90 to-pink-50/70 border border-violet-200/80 p-3.5 space-y-1.5">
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
                            <li>• <strong className="text-rose-700">호감도 급상승 한마디:</strong> {report.compatibility.partnerElementKo ?? "상대방"} 기운은 결과보다 과정을 알아줄 때 마음이 열립니다. &ldquo;네가 신경 써준 거 다 알아, 고마워&rdquo;라고 구체적으로 말해보세요.</li>
                            <li>• <strong className="text-violet-700">가장 빠른 화해 시그널:</strong> 어색해졌을 땐 긴 변명보다 상대가 좋아하는 간식·음료를 건네며 &ldquo;우리 잠깐 바람 쐴까?&rdquo;라고 먼저 손을 내미는 게 가장 효과적입니다.</li>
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
                              <div className="grid grid-cols-3 gap-2 text-left">
                                <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200/80 p-3 space-y-0.5">
                                  <span className="text-[10px] font-extrabold text-emerald-700 block">
                                    🚀 최고 상승 월
                                  </span>
                                  <strong className="text-sm font-black text-slate-900 block">
                                    {bestMonthObj.label} ({bestMonthObj.score}점)
                                  </strong>
                                  <span className="text-[10px] text-emerald-800 font-semibold block truncate">
                                    {bestMonthObj.tag}
                                  </span>
                                </div>
                                <div className="rounded-2xl bg-rose-50/90 border border-rose-200/80 p-3 space-y-0.5">
                                  <span className="text-[10px] font-extrabold text-rose-700 block">
                                    ⚠️ 최대 주의 월
                                  </span>
                                  <strong className="text-sm font-black text-slate-900 block">
                                    {worstMonthObj.label} ({worstMonthObj.score}점)
                                  </strong>
                                  <span className="text-[10px] text-rose-800 font-semibold block truncate">
                                    {worstMonthObj.tag}
                                  </span>
                                </div>
                                <div className="rounded-2xl bg-violet-50/90 border border-violet-200/80 p-3 space-y-0.5">
                                  <span className="text-[10px] font-extrabold text-violet-700 block">
                                    📊 상·하반기 흐름
                                  </span>
                                  <strong className="text-sm font-black text-slate-900 block">
                                    {firstHalfAvg} → {secondHalfAvg}점
                                  </strong>
                                  <span className="text-[10px] text-violet-800 font-semibold block">
                                    {secondHalfAvg >= firstHalfAvg
                                      ? "하반기 상승세"
                                      : "상반기 강세"}
                                  </span>
                                </div>
                              </div>

                              {/* 12개월 막대 차트 + 선택 월 심층 브리핑 */}
                              <section className="glass-card rounded-3xl p-5 space-y-3 text-left">
                                <div className="flex items-center justify-between">
                                  <h3 className="font-serif text-base font-black text-slate-900 flex items-center gap-1.5">
                                    <TrendingUp className="w-4 h-4 text-indigo-600" />
                                    2027년 12개월 운세 흐름
                                  </h3>
                                  <span className="text-[11px] text-slate-500">
                                    월을 클릭해 상세 보기
                                  </span>
                                </div>

                                <div className="grid grid-cols-12 gap-1.5 items-end h-28 pt-3 pb-1 px-1 bg-white/60 rounded-2xl border border-white">
                                  {report.monthlyFlow.map((m) => {
                                    const isSelected = m.month === selectedMonth;
                                    const barColor =
                                      m.score >= 85
                                        ? "bg-emerald-500"
                                        : m.score <= 55
                                        ? "bg-rose-500"
                                        : "bg-slate-800";
                                    return (
                                      <button
                                        key={m.month}
                                        type="button"
                                        onClick={() => setSelectedMonth(m.month)}
                                        className="flex flex-col items-center justify-end h-full"
                                      >
                                        <span className="text-[9px] font-bold text-slate-600 mb-0.5">
                                          {m.score}
                                        </span>
                                        <div
                                          style={{ height: `${Math.max(18, m.score * 0.72)}%` }}
                                          className={`w-full rounded-t-md transition-all ${barColor} ${
                                            isSelected ? "ring-2 ring-amber-400" : "opacity-80"
                                          }`}
                                        />
                                        <span className="text-[10px] mt-1 font-bold text-slate-700">
                                          {m.month}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>

                                <div className="rounded-2xl bg-slate-900 text-white p-4 text-left space-y-2">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-extrabold text-amber-300">
                                      2027년 {activeMonthObj.label} · {activeMonthObj.tag}
                                    </span>
                                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-extrabold text-amber-200">
                                      {activeMonthObj.score}점
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-100 leading-relaxed">
                                    {activeMonthObj.note}
                                  </p>
                                  <p className="text-[11px] text-amber-200/95 bg-white/10 rounded-xl px-3 py-2 leading-relaxed">
                                    💡 <strong>실행 가이드:</strong> {selectedActionRule}
                                  </p>
                                </div>
                              </section>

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
                          <section className="rounded-3xl p-5 bg-gradient-to-br from-slate-900 via-[#1f1c38] to-slate-900 text-white shadow-xl border border-amber-300/30 space-y-3.5 text-left">
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-[10px] font-bold tracking-widest text-amber-300 uppercase">
                                  CUSTOM TALISMAN · {nature.missingNameKo} 보완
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
                            <p className="text-xs text-slate-200 leading-relaxed bg-white/10 rounded-2xl p-3">
                              부족한{" "}
                              <strong className="text-amber-300">
                                {report.talisman.missingElementKo} ({nature.missingPct}%)
                              </strong>{" "}
                              기운을 채워 {report.talisman.talismanMantra}
                            </p>
                            <div className="grid grid-cols-2 gap-2 text-[11px]">
                              <div className="rounded-xl bg-white/10 p-2.5">
                                <span className="text-amber-200/80 block">🎨 행운 컬러</span>
                                <strong>{report.talisman.luckyColor}</strong>
                              </div>
                              <div className="rounded-xl bg-white/10 p-2.5">
                                <span className="text-amber-200/80 block">🧭 길방위 · 행운 숫자</span>
                                <strong>
                                  {report.talisman.luckyDirection} · {nature.missingNumbers}
                                </strong>
                              </div>
                            </div>
                          </section>

                          {/* 오행 불균형 심층 진단 & 개운 사물 처방 */}
                          <section className="glass-card rounded-3xl p-5 space-y-3 border-l-4 border-l-amber-500 text-left">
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
                            <div className="rounded-2xl bg-[#fff8f0] border border-orange-200/80 p-3.5 space-y-1">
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
                                  {nature.missingCarryShort}을(를) 몸에 지니고, 행운 방위(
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
                                type="date"
                                value={extraPartnerBirth}
                                onChange={(e) => setExtraPartnerBirth(e.target.value)}
                                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={handleRunCompatWithCoins}
                              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 hover:brightness-105 text-white text-xs font-extrabold transition shadow-sm"
                            >
                              {walletCoins >= 1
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
                      <p className="text-xs sm:text-sm font-black text-slate-900 break-keep">
                        {report.input.menu === "lifetime"
                          ? "뒤에 이어지는 전체 핵심 풀이·전용 사주 카드까지 바로 보시겠어요?"
                          : "뒤에 이어지는 나머지 70% 전체 정밀 풀이를 바로 보시겠어요?"}
                      </p>
                      <button
                        type="button"
                        onClick={handleUnlockByCoins}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-[#5b469c] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-md transition"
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
            </div>
          )}

          {activeTab === "flow" && (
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
                  <div className="grid grid-cols-3 gap-2 text-left">
                    <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200/80 p-3 space-y-0.5">
                      <span className="text-[10px] font-extrabold text-emerald-700 block">
                        🚀 최고 상승 월
                      </span>
                      <strong className="text-sm font-black text-slate-900 block">
                        {bestMonthObj.label} ({bestMonthObj.score}점)
                      </strong>
                      <span className="text-[10px] text-emerald-800 font-semibold block truncate">
                        {bestMonthObj.tag}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-rose-50/90 border border-rose-200/80 p-3 space-y-0.5">
                      <span className="text-[10px] font-extrabold text-rose-700 block">
                        ⚠️ 최대 주의 월
                      </span>
                      <strong className="text-sm font-black text-slate-900 block">
                        {worstMonthObj.label} ({worstMonthObj.score}점)
                      </strong>
                      <span className="text-[10px] text-rose-800 font-semibold block truncate">
                        {worstMonthObj.tag}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-violet-50/90 border border-violet-200/80 p-3 space-y-0.5">
                      <span className="text-[10px] font-extrabold text-violet-700 block">
                        📊 상·하반기 흐름
                      </span>
                      <strong className="text-sm font-black text-slate-900 block">
                        {firstHalfAvg} → {secondHalfAvg}점
                      </strong>
                      <span className="text-[10px] text-violet-800 font-semibold block">
                        {secondHalfAvg >= firstHalfAvg
                          ? "하반기 상승세"
                          : "상반기 강세"}
                      </span>
                    </div>
                  </div>

                  <section className="glass-card rounded-3xl p-5 space-y-3 text-left">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="font-serif text-base font-black text-slate-900 flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-indigo-600" />
                        2027년 12개월 운세 흐름
                      </h3>
                      <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-black">
                        무료 공개 · 월을 눌러 확인
                      </span>
                    </div>

                    <div className="grid grid-cols-12 gap-1.5 items-end h-28 pt-3 pb-1 px-1 bg-white/60 rounded-2xl border border-white">
                      {report.monthlyFlow.map((m) => {
                        const isSelected = m.month === selectedMonth;
                        const barColor =
                          m.score >= 85
                            ? "bg-emerald-500"
                            : m.score <= 55
                            ? "bg-rose-500"
                            : "bg-slate-800";
                        return (
                          <button
                            key={m.month}
                            type="button"
                            onClick={() => setSelectedMonth(m.month)}
                            className="flex flex-col items-center justify-end h-full"
                          >
                            <span className="text-[9px] font-bold text-slate-600 mb-0.5">
                              {m.score}
                            </span>
                            <div
                              style={{ height: `${Math.max(18, m.score * 0.72)}%` }}
                              className={`w-full rounded-t-md transition-all ${barColor} ${
                                isSelected ? "ring-2 ring-amber-400" : "opacity-80"
                              }`}
                            />
                            <span className="text-[10px] mt-1 font-bold text-slate-700">
                              {m.month}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* 부분유료 영역: 월별 상세 브리핑 · 분기별 요약 · 전체 타임라인 */}
                  <div
                    className={
                      !paidPlan
                        ? "relative rounded-3xl overflow-hidden min-h-[300px] max-h-[380px]"
                        : "space-y-4"
                    }
                  >
                    <div
                      aria-hidden={!paidPlan ? true : undefined}
                      className={
                        !paidPlan
                          ? "space-y-4 select-none pointer-events-none"
                          : "space-y-4"
                      }
                    >
                      <div className="rounded-2xl bg-slate-900 text-white p-4 text-left space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-extrabold text-amber-300">
                            2027년 {activeMonthObj.label} · {activeMonthObj.tag}
                          </span>
                          <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-extrabold text-amber-200">
                            {activeMonthObj.score}점
                          </span>
                        </div>
                        <p className="text-xs text-slate-100 leading-relaxed">
                          {activeMonthObj.note}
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
                          <p className="text-xs sm:text-sm font-black text-slate-900 break-keep">
                            월별 상세 조언 · 분기별 전략 · 전체 타임라인을 열어볼까요?
                          </p>
                          <button
                            type="button"
                            onClick={handleUnlockByCoins}
                            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#5b469c] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-md transition"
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
                  <h2 className="font-serif text-base sm:text-lg font-black text-slate-900 mt-0.5">
                    오늘 일진 {liveToday.todayGanZhiHangul}({liveToday.todayGanZhiHanja}) ·{" "}
                    <span className="text-amber-700">{liveToday.relationBadge}</span>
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
                const isTodayCardUnlocked = Boolean(todayCardUnlocked);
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
                    <div className="grid grid-cols-2 gap-2">
                      {allSignals.map(({ title, item }) => (
                        <div
                          key={title}
                          className="rounded-2xl bg-white/90 border border-slate-200/70 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-slate-500">
                              {title}
                            </span>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap ${
                                item.tone === "good"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : item.tone === "caution"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {item.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-700 leading-snug">
                            {item.summary}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="rounded-xl bg-white/85 px-3 py-2 border border-white flex gap-2">
                        <span className="shrink-0 font-extrabold text-amber-700">🌅 오전</span>
                        <span className="text-slate-700">{liveToday.timeFlow.morning}</span>
                      </div>
                      <div className="rounded-xl bg-white/85 px-3 py-2 border border-white flex gap-2">
                        <span className="shrink-0 font-extrabold text-orange-700">☀️ 오후</span>
                        <span className="text-slate-700">{liveToday.timeFlow.afternoon}</span>
                      </div>
                      <div className="rounded-xl bg-white/85 px-3 py-2 border border-white flex gap-2">
                        <span className="shrink-0 font-extrabold text-indigo-700">🌙 밤</span>
                        <span className="text-slate-700">{liveToday.timeFlow.evening}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                      <div className="rounded-xl bg-slate-900 text-white px-3 py-2.5 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-300 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[9.5px] font-bold text-amber-300 block">
                            오늘의 행운 시간
                          </span>
                          <span className="text-xs font-extrabold text-white">
                            {liveToday.luckyTime}
                          </span>
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-900 text-white px-3 py-2.5 flex items-center gap-2">
                        <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[9.5px] font-bold text-emerald-300 block">
                            오늘의 행운 방위
                          </span>
                          <span className="text-xs font-extrabold text-white">
                            {liveToday.luckyDirection}
                          </span>
                        </div>
                      </div>
                      <div className="rounded-xl bg-rose-100 text-rose-900 px-3 py-2.5 space-y-0.5">
                        <span className="text-[9.5px] font-extrabold text-rose-600 block">
                          오늘 피해야 할 행동
                        </span>
                        <span className="text-xs font-bold block">
                          🚫 {liveToday.avoidAction}
                        </span>
                      </div>
                    </div>

                    {/* 오늘의 행운카드만 유료 (당근 1개) */}
                    <div className="pt-1">
                      <ShareCardStudio
                        mode="today"
                        report={report}
                        liveToday={liveToday}
                        isTodayCardLocked={!isTodayCardUnlocked}
                        walletCoins={walletCoins}
                        coinCost={1}
                        syncVersion={collectionSyncKey}
                        onCollectionChange={() => setCollectionSyncKey((v) => v + 1)}
                        onUnlockTodayCard={handleUnlockTodayCard}
                        onRedrawCard={onRedrawCard}
                        onOpenChargeModal={onOpenChargeModal}
                      />
                    </div>
                  </div>
                );
              })()}

              {!paidPlan && (
                <button
                  type="button"
                  onClick={handleUnlockByCoins}
                  className="w-full rounded-2xl bg-gradient-to-r from-[#5b469c] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 text-white p-4 shadow-md flex items-center justify-between gap-3 text-left transition"
                >
                  <div className="space-y-0.5">
                    <span className="inline-block text-[10px] font-extrabold bg-white/20 px-2 py-0.5 rounded-full">
                      🔒 정밀 사주·오행·12개월 운세·내 사주 카드
                    </span>
                    <p className="text-xs sm:text-sm font-black break-keep">
                      내 평생 사주 원국과 부족한 기운 보완 부적까지 전체 열기
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-white text-[#4c3787] px-3 py-1.5 text-xs font-black whitespace-nowrap">
                    🥕 {coinCost}개 열기
                  </span>
                </button>
              )}
            </section>
          )}

          {activeTab === "core" && (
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
                  <section className="glass-card rounded-3xl p-5 space-y-3 border-l-4 border-l-violet-500 text-left">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[10.5px] font-extrabold">
                        {nature.stemEmoji} 나의 사주 물상 풀이
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        {nature.dominantNameKo} {nature.dominantPct}% 강세
                      </span>
                    </div>
                    <h2 className="font-serif text-base sm:text-lg font-black text-slate-900 leading-snug break-keep">
                      {report.input.name}님은{" "}
                      <span className="text-[#5c489b]">‘{nature.stemObjectName}’</span> 사주예요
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
                      {report.pillars.map((p) => (
                        <div
                          key={p.label}
                          className="rounded-2xl bg-white/85 border border-white py-2.5 px-1 shadow-xs"
                        >
                          <span className="block text-[10px] font-semibold text-slate-400">
                            {p.label}
                          </span>
                          <span className="block font-serif text-lg font-extrabold text-slate-900 mt-0.5">
                            {p.hanja}
                          </span>
                          <span className="block text-[11px] font-bold text-slate-500">
                            {p.hangul}
                          </span>
                        </div>
                      ))}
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
                          const elTheme = ELEMENT_THEMES[el.key];
                          return (
                            <div
                              key={el.key}
                              className="rounded-xl bg-white/85 border border-slate-200/75 px-3 py-2 space-y-0.5"
                            >
                              <div className="flex items-center justify-between text-[11px] font-extrabold">
                                <span className="text-slate-900">
                                  {el.nameKo}({el.hanja})
                                </span>
                                <span className={`rounded-full px-2 py-0.5 text-[10px] ${elTheme.badgeBg}`}>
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
                  <section className="glass-card rounded-3xl p-5 space-y-3 border-l-4 border-l-orange-400 text-left">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 text-orange-800 px-2.5 py-0.5 text-[10.5px] font-extrabold">
                        {nature.missingEmoji} 부족한 {nature.missingShortKo} 보완 처방
                      </span>
                      <span className="text-[11px] font-bold text-rose-600">
                        현재 {nature.missingNameKo} {nature.missingPct}%
                      </span>
                    </div>
                    <h3 className="font-serif text-base font-black text-slate-900 leading-snug break-keep">
                      {nature.balanceStory}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="rounded-2xl bg-[#fff8f0] border border-orange-200/70 p-3 space-y-0.5">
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
                    <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed break-keep">
                      {report.coreFactReport.temperament}
                    </p>
                    <p className="rounded-xl bg-white/85 border border-violet-100 px-3 py-2 text-xs font-semibold text-slate-700 leading-relaxed break-keep">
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
                    <p className="text-xs sm:text-sm font-black text-slate-900 break-keep">
                      사주 원국 4기둥 · 오행 균형 · 부족 오행 개운 처방까지 전체 열기
                    </p>
                    <button
                      type="button"
                      onClick={handleUnlockByCoins}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-md transition"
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

          {activeTab === "card" && (
            <div>
              <ShareCardStudio
                mode="saju"
                report={report}
                liveToday={liveToday}
                isTodayCardLocked={!todayCardUnlocked}
                isSajuCardLocked={!paidPlan}
                walletCoins={walletCoins}
                coinCost={coinCost}
                syncVersion={collectionSyncKey}
                onCollectionChange={() => setCollectionSyncKey((v) => v + 1)}
                onUnlockTodayCard={handleUnlockTodayCard}
                onUnlockSajuCard={handleUnlockByCoins}
                onRedrawCard={onRedrawCard}
                onOpenChargeModal={onOpenChargeModal}
              />
            </div>
          )}
        </div>

        {/* 우측 스티키 컬럼 */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
          {activeTab === "deep" && report.input.menu === "lifetime" && (
            <div>
              <ShareCardStudio
                mode="saju"
                report={report}
                liveToday={liveToday}
                isTodayCardLocked={!paidPlan && !todayCardUnlocked}
                isSajuCardLocked={!paidPlan}
                walletCoins={walletCoins}
                coinCost={coinCost}
                syncVersion={collectionSyncKey}
                onCollectionChange={() => setCollectionSyncKey((v) => v + 1)}
                onUnlockTodayCard={handleUnlockTodayCard}
                onUnlockSajuCard={handleUnlockByCoins}
                onRedrawCard={onRedrawCard}
                onOpenChargeModal={onOpenChargeModal}
              />
            </div>
          )}

          <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3 text-left">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-pink-500 shrink-0" />
              <h3 className="font-serif text-sm sm:text-base font-black text-slate-900">
                친구에게 궁합 초대 &amp; 결과 평생 보관
              </h3>
            </div>

            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md transition"
            >
              <Link2 className="w-4 h-4" />
              궁합 초대 링크 복사해서 친구에게 보내기
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  showToast("카카오톡 나에게 보내기용 요약이 준비되었습니다!")
                }
                className="py-2.5 px-3 rounded-xl bg-[#FEE500] hover:brightness-95 text-[#191919] text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                카톡 나에게 저장
              </button>
              <button
                type="button"
                onClick={handleCopyPermanentUrl}
                className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Copy className="w-3.5 h-3.5" />
                결과 URL 복사
              </button>
            </div>

            <button
              type="button"
              onClick={onResetHome}
              className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              홈에서 다른 8종 운세 보기
            </button>
          </section>
        </div>
      </div>

      <PaymentModal
        key={`${payModalOpen}-${modalInitialPlan}-${paidPlan ?? "free"}`}
        open={payModalOpen}
        initialPlan={modalInitialPlan}
        currentPaidPlan={paidPlan}
        defaultPhone={keeperPhone}
        onClose={() => setPayModalOpen(false)}
        onComplete={handlePaymentComplete}
      />
    </div>
  );
}
