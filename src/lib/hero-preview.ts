import {
  LUCKY_RANKS,
  LUCKY_RANK_VARIANTS,
  LUCKY_RANK_VARIANT_META,
  getLuckyRankByScore,
  type LuckyRankInfo,
  type LuckyRankVariant,
} from "./luckyRanks";
import {
  STEM_BG_VARIANTS,
  STEM_BG_VARIANT_META,
  TEN_STEM_BG_THEMES,
  type StemBgTheme,
  type StemBgVariant,
  type StemHanjaKey,
} from "./elementVisuals";
import {
  LUCKY_FRAME_OPTIONS,
  SAJU_FRAME_OPTIONS,
  type LuckyFrameId,
  type SajuFrameId,
} from "./card-frames";

export const HERO_PREVIEW_MIN_SCORE = 80;
export const HERO_PREVIEW_MAX_SCORE = 100;

export const HERO_PREVIEW_LUCKY_VARIANTS: readonly LuckyRankVariant[] =
  LUCKY_RANK_VARIANTS.filter(
    (variant) => LUCKY_RANK_VARIANT_META[variant].tier !== "free"
  );

export const HERO_PREVIEW_STEM_VARIANTS: readonly StemBgVariant[] =
  STEM_BG_VARIANTS.filter(
    (variant) => STEM_BG_VARIANT_META[variant].tier !== "free"
  );

export const HERO_PREVIEW_LUCKY_FRAMES: readonly LuckyFrameId[] =
  LUCKY_FRAME_OPTIONS.map((option) => option.id);

export const HERO_PREVIEW_SAJU_FRAMES: readonly SajuFrameId[] =
  SAJU_FRAME_OPTIONS.map((option) => option.id);

export const HERO_PREVIEW_TOP_RANKS: readonly LuckyRankInfo[] =
  LUCKY_RANKS.filter(
    (rank) =>
      rank.minScore >= HERO_PREVIEW_MIN_SCORE &&
      rank.maxScore <= HERO_PREVIEW_MAX_SCORE
  );

export const HERO_PREVIEW_STORAGE_KEY = "dalto_hero_preview_last_v1";

export interface HeroPreviewSelection {
  luckyScore: number;
  luckyVariant: LuckyRankVariant;
  luckyFrame: LuckyFrameId;
  stemTheme: StemBgTheme;
  stemVariant: StemBgVariant;
  sajuFrame: SajuFrameId;
  fallbackGender: "male" | "female";
}

export interface HeroPreviewStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PickHeroPreviewOptions {
  rng?: () => number;
  excludeRankId?: string;
  excludeLuckyVariant?: LuckyRankVariant;
  excludeLuckyFrame?: LuckyFrameId;
  excludeStemHanja?: StemHanjaKey;
  excludeStemVariant?: StemBgVariant;
  excludeSajuFrame?: SajuFrameId;
}

interface StoredHeroPreviewMeta {
  rankId?: string;
  luckyVariant?: LuckyRankVariant;
  luckyFrame?: LuckyFrameId;
  stemHanja?: StemHanjaKey;
  stemVariant?: StemBgVariant;
  sajuFrame?: SajuFrameId;
}

export const DEFAULT_HERO_PREVIEW: HeroPreviewSelection = {
  luckyScore: 96,
  luckyVariant: 12,
  luckyFrame: "aurora",
  stemTheme: TEN_STEM_BG_THEMES["乙"],
  stemVariant: 10,
  sajuFrame: "personalColor",
  fallbackGender: "female",
};

function pickFrom<T>(items: readonly T[], rng: () => number): T {
  const safeRoll = Math.min(0.9999999999, Math.max(0, rng()));
  const index = Math.floor(safeRoll * items.length);
  return items[index] ?? items[0];
}

function pickExcluding<T>(
  items: readonly T[],
  excluded: T | undefined,
  rng: () => number
): T {
  if (excluded === undefined || items.length <= 1) {
    return pickFrom(items, rng);
  }
  const filtered = items.filter((item) => item !== excluded);
  return pickFrom(filtered.length > 0 ? filtered : items, rng);
}

