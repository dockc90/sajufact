"use client";

import { useEffect, useState } from "react";
import {
  Camera,
  Check,
  Dices,
  Download,
  Lock,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import { renderDaltoCardPng } from "@/lib/card-canvas-renderer";
import { OhaengSajuCard } from "@/components/OhaengSajuCard";
import { resolveStemVisual } from "@/lib/elementVisuals";
import { getLuckyRankByScore } from "@/lib/luckyRanks";
import {
  CARD_VARIANTS,
  getTotalCollectedVariantCount,
  getVariantById,
  getVariantsByTier,
  loadCardSlotState,
  rollRedrawVariant,
  saveCardSlotState,
  type CardSlotState,
  type CardTierKey,
  type CardVariant,
} from "@/lib/card-collection";
import { buildNatureStory, buildTodayCardStory } from "@/lib/nature-story";
import { ELEMENT_THEMES, calculateTodayFortune } from "@/lib/saju-engine";
import type { ElementKey, SajuReport, TodayFortuneReport } from "@/lib/saju-types";

export type { CardTierKey } from "@/lib/card-collection";

interface ShareCardStudioProps {
  report: SajuReport;
  liveToday?: TodayFortuneReport;
  mode?: "both" | "today" | "saju";
  isTodayCardLocked?: boolean;
  isSajuCardLocked?: boolean;
  walletCoins?: number;
  coinCost?: number;
  syncVersion?: number;
  onCollectionChange?: () => void;
  onUnlockTodayCard?: () => void;
  onUnlockSajuCard?: () => void;
  onRedrawCard?: (kind: "today" | "saju", cost?: number) => boolean;
  onOpenChargeModal?: () => void;
}

type CardKind = "today" | "saju";
type CardRatio = "9:16" | "4:5";

interface SavePreviewState {
  dataUrl: string;
  file: File;
  fileName: string;
  ratio: CardRatio;
  title: string;
}

export interface TierCardTheme {
  key: CardTierKey;
  tabLabel: string;
  sampleBadge: string;
  image: string;
  image916: string;
  bg: string;
  panelBg: string;
  accentPill: string;
  accentText: string;
  fadeColor: string;
}

export const TIER_CARD_THEMES: Record<CardTierKey, TierCardTheme> = {
  SSR: {
    key: "SSR",
    tabLabel: "👑 SSR",
    sampleBadge: "TIER: SSR · 상위 3%",
    image: "/cards/tier-ssr.jpg",
    image916: "/cards/tier-ssr-916.jpg",
    bg: "from-[#fef3c7] via-[#fff5eb] to-[#f3e8ff]",
    panelBg: "bg-gradient-to-b from-[#fffaf0] via-[#fff6ec] to-[#faf5ff]",
    accentPill:
      "bg-gradient-to-r from-[#d97706] via-[#f59e0b] to-[#7c3aed] text-white",
    accentText: "text-[#8a4b08]",
    fadeColor: "from-[#fffaf0]",
  },
  SR: {
    key: "SR",
    tabLabel: "💎 SR",
    sampleBadge: "TIER: SR · 상위 8%",
    image: "/cards/tier-sr.jpg",
    image916: "/cards/tier-sr-916.jpg",
    bg: "from-[#ede9fe] via-[#fdf2f8] to-[#fff7ed]",
    panelBg: "bg-gradient-to-b from-[#faf7ff] via-[#fdf5fb] to-[#fff9f3]",
    accentPill:
      "bg-gradient-to-r from-[#7c3aed] via-[#a855f7] to-[#ec4899] text-white",
    accentText: "text-[#5b21b6]",
    fadeColor: "from-[#faf7ff]",
  },
  S: {
    key: "S",
    tabLabel: "🎀 S",
    sampleBadge: "TIER: S · 상위 18%",
    image: "/cards/tier-s.jpg",
    image916: "/cards/tier-s-916.jpg",
    bg: "from-[#fce7f3] via-[#fff2ea] to-[#f4ecff]",
    panelBg: "bg-gradient-to-b from-[#fff8fc] via-[#fff5fa] to-[#fdf6ff]",
    accentPill: "bg-gradient-to-r from-[#ec4899] to-[#f97316] text-white",
    accentText: "text-[#9d174d]",
    fadeColor: "from-[#fff8fc]",
  },
  A: {
    key: "A",
    tabLabel: "🌙 A",
    sampleBadge: "TIER: A · 상위 32%",
    image: "/cards/tier-a.jpg",
    image916: "/cards/tier-a-916.jpg",
    bg: "from-[#e0e7ff] via-[#f5f3ff] to-[#fff7ed]",
    panelBg: "bg-gradient-to-b from-[#f8f9ff] via-[#faf6ff] to-[#fffaf4]",
    accentPill: "bg-gradient-to-r from-[#4f46e5] to-[#8b5cf6] text-white",
    accentText: "text-[#3730a3]",
    fadeColor: "from-[#f8f9ff]",
  },
};

export function resolveCardTier(tierBadge?: string): CardTierKey {
  const upper = (tierBadge || "").toUpperCase();
  if (upper.includes("SSR")) return "SSR";
  if (upper.includes("SR")) return "SR";
  if (/\bS\b/.test(upper)) return "S";
  if (/\bA\b/.test(upper)) return "A";
  return "S";
}

function getTodayKstDateKey(): string {
  const kst = new Date(Date.now() + 9 * 3600000);
  return `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}-${String(kst.getUTCDate()).padStart(2, "0")}`;
}

function isMobileOrSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.maxTouchPoints > 1 && /MacIntel/i.test(navigator.platform || ""));
  const isAndroidOrInApp =
    /Android|KAKAOTALK|Instagram|NAVER|Line|FBAN|FBAV/i.test(ua);
  const isSafari =
    /Safari/i.test(ua) && !/Chrome|CriOS|Edg|OPR|Whale/i.test(ua);
  return isIOS || isAndroidOrInApp || isSafari;
}

