import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_HERO_PREVIEW,
  HERO_PREVIEW_LUCKY_FRAMES,
  HERO_PREVIEW_LUCKY_VARIANTS,
  HERO_PREVIEW_MAX_SCORE,
  HERO_PREVIEW_MIN_SCORE,
  HERO_PREVIEW_SAJU_FRAMES,
  HERO_PREVIEW_STEM_VARIANTS,
  HERO_PREVIEW_STORAGE_KEY,
  pickAndRememberHeroPreview,
  pickRandomHeroPreview,
  type HeroPreviewStorage,
} from "@/lib/hero-preview";
import {
  LUCKY_RANK_VARIANT_META,
  getLuckyRankByScore,
  getLuckyRankImage,
} from "@/lib/luckyRanks";
import {
  STEM_BG_VARIANT_META,
  TEN_STEM_BG_THEMES,
  getStemBgImage,
} from "@/lib/elementVisuals";

const TOP_FOUR_RANK_IDS = new Set([
  "rank-01-king",
  "rank-02-prince",
  "rank-03-prime",
  "rank-04-general",
]);

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function createMemoryStorage(): HeroPreviewStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe("hero preview randomization", () => {
  it("restricts variant pools to special and hidden artwork (#2~#12)", () => {
    expect(HERO_PREVIEW_LUCKY_VARIANTS).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(HERO_PREVIEW_STEM_VARIANTS).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

    for (const v of HERO_PREVIEW_LUCKY_VARIANTS) {
      expect(LUCKY_RANK_VARIANT_META[v].tier).not.toBe("free");
    }
    for (const v of HERO_PREVIEW_STEM_VARIANTS) {
      expect(STEM_BG_VARIANT_META[v].tier).not.toBe("free");
    }
  });

  it("exposes all 4 lucky frames and all 4 saju frames for preview rotation", () => {
    expect(HERO_PREVIEW_LUCKY_FRAMES).toEqual([
      "aurora",
      "letter",
      "receipt",
      "wishcore",
    ]);
    expect(HERO_PREVIEW_SAJU_FRAMES).toEqual([
      "personalColor",
      "dreamCover",
      "passport",
      "opalHidden",
    ]);
  });

  it("uses a high-score special/hidden card for the SSR fallback default", () => {
    expect(DEFAULT_HERO_PREVIEW.luckyScore).toBeGreaterThanOrEqual(HERO_PREVIEW_MIN_SCORE);
    expect(DEFAULT_HERO_PREVIEW.luckyScore).toBeLessThanOrEqual(HERO_PREVIEW_MAX_SCORE);
    expect(HERO_PREVIEW_LUCKY_VARIANTS).toContain(DEFAULT_HERO_PREVIEW.luckyVariant);
    expect(HERO_PREVIEW_LUCKY_FRAMES).toContain(DEFAULT_HERO_PREVIEW.luckyFrame);
    expect(HERO_PREVIEW_STEM_VARIANTS).toContain(DEFAULT_HERO_PREVIEW.stemVariant);
    expect(HERO_PREVIEW_SAJU_FRAMES).toContain(DEFAULT_HERO_PREVIEW.sajuFrame);
    expect(Object.keys(TEN_STEM_BG_THEMES)).toContain(
      DEFAULT_HERO_PREVIEW.stemTheme.stemHanja
    );
  });

  it("always picks high scores (80~100 / top 4 ranks), special/hidden variants, valid stems, and all 4 frames across many samples", () => {
    const rng = createSeededRng(20261208);
    const seenRankIds = new Set<string>();
    const seenLuckyVariants = new Set<number>();
    const seenLuckyFrames = new Set<string>();
    const seenStems = new Set<string>();
    const seenStemVariants = new Set<number>();
    const seenSajuFrames = new Set<string>();

    for (let i = 0; i < 400; i += 1) {
      const picked = pickRandomHeroPreview({ rng });
      const rank = getLuckyRankByScore(picked.luckyScore);

      expect(picked.luckyScore).toBeGreaterThanOrEqual(80);
      expect(picked.luckyScore).toBeLessThanOrEqual(100);
      expect(TOP_FOUR_RANK_IDS.has(rank.id)).toBe(true);
      expect(HERO_PREVIEW_LUCKY_VARIANTS).toContain(picked.luckyVariant);
      expect(HERO_PREVIEW_LUCKY_FRAMES).toContain(picked.luckyFrame);
      expect(HERO_PREVIEW_STEM_VARIANTS).toContain(picked.stemVariant);
      expect(HERO_PREVIEW_SAJU_FRAMES).toContain(picked.sajuFrame);
      expect(TEN_STEM_BG_THEMES[picked.stemTheme.stemHanja]).toBe(picked.stemTheme);
      expect(["male", "female"]).toContain(picked.fallbackGender);

      seenRankIds.add(rank.id);
      seenLuckyVariants.add(picked.luckyVariant);
      seenLuckyFrames.add(picked.luckyFrame);
      seenStems.add(picked.stemTheme.stemHanja);
      seenStemVariants.add(picked.stemVariant);
      seenSajuFrames.add(picked.sajuFrame);
    }

    // All 4 top ranks, all 10 stems, all 11 special/hidden variants, and all 4 frames should be reachable
    expect(seenRankIds.size).toBe(4);
    expect(seenStems.size).toBe(10);
    expect(seenLuckyVariants.size).toBe(11);
    expect(seenLuckyFrames.size).toBe(4);
    expect(seenStemVariants.size).toBe(11);
    expect(seenSajuFrames.size).toBe(4);
  });

  it("avoids repeating the excluded rank, stem, variants, and frames when specified", () => {
    const rng = createSeededRng(99);
    for (let i = 0; i < 100; i += 1) {
      const picked = pickRandomHeroPreview({
        rng,
        excludeRankId: "rank-01-king",
        excludeLuckyVariant: 12,
        excludeLuckyFrame: "aurora",
        excludeStemHanja: "乙",
        excludeStemVariant: 10,
        excludeSajuFrame: "personalColor",
      });

      expect(getLuckyRankByScore(picked.luckyScore).id).not.toBe("rank-01-king");
      expect(picked.luckyVariant).not.toBe(12);
      expect(picked.luckyFrame).not.toBe("aurora");
      expect(picked.stemTheme.stemHanja).not.toBe("乙");
      expect(picked.stemVariant).not.toBe(10);
      expect(picked.sajuFrame).not.toBe("personalColor");
    }
  });

  it("persists the last selection in storage so consecutive visits never repeat rank, stem, or frames", () => {
    const storage = createMemoryStorage();
    const rng = createSeededRng(42);

    let prevRankId: string | null = null;
    let prevStemHanja: string | null = null;
    let prevLuckyFrame: string | null = null;
    let prevSajuFrame: string | null = null;

    for (let i = 0; i < 30; i += 1) {
      const picked = pickAndRememberHeroPreview({ storage, rng });
      const rankId = getLuckyRankByScore(picked.luckyScore).id;

      if (prevRankId !== null) {
        expect(rankId).not.toBe(prevRankId);
      }
      if (prevStemHanja !== null) {
        expect(picked.stemTheme.stemHanja).not.toBe(prevStemHanja);
      }
      if (prevLuckyFrame !== null) {
        expect(picked.luckyFrame).not.toBe(prevLuckyFrame);
      }
      if (prevSajuFrame !== null) {
        expect(picked.sajuFrame).not.toBe(prevSajuFrame);
      }

      prevRankId = rankId;
      prevStemHanja = picked.stemTheme.stemHanja;
      prevLuckyFrame = picked.luckyFrame;
      prevSajuFrame = picked.sajuFrame;
    }

    expect(storage.getItem(HERO_PREVIEW_STORAGE_KEY)).toBeTruthy();
  });

  it("recovers gracefully if storage throws or contains corrupted JSON", () => {
    const brokenStorage: HeroPreviewStorage = {
      getItem: () => "{not-valid-json",
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };

    const picked = pickAndRememberHeroPreview({
      storage: brokenStorage,
      rng: createSeededRng(7),
    });

    expect(picked.luckyScore).toBeGreaterThanOrEqual(80);
    expect(picked.luckyScore).toBeLessThanOrEqual(100);
  });

  it("resolves every possible preview combination to an existing image file on disk", () => {
    const publicDir = path.join(process.cwd(), "public");

    for (let score = HERO_PREVIEW_MIN_SCORE; score <= HERO_PREVIEW_MAX_SCORE; score += 5) {
      const rank = getLuckyRankByScore(score);
      for (const variant of HERO_PREVIEW_LUCKY_VARIANTS) {
        const imgUrl = getLuckyRankImage(rank, variant);
        const diskPath = path.join(publicDir, imgUrl.replace(/^\//, ""));
        expect(existsSync(diskPath), `missing ${imgUrl}`).toBe(true);
      }
    }

    for (const stem of Object.values(TEN_STEM_BG_THEMES)) {
      for (const variant of HERO_PREVIEW_STEM_VARIANTS) {
        const imgUrl = getStemBgImage(stem.themeKey, undefined, variant);
        const diskPath = path.join(publicDir, imgUrl.replace(/^\//, ""));
        expect(existsSync(diskPath), `missing ${imgUrl}`).toBe(true);
      }
    }
  });
});
