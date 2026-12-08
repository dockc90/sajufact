import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  DALTO_CARD_API_VERSION,
  getDaltoCardCatalog,
  hasPotentialDaltoCardPii,
  resolveDaltoCardApiPayload,
} from "@/lib/dalto-card-api-specs";
import { renderDaltoCardJpeg } from "@/lib/dalto-card-server-renderer";
import { CANVAS_ARTWORK_SLOTS } from "@/lib/card-canvas-frames";
import type { LuckyFrameId, SajuFrameId } from "@/lib/card-frames";

describe("DaltoSaju Card API specs & catalog", () => {
  it("exposes version, revision, all 8 frames, 20 ranks, 10 stems, and artwork slots", () => {
    const catalog = getDaltoCardCatalog("2026-05-15");
    expect(catalog.version).toBe(DALTO_CARD_API_VERSION);
    expect(catalog.revision.startsWith(DALTO_CARD_API_VERSION)).toBe(true);
    expect(catalog.domain).toBe("daltosaju.com");
    expect(catalog.renderEndpoint).toBe("/api/cards/render");
    expect(catalog.frames.today_card.map((f) => f.id)).toEqual([
      "aurora",
      "letter",
      "receipt",
      "wishcore",
    ]);
    expect(catalog.frames.saju_card.map((f) => f.id)).toEqual([
      "personalColor",
      "dreamCover",
      "passport",
      "opalHidden",
    ]);
    expect(catalog.ranks).toHaveLength(20);
    expect(catalog.stems).toHaveLength(10);
    expect(catalog.artworkSlots).toEqual(CANVAS_ARTWORK_SLOTS);
  });

  it("infers kind, rank/stem, variant, and hidden bonus frame automatically from assetPath", () => {
    const luckyHidden = resolveDaltoCardApiPayload({
      assetPath: "https://daltosaju.com/images/ranks/rank-03-prime-11.webp",
      ratio: "9:16",
      dateKst: "2026-05-15",
    });
    expect(luckyHidden.kind).toBe("today_card");
    expect(luckyHidden.todayRank.id).toBe("rank-03-prime");
    expect(luckyHidden.variant).toBe(11);
    expect(luckyHidden.frame).toBe("wishcore");
    expect(luckyHidden.artworkSlot).toEqual(CANVAS_ARTWORK_SLOTS.lucky.wishcore["9:16"]);

    const sajuHidden = resolveDaltoCardApiPayload({
      assetPath: "/images/bg/metal-gem-12.webp",
      ratio: "4:5",
      dateKst: "2026-05-15",
    });
    expect(sajuHidden.kind).toBe("saju_card");
    expect(sajuHidden.stemTheme.themeKey).toBe("metal-gem");
    expect(sajuHidden.report.dayMasterHanja).toBe("辛");
    expect(sajuHidden.variant).toBe(12);
    expect(sajuHidden.frame).toBe("opalHidden");
    expect(sajuHidden.artworkSlot).toEqual(CANVAS_ARTWORK_SLOTS.saju.opalHidden["4:5"]);
  });

  it("maps every single one of the 10 stems to an authentic report with matching dayMasterHanja", () => {
    const stems = [
      ["wood-tree", "甲"],
      ["wood-flower", "乙"],
      ["fire-sun", "丙"],
      ["fire-candle", "丁"],
      ["earth-mountain", "戊"],
      ["earth-field", "己"],
      ["metal-rock", "庚"],
      ["metal-gem", "辛"],
      ["water-ocean", "壬"],
      ["water-rain", "癸"],
    ] as const;

    for (const [stemKey, expectedHanja] of stems) {
      const payload = resolveDaltoCardApiPayload({
        kind: "saju_card",
        stemKey,
        frame: "personalColor",
        dateKst: "2026-05-15",
      });
      expect(payload.report.dayMasterHanja, stemKey).toBe(expectedHanja);
      expect(payload.report.pillars).toHaveLength(4);
    }
  });

  it("blocks potential PII strings cleanly", () => {
    expect(hasPotentialDaltoCardPii(["010-1234-5678"])).toBe(true);
    expect(hasPotentialDaltoCardPii(["test@example.com"])).toBe(true);
    expect(hasPotentialDaltoCardPii(["SF-9A8B7C"])).toBe(true);
    expect(hasPotentialDaltoCardPii(["온 세상이 내 편으로 기우는 용상 데이"])).toBe(false);
  });
});

describe("DaltoSaju 8-frame server JPEG renderer", () => {
  const luckyFrames: LuckyFrameId[] = ["aurora", "letter", "receipt", "wishcore"];
  const sajuFrames: SajuFrameId[] = ["personalColor", "dreamCover", "passport", "opalHidden"];

  it.each(luckyFrames)(
    "renders today_card frame '%s' in 4:5 (1080x1350) and 9:16 (1080x1920) as valid JPEG",
    async (frame) => {
      for (const ratio of ["4:5", "9:16"] as const) {
        const payload = resolveDaltoCardApiPayload({
          kind: "today_card",
          frame,
          ratio,
          rankKey: "rank-01-king",
          variant: frame === "wishcore" ? 12 : 3,
          dateKst: "2026-05-15",
        });
        const buf = await renderDaltoCardJpeg(payload, { quality: 85 });
        expect(buf[0]).toBe(0xff);
        expect(buf[1]).toBe(0xd8);
        const meta = await sharp(buf).metadata();
        expect(meta.format).toBe("jpeg");
        expect(meta.width).toBe(1080);
        expect(meta.height).toBe(ratio === "9:16" ? 1920 : 1350);
      }
    },
    60000
  );

  it.each(sajuFrames)(
    "renders saju_card frame '%s' in 4:5 (1080x1350) and 9:16 (1080x1920) as valid JPEG",
    async (frame) => {
      for (const ratio of ["4:5", "9:16"] as const) {
        const payload = resolveDaltoCardApiPayload({
          kind: "saju_card",
          frame,
          ratio,
          stemKey: "metal-gem",
          variant: frame === "opalHidden" ? 12 : 3,
          dateKst: "2026-05-15",
        });
        const buf = await renderDaltoCardJpeg(payload, { quality: 85 });
        expect(buf[0]).toBe(0xff);
        expect(buf[1]).toBe(0xd8);
        const meta = await sharp(buf).metadata();
        expect(meta.format).toBe("jpeg");
        expect(meta.width).toBe(1080);
        expect(meta.height).toBe(ratio === "9:16" ? 1920 : 1350);
      }
    },
    60000
  );
});
