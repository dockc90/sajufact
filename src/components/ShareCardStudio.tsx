"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { Camera, Check, Crown, Download, Lock, RefreshCw, Share2, Smartphone, X } from "lucide-react";
import { withAssetVersion } from "@/lib/asset-version";
import { LuckyCardPreview, SajuCardPreview } from "@/components/CardFramePreviews";
import { LiveCardCanvasPreview } from "@/components/LiveCardCanvasPreview";
import { HorizontalScrollStrip } from "@/components/HorizontalScrollStrip";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import {
  LUCKY_FRAME_OPTIONS,
  SAJU_FRAME_OPTIONS,
  type LuckyFrameId,
  type SajuFrameId,
} from "@/lib/card-frames";
import {
  STEM_BG_VARIANTS,
  STEM_BG_VARIANT_META,
  getStemBgTheme,
  resolveStemVisual,
  type StemBgVariant,
} from "@/lib/elementVisuals";
import {
  LUCKY_RANK_VARIANTS,
  LUCKY_RANK_VARIANT_META,
  getLuckyRankByScore,
  getLuckyRankImage,
  type LuckyRankVariant,
} from "@/lib/luckyRanks";
import {
  CARD_VARIANTS,
  getVariantsByTier,
  type CardTierKey,
  type CardVariant,
} from "@/lib/card-collection";
import { buildNatureStory, buildTodayCardStory } from "@/lib/nature-story";
import { ELEMENT_THEMES, calculateTodayFortune } from "@/lib/saju-constants";
import type { SajuReport, TodayFortuneReport } from "@/lib/saju-types";
import { preventKoreanWidow } from "@/lib/text-balance";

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

const CARD_VARIANT_STORAGE_KEY = "daltosaju_card_variants_v2";
const CARD_FRAME_STORAGE_KEY = "daltosaju_card_frames_v1";

function readPersistedFrame<T extends string>(
  key: "today" | "saju",
  allowed: readonly T[],
  fallback: T
): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(CARD_FRAME_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Record<string, string>;
    const val = parsed?.[key] as T | undefined;
    return val && allowed.includes(val) ? val : fallback;
  } catch {
    return fallback;
  }
}