export function ShareCardStudio({
  report,
  liveToday,
  mode = "both",
  isTodayCardLocked = false,
  isSajuCardLocked = false,
  walletCoins = 0,
  coinCost = 1,
  syncVersion = 0,
  onCollectionChange,
  onUnlockTodayCard,
  onUnlockSajuCard,
  onRedrawCard,
  onOpenChargeModal,
}: ShareCardStudioProps) {
  const [cardKind, setCardKind] = useState<CardKind>("today");
  const [ratio, setRatio] = useState<CardRatio>("9:16");
  const [downloading, setDownloading] = useState<CardRatio | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  const [pullBanner, setPullBanner] = useState<string | null>(null);
  const [savePreview, setSavePreview] = useState<SavePreviewState | null>(null);
  const [shareHint, setShareHint] = useState<string | null>(null);

  const effectiveKind: CardKind =
    mode === "today" ? "today" : mode === "saju" ? "saju" : cardKind;

  const theme = ELEMENT_THEMES[report.dominantElement];
  const nature = buildNatureStory(report);
  const cardTier = resolveCardTier(report.tierBadge);

  const todayData =
    liveToday ??
    report.todayReport ??
    calculateTodayFortune(
      report.input,
      report.dayMasterHanja,
      report.dayBranchHanja || "午",
      report.weakestElement
    );
  const todayStory = buildTodayCardStory(report, todayData);
  const stemVisual = resolveStemVisual(report.dayMasterHanja);
  const todayRank = getLuckyRankByScore(todayStory.score);
  const cleanSajuHeadline = nature.cardHeadline.replace(/\s*팔자$/u, "");

  const todayDateKey = getTodayKstDateKey();
  const todaySlotKey = `today_${todayDateKey}_${report.id}`;
  const sajuSlotKey = `saju_${report.id}`;

  const defaultTodayVariant =
    getVariantsByTier(todayStory.scoreTier)[0] ?? CARD_VARIANTS[0];
  const defaultSajuVariant =
    getVariantsByTier(cardTier)[0] ?? CARD_VARIANTS[0];

  const [todaySlotState, setTodaySlotState] = useState<CardSlotState>({
    activeVariantId: defaultTodayVariant.id,
    collectedIds: [defaultTodayVariant.id],
    rollCount: 0,
  });
  const [sajuSlotState, setSajuSlotState] = useState<CardSlotState>({
    activeVariantId: defaultSajuVariant.id,
    collectedIds: [defaultSajuVariant.id],
    rollCount: 0,
  });
  const [useStemSceneToday, setUseStemSceneToday] = useState<boolean>(true);
  const [useStemSceneSaju, setUseStemSceneSaju] = useState<boolean>(true);
  const [totalCollected, setTotalCollected] = useState<number>(1);

  useEffect(() => {
    queueMicrotask(() => {
      const loadedToday = loadCardSlotState(
        todaySlotKey,
        todayStory.scoreTier,
        `${report.id}|${todayStory.score}`
      );
      const loadedSaju = loadCardSlotState(sajuSlotKey, cardTier, report.id);
      setTodaySlotState(loadedToday);
      setSajuSlotState(loadedSaju);
      setUseStemSceneToday(loadedToday.rollCount === 0);
      setUseStemSceneSaju(loadedSaju.rollCount === 0);
      setTotalCollected(getTotalCollectedVariantCount());
    });
  }, [
    todaySlotKey,
    sajuSlotKey,
    todayStory.scoreTier,
    todayStory.score,
    cardTier,
    report.id,
    syncVersion,
  ]);

  const activeSlotState =
    effectiveKind === "today" ? todaySlotState : sajuSlotState;
  const activeBaseTier: CardTierKey =
    effectiveKind === "today" ? todayStory.scoreTier : cardTier;
  const fallbackVariant =
    effectiveKind === "today" ? defaultTodayVariant : defaultSajuVariant;
  const activeVariant: CardVariant =
    getVariantById(activeSlotState.activeVariantId) ?? fallbackVariant;

  const todayVariant =
    getVariantById(todaySlotState.activeVariantId) ?? defaultTodayVariant;
  const sajuVariant =
    getVariantById(sajuSlotState.activeVariantId) ?? defaultSajuVariant;

  const todayTierTheme = TIER_CARD_THEMES[todayVariant.tier];
  const tierTheme = TIER_CARD_THEMES[sajuVariant.tier];

  const collectedVariants: CardVariant[] = activeSlotState.collectedIds
    .map((id) => getVariantById(id))
    .filter((v): v is CardVariant => Boolean(v));

  const dayPillar =
    report.pillars.find((p) => p.label === "일주") ?? report.pillars[1];

  const activeUseStemScene =
    effectiveKind === "today" ? useStemSceneToday : useStemSceneSaju;

  const handleSelectStemScene = () => {
    if (effectiveKind === "today") {
      setUseStemSceneToday(true);
    } else {
      setUseStemSceneSaju(true);
    }
  };

  const handleSelectCollectedVariant = (variantId: string) => {
    const slotKey = effectiveKind === "today" ? todaySlotKey : sajuSlotKey;
    const nextState: CardSlotState = {
      ...activeSlotState,
      activeVariantId: variantId,
    };
    saveCardSlotState(slotKey, nextState);
    if (effectiveKind === "today") {
      setTodaySlotState(nextState);
      setUseStemSceneToday(false);
    } else {
      setSajuSlotState(nextState);
      setUseStemSceneSaju(false);
    }
    onCollectionChange?.();
  };

  const handleRedraw = () => {
    if (isRolling) return;
    if (walletCoins < 1 || !onRedrawCard) {
      onOpenChargeModal?.();
      return;
    }

    const ok = onRedrawCard(effectiveKind, 1);
    if (!ok) {
      onOpenChargeModal?.();
      return;
    }

    setIsRolling(true);
    setPullBanner(null);

    const slotKey = effectiveKind === "today" ? todaySlotKey : sajuSlotKey;
    const prevSlot = activeSlotState;
    const { variant, isPityBoost } = rollRedrawVariant(
      prevSlot.activeVariantId,
      prevSlot.rollCount,
      activeBaseTier
    );

    const isNew = !prevSlot.collectedIds.includes(variant.id);
    const nextCollected = Array.from(
      new Set([variant.id, ...prevSlot.collectedIds])
    );
    const nextState: CardSlotState = {
      activeVariantId: variant.id,
      collectedIds: nextCollected,
      rollCount: prevSlot.rollCount + 1,
    };

    setTimeout(() => {
      saveCardSlotState(slotKey, nextState);
      if (effectiveKind === "today") {
        setTodaySlotState(nextState);
        setUseStemSceneToday(false);
      } else {
        setSajuSlotState(nextState);
        setUseStemSceneSaju(false);
      }
      setTotalCollected(getTotalCollectedVariantCount());
      setIsRolling(false);
      setPullBanner(
        `${isPityBoost ? "🌟 달빛 피버! " : ""}${isNew ? "NEW! " : ""}[${variant.code}] ${variant.title} (${variant.tier}) 카드를 뽑았어요!`
      );
      onCollectionChange?.();
    }, 850);
  };

  const triggerFileDownload = (dataUrl: string, fileName: string) => {
    const link = document.createElement("a");
    link.download = fileName;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownload = async (targetRatio: CardRatio) => {
    setRatio(targetRatio);
    setDownloading(targetRatio);
    setShareHint(null);

    const currentVariant =
      effectiveKind === "today" ? todayVariant : sajuVariant;
    const isStemScene = activeUseStemScene;
    const chosenImageSrc = isStemScene
      ? effectiveKind === "today"
        ? todayRank.image
        : stemVisual.bgImage
      : currentVariant.image;
    const fileName =
      effectiveKind === "today"
        ? `daltosaju_${report.input.name}_today_${isStemScene ? todayRank.id : currentVariant.code.toLowerCase()}_${targetRatio.replace(":", "x")}.png`
        : `daltosaju_${report.input.name}_${isStemScene ? stemVisual.themeKey : currentVariant.code.toLowerCase()}_${targetRatio.replace(":", "x")}.png`;

    try {
      const rendered = await renderDaltoCardPng({
        kind: effectiveKind,
        ratio: targetRatio,
        variant: currentVariant,
        report,
        liveToday: todayData,
        fileName,
        imageSrc: chosenImageSrc,
        isStemScene,
      });

      const title =
        effectiveKind === "today"
          ? `${report.input.name}님 오늘의 행운카드 (${currentVariant.code})`
          : `${report.input.name}님 ${currentVariant.tier} 달토 사주 카드 (${currentVariant.code})`;

      if (isMobileOrSafari()) {
        setSavePreview({
          dataUrl: rendered.dataUrl,
          file: rendered.file,
          fileName: rendered.fileName,
          ratio: targetRatio,
          title,
        });
      } else {
        triggerFileDownload(rendered.dataUrl, rendered.fileName);
        setSavedToast(
          effectiveKind === "today"
            ? `${targetRatio} 오늘의 행운카드 [${currentVariant.code}]가 고화질 PNG(1080px)로 저장되었습니다!`
            : `${targetRatio} ${currentVariant.tier} 티어 사주 카드 [${currentVariant.code}]가 고화질 PNG(1080px)로 저장되었습니다!`
        );
        setTimeout(() => setSavedToast(null), 3200);
      }
    } catch {
      setSavedToast("이미지 생성 중 잠시 오류가 발생했습니다. 다시 시도해 주세요.");
      setTimeout(() => setSavedToast(null), 3200);
    } finally {
      setDownloading(null);
    }
  };

  const handleShareToGallery = async () => {
    if (!savePreview) return;
    try {
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (
        typeof nav.share === "function" &&
        (!nav.canShare || nav.canShare({ files: [savePreview.file] }))
      ) {
        await nav.share({
          files: [savePreview.file],
          title: savePreview.title,
        });
        setShareHint("공유 시트에서 '이미지 저장'을 누르면 사진첩에 저장돼요!");
        return;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return;
      }
    }
    setShareHint(
      "현재 브라우저에서는 위 카드 이미지를 길게 눌러 '사진에 저장'을 선택해 주세요!"
    );
  };

  const isCurrentCardUnlocked =
    effectiveKind === "today" ? !isTodayCardLocked : !isSajuCardLocked;
  const rollsUntilFever = 5 - (activeSlotState.rollCount % 5);
  const isNextRollFever = rollsUntilFever === 1;

  return (
    <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3.5 border border-white/90">
      <div className="space-y-1.5 text-left">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-violet-700 bg-violet-100/80 px-2.5 py-0.5 rounded-full">
            <Camera className="w-3 h-3" />
            {effectiveKind === "today" ? "오늘의 행운카드" : "티어별 달토 사주 카드"}
          </span>
          <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
            {effectiveKind === "today"
              ? `${todayStory.todayDateShort} · 행운 ${todayStory.score}점`
              : `${nature.stemEmoji} ${nature.stemShortName} · ${theme.nameKo} 기운`}
          </span>
        </div>
        <h3 className="font-serif text-base sm:text-lg font-black text-slate-900 leading-snug break-keep">
          {effectiveKind === "today"
            ? `${report.input.name}님의 오늘의 행운카드 · ${todayStory.score}점`
            : `${report.input.name}님의 ${sajuVariant.tier} 티어 사주 카드 · ${nature.stemShortName}`}
        </h3>
      </div>

      {/* 1차 탭: mode === "both" 일 때만 표시 */}
      {mode === "both" && (
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-violet-100/70 rounded-2xl">
          <button
            type="button"
            onClick={() => {
              setCardKind("today");
              setPullBanner(null);
            }}
            className={`py-2 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1 ${
              cardKind === "today"
                ? "bg-gradient-to-r from-[#5b469c] to-[#d96b8a] text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>☀️ 오늘의 행운카드</span>
            {isTodayCardLocked && <Lock className="w-3 h-3 opacity-80" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setCardKind("saju");
              setPullBanner(null);
            }}
            className={`py-2 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1 ${
              cardKind === "saju"
                ? "bg-gradient-to-r from-[#5b469c] to-[#d96b8a] text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>✨ 사주 카드</span>
            {isSajuCardLocked && <Lock className="w-3 h-3 opacity-80" />}
          </button>
        </div>
      )}

      {/* 2차 탭: 9:16 / 4:5 비율 전환 */}
      <div className="grid grid-cols-2 gap-2 p-1 bg-orange-100/60 rounded-2xl">
        <button
          type="button"
          onClick={() => setRatio("9:16")}
          className={`py-1.5 rounded-xl text-xs font-extrabold transition ${
            ratio === "9:16"
              ? "bg-white text-orange-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          9:16 (스토리·릴스)
        </button>
        <button
          type="button"
          onClick={() => setRatio("4:5")}
          className={`py-1.5 rounded-xl text-xs font-extrabold transition ${
            ratio === "4:5"
              ? "bg-white text-orange-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          4:5 (피드용)
        </button>
      </div>

      {/* 카드 프리뷰 / 저장 영역 */}
      {effectiveKind === "today" ? (
        isTodayCardLocked ? (
          <div className="rounded-3xl overflow-hidden border-2 border-white bg-gradient-to-br from-[#fef3c7] via-[#fff5eb] to-[#f3e8ff] text-[#2b2242] shadow-lg">
            <div className="relative h-56 overflow-hidden">
              <img
                src={todayRank.image}
                alt={`${todayRank.titleKo} 오늘의 행운카드`}
                className="w-full h-full object-cover object-[50%_52%] blur-[2.5px] opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-amber-950/25 via-violet-950/35 to-[#fff8fc]/90 flex flex-col items-center justify-center p-4 text-center">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-[10.5px] font-extrabold text-amber-800 mb-1.5 shadow">
                  <Lock className="w-3 h-3" />
                  오늘의 행운카드 · 🥕 당근 1개
                </span>
                <p className="font-serif text-sm font-black text-white drop-shadow">
                  {todayRank.emoji} {todayStory.todayDateShort} · 오늘의 등급: {todayRank.titleKo} ({todayStory.score}점)
                </p>
              </div>
            </div>
            <div className="p-3.5 bg-white/92 backdrop-blur-sm border-t border-white text-center space-y-2.5">
              <p className="text-xs text-slate-600 font-semibold break-keep">
                ✨ 20단계 조선 신분 달토 일러스트 · 열람 후 당근 1개로 티어 카드 뽑기 가능
              </p>
              <button
                type="button"
                onClick={onUnlockTodayCard}
                className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] text-white text-xs font-extrabold hover:brightness-105 transition shadow"
              >
                {walletCoins >= 1
                  ? `🥕 당근 1개로 오늘의 행운카드 열기 (보유 ${walletCoins}개)`
                  : "🥕 당근 충전하고 오늘의 행운카드 열기"}
              </button>
            </div>
          </div>
        ) : (
        <>
          <div className="flex justify-center">
            <div
              className={`w-full ${
                ratio === "9:16" ? "max-w-[324px]" : "max-w-[340px]"
              } rounded-[28px] bg-gradient-to-br ${todayTierTheme.bg} text-[#2b2242] relative overflow-hidden shadow-[0_22px_55px_rgba(139,92,246,0.24)] border-2 border-white flex flex-col select-none transition-all duration-300`}
            >
              {/* 상단 풀블리드 오늘의 신분 등급 달토 일러스트 (배지/텍스트 오버레이 없음) */}
              <OhaengSajuCard
                imageSrc={
                  useStemSceneToday ? todayRank.image : todayVariant.image
                }
                imageAlt={
                  useStemSceneToday
                    ? `${todayRank.titleKo} (${todayStory.score}점) 달토 일러스트`
                    : `오늘의 행운지수 ${todayStory.score}점 ${todayVariant.title}`
                }
                fallbackGradient={stemVisual.fallbackGradient}
                fadeColorClass={todayTierTheme.fadeColor}
                objectPositionClass={
                  useStemSceneToday ? "object-[50%_52%]" : "object-[50%_20%]"
                }
                heightClassName={
                  ratio === "9:16"
                    ? "h-[304px] sm:h-[328px]"
                    : "h-[238px] sm:h-[258px]"
                }
              />

              {/* 하단 미니멀 핵심 분위기 설명 */}
              <div
                className={`shrink-0 px-4 text-center border-t border-white/90 ${todayTierTheme.panelBg} ${
                  ratio === "9:16" ? "py-4 space-y-2.5" : "py-3 space-y-2"
                }`}
              >
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black shadow-2xs ${todayRank.pillBg}`}
                  >
                    {todayRank.emoji} {todayRank.titleKo} · {todayStory.score}점
                  </span>
                  <span className="text-[10px] font-bold text-slate-500">
                    {todayStory.todayDateShort}
                  </span>
                </div>

                <h4
                  className={`font-serif font-black leading-snug break-keep text-balance text-[#2b2242] ${
                    ratio === "9:16" ? "text-[14.5px]" : "text-[13px]"
                  }`}
                >
                  “{todayRank.moodHeadline}”
                </h4>

                <p
                  className={`text-slate-600 font-medium leading-relaxed break-keep text-balance ${
                    ratio === "9:16" ? "text-[11px]" : "text-[10px]"
                  }`}
                >
                  {todayRank.moodDesc}
                </p>

                <div className="pt-1 flex justify-center">
                  <span className="font-serif text-[10.5px] font-black tracking-[0.12em] text-[#55447a]">
                    🐇 daltosaju.com
                  </span>
                </div>
              </div>

              {isRolling && (
                <div className="absolute inset-0 z-20 bg-[#1b1334]/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-white px-5 text-center">
                  <Sparkles className="w-8 h-8 text-amber-300 animate-spin" />
                  <p className="font-serif text-base font-black">
                    달토가 새 티어 카드를 소환 중... ✨
                  </p>
                  <p className="text-[11px] text-violet-200">
                    SSR · SR 희귀 달토 에디션이 나올지도 몰라요!
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 사진 저장 버튼 */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={downloading !== null || isRolling}
              onClick={() => void handleDownload("9:16")}
              className="py-3 px-3 rounded-2xl bg-gradient-to-r from-[#5c489b] to-[#c96a8b] hover:brightness-105 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md transition disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {downloading === "9:16" ? "생성 중..." : "9:16 사진 저장"}
            </button>
            <button
              type="button"
              disabled={downloading !== null || isRolling}
              onClick={() => void handleDownload("4:5")}
              className="py-3 px-3 rounded-2xl bg-white hover:bg-violet-50 border border-violet-200 text-[#4c3787] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {downloading === "4:5" ? "생성 중..." : "4:5 사진 저장"}
            </button>
          </div>
        </>
        )
      ) : isSajuCardLocked ? (
        <div className="rounded-3xl overflow-hidden border-2 border-white bg-gradient-to-br from-[#fce7f3] via-[#fff2ea] to-[#f4ecff] text-[#2b2242] shadow-lg">
          <div className="relative h-56 overflow-hidden">
            <img
              src={stemVisual.bgImage}
              alt={`${stemVisual.themeLabel}(${stemVisual.stemLabelKo}) 달토 사주 카드`}
              className="w-full h-full object-cover object-[50%_58%] blur-[2.5px] opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-violet-950/25 via-violet-950/35 to-[#fff8fc]/90 flex flex-col items-center justify-center p-4 text-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[10.5px] font-extrabold text-violet-700 mb-1.5 shadow">
                <Lock className="w-3 h-3" />
                {sajuVariant.tier} 티어 달토 사주 카드 잠금됨
              </span>
              <p className="font-serif text-sm font-black text-white drop-shadow">
                {report.input.name}님 · {report.tierBadge}
              </p>
            </div>
          </div>
          <div className="p-3.5 bg-white/90 backdrop-blur-sm border-t border-white text-center space-y-2.5">
            <p className="text-xs text-slate-600 font-semibold break-keep">
              ✨ 티어별 16종 랜덤 일러스트 · 열람 후 당근 1개로 다시 뽑기 가능 ({ratio} PNG)
            </p>
            <button
              type="button"
              onClick={onUnlockSajuCard}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] text-white text-xs font-extrabold hover:brightness-105 transition shadow"
            >
              {walletCoins >= coinCost
                ? `🥕 당근 ${coinCost}개로 바로 열기 (보유 ${walletCoins}개)`
                : "🥕 당근 충전하고 달토 사주 카드 저장하기"}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex justify-center">
            <div
              className={`w-full ${
                ratio === "9:16" ? "max-w-[324px]" : "max-w-[340px]"
              } rounded-[28px] bg-gradient-to-br ${tierTheme.bg} text-[#2b2242] relative overflow-hidden shadow-[0_22px_55px_rgba(139,92,246,0.24)] border-2 border-white flex flex-col select-none transition-all duration-300`}
            >
              {/* 1) 상단 풀블리드 나의 오행 대표 일러스트 (상단 배지·텍스트박스 없음) */}
              <OhaengSajuCard
                imageSrc={
                  useStemSceneSaju ? stemVisual.bgImage : sajuVariant.image
                }
                imageAlt={
                  useStemSceneSaju
                    ? `${stemVisual.themeLabel}(${stemVisual.stemLabelKo}) 달토 일러스트`
                    : `${sajuVariant.tier} 티어 ${sajuVariant.title}`
                }
                fallbackGradient={stemVisual.fallbackGradient}
                fadeColorClass={tierTheme.fadeColor}
                objectPositionClass={
                  useStemSceneSaju ? "object-[50%_58%]" : "object-[50%_20%]"
                }
                heightClassName={
                  ratio === "9:16"
                    ? "h-[304px] sm:h-[328px]"
                    : "h-[238px] sm:h-[258px]"
                }
              />

              {/* 2) 하단 미니멀 사주 핵심 분위기 설명 */}
              <div
                className={`shrink-0 px-4 text-center border-t border-white/90 ${tierTheme.panelBg} ${
                  ratio === "9:16" ? "py-4 space-y-2.5" : "py-3 space-y-2"
                }`}
              >
                <p className={`text-[10.5px] font-extrabold ${tierTheme.accentText}`}>
                  {stemVisual.emoji} {stemVisual.themeLabel}({stemVisual.stemLabelKo})
                </p>

                <h4
                  className={`font-serif font-black leading-snug break-keep text-balance text-[#2b2242] ${
                    ratio === "9:16" ? "text-[14.5px]" : "text-[13px]"
                  }`}
                >
                  “{cleanSajuHeadline}”
                </h4>

                <p
                  className={`text-slate-600 font-medium leading-relaxed break-keep text-balance ${
                    ratio === "9:16" ? "text-[11px]" : "text-[10px]"
                  }`}
                >
                  {nature.metaphorDesc}
                </p>

                <div className="pt-1 flex justify-center">
                  <span className="font-serif text-[10.5px] font-black tracking-[0.12em] text-[#55447a]">
                    🐇 daltosaju.com
                  </span>
                </div>
              </div>

              {isRolling && (
                <div className="absolute inset-0 z-20 bg-[#1b1334]/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-white px-5 text-center">
                  <Sparkles className="w-8 h-8 text-amber-300 animate-spin" />
                  <p className="font-serif text-base font-black">
                    달토가 새 티어 카드를 소환 중... ✨
                  </p>
                  <p className="text-[11px] text-violet-200">
                    SSR · SR 희귀 달토 에디션이 나올지도 몰라요!
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 사진 저장 버튼 */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={downloading !== null || isRolling}
              onClick={() => void handleDownload("9:16")}
              className="py-3 px-3 rounded-2xl bg-gradient-to-r from-[#5c489b] to-[#c96a8b] hover:brightness-105 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md transition disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {downloading === "9:16" ? "생성 중..." : "9:16 사진 저장"}
            </button>
            <button
              type="button"
              disabled={downloading !== null || isRolling}
              onClick={() => void handleDownload("4:5")}
              className="py-3 px-3 rounded-2xl bg-white hover:bg-violet-50 border border-violet-200 text-[#4c3787] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {downloading === "4:5" ? "생성 중..." : "4:5 사진 저장"}
            </button>
          </div>
        </>
      )}

      {/* 달토 카드 다시 뽑기 & 수집 도감 패널 */}
      {isCurrentCardUnlocked && (
        <div className="rounded-2xl bg-gradient-to-b from-[#fff8f0] via-[#fdf4fc] to-[#f8f3ff] border border-violet-200/80 p-3.5 space-y-2.5 text-left">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <Dices className="w-4 h-4 text-[#5c489b] shrink-0" />
              <span className="text-xs font-black text-[#2b2242]">
                달토 카드 다시 뽑기
              </span>
              <span className="rounded-full bg-violet-100 text-violet-800 px-2 py-0.5 text-[10px] font-extrabold">
                도감 {totalCollected}/16종
              </span>
            </div>
            <span
              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                isNextRollFever
                  ? "bg-amber-100 text-amber-800 border border-amber-300"
                  : "bg-white/90 text-slate-500 border border-violet-100"
              }`}
            >
              {isNextRollFever
                ? "🌟 다음 뽑기 SR 이상 확정!"
                : `달빛 피버까지 ${rollsUntilFever}회`}
            </span>
          </div>

          {pullBanner && (
            <p className="rounded-xl bg-gradient-to-r from-[#2a1d4f] to-[#5c489b] text-amber-200 px-3 py-2 text-[11px] font-extrabold leading-snug break-keep shadow-xs">
              🎉 {pullBanner}
            </p>
          )}

          <button
            type="button"
            disabled={isRolling}
            onClick={handleRedraw}
            className="w-full py-2.5 px-3 rounded-2xl bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 text-white text-xs font-black shadow-md transition disabled:opacity-60 flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />
            {isRolling
              ? "새 카드 소환 중..."
              : walletCoins >= 1
              ? `🥕 당근 1개로 새 카드 다시 뽑기 (보유 ${walletCoins}개)`
              : "🥕 당근 충전하고 새 카드 다시 뽑기"}
          </button>

          <p className="text-[10px] text-slate-500 text-center break-keep">
            등장 확률 · 👑 SSR 10% · 💎 SR 20% · 🎀 S 35% · 🌙 A 35% (수집한 카드는 사라지지 않아요!)
          </p>

          {collectedVariants.length > 0 && (
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-600">
                <span>
                  수집한 카드 ({collectedVariants.length}종) · 눌러서 PNG 저장 교체
                </span>
                <span className="text-violet-700 font-extrabold">
                  현재:{" "}
                  {activeUseStemScene
                    ? effectiveKind === "today"
                      ? `${todayRank.titleKo}`
                      : stemVisual.themeLabel
                    : activeVariant.code}
                </span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={handleSelectStemScene}
                  className={`shrink-0 w-[68px] rounded-xl overflow-hidden border-2 bg-white text-left transition ${
                    activeUseStemScene
                      ? "border-[#5c489b] ring-2 ring-violet-200 shadow-xs"
                      : "border-white/90 hover:border-violet-300 opacity-85 hover:opacity-100"
                  }`}
                >
                  <div className="relative h-14 w-full overflow-hidden">
                    <img
                      src={
                        effectiveKind === "today"
                          ? todayRank.image
                          : stemVisual.bgImage
                      }
                      alt={
                        effectiveKind === "today"
                          ? todayRank.titleKo
                          : stemVisual.themeLabel
                      }
                      className="w-full h-full object-cover object-[50%_54%]"
                    />
                    <span className="absolute top-1 left-1 rounded-full bg-emerald-900/80 text-emerald-100 px-1.5 py-0 text-[8.5px] font-black leading-tight">
                      {effectiveKind === "today" ? "오늘 신분" : "내 오행"}
                    </span>
                  </div>
                  <p className="px-1 py-1 text-[9px] font-bold text-slate-700 truncate">
                    {effectiveKind === "today"
                      ? todayRank.titleKo
                      : stemVisual.themeLabel}
                  </p>
                </button>
                {collectedVariants.map((v) => {
                  const isActive = !activeUseStemScene && v.id === activeVariant.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectCollectedVariant(v.id)}
                      className={`shrink-0 w-[68px] rounded-xl overflow-hidden border-2 bg-white text-left transition ${
                        isActive
                          ? "border-[#5c489b] ring-2 ring-violet-200 shadow-xs"
                          : "border-white/90 hover:border-violet-300 opacity-85 hover:opacity-100"
                      }`}
                    >
                      <div className="relative h-14 w-full overflow-hidden">
                        <img
                          src={v.image}
                          alt={v.title}
                          className="w-full h-full object-cover object-[50%_20%]"
                        />
                        <span className="absolute top-1 left-1 rounded-full bg-slate-900/75 text-amber-200 px-1.5 py-0 text-[8.5px] font-black leading-tight">
                          {v.tier}
                        </span>
                      </div>
                      <p className="px-1 py-1 text-[9px] font-bold text-slate-700 truncate">
                        {v.title}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {savedToast && (
        <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" />
          {savedToast}
        </p>
      )}

      {/* iPhone / Safari 사진첩 저장 미리보기 모달 */}
      {savePreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#1b1334]/65 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full max-w-[430px] rounded-t-[32px] sm:rounded-[32px] bg-gradient-to-b from-[#fdf6f0] via-[#fdf4fc] to-[#fff9f3] border border-white/90 shadow-[0_24px_60px_rgba(42,29,79,0.3)] p-5 space-y-3.5 max-h-[92vh] overflow-y-auto text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-serif text-base font-black text-[#2b2242]">
                  ✨ 고화질 카드 저장 ({savePreview.ratio})
                </h4>
                <p className="text-[11px] font-bold text-slate-500 truncate">
                  {savePreview.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSavePreview(null)}
                aria-label="저장 창 닫기"
                className="w-8 h-8 rounded-full glass-pill hover:bg-white flex items-center justify-center text-[#4c3787] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-violet-50/90 border border-violet-200/80 px-3.5 py-2.5 space-y-1">
              <p className="text-[11.5px] font-black text-[#4c3787]">
                📲 아이폰 · 사파리 사진첩 저장 안내
              </p>
              <p className="text-[11px] text-slate-700 leading-snug break-keep">
                아래 <strong>&lsquo;사진첩에 바로 저장&rsquo;</strong> 버튼을 눌러{" "}
                <strong>&lsquo;이미지 저장&rsquo;</strong>을 선택하거나,{" "}
                <strong>아래 카드 이미지를 길게 눌러 &lsquo;사진에 저장&rsquo;</strong>하세요!
              </p>
            </div>

            <div className="flex justify-center bg-[#1b1334]/5 rounded-2xl p-2 border border-white">
              <img
                src={savePreview.dataUrl}
                alt="저장용 달토 카드"
                className="max-h-[46vh] w-auto mx-auto rounded-2xl shadow-xl border-2 border-white select-auto"
              />
            </div>

            {shareHint && (
              <p className="text-[11px] font-extrabold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-center break-keep">
                {shareHint}
              </p>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleShareToGallery()}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-lg transition flex items-center justify-center gap-2"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>📤 사진첩에 바로 저장 (공유 시트)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(savePreview.dataUrl, savePreview.fileName)
                }
                className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-violet-50 border border-violet-200 text-[#4c3787] text-xs font-extrabold transition flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>💾 파일로 다운로드</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
