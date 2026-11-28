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
  Ticket,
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

const MENU_COVER_IMAGE: Record<MenuCategory, string> = {
  lifetime: "/mascot/dalto-basic.jpg",
  newyear2027: "/mascot/dalto-newyear2027.jpg",
  love: "/mascot/dalto-love.jpg",
  compatibility: "/mascot/dalto-compat.jpg",
  daeun: "/mascot/dalto-mortar.jpg",
  yeonun: "/mascot/dalto-party.jpg",
  taekil: "/mascot/dalto-mortar.jpg",
  today: "/mascot/dalto-basic.jpg",
  wealth: "/mascot/dalto-basic.jpg",
  health: "/mascot/dalto-basic.jpg",
  tarot: "/mascot/dalto-basic.jpg",
};
import { upsertLocalArchive } from "./ArchiveModal";
import { PaymentModal } from "./PaymentModal";
import { ShareCardStudio } from "./ShareCardStudio";
import {
  FiveElementRadarSvg,
  TalismanSealSvg,
  VermilionSealSvg,
} from "./OrientalArtSvg";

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
  onOpenChargeModal?: () => void;
  onOpenChat?: (contextText?: string) => void;
  onPaidPlanChange?: (plan: PaymentPlan, phone?: string) => void;
  onOpenArchive?: () => void;
  onResetHome: () => void;
}

type MainTab = "deep" | "today" | "core" | "card";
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
  | "love";