function writePersistedFrame(key: "today" | "saju", value: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(CARD_FRAME_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const next = parsed && typeof parsed === "object" ? parsed : {};
    next[key] = value;
    window.localStorage.setItem(CARD_FRAME_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

interface PersistedVariantSlot<T extends number> {
  active: T;
  collected: T[];
}

function readPersistedVariantSlot<T extends number>(
  slotKey: string,
  allowed: readonly T[]
): PersistedVariantSlot<T> {
  const fallback = allowed[0];
  if (typeof window === "undefined") {
    return { active: fallback, collected: [fallback] };
  }
  try {
    const raw = window.localStorage.getItem(CARD_VARIANT_STORAGE_KEY);
    if (!raw) return { active: fallback, collected: [fallback] };
    const parsed = JSON.parse(raw) as Record<
      string,
      { active?: number; collected?: number[] }
    >;
    const entry = parsed?.[slotKey];
    if (!entry) return { active: fallback, collected: [fallback] };
    const validCollected = Array.from(
      new Set(
        (entry.collected ?? []).filter((n): n is T => allowed.includes(n as T))
      )
    );
    const active = allowed.includes(entry.active as T)
      ? (entry.active as T)
      : validCollected[0] ?? fallback;
    if (!validCollected.includes(active)) {
      validCollected.unshift(active);
    }
    return { active, collected: validCollected };
  } catch {
    return { active: fallback, collected: [fallback] };
  }
}

function writePersistedVariantSlot<T extends number>(
  slotKey: string,
  slot: PersistedVariantSlot<T>
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(CARD_VARIANT_STORAGE_KEY);
    const parsed = raw
      ? (JSON.parse(raw) as Record<string, PersistedVariantSlot<number>>)
      : {};
    const next = parsed && typeof parsed === "object" ? parsed : {};
    next[slotKey] = slot;
    window.localStorage.setItem(CARD_VARIANT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function RabbitIllustrationStrip({
  items,
  selectedId,
  collectedIds,
  onSelectCollected,
  onPreviewLockedClick,
}: {
  items: Array<{
    id: number;
    src: string;
    label: string;
    isFree?: boolean;
    isHidden?: boolean;
    moodLabel?: string;
  }>;
  selectedId: number;
  collectedIds: readonly number[];
  onSelectCollected?: (id: number) => void;
  onPreviewLockedClick?: (id: number) => void;
}) {
  return (
    <div className="rounded-2xl bg-white/85 border border-[#e9dff2] px-2.5 py-2 shadow-2xs space-y-1.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[10.5px] font-extrabold text-[#4e3a8f] truncate">
            달토끼 일러스트 {items.length}종 미리보기
          </span>
          <span className="rounded-full bg-[#f5efff] border border-[#e9dff2] px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#6d42c7] whitespace-nowrap shrink-0">
            보유 {collectedIds.length}/{items.length}
          </span>
        </div>
        <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap shrink-0">
          좌우로 슬라이드
        </span>
      </div>
      <HorizontalScrollStrip
        ariaLabel="달토끼 일러스트 미리보기"
        autoCenterActive
        activeKey={selectedId}
        contentClassName="flex items-center gap-2 p-0.5 pb-1"
      >
        {items.map((item) => {
          const isSelected = item.id === selectedId;
          const isCollected = collectedIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              data-active={isSelected ? "true" : undefined}
              aria-pressed={isSelected}
              onClick={() => {
                if (isCollected) {
                  if (!isSelected) {
                    onSelectCollected?.(item.id);
                  }
                } else {
                  onPreviewLockedClick?.(item.id);
                }
              }}
              className={`relative w-[calc((100%-16px)/2.2)] sm:w-[calc((100%-24px)/3.2)] aspect-[4/3] rounded-xl overflow-hidden shrink-0 border-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6d42c7] ${
                isSelected
                  ? "border-[#6d42c7] ring-2 ring-[#6d42c7]/30 shadow-sm"
                  : isCollected
                    ? "border-[#c4b5fd] hover:border-[#6d42c7]"
                    : item.isHidden
                      ? "border-[#f7d78c] ring-1 ring-[#f7d78c]/55 hover:brightness-105"
                      : "border-white/90 opacity-90 hover:opacity-100"
              }`}
              title={
                isSelected
                  ? `${item.label} (현재 적용 중)`
                  : isCollected
                    ? `${item.label} (보유 중 · 탭하여 적용)`
                    : `${item.label} (미리보기 · 다시 뽑기로 획득)`
              }
            >
              <Image
                src={withAssetVersion(item.src)}
                alt={item.label}
                fill
                sizes="(max-width: 640px) 160px, 160px"
                quality={60}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="object-cover object-[50%_42%] pointer-events-none"
              />
              {isSelected ? (
                <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-full bg-[#4e3a8f] text-white px-1.5 py-0.5 text-[9px] font-black shadow-2xs">
                  적용 중
                </span>
              ) : isCollected ? (
                <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-full bg-white/95 text-[#4e3a8f] border border-[#e9dff2] px-1.5 py-0.5 text-[9px] font-extrabold shadow-2xs">
                  {item.isFree ? "무료 보유" : "보유"}
                </span>
              ) : item.isHidden ? (
                <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-full bg-gradient-to-r from-[#1b1334]/95 via-[#291c4d]/95 to-[#4e3a8f]/95 text-[#f7d78c] border border-[#f7d78c]/70 px-1.5 py-0.5 text-[9px] font-black shadow-sm">
                  ✨ 히든
                </span>
              ) : null}
              <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-full bg-[#261e3c]/70 text-white px-1.5 py-0.5 text-[9px] font-bold backdrop-blur-2xs">
                {item.moodLabel ? `#${item.id} ${item.moodLabel}` : `#${item.id}`}
              </span>
            </button>
          );
        })}
      </HorizontalScrollStrip>
    </div>
  );
}

function createCardFileName(kind: CardKind): string {
  const uniqueSuffix = Date.now().toString(36).slice(-5);
  return kind === "today"
    ? `dalto_luck_${uniqueSuffix}.png`
    : `dalto_saju_${uniqueSuffix}.png`;
}

export function ShareCardStudio({
  report,
  liveToday,
  mode = "both",
  isTodayCardLocked = false,
  isSajuCardLocked = false,
  walletCoins = 0,
  coinCost = 1,
  onUnlockTodayCard,
  onUnlockSajuCard,
  onRedrawCard,
  onOpenChargeModal,
}: ShareCardStudioProps) {
  const [cardKind, setCardKind] = useState<CardKind>("today");
  const [ratio, setRatio] = useState<CardRatio>("9:16");
  const [luckyFrame, setLuckyFrame] = useState<LuckyFrameId>("aurora");
  const [sajuFrame, setSajuFrame] = useState<SajuFrameId>("personalColor");
  const [showLockClock, setShowLockClock] = useState(false);
  const [downloading, setDownloading] = useState<CardRatio | null>(null);
  const [isRedrawing, setIsRedrawing] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [savePreview, setSavePreview] = useState<SavePreviewState | null>(null);
  const [shareHint, setShareHint] = useState<string | null>(null);

  useBodyScrollLock(Boolean(savePreview));

  const effectiveKind: CardKind =
    mode === "today" ? "today" : mode === "saju" ? "saju" : cardKind;

  const theme = ELEMENT_THEMES[report.dominantElement];
  const nature = useMemo(() => buildNatureStory(report), [report]);
  const cardTier = resolveCardTier(report.tierBadge);

  const todayData = useMemo(
    () =>
      liveToday ??
      report.todayReport ??
      calculateTodayFortune(
        report.input,
        report.dayMasterHanja,
        report.dayBranchHanja || "午",
        report.weakestElement
      ),
    [liveToday, report]
  );
  const todayStory = useMemo(
    () => buildTodayCardStory(report, todayData),
    [report, todayData]
  );
  const todayRank = getLuckyRankByScore(todayStory.score);
  const stemTheme = getStemBgTheme(report.dayMasterHanja);
  const sajuStorageKey = `saju:v3:${stemTheme.themeKey}`;
  const todayStorageKey = `today:v3:${todayRank.id}`;

  const [sajuImageVariant, setSajuImageVariant] = useState<StemBgVariant>(1);
  const [collectedSajuVariants, setCollectedSajuVariants] = useState<
    StemBgVariant[]
  >([1]);
  const [todayImageVariant, setTodayImageVariant] =
    useState<LuckyRankVariant>(1);
  const [collectedTodayVariants, setCollectedTodayVariants] = useState<
    LuckyRankVariant[]
  >([1]);
  // 기존에 사주카드 스페셜/히든 일러스트(#2~#12)를 당근으로 결제해 보유한 고객은 잠금 제외
  const effectiveSajuCardLocked =
    isSajuCardLocked && collectedSajuVariants.length <= 1;

  useEffect(() => {
    queueMicrotask(() => {
      const savedSaju = readPersistedVariantSlot(
        sajuStorageKey,
        STEM_BG_VARIANTS
      );
      setSajuImageVariant(savedSaju.active);
      setCollectedSajuVariants(savedSaju.collected);
    });
  }, [sajuStorageKey]);

  useEffect(() => {
    queueMicrotask(() => {
      const savedToday = readPersistedVariantSlot(
        todayStorageKey,
        LUCKY_RANK_VARIANTS
      );
      setTodayImageVariant(savedToday.active);
      setCollectedTodayVariants(savedToday.collected);
    });
  }, [todayStorageKey]);

  useEffect(() => {
    queueMicrotask(() => {
      setLuckyFrame(
        readPersistedFrame(
          "today",
          LUCKY_FRAME_OPTIONS.map((o) => o.id),
          "aurora"
        )
      );
      setSajuFrame(
        readPersistedFrame(
          "saju",
          SAJU_FRAME_OPTIONS.map((o) => o.id),
          "personalColor"
        )
      );
    });
  }, []);

  const hasHiddenToday = collectedTodayVariants.some(
    (v) => LUCKY_RANK_VARIANT_META[v]?.tier === "hidden"
  );
  const hasHiddenSaju = collectedSajuVariants.some(
    (v) => STEM_BG_VARIANT_META[v]?.tier === "hidden"
  );
  const isLuckyFrameLocked = luckyFrame === "wishcore" && !hasHiddenToday;
  const isSajuFrameLocked = sajuFrame === "opalHidden" && !hasHiddenSaju;

  const selectLuckyFrame = (next: LuckyFrameId) => {
    setLuckyFrame(next);
    if (next !== "wishcore" || hasHiddenToday) {
      writePersistedFrame("today", next);
    }
  };

  const selectSajuFrame = (next: SajuFrameId) => {
    setSajuFrame(next);
    if (next !== "opalHidden" || hasHiddenSaju) {
      writePersistedFrame("saju", next);
    }
  };

  const showToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => {
      setSavedToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const applySajuVariant = (next: StemBgVariant, nextCollected: StemBgVariant[]) => {
    setSajuImageVariant(next);
    setCollectedSajuVariants(nextCollected);
    writePersistedVariantSlot(sajuStorageKey, {
      active: next,
      collected: nextCollected,
    });
  };

  const applyTodayVariant = (
    next: LuckyRankVariant,
    nextCollected: LuckyRankVariant[]
  ) => {
    setTodayImageVariant(next);
    setCollectedTodayVariants(nextCollected);
    writePersistedVariantSlot(todayStorageKey, {
      active: next,
      collected: nextCollected,
    });
  };

  const hasAllSajuVariants =
    collectedSajuVariants.length >= STEM_BG_VARIANTS.length;
  const hasAllTodayVariants =
    collectedTodayVariants.length >= LUCKY_RANK_VARIANTS.length;

  const pickNextVariant = (options?: { preferHidden?: boolean }) => {
    const unseen = STEM_BG_VARIANTS.filter(
      (v) => !collectedSajuVariants.includes(v)
    );
    const unseenHidden = unseen.filter(
      (v) => STEM_BG_VARIANT_META[v].tier === "hidden"
    );
    const pool =
      options?.preferHidden && unseenHidden.length > 0
        ? unseenHidden
        : unseen.length > 0
          ? unseen
          : STEM_BG_VARIANTS.filter((v) => v !== sajuImageVariant);
    const next = pool[Math.floor(Math.random() * pool.length)] ?? 1;
    const nextCollected = collectedSajuVariants.includes(next)
      ? collectedSajuVariants
      : [...collectedSajuVariants, next];
    applySajuVariant(next, nextCollected);
    const meta = STEM_BG_VARIANT_META[next];
    if (meta.tier === "hidden") {
      setSajuFrame("opalHidden");
      writePersistedFrame("saju", "opalHidden");
    }
    showToast(
      unseen.length > 0
        ? meta.tier === "hidden"
          ? `🌟 히든 #${next} '${meta.label}' 소환 성공! 히든 전용 '진주 오팔' 프레임이 자동 해금되었어요!`
          : `✨ 사주카드 새 일러스트 #${next} '${meta.label}' 적용! (보유 ${nextCollected.length}/${STEM_BG_VARIANTS.length})`
        : `✨ 보유 중인 사주카드 일러스트 #${next} '${meta.label}'로 전환했어요!`
    );
  };

  const pickNextTodayVariant = (options?: { preferHidden?: boolean }) => {
    const unseen = LUCKY_RANK_VARIANTS.filter(
      (v) => !collectedTodayVariants.includes(v)
    );
    const unseenHidden = unseen.filter(
      (v) => LUCKY_RANK_VARIANT_META[v].tier === "hidden"
    );
    const pool =
      options?.preferHidden && unseenHidden.length > 0
        ? unseenHidden
        : unseen.length > 0
          ? unseen
          : LUCKY_RANK_VARIANTS.filter((v) => v !== todayImageVariant);
    const next = pool[Math.floor(Math.random() * pool.length)] ?? 1;
    const nextCollected = collectedTodayVariants.includes(next)
      ? collectedTodayVariants
      : [...collectedTodayVariants, next];
    applyTodayVariant(next, nextCollected);
    const meta = LUCKY_RANK_VARIANT_META[next];
    if (meta.tier === "hidden") {
      setLuckyFrame("wishcore");
      writePersistedFrame("today", "wishcore");
    }
    showToast(
      unseen.length > 0
        ? meta.tier === "hidden"
          ? `🌟 히든 #${next} '${meta.label}' 소환 성공! 히든 전용 '진주 리본 포카' 프레임이 자동 해금되었어요!`
          : `✨ 행운카드 새 일러스트 #${next} '${meta.label}' 적용! (보유 ${nextCollected.length}/${LUCKY_RANK_VARIANTS.length})`
        : `✨ 보유 중인 행운카드 일러스트 #${next} '${meta.label}'로 전환했어요!`
    );
  };

  const buildInviteShareUrl = (): string => {
    const params = new URLSearchParams({
      inviter: report.input.name,
      inviterBirth: report.input.birthDate,
    });
    return `https://www.daltosaju.com/?${params.toString()}`;
  };

  const handleShareInvite = async () => {
    const shareUrl = buildInviteShareUrl();
    const shareText = `${report.input.name}님의 사주 한 줄: "${report.oneLineFact}" ✨ 너도 사주 뽑고 나랑 궁합 비교해보기!`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "달토사주 · 너도 사주 뽑고 나랑 궁합 비교해보기",
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      showToast("초대 링크가 복사되었어요! 친구에게 공유해 보세요 💌");
    } catch {
      showToast(`공유 링크: ${shareUrl}`);
    }
  };

  const triggerPaidRedraw = (
    kind: "today" | "saju",
    preferHidden = false
  ) => {
    if (isRedrawing) return;
    if (walletCoins < 1) {
      onOpenChargeModal?.();
      return;
    }
    if (!onRedrawCard) {
      showToast("지갑 연결 상태를 확인한 뒤 다시 시도해 주세요.");
      onOpenChargeModal?.();
      return;
    }
    setIsRedrawing(true);
    try {
      const ok = onRedrawCard(kind, 1);
      if (ok) {
        if (kind === "today") {
          pickNextTodayVariant({ preferHidden });
        } else {
          pickNextVariant({ preferHidden });
        }
      } else {
        onOpenChargeModal?.();
      }
    } finally {
      setTimeout(() => setIsRedrawing(false), 600);
    }
  };

  const stemVisual = resolveStemVisual(
    report.dayMasterHanja,
    report.input.gender,
    sajuImageVariant
  );
  const stemVisuals = STEM_BG_VARIANTS.map((v) =>
    resolveStemVisual(report.dayMasterHanja, report.input.gender, v)
  );
  const todayRankImage = getLuckyRankImage(
    todayRank,
    todayImageVariant,
    report.input.gender
  );

  const sajuThumbnails = stemVisuals.map((v, idx) => {
    const id = (idx + 1) as StemBgVariant;
    const meta = STEM_BG_VARIANT_META[id];
    return {
      id,
      src: v.bgImage,
      label: `#${id} ${meta.label}`,
      isFree: meta.tier === "free",
      isHidden: meta.tier === "hidden",
      moodLabel: meta.label,
    };
  });
  const todayThumbnails = LUCKY_RANK_VARIANTS.map((v) => {
    const meta = LUCKY_RANK_VARIANT_META[v];
    return {
      id: v,
      src: getLuckyRankImage(todayRank, v, report.input.gender),
      label: `#${v} ${meta.label}`,
      isFree: meta.tier === "free",
      isHidden: meta.tier === "hidden",
      moodLabel: meta.label,
    };
  });
  const todayVariant: CardVariant =
    getVariantsByTier(todayStory.scoreTier)[0] ?? CARD_VARIANTS[0];
  const sajuVariant: CardVariant =
    getVariantsByTier(cardTier)[0] ?? CARD_VARIANTS[0];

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
    const chosenImageSrc =
      effectiveKind === "today" ? todayRankImage : stemVisual.bgImage;
    const fileName = createCardFileName(effectiveKind);

    try {
      const { renderDaltoCardPng } = await import("@/lib/card-canvas-renderer");
      const rendered = await renderDaltoCardPng({
        kind: effectiveKind,
        ratio: targetRatio,
        variant: currentVariant,
        report,
        liveToday: todayData,
        fileName,
        imageSrc: chosenImageSrc,
        isStemScene: true,
        luckyFrame: isLuckyFrameLocked ? "aurora" : luckyFrame,
        sajuFrame: isSajuFrameLocked ? "personalColor" : sajuFrame,
        variantId:
          effectiveKind === "today" ? todayImageVariant : sajuImageVariant,
      });

      const isIosDevice =
        typeof navigator !== "undefined" &&
        (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
          (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

      if (isIosDevice) {
        const nav = navigator as Navigator & {
          canShare?: (data: ShareData) => boolean;
        };
        if (
          typeof nav.share === "function" &&
          (!nav.canShare || nav.canShare({ files: [rendered.file] }))
        ) {
          try {
            await nav.share({
              files: [rendered.file],
              title:
                effectiveKind === "today"
                  ? "달토사주 오늘의 행운카드"
                  : "달토사주 내 사주 카드",
            });
            setSavedToast("공유 시트에서 '이미지 저장'을 선택해 주세요.");
            setTimeout(() => setSavedToast(null), 3200);
            return;
          } catch (shareErr) {
            if ((shareErr as { name?: string })?.name === "AbortError") {
              return;
            }
          }
        }

        // iOS 인앱 브라우저 등 Web Share 미지원 시 이미지를 길게 눌러 저장할 수 있도록 미리보기 모달 오픈
        setSavePreview({
          dataUrl: rendered.dataUrl,
          file: rendered.file,
          fileName: rendered.fileName,
          ratio: targetRatio,
          title:
            effectiveKind === "today"
              ? "달토사주 오늘의 행운카드"
              : "달토사주 내 사주 카드",
        });
        setShareHint("이미지를 길게 눌러 '사진 앱에 저장'을 선택해 주세요.");
        return;
      }

      triggerFileDownload(rendered.dataUrl, rendered.fileName);
      setSavedToast("갤러리에 저장했습니다.");
      setTimeout(() => setSavedToast(null), 3200);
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

  return (
    <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3.5 border border-white/90">
      <div className="space-y-1.5 text-left">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-violet-700 bg-violet-100/80 px-2.5 py-0.5 rounded-full">
              <Camera className="w-3 h-3" />
              {effectiveKind === "today" ? "오늘의 행운카드" : "나의 사주 카드"}
            </span>
            {((effectiveKind === "saju" && !effectiveSajuCardLocked) ||
              (effectiveKind === "today" && !isTodayCardLocked)) && (
              <span className="inline-flex items-center rounded-full bg-[#ecfdf5] text-[#047857] border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap">
                {effectiveKind === "today"
                  ? "#1 기본 무료 · 12종 컬렉션"
                  : "해금 완료 · 12종 컬렉션"}
              </span>
            )}
          </div>
          <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
            {effectiveKind === "today"
              ? isTodayCardLocked
                ? `${todayStory.todayDateShort} · 잠금됨`
                : `${todayStory.todayDateShort} · ${todayRank.titleKo}`
              : `${nature.stemEmoji} ${nature.stemShortName} · 원국 ${theme.nameKo} ${nature.dominantPct}%`}
          </span>
        </div>
        <h3 className="font-serif text-base sm:text-lg font-black text-slate-900 leading-snug break-keep text-balance">
          {effectiveKind === "today" ? (
            isTodayCardLocked ? (
              "오늘의 신분 토끼 카드"
            ) : (
              <>
                오늘의 행운카드 ·{" "}
                <span className="inline-block whitespace-nowrap">
                  {todayRank.emoji} {todayRank.titleKo} ({todayStory.score}점)
                </span>
              </>
            )
          ) : (
            <>
              나의 사주 카드 ·{" "}
              <span className="inline-block whitespace-nowrap">
                {stemVisual.themeLabel}({stemVisual.stemLabelKo})
              </span>
            </>
          )}
        </h3>
      </div>

      {/* 1차 탭: mode === "both" 일 때만 표시 */}
      {mode === "both" && (
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-violet-100/70 rounded-2xl">
          <button
            type="button"
            onClick={() => setCardKind("today")}
            className={`py-2 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1 whitespace-nowrap ${
              cardKind === "today"
                ? "bg-gradient-to-r from-[#4e3a8f] to-[#b54872] text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>☀️ 오늘의 행운카드</span>
            {isTodayCardLocked && <Lock className="w-3 h-3 opacity-80" />}
          </button>

          <button
            type="button"
            onClick={() => setCardKind("saju")}
            className={`py-2 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1 whitespace-nowrap ${
              cardKind === "saju"
                ? "bg-gradient-to-r from-[#4e3a8f] to-[#b54872] text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>✨ 사주 카드</span>
            {effectiveSajuCardLocked && <Lock className="w-3 h-3 opacity-80" />}
          </button>
        </div>
      )}

      {/* 2차 탭: 9:16 / 4:5 비율 전환 + 잠금화면 시계 미리보기 */}
      <div className="space-y-1.5">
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
            9:16 (스토리·잠금화면)
          </button>
          <button
            type="button"
            onClick={() => {
              setRatio("4:5");
              setShowLockClock(false);
            }}
            className={`py-1.5 rounded-xl text-xs font-extrabold transition ${
              ratio === "4:5"
                ? "bg-white text-orange-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            4:5 (피드용)
          </button>
        </div>

        {ratio === "9:16" &&
          ((effectiveKind === "today" && !isTodayCardLocked) ||
            (effectiveKind === "saju" && !effectiveSajuCardLocked)) && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowLockClock((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10.5px] font-extrabold border transition ${
                  showLockClock
                    ? "bg-[#291c4d] text-white border-transparent shadow-xs"
                    : "bg-white/90 text-[#4c3787] border-violet-200 hover:bg-violet-50"
                }`}
              >
                <Smartphone className="w-3 h-3" />
                {showLockClock ? "잠금화면 시계 미리보기 ON" : "잠금화면 시계 미리보기"}
              </button>
            </div>
          )}
      </div>

      {/* 카드 프리뷰 / 저장 영역 */}
      {effectiveKind === "today" ? (
        isTodayCardLocked ? (
          <div
            role="button"
            tabIndex={0}
            onClick={onUnlockTodayCard}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onUnlockTodayCard?.();
              }
            }}
            className="rounded-3xl overflow-hidden border-2 border-white bg-gradient-to-br from-[#fef3c7] via-[#fff5eb] to-[#f3e8ff] text-[#261e3c] shadow-lg cursor-pointer hover:brightness-[0.99] transition"
          >
            <div className="relative h-56 overflow-hidden">
              <Image
                src={withAssetVersion(todayRankImage)}
                alt="오늘의 행운카드 잠금 미리보기"
                fill
                sizes="(max-width: 640px) 92vw, 480px"
                quality={60}
                draggable={false}
                className="object-cover object-[50%_52%] blur-[16px] scale-110 opacity-85 pointer-events-none select-none"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-amber-950/25 via-violet-950/35 to-[#fff8fc]/90 flex flex-col items-center justify-center p-4 text-center">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-[10.5px] font-extrabold text-amber-800 mb-1.5 shadow">
                  <Lock className="w-3 h-3" />
                  🥕 당근 1개로 열기
                </span>
                <p className="font-serif text-sm font-black text-white drop-shadow break-keep text-balance">
                  {preventKoreanWidow(
                    `${todayStory.todayDateShort} · 오늘의 신분 토끼 카드가 도착했어요`
                  )}
                </p>
              </div>
            </div>
            <div className="p-3.5 bg-white/92 backdrop-blur-sm border-t border-white text-center space-y-2.5">
              <p className="text-xs text-slate-600 font-semibold break-keep text-balance">
                ✨ 조선 20단계 신분 · 12종 공용 달토끼 행운카드{" "}
                <span className="whitespace-nowrap">({ratio} 사진 저장)</span>
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUnlockTodayCard?.();
                }}
                className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white text-xs font-extrabold hover:brightness-105 transition shadow"
              >
                {walletCoins >= 1
                  ? `🥕 당근 1개로 오늘의 행운카드 열기 (보유 ${walletCoins}개)`
                  : "🥕 당근 충전하고 오늘의 행운카드 열기"}
              </button>
            </div>
          </div>
        ) : (
        <>
          {/* 3 + 1 카드 프레임 테마 선택 바 */}
          <div className="space-y-1">
            <div className="grid grid-cols-4 gap-1.5">
              {LUCKY_FRAME_OPTIONS.map((opt) => {
                const active = luckyFrame === opt.id;
                const locked = Boolean(opt.isHiddenBonus && !hasHiddenToday);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectLuckyFrame(opt.id)}
                    className={`py-1.5 px-1 rounded-xl text-[10.5px] font-extrabold border transition flex items-center justify-center gap-0.5 whitespace-nowrap ${
                      active
                        ? opt.isHiddenBonus
                          ? "bg-gradient-to-r from-[#1b1334] via-[#4e3a8f] to-[#b54872] text-[#fef08a] border-[#f7d78c] shadow-sm"
                          : "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white border-transparent shadow-sm"
                        : opt.isHiddenBonus
                          ? "bg-[#faf5ff] text-[#6d42c7] border-[#e4d4fc] hover:border-[#c4b5fd]"
                          : "bg-white/90 text-[#4c435e] border-[#e9dff2] hover:bg-violet-50/70"
                    }`}
                  >
                    {opt.isHiddenBonus ? (
                      locked ? (
                        <Lock className="w-2.5 h-2.5 shrink-0 opacity-85" />
                      ) : (
                        <Crown className="w-2.5 h-2.5 shrink-0" />
                      )
                    ) : null}
                    <span className="truncate">{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {isLuckyFrameLocked && (
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#1b1334] border border-[#f7d78c]/75 px-3 py-1 text-[10px] font-extrabold text-[#fef08a] shadow-xs">
                <Lock className="w-3 h-3 shrink-0" />
                히든(#9~#12) 1종 뽑으면 진주 리본 포카로 저장 해금
              </span>
            </div>
          )}

          <div className="flex justify-center">
            <LiveCardCanvasPreview
              kind="today"
              ratio={ratio}
              variant={todayVariant}
              report={report}
              liveToday={todayData}
              luckyFrame={luckyFrame}
              sajuFrame={sajuFrame}
              variantId={todayImageVariant}
              imageSrc={todayRankImage}
              showLockClock={showLockClock}
              todayDateShort={todayStory.todayDateShort}
              altLabel={`${todayRank.titleKo} (${todayStory.score}점) 오늘의 행운카드 미리보기`}
              fallback={
                <LuckyCardPreview
                  frame={luckyFrame}
                  ratio={ratio}
                  showLockClock={false}
                  report={report}
                  todayData={todayData}
                  todayStory={todayStory}
                  todayRank={todayRank}
                  imageSrc={todayRankImage}
                  variantId={todayImageVariant}
                />
              }
            />
          </div>

          {/* 사진 저장 버튼 (히든 전용 프레임 미보유 시 해금 유도) */}
          {isLuckyFrameLocked ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={isRedrawing}
                onClick={() => triggerPaidRedraw("today", true)}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#1b1334] via-[#4e3a8f] to-[#b54872] hover:brightness-105 text-[#fef08a] text-xs font-black flex items-center justify-center gap-1.5 shadow-md transition disabled:opacity-60"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {walletCoins >= 1
                    ? "히든(#9~#12) 뽑고 진주 리본 포카 해금하기 · 🥕 1개"
                    : "당근 충전하고 히든 진주 리본 포카 해금하기 · 🥕"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => selectLuckyFrame("aurora")}
                className="w-full py-2 rounded-xl text-[11px] font-bold text-[#6a5f7d] hover:text-[#4e3a8f] transition"
              >
                무료 기본 프레임(다꾸 스티커)으로 바로 저장하기
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() => void handleDownload("9:16")}
                className="py-3 px-3 rounded-2xl bg-gradient-to-r from-[#4e3a8f] to-[#b54872] hover:brightness-105 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md transition disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                {downloading === "9:16" ? "생성 중..." : "9:16 사진 저장"}
              </button>
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() => void handleDownload("4:5")}
                className="py-3 px-3 rounded-2xl bg-white hover:bg-violet-50 border border-violet-200 text-[#4c3787] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                {downloading === "4:5" ? "생성 중..." : "4:5 사진 저장"}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleShareInvite()}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#fdf4fc] to-[#fff9f3] hover:brightness-98 border border-violet-200/90 text-[#4c3787] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-2xs transition"
          >
            <Share2 className="w-3.5 h-3.5 text-[#8b5cf6] shrink-0" />
            <span className="break-keep text-balance">
              💌 너도 사주 뽑고 나랑 궁합 비교해보기&nbsp;(공유)
            </span>
          </button>

          <button
            type="button"
            disabled={isRedrawing}
            onClick={() => {
              if (hasAllTodayVariants) {
                pickNextTodayVariant();
                return;
              }
              triggerPaidRedraw("today", false);
            }}
            className="w-full py-2.5 px-3.5 rounded-2xl bg-[#faf5ff] hover:bg-[#f3e8ff]/70 border border-[#e9d5ff] text-[#4e3a8f] text-xs font-extrabold flex items-center justify-center gap-2 shadow-2xs transition disabled:opacity-60"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0 text-[#6d42c7]" />
            <span>
              {hasAllTodayVariants
                ? "보유 일러스트 랜덤 전환"
                : "다른 토끼 일러스트 뽑기"}
            </span>
            <span className="rounded-full bg-white/90 border border-pink-200/80 px-2 py-0.5 text-[10px] font-bold text-[#b54872] shrink-0">
              {hasAllTodayVariants
                ? `${LUCKY_RANK_VARIANTS.length}/${LUCKY_RANK_VARIANTS.length} 보유 · 무료`
                : walletCoins >= 1
                  ? "🥕 1개"
                  : "🥕 충전"}
            </span>
          </button>

          <RabbitIllustrationStrip
            items={todayThumbnails}
            selectedId={todayImageVariant}
            collectedIds={collectedTodayVariants}
            onSelectCollected={(id) => {
              const target = id as LuckyRankVariant;
              const meta = LUCKY_RANK_VARIANT_META[target];
              applyTodayVariant(target, collectedTodayVariants);
              showToast(`✨ 보유 중인 #${id} '${meta.label}' 일러스트로 변경했어요!`);
            }}
            onPreviewLockedClick={(id) => {
              const meta = LUCKY_RANK_VARIANT_META[id as LuckyRankVariant];
              showToast(
                meta?.tier === "hidden"
                  ? `🌟 #${id} '${meta.label}' 히든 일러스트는 위 '다른 토끼 일러스트 뽑기'로 소환할 수 있어요 🥕`
                  : `#${id} '${meta?.label ?? "스페셜"}' 일러스트는 위 '다른 토끼 일러스트 뽑기'로 소환할 수 있어요 🥕`
              );
            }}
          />
        </>
        )
      ) : effectiveSajuCardLocked ? (
        <div
          role="button"
          tabIndex={0}
          onClick={onUnlockSajuCard}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onUnlockSajuCard?.();
            }
          }}
          className="rounded-3xl overflow-hidden border-2 border-white bg-gradient-to-br from-[#fce7f3] via-[#fff2ea] to-[#f4ecff] text-[#261e3c] shadow-lg cursor-pointer hover:brightness-[0.99] transition"
        >
          <div className="relative h-56 overflow-hidden">
            <Image
              src={withAssetVersion(stemVisual.bgImage)}
              alt={`${stemVisual.themeLabel}(${stemVisual.stemLabelKo}) 달토 사주 카드`}
              fill
              sizes="(max-width: 640px) 92vw, 480px"
              quality={60}
              draggable={false}
              className="object-cover object-[50%_58%] blur-[14px] scale-110 opacity-85 pointer-events-none select-none"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-violet-950/25 via-violet-950/35 to-[#fff8fc]/90 flex flex-col items-center justify-center p-4 text-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[10.5px] font-extrabold text-violet-700 mb-1.5 shadow">
                <Lock className="w-3 h-3" />
                미리보기 · 저장 잠금
              </span>
              <p className="font-serif text-sm font-black text-white drop-shadow break-keep text-balance">
                {stemVisual.emoji} {stemVisual.themeLabel}({stemVisual.stemLabelKo})
              </p>
            </div>
          </div>
          <div className="p-3.5 bg-white/90 backdrop-blur-sm border-t border-white text-center space-y-2.5">
            <p className="text-xs text-slate-600 font-semibold break-keep text-balance">
              ✨ 990원 정밀사주 결제 시 자동 해금 · 나의 10천간 오행 달토 사주 카드{" "}
              <span className="whitespace-nowrap">({ratio} 고화질 저장)</span>
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUnlockSajuCard?.();
              }}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white text-xs font-extrabold hover:brightness-105 transition shadow"
            >
              {walletCoins >= coinCost
                ? `🥕 당근 ${coinCost}개로 정밀사주·사주카드 열기 (보유 ${walletCoins}개)`
                : "🥕 당근 충전하고 달토 사주 카드 열기"}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 3 + 1 사주카드 프레임 테마 선택 바 */}
          <div className="space-y-1">
            <div className="grid grid-cols-4 gap-1.5">
              {SAJU_FRAME_OPTIONS.map((opt) => {
                const active = sajuFrame === opt.id;
                const locked = Boolean(opt.isHiddenBonus && !hasHiddenSaju);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectSajuFrame(opt.id)}
                    className={`py-1.5 px-1 rounded-xl text-[10.5px] font-extrabold border transition flex items-center justify-center gap-0.5 whitespace-nowrap ${
                      active
                        ? opt.isHiddenBonus
                          ? "bg-gradient-to-r from-[#1b1334] via-[#4e3a8f] to-[#b54872] text-[#fef08a] border-[#f7d78c] shadow-sm"
                          : "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white border-transparent shadow-sm"
                        : opt.isHiddenBonus
                          ? "bg-[#faf5ff] text-[#6d42c7] border-[#e4d4fc] hover:border-[#c4b5fd]"
                          : "bg-white/90 text-[#4c435e] border-[#e9dff2] hover:bg-violet-50/70"
                    }`}
                  >
                    {opt.isHiddenBonus ? (
                      locked ? (
                        <Lock className="w-2.5 h-2.5 shrink-0 opacity-85" />
                      ) : (
                        <Crown className="w-2.5 h-2.5 shrink-0" />
                      )
                    ) : null}
                    <span className="truncate">{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {isSajuFrameLocked && (
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#1b1334] border border-[#f7d78c]/75 px-3 py-1 text-[10px] font-extrabold text-[#fef08a] shadow-xs">
                <Lock className="w-3 h-3 shrink-0" />
                히든(#9~#12) 1종 뽑으면 진주 오팔 보석함으로 저장 해금
              </span>
            </div>
          )}

          <div className="flex justify-center">
            <LiveCardCanvasPreview
              kind="saju"
              ratio={ratio}
              variant={sajuVariant}
              report={report}
              liveToday={todayData}
              luckyFrame={luckyFrame}
              sajuFrame={sajuFrame}
              variantId={sajuImageVariant}
              imageSrc={stemVisual.bgImage}
              showLockClock={showLockClock}
              todayDateShort={todayStory.todayDateShort}
              altLabel={`${stemVisual.stemLabelKo}(${stemVisual.stemHanja}) ${stemVisual.themeLabel} 내 사주 카드 미리보기`}
              fallback={
                <SajuCardPreview
                  frame={sajuFrame}
                  ratio={ratio}
                  showLockClock={false}
                  report={report}
                  nature={nature}
                  stemVisual={stemVisual}
                  todayDateShort={todayStory.todayDateShort}
                  variantId={sajuImageVariant}
                />
              }
            />
          </div>

          {/* 사진 저장 버튼 (히든 전용 프레임 미보유 시 해금 유도) */}
          {isSajuFrameLocked ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={isRedrawing}
                onClick={() => triggerPaidRedraw("saju", true)}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#1b1334] via-[#4e3a8f] to-[#b54872] hover:brightness-105 text-[#fef08a] text-xs font-black flex items-center justify-center gap-1.5 shadow-md transition disabled:opacity-60"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {walletCoins >= 1
                    ? "히든(#9~#12) 뽑고 진주 오팔 보석함 해금하기 · 🥕 1개"
                    : "당근 충전하고 히든 진주 오팔 보석함 해금하기 · 🥕"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => selectSajuFrame("personalColor")}
                className="w-full py-2 rounded-xl text-[11px] font-bold text-[#6a5f7d] hover:text-[#4e3a8f] transition"
              >
                무료 기본 프레임(다꾸 스티커)으로 바로 저장하기
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() => void handleDownload("9:16")}
                className="py-3 px-3 rounded-2xl bg-gradient-to-r from-[#4e3a8f] to-[#b54872] hover:brightness-105 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md transition disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                {downloading === "9:16" ? "생성 중..." : "9:16 사진 저장"}
              </button>
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() => void handleDownload("4:5")}
                className="py-3 px-3 rounded-2xl bg-white hover:bg-violet-50 border border-violet-200 text-[#4c3787] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                {downloading === "4:5" ? "생성 중..." : "4:5 사진 저장"}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleShareInvite()}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#fdf4fc] to-[#fff9f3] hover:brightness-98 border border-violet-200/90 text-[#4c3787] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-2xs transition"
          >
            <Share2 className="w-3.5 h-3.5 text-[#8b5cf6] shrink-0" />
            <span className="break-keep text-balance">
              💌 너도 사주 뽑고 나랑 궁합 비교해보기&nbsp;(공유)
            </span>
          </button>

          <button
            type="button"
            disabled={isRedrawing}
            onClick={() => {
              if (hasAllSajuVariants) {
                pickNextVariant();
                return;
              }
              triggerPaidRedraw("saju", false);
            }}
            className="w-full py-2.5 px-3.5 rounded-2xl bg-[#faf5ff] hover:bg-[#f3e8ff]/70 border border-[#e9d5ff] text-[#4e3a8f] text-xs font-extrabold flex items-center justify-center gap-2 shadow-2xs transition disabled:opacity-60"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0 text-[#6d42c7]" />
            <span>
              {hasAllSajuVariants
                ? "보유 일러스트 랜덤 전환"
                : "다른 달토끼 일러스트 뽑기"}
            </span>
            <span className="rounded-full bg-white/90 border border-pink-200/80 px-2 py-0.5 text-[10px] font-bold text-[#b54872] shrink-0">
              {hasAllSajuVariants
                ? `${STEM_BG_VARIANTS.length}/${STEM_BG_VARIANTS.length} 보유 · 무료`
                : walletCoins >= 1
                  ? "🥕 1개"
                  : "🥕 충전"}
            </span>
          </button>

          <RabbitIllustrationStrip
            items={sajuThumbnails}
            selectedId={sajuImageVariant}
            collectedIds={collectedSajuVariants}
            onSelectCollected={(id) => {
              const target = id as StemBgVariant;
              const meta = STEM_BG_VARIANT_META[target];
              applySajuVariant(target, collectedSajuVariants);
              showToast(`✨ 보유 중인 #${id} '${meta.label}' 일러스트로 변경했어요!`);
            }}
            onPreviewLockedClick={(id) => {
              const meta = STEM_BG_VARIANT_META[id as StemBgVariant];
              showToast(
                meta?.tier === "hidden"
                  ? `🌟 #${id} '${meta.label}' 히든 일러스트는 위 '다른 달토끼 일러스트 뽑기'로 소환할 수 있어요 🥕`
                  : `#${id} '${meta?.label ?? "스페셜"}' 일러스트는 위 '다른 달토끼 일러스트 뽑기'로 소환할 수 있어요 🥕`
              );
            }}
          />
        </>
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
          <div className="w-full max-w-[430px] rounded-t-[32px] sm:rounded-[32px] bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] border border-white/90 shadow-[0_24px_60px_rgba(42,29,79,0.3)] p-5 space-y-3.5 max-h-[92vh] overflow-y-auto overscroll-contain text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-serif text-base font-black text-[#261e3c]">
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
              {/* eslint-disable-next-line @next/next/no-img-element -- canvas data URL for iOS native long-press save */}
              <img
                src={savePreview.dataUrl}
                alt="저장용 달토 카드"
                data-allow-save="true"
                decoding="async"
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
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-lg transition flex items-center justify-center gap-2"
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