export function pickRandomHeroPreview(
  options: PickHeroPreviewOptions = {}
): HeroPreviewSelection {
  const rng = options.rng ?? Math.random;

  const rankCandidates = options.excludeRankId
    ? HERO_PREVIEW_TOP_RANKS.filter((r) => r.id !== options.excludeRankId)
    : HERO_PREVIEW_TOP_RANKS;
  const chosenRank = pickFrom(
    rankCandidates.length > 0 ? rankCandidates : HERO_PREVIEW_TOP_RANKS,
    rng
  );

  const scoreSpan = chosenRank.maxScore - chosenRank.minScore + 1;
  const safeScoreRoll = Math.min(0.9999999999, Math.max(0, rng()));
  const luckyScore =
    chosenRank.minScore + Math.floor(safeScoreRoll * scoreSpan);

  const luckyVariant = pickExcluding(
    HERO_PREVIEW_LUCKY_VARIANTS,
    options.excludeLuckyVariant,
    rng
  );

  const luckyFrame = pickExcluding(
    HERO_PREVIEW_LUCKY_FRAMES,
    options.excludeLuckyFrame,
    rng
  );

  const allStems = Object.values(TEN_STEM_BG_THEMES);
  const stemCandidates = options.excludeStemHanja
    ? allStems.filter((stem) => stem.stemHanja !== options.excludeStemHanja)
    : allStems;
  const stemTheme = pickFrom(
    stemCandidates.length > 0 ? stemCandidates : allStems,
    rng
  );

  const stemVariant = pickExcluding(
    HERO_PREVIEW_STEM_VARIANTS,
    options.excludeStemVariant,
    rng
  );

  const sajuFrame = pickExcluding(
    HERO_PREVIEW_SAJU_FRAMES,
    options.excludeSajuFrame,
    rng
  );

  const fallbackGender: "male" | "female" = rng() < 0.5 ? "female" : "male";

  return {
    luckyScore,
    luckyVariant,
    luckyFrame,
    stemTheme,
    stemVariant,
    sajuFrame,
    fallbackGender,
  };
}

function readStoredMeta(
  storage: HeroPreviewStorage | null | undefined
): StoredHeroPreviewMeta {
  if (!storage) return {};
  try {
    const raw = storage.getItem(HERO_PREVIEW_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as StoredHeroPreviewMeta;
  } catch {
    return {};
  }
}

function writeStoredMeta(
  storage: HeroPreviewStorage | null | undefined,
  selection: HeroPreviewSelection
): void {
  if (!storage) return;
  try {
    const rank = getLuckyRankByScore(selection.luckyScore);
    const payload: StoredHeroPreviewMeta = {
      rankId: rank.id,
      luckyVariant: selection.luckyVariant,
      luckyFrame: selection.luckyFrame,
      stemHanja: selection.stemTheme.stemHanja,
      stemVariant: selection.stemVariant,
      sajuFrame: selection.sajuFrame,
    };
    storage.setItem(HERO_PREVIEW_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing restrictions
  }
}

export function pickAndRememberHeroPreview(options?: {
  storage?: HeroPreviewStorage | null;
  rng?: () => number;
}): HeroPreviewSelection {
  const storage =
    options && "storage" in options
      ? options.storage
      : typeof window !== "undefined"
        ? window.sessionStorage
        : null;

  const previous = readStoredMeta(storage);
  const selection = pickRandomHeroPreview({
    rng: options?.rng,
    excludeRankId: previous.rankId,
    excludeLuckyVariant: previous.luckyVariant,
    excludeLuckyFrame: previous.luckyFrame,
    excludeStemHanja: previous.stemHanja,
    excludeStemVariant: previous.stemVariant,
    excludeSajuFrame: previous.sajuFrame,
  });

  writeStoredMeta(storage, selection);
  return selection;
}