export function ResultView({
  initialReport,
  initialPaidPlan = null,
  initialTodayCardUnlocked = false,
  initialTab,
  initialPhone = "",
  isInvitedFriendMode = false,
  walletCoins = 1,
  freeChatTickets = 1,
  onUnlockWithCoins,
  onTodayCardUnlocked,
  onOpenChargeModal,
  onOpenChat,
  onPaidPlanChange,
  onOpenArchive,
  onResetHome,
}: ResultViewProps) {
  const [report, setReport] = useState<SajuReport>(initialReport);
  const [paidPlan, setPaidPlan] = useState<PaymentPlan | null>(initialPaidPlan);
  const [todayCardUnlocked, setTodayCardUnlocked] = useState<boolean>(
    Boolean(initialPaidPlan || initialTodayCardUnlocked)
  );
  const [keeperPhone, setKeeperPhone] = useState<string>(initialPhone);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [modalInitialPlan, setModalInitialPlan] = useState<PaymentPlan>("allinone");

  useEffect(() => {
    setPaidPlan(initialPaidPlan);
    if (initialPaidPlan) {
      setTodayCardUnlocked(true);
    }
  }, [initialPaidPlan]);

  useEffect(() => {
    if (initialTodayCardUnlocked) {
      setTodayCardUnlocked(true);
    }
  }, [initialTodayCardUnlocked]);

  const getInitialSubTab = (): DeepSubTab => {
    switch (initialReport.input.menu) {
      case "daeun":
        return "daeun";
      case "yeonun":
        return "yeonun";
      case "taekil":
        return "taekil";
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

  const [activeTab, setActiveTab] = useState<MainTab>(
    initialTab ?? (initialReport.input.menu === "today" ? "today" : "deep")
  );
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
  const menuImage = MENU_COVER_IMAGE[report.input.menu] ?? "/mascot/dalto-basic.jpg";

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

  const handleUnlockTodayCard = () => {
    if (!onUnlockWithCoins) {
      openPayModal("single");
      return;
    }
    const unlocked = onUnlockWithCoins(`today_card_${report.id}`, 1);
    if (!unlocked) {
      onOpenChargeModal?.();
      return;
    }
    setTodayCardUnlocked(true);
    onTodayCardUnlocked?.(report.id);
    upsertLocalArchive(report, paidPlan, keeperPhone || undefined);
    showToast(
      "🥕 당근 1개로 오늘 일진 전체 & 오늘의 행운카드가 열렸습니다! (내 보관함에 무료 평생 보관됨)"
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
    setTodayCardUnlocked(true);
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
    showToast(`🥕 당근 ${coinCost}개로 전체 리포트 & 달토 사주 카드가 열렸습니다!`);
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
  const shortSummaryFact = toShortCardFact(report.oneLineFact, 56);
  const previewSnippet =
    report.input.menu === "daeun" && report.daeunReport
      ? report.daeunReport.headline
      : report.input.menu === "yeonun" && report.yeonunReport
      ? report.yeonunReport.headline
      : report.input.menu === "taekil" && report.taekilReport
      ? report.taekilReport.headline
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
          홈 대시보드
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
          <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-amber-200 text-[11px] font-extrabold whitespace-nowrap">
                  {activeMenuMeta.emoji} {activeMenuMeta.title}
                </span>
                {paidPlan ? (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap ${theme.badgeBg}`}
                  >
                    {report.tierBadge}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold whitespace-nowrap">
                    ☀️ 무료 일진 리딩
                  </span>
                )}
              </div>
              <VermilionSealSvg label="사주印" className="w-7 h-7 shrink-0" />
            </div>

            <div className="flex items-center gap-3.5">
              <div className="relative aspect-[3/4] w-16 sm:w-20 rounded-2xl overflow-hidden border-2 border-orange-200/90 shrink-0 shadow-md bg-[#fdf6f0]">
                <img
                  src={menuImage}
                  alt={activeMenuMeta.title}
                  className="w-full h-full object-cover object-top"
                />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-r from-[#5c489b]/90 to-[#d96b8a]/90 text-[9px] font-bold text-white py-0.5 text-center">
                  🐇 달토
                </span>
              </div>

              <div className="min-w-0 flex-1 text-left space-y-1">
                <p className="text-[11px] font-bold text-slate-500">
                  {report.input.name} ·{" "}
                  {paidPlan ? (
                    <>
                      {report.dayMasterHangul}
                      {report.dayBranchHangul ?? ""}(
                      {report.dayMasterHanja}
                      {report.dayBranchHanja ?? ""})일주 ·{" "}
                      <span className="text-violet-700 font-extrabold">
                        {nature.stemEmoji} {nature.stemShortName} ({theme.nameKo} {nature.dominantPct}%)
                      </span>
                    </>
                  ) : (
                    <span className="text-violet-700 font-extrabold">
                      {nature.stemEmoji} {nature.stemShortName} · 오행 비율·원국 4기둥은 정밀 리포트 전용
                    </span>
                  )}
                </p>
                <h1 className="font-serif text-base sm:text-xl font-black text-slate-900 leading-snug break-keep text-balance">
                  “{shortSummaryFact}”
                </h1>
                <p className="text-xs text-slate-600 leading-relaxed break-keep">
                  {report.subHook}
                </p>
              </div>
            </div>

            {paidPlan ? (
              <div className="rounded-2xl bg-white/85 border border-violet-100/90 px-3.5 py-2.5 text-left flex items-center justify-between gap-2 flex-wrap">
                <div className="text-[11px] text-slate-700 font-semibold leading-snug break-keep">
                  <span className="font-extrabold text-[#4c3787]">
                    {nature.missingEmoji} 부족한 {nature.missingShortKo} 보완:
                  </span>{" "}
                  {nature.missingColorShort} · 숫자 {nature.missingNumbers} ·{" "}
                  <strong className="text-slate-900">{nature.missingCarryShort}</strong>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleUnlockByCoins}
                className="w-full rounded-2xl bg-violet-50/90 hover:bg-violet-100/80 border border-violet-200/80 px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition"
              >
                <span className="text-[11px] font-bold text-[#4c3787] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                  <span>
                    만세력 4기둥 · 오행 비율 &amp; 부족한 기운 보완 처방 (당근 {coinCost}개로 해제)
                  </span>
                </span>
                <span className="text-[10.5px] font-black text-orange-600 shrink-0">
                  열기 →
                </span>
              </button>
            )}

            {(isInvitedFriendMode || report.input.menu === "compatibility") &&
              report.compatibility && (
                <div className="rounded-2xl bg-gradient-to-r from-pink-50 to-rose-50 border border-pink-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-extrabold text-pink-700 block">
                      💕 {report.input.name} × {report.compatibility.partnerName} 궁합
                    </span>
                    <span className="text-xs font-bold text-slate-700 leading-snug break-keep block">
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
                <div className="flex items-center gap-2 min-w-0 text-left">
                  <img
                    src={menuImage}
                    alt={activeMenuMeta.title}
                    className="w-8 h-8 rounded-2xl object-cover border border-orange-300 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 leading-snug break-keep">
                      🐇 달토에게 이 결과로 꼬리 질문하기
                    </p>
                    <p className="text-[10.5px] text-slate-600 leading-snug break-keep">
                      내 원국과 오행 물상을 기억한 1:1 맞춤 상담 (달빛 톡권 우선 사용)
                    </p>
                  </div>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#5c489b] to-[#d96b8a] text-white px-2.5 py-1 text-[10px] font-extrabold whitespace-nowrap">
                  <Ticket className="w-3 h-3" />
                  {freeChatTickets > 0 ? `톡권 ${freeChatTickets}장` : "1:1 상담"}
                </span>
              </button>
            )}
          </section>

          {/* ② 메인 4탭 바 */}
          <div className="sticky top-[58px] z-20 rounded-2xl bg-white/85 backdrop-blur-xl border border-violet-100 p-1.5 shadow-sm grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {(
              [
                { id: "deep", label: paidPlan ? "🎯 핵심 풀이" : "🔒 핵심 풀이" },
                { id: "today", label: "☀️ 오늘 일진 · 행운카드" },
                { id: "core", label: paidPlan ? "🧭 사주·오행" : "🔒 사주·오행" },
                {
                  id: "card",
                  label: paidPlan ? "✨ 사주 카드" : "🔒 사주 카드",
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold transition whitespace-nowrap ${
                    active
                      ? "bg-gradient-to-r from-[#5b469c] to-[#d96b8a] text-white shadow-sm"
                      : "text-slate-600 hover:bg-violet-50"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* ③ 탭별 콘텐츠 영역 */}
          {activeTab === "deep" && (
            <div className="space-y-4">
              {!paidPlan ? (
                /* 모든 메뉴 공통: 앞부분 부분무료 미리보기 + 블러 티저 + 당근 코인 1클릭 잠금 해제 */
                <section className="glass-card rounded-3xl p-5 space-y-4 border border-orange-200/80 text-left">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold">
                        ✨ 부분무료 미리보기
                      </span>
                      <span className="text-[11px] font-bold text-orange-700">
                        보유 🥕 당근 {walletCoins}개
                      </span>
                    </div>
                    <h2 className="font-serif text-base sm:text-lg font-black text-slate-900">
                      {activeMenuMeta.emoji} {activeMenuMeta.title} 핵심 미리보기
                    </h2>
                    <p className="text-xs text-slate-700 leading-relaxed bg-white/85 rounded-2xl p-3 border border-white break-keep">
                      {previewSnippet}
                    </p>
                  </div>

                  {/* 메뉴별 맞춤 부분무료 상세 미리보기 */}
                  {report.input.menu === "daeun" && report.daeunReport && (
                    <div className="space-y-2">
                      <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-3 space-y-1">
                        <span className="text-[10px] font-extrabold text-amber-800 block">
                          🎁 무료 공개 · 인생 첫 번째 대운 시기
                        </span>
                        <div className="flex items-center justify-between text-xs font-extrabold">
                          <span className="text-slate-900">
                            {report.daeunReport.decades[0].ageRange} · {report.daeunReport.decades[0].ganZhi}
                          </span>
                          <span className="rounded-full bg-slate-900 text-amber-200 px-2 py-0.5 text-[10px]">
                            {report.daeunReport.decades[0].keyword} {report.daeunReport.decades[0].score}점
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {report.daeunReport.decades[0].summary}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/75 border border-violet-100 p-3 blur-[3px] select-none opacity-80 space-y-1">
                        <p className="text-xs font-extrabold text-slate-900">
                          {report.daeunReport.goldenAge} 황금 대운 · 핵심 돌파 타이밍
                        </p>
                        <p className="text-xs text-slate-600">
                          {report.daeunReport.decades[2]?.summary ?? report.daeunReport.headline}
                        </p>
                      </div>
                    </div>
                  )}

                  {report.input.menu === "yeonun" && report.yeonunReport && (
                    <div className="space-y-2">
                      <div className="rounded-2xl bg-indigo-50/85 border border-indigo-200 p-3 space-y-1">
                        <span className="text-[10px] font-extrabold text-indigo-700 block">
                          🎁 무료 공개 · 2026년 준비 구간 흐름
                        </span>
                        <div className="flex items-center justify-between text-xs font-extrabold">
                          <span className="text-slate-900">
                            {report.yeonunReport.years[0].year}년 {report.yeonunReport.years[0].ganZhi}
                          </span>
                          <span className="rounded-full bg-indigo-100 text-indigo-800 px-2 py-0.5 text-[10px]">
                            {report.yeonunReport.years[0].score}점
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {report.yeonunReport.years[0].summary}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/75 border border-violet-100 p-3 blur-[3px] select-none opacity-80 space-y-1">
                        <p className="text-xs font-extrabold text-slate-900">
                          2027년 정미년 돌파 · 2028년 무신년 수확 전략
                        </p>
                        <p className="text-xs text-slate-600">
                          {report.yeonunReport.years[1]?.summary}
                        </p>
                      </div>
                    </div>
                  )}

                  {report.input.menu === "taekil" && report.taekilReport && (
                    <div className="space-y-2">
                      <div className="rounded-2xl bg-emerald-50/85 border border-emerald-200 p-3 space-y-1">
                        <span className="text-[10px] font-extrabold text-emerald-700 block">
                          🎁 무료 공개 · 추천 길일 1순위 주제
                        </span>
                        <p className="text-xs font-extrabold text-emerald-950">
                          {report.taekilReport.recommendedDates[0]?.purpose} (날짜 잠금 해제 후 공개)
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {report.taekilReport.recommendedDates[0]?.reason}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/75 border border-emerald-100 p-3 blur-[3px] select-none opacity-80 space-y-1">
                        <p className="text-xs font-extrabold text-emerald-900">
                          계약·이직·고백 대박 날짜 3선 &amp; 피할 날 안내
                        </p>
                        <p className="text-xs text-slate-600">
                          {report.taekilReport.avoidDatesNote}
                        </p>
                      </div>
                    </div>
                  )}

                  {report.input.menu === "love" && report.loveReport && (
                    <div className="space-y-2">
                      <div className="rounded-2xl bg-pink-50/85 border border-pink-200 p-3 space-y-1">
                        <span className="text-[10px] font-extrabold text-pink-700 block">
                          🎁 무료 공개 · 내 연애 끌림 포인트
                        </span>
                        <p className="text-xs font-extrabold text-slate-900">
                          {report.loveReport.patternTitle}
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {report.loveReport.attractionTrigger}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/75 border border-pink-100 p-3 blur-[3px] select-none opacity-80 space-y-1">
                        <p className="text-xs font-extrabold text-rose-800">
                          도화살 인연 타이밍 &amp; 달토의 연애 처방전
                        </p>
                        <p className="text-xs text-slate-600">
                          {report.loveReport.lovePrescription}
                        </p>
                      </div>
                    </div>
                  )}

                  {report.input.menu === "compatibility" && report.compatibility && (
                    <div className="space-y-2">
                      <div className="rounded-2xl bg-rose-50/85 border border-rose-200 p-3 space-y-1">
                        <span className="text-[10px] font-extrabold text-rose-700 block">
                          🎁 무료 공개 · {report.input.name} × {report.compatibility.partnerName} 첫인상 케미
                        </span>
                        <p className="text-xs font-bold text-slate-900 leading-relaxed">
                          {report.compatibility.headline}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/75 border border-rose-100 p-3 blur-[3px] select-none opacity-80 space-y-1">
                        <p className="text-xs font-extrabold text-rose-900">
                          궁합 점수 · 에너지 역학 · 갈등 지뢰밭 &amp; 오래 가는 솔루션
                        </p>
                        <p className="text-xs text-slate-600">
                          {report.compatibility.dynamicRole}
                        </p>
                      </div>
                    </div>
                  )}

                  {!["daeun", "yeonun", "taekil", "love", "compatibility"].includes(
                    report.input.menu
                  ) && (
                    <div className="space-y-2">
                      <div className="rounded-2xl bg-rose-50/85 border border-rose-200 p-3 space-y-1">
                        <span className="text-[10px] font-extrabold text-rose-700 block">
                          🎁 무료 공개 · {report.criticalMistake2027.dangerMonth} 핵심 주의 신호
                        </span>
                        <p className="text-xs font-extrabold text-slate-900">
                          {report.criticalMistake2027.title}
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed break-keep">
                          {report.coreFactReport.temperament}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/75 border border-violet-100 p-3 blur-[3px] select-none opacity-80 space-y-1">
                        <p className="text-xs font-extrabold text-emerald-800">
                          {report.windfallTiming.bestMonth} 횡재 피크 · {report.windfallTiming.moneyRoute}
                        </p>
                        <p className="text-xs text-slate-600">
                          {report.windfallTiming.detail}
                        </p>
                      </div>
                    </div>
                  )}

                  <ul className="space-y-1.5 text-xs font-semibold text-slate-800 bg-[#fdf8ff] rounded-2xl p-3.5 border border-violet-100">
                    <li className="flex items-center gap-2">
                      <span>🔓</span>
                      <span>
                        {report.criticalMistake2027.dangerMonth} 방어 체크리스트 &amp; {report.windfallTiming.bestMonth} 횡재 로드맵 전체 공개
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span>🔓</span>
                      <span>본성·소비·귀인 유형, 오행 체질 루틴, 2027 12개월 운세 &amp; 맞춤 개운·부적</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span>🔓</span>
                      <span>
                        만세력 4기둥·5원소 역할 풀이 &amp; 9:16·4:5 달토 사주 카드 PNG 저장
                      </span>
                    </li>
                  </ul>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleUnlockByCoins}
                      className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-orange-500 via-rose-500 to-violet-500 hover:brightness-105 text-white shadow-lg flex items-center justify-between transition"
                    >
                      <div className="text-left">
                        <span className="inline-block text-[10px] font-bold bg-white/25 text-white px-2 py-0.5 rounded-full mb-0.5">
                          {walletCoins >= coinCost
                            ? "즉시 1클릭 잠금 해제"
                            : "당근 충전 필요"}
                        </span>
                        <p className="text-sm font-extrabold">
                          🥕 당근 {coinCost}개로 전체 열기
                        </p>
                      </div>
                      <span className="text-xs font-extrabold text-amber-100 shrink-0">
                        {walletCoins >= coinCost
                          ? `보유 ${walletCoins}개 →`
                          : "충전하기 →"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openPayModal("single")}
                      className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-between text-xs font-bold transition"
                    >
                      <span>단건 카드 결제로 바로 열기</span>
                      <span className="text-slate-900 font-extrabold">990원 →</span>
                    </button>
                  </div>
                </section>
              ) : (
                /* 해제된 상세 풀이 — 화면 너비에 맞춰 자동 줄바꿈되는 서브탭 */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                    {[
                      ...(report.input.menu === "daeun"
                        ? [{ id: "daeun" as const, label: "🌌 10년 대운" }]
                        : []),
                      ...(report.input.menu === "yeonun"
                        ? [{ id: "yeonun" as const, label: "📆 3년 연운" }]
                        : []),
                      ...(report.input.menu === "taekil"
                        ? [{ id: "taekil" as const, label: "🗓️ 대박 길일" }]
                        : []),
                      ...(report.input.menu === "love"
                        ? [{ id: "love" as const, label: "💘 연애운" }]
                        : []),
                      { id: "risk" as const, label: "⚠️ 주의·횡재" },
                      { id: "temperament" as const, label: "⚡ 본성·관계" },
                      { id: "health" as const, label: "🩺 체질·건강" },
                      ...(report.compatibility
                        ? [{ id: "compat" as const, label: "💕 궁합 상세" }]
                        : []),
                      { id: "flow" as const, label: "📈 12개월 운세" },
                      { id: "talisman" as const, label: "🧿 맞춤 개운·부적" },
                    ].map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setDeepSubTab(sub.id)}
                        className={`rounded-full px-3 py-1.5 text-xs font-bold border transition whitespace-nowrap ${
                          deepSubTab === sub.id
                            ? "bg-gradient-to-r from-[#5b469c] to-[#d96b8a] text-white border-transparent shadow-xs"
                            : "bg-white/80 text-slate-700 border-violet-100 hover:bg-white"
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>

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
                    <section className="glass-card rounded-3xl p-5 border-l-4 border-l-pink-500 space-y-3 text-left">
                      <div className="flex items-center justify-between">
                        <h3 className="font-serif text-base font-black text-slate-900 flex items-center gap-1.5">
                          <Heart className="w-4 h-4 text-rose-500" />
                          {report.input.name} × {report.compatibility.partnerName} 정밀 궁합
                        </h3>
                        <span className="text-xl font-black text-rose-600">
                          {report.compatibility.score}점
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 bg-rose-50/80 p-3 rounded-xl leading-relaxed">
                        {report.compatibility.headline}
                      </p>
                      <p className="text-[13px] text-slate-700 leading-relaxed">
                        <strong>⚡ 에너지 역학:</strong> {report.compatibility.dynamicRole}
                      </p>
                      <p className="text-[13px] text-slate-700 leading-relaxed">
                        <strong>💣 갈등 지뢰밭:</strong> {report.compatibility.conflictPoint}
                      </p>
                      <div className="rounded-xl bg-white/90 border border-pink-200 p-3 text-xs font-bold text-rose-900 leading-relaxed">
                        💘 솔루션: {report.compatibility.solutionTip}
                      </div>
                      <div className="rounded-2xl bg-pink-50/80 border border-pink-200/80 p-3.5 space-y-1.5 text-xs">
                        <p className="font-extrabold text-rose-800">
                          ✨ 두 사람 관계 시너지 3포인트
                        </p>
                        <ul className="space-y-1 text-slate-700 leading-snug break-keep">
                          <li>• 대화 팁: 감정이 상했을 땐 &ldquo;네가 ~해서&rdquo; 대신 &ldquo;내가 ~할 때 서운했어&rdquo;로 1문장 전달하기</li>
                          <li>• 데이트·협업: {nature.missingColorShort} 톤 공간이나 자연·산책 코스에서 대화가 가장 잘 풀림</li>
                          <li>• 오래 가는 규칙: 서로 혼자만의 충전 시간 주 1회 보장하기</li>
                        </ul>
                      </div>
                    </section>
                  )}

                  {deepSubTab === "flow" && (
                    <>
                      {paidPlan === "allinone" ? (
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
                        })()
                      ) : (
                        <div className="rounded-3xl p-5 bg-amber-50/90 border border-amber-200 flex items-center justify-between gap-3 text-left">
                          <div>
                            <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 mb-1">
                              990원 기결제 적용 · 차액 결제
                            </span>
                            <p className="text-xs font-extrabold text-amber-950">
                              2027년 12개월 운세 그래프 &amp; 분기별 상세 풀이 열기
                            </p>
                            <p className="text-[11px] text-amber-800 mt-0.5">
                              차액{" "}
                              <strong className="text-rose-700">1,910원만</strong>{" "}
                              결제하면 즉시 업그레이드됩니다.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openPayModal("allinone")}
                            className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-amber-200 text-xs font-extrabold shrink-0"
                          >
                            1,910원 업그레이드
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {deepSubTab === "talisman" && (
                    <>
                      {paidPlan === "allinone" ? (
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
                      ) : (
                        <div className="rounded-3xl p-5 bg-amber-50/90 border border-amber-200 flex items-center justify-between gap-3 text-left">
                          <div>
                            <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 mb-1">
                              990원 기결제 적용 · 차액 결제
                            </span>
                            <p className="text-xs font-extrabold text-amber-950">
                              맞춤 개운 부적 &amp; 부족 오행 보완 사물 상세 가이드 열기
                            </p>
                            <p className="text-[11px] text-amber-800 mt-0.5">
                              차액{" "}
                              <strong className="text-rose-700">1,910원만</strong>{" "}
                              결제하면 즉시 업그레이드됩니다.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openPayModal("allinone")}
                            className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-amber-200 text-xs font-extrabold shrink-0"
                          >
                            1,910원 업그레이드
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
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

              {/* 오늘 나와 일진 오행의 스토리텔링 + 체크/주의 */}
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

              {(() => {
                const isTodayFullUnlocked = Boolean(paidPlan || todayCardUnlocked);
                const freeSignals = [
                  { title: "재물", item: liveToday.signals.wealth },
                  { title: "연애·대인", item: liveToday.signals.love },
                ] as const;
                const lockedSignals = [
                  { title: "일·직장", item: liveToday.signals.work },
                  { title: "컨디션", item: liveToday.signals.condition },
                ] as const;

                return (
                  <>
                    {/* 부분무료 영역: 재물 · 연애·대인 신호 */}
                    <div className="grid grid-cols-2 gap-2">
                      {freeSignals.map(({ title, item }) => (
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

                    {isTodayFullUnlocked ? (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          {lockedSignals.map(({ title, item }) => (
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
                      </>
                    ) : (
                      /* 부분무료 하단: 일·컨디션·오전/오후/밤·행운시간·방위 블러 프리뷰 */
                      <div className="relative rounded-2xl bg-white/80 border border-amber-200/80 p-3.5 overflow-hidden">
                        <div className="space-y-2 blur-[3px] select-none opacity-75">
                          <div className="grid grid-cols-2 gap-2">
                            {lockedSignals.map(({ title, item }) => (
                              <div
                                key={title}
                                className="rounded-xl bg-white p-2.5 border border-slate-100"
                              >
                                <span className="text-[10.5px] font-bold text-slate-500 block">
                                  {title} · {item.label}
                                </span>
                                <p className="text-[11px] text-slate-700 mt-0.5">
                                  {item.summary}
                                </p>
                              </div>
                            ))}
                          </div>
                          <div className="rounded-xl bg-white p-2.5 text-xs text-slate-700">
                            🌅 오전 · ☀️ 오후 · 🌙 밤 시간대별 흐름 및 ⏰ 행운 시간·방위 안내
                          </div>
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-t from-amber-50/95 via-white/55 to-transparent flex flex-col items-center justify-center p-3 text-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/90 text-amber-200 px-3 py-1 text-[11px] font-extrabold shadow">
                            <Lock className="w-3 h-3" />
                            일·컨디션 · 오전/오후/밤 · 행운 시간·방위 (아래 당근 1개로 함께 열기)
                          </span>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}

              <div className="space-y-3 pt-1">
                <ShareCardStudio
                  mode="today"
                  report={report}
                  liveToday={liveToday}
                  isTodayCardLocked={!paidPlan && !todayCardUnlocked}
                  walletCoins={walletCoins}
                  coinCost={1}
                  onUnlockTodayCard={handleUnlockTodayCard}
                />
              </div>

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
            <div className="space-y-4">
              {!paidPlan ? (
                <section className="glass-card rounded-3xl p-5 space-y-4 border border-orange-200/80 text-left">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold">
                        ✨ 부분무료 미리보기
                      </span>
                      <span className="text-[11px] font-bold text-orange-700">
                        보유 🥕 당근 {walletCoins}개
                      </span>
                    </div>
                    <h2 className="font-serif text-base sm:text-lg font-black text-slate-900">
                      {nature.stemEmoji} {report.input.name}님은{" "}
                      <span className="text-[#5c489b]">‘{nature.stemObjectName}’</span> 사주예요
                    </h2>
                    <p className="text-xs text-slate-700 leading-relaxed bg-white/85 rounded-2xl p-3 border border-white break-keep">
                      {nature.metaphorDesc}
                    </p>
                  </div>

                  {/* 원국 4기둥 부분무료: 일주(나 자신) 무료 공개 + 나머지 3기둥 & 오행 비율 블러 */}
                  <div className="relative rounded-2xl bg-white/75 border border-violet-100 p-3 overflow-hidden space-y-2">
                    <div className="grid grid-cols-4 gap-2 text-center select-none">
                      {report.pillars.map((p) => {
                        const isSelfPillar = p.label === "일주";
                        return (
                          <div
                            key={p.label}
                            className={`rounded-xl bg-white py-2 px-1 border ${
                              isSelfPillar
                                ? "border-violet-300 shadow-xs"
                                : "border-slate-100 blur-[3px] opacity-75"
                            }`}
                          >
                            <span className="block text-[10px] text-slate-500 font-bold">
                              {p.label}{isSelfPillar ? "(무료)" : ""}
                            </span>
                            <span className="block font-serif text-base font-extrabold text-slate-900">
                              {p.hanja}
                            </span>
                            <span className="block text-[10px] font-bold text-slate-500">
                              {p.hangul}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="rounded-xl bg-violet-50/90 border border-violet-200/70 px-3 py-2 text-center">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#4c3787]">
                        <Lock className="w-3 h-3 text-violet-600" />
                        년·월·시주 풀이 · 오행 5원소(%) · 부족 오행 보완 처방 전체 보기
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleUnlockByCoins}
                      className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-orange-500 via-rose-500 to-violet-500 hover:brightness-105 text-white shadow-lg flex items-center justify-between transition"
                    >
                      <div className="text-left">
                        <span className="inline-block text-[10px] font-bold bg-white/25 text-white px-2 py-0.5 rounded-full mb-0.5">
                          {walletCoins >= coinCost
                            ? "즉시 1클릭 잠금 해제"
                            : "당근 충전 필요"}
                        </span>
                        <p className="text-sm font-extrabold">
                          🥕 당근 {coinCost}개로 사주·오행 &amp; 전체 리포트 열기
                        </p>
                      </div>
                      <span className="text-xs font-extrabold text-amber-100 shrink-0">
                        {walletCoins >= coinCost
                          ? `보유 ${walletCoins}개 →`
                          : "충전하기 →"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openPayModal("single")}
                      className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-between text-xs font-bold transition"
                    >
                      <span>단건 카드 결제로 바로 열기</span>
                      <span className="text-slate-900 font-extrabold">990원 →</span>
                    </button>
                  </div>
                </section>
              ) : (
                <>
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
                </>
              )}
            </div>
          )}

          {activeTab === "card" && (
            <div>
              <ShareCardStudio
                mode="saju"
                report={report}
                liveToday={liveToday}
                isTodayCardLocked={!paidPlan && !todayCardUnlocked}
                isSajuCardLocked={!paidPlan}
                walletCoins={walletCoins}
                coinCost={coinCost}
                onUnlockTodayCard={handleUnlockTodayCard}
                onUnlockSajuCard={handleUnlockByCoins}
              />
            </div>
          )}
        </div>

        {/* 우측 스티키 컬럼 */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
          <div className="hidden lg:block">
            <ShareCardStudio
              mode="saju"
              report={report}
              liveToday={liveToday}
              isTodayCardLocked={!paidPlan && !todayCardUnlocked}
              isSajuCardLocked={!paidPlan}
              walletCoins={walletCoins}
              coinCost={coinCost}
              onUnlockTodayCard={handleUnlockTodayCard}
              onUnlockSajuCard={handleUnlockByCoins}
            />
          </div>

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
              홈에서 다른 7종 운세 보기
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
