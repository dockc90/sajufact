import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  DALTO_CARD_API_VERSION,
  getDaltoCardCatalog,
  hasPotentialDaltoCardPii,
  resolveDaltoCardApiPayload,
} from "@/lib/dalto-card-api-specs";
import {
  fitBalancedServerLines,
  renderDaltoCardJpeg,
} from "@/lib/dalto-card-server-renderer";
import { LUCKY_RANKS } from "@/lib/luckyRanks";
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

async function measureMaxBlankRowBand(
  jpegBuf: Buffer,
  crop: { left: number; top: number; width: number; height: number },
  bgRgb: [number, number, number],
  tolerance = 14
): Promise<number> {
  const { data, info } = await sharp(jpegBuf)
    .extract(crop)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const [br, bg, bb] = bgRgb;
  let maxRun = 0;
  let currentRun = 0;

  for (let y = 0; y < info.height; y++) {
    let rowIsBlank = true;
    const rowOffset = y * info.width * 3;
    for (let x = 0; x < info.width; x++) {
      const idx = rowOffset + x * 3;
      if (
        Math.abs(data[idx] - br) > tolerance ||
        Math.abs(data[idx + 1] - bg) > tolerance ||
        Math.abs(data[idx + 2] - bb) > tolerance
      ) {
        rowIsBlank = false;
        break;
      }
    }
    if (rowIsBlank) {
      currentRun += 1;
      if (currentRun > maxRun) maxRun = currentRun;
    } else {
      currentRun = 0;
    }
  }
  return maxRun;
}

describe("DaltoSaju lucky card vertical rhythm parity (zero dead whitespace)", () => {
  it(
    "distributes receipt sections evenly without a large empty void above the barcode",
    async () => {
      for (const ratio of ["4:5", "9:16"] as const) {
        const payload = resolveDaltoCardApiPayload({
          kind: "today_card",
          frame: "receipt",
          ratio,
          rankKey: "rank-15-peddler",
          variant: 1,
          dateKst: "2026-12-09",
        });
        const buf = await renderDaltoCardJpeg(payload, { quality: 90 });
        const maxBlank = await measureMaxBlankRowBand(
          buf,
          ratio === "4:5"
            ? { left: 130, top: 80, width: 820, height: 1180 }
            : { left: 130, top: 96, width: 820, height: 1720 },
          [255, 253, 249]
        );
        expect(maxBlank, `receipt ${ratio} maxBlankBand`).toBeLessThan(
          ratio === "4:5" ? 130 : 170
        );
      }
    },
    60000
  );

  it(
    "distributes letter sections evenly without a large empty void above the footer",
    async () => {
      for (const ratio of ["4:5", "9:16"] as const) {
        const payload = resolveDaltoCardApiPayload({
          kind: "today_card",
          frame: "letter",
          ratio,
          rankKey: "rank-15-peddler",
          variant: 1,
          dateKst: "2026-12-09",
        });
        const buf = await renderDaltoCardJpeg(payload, { quality: 90 });
        const maxBlank = await measureMaxBlankRowBand(
          buf,
          ratio === "4:5"
            ? { left: 120, top: 80, width: 840, height: 1180 }
            : { left: 120, top: 96, width: 840, height: 1720 },
          [255, 252, 248]
        );
        expect(maxBlank, `letter ${ratio} maxBlankBand`).toBeLessThan(
          ratio === "4:5" ? 130 : 170
        );
      }
    },
    60000
  );

  it(
    "sizes aurora bottom glass sheet to content without a large empty void above chips",
    async () => {
      const payload = resolveDaltoCardApiPayload({
        kind: "today_card",
        frame: "aurora",
        ratio: "4:5",
        rankKey: "rank-15-peddler",
        variant: 1,
        dateKst: "2026-12-09",
        headline: "짧은 한 줄 운세",
        description: "오늘 하루 가볍게 출발해 보세요.",
      });
      const buf = await renderDaltoCardJpeg(payload, { quality: 90 });
      // Bottom glass sheet interior (left: 110, width: 860, lower region 850..1280)
      const maxBlank = await measureMaxBlankRowBand(
        buf,
        { left: 110, top: 920, width: 860, height: 350 },
        [252, 249, 248],
        22
      );
      expect(maxBlank, "aurora 4:5 glass sheet maxBlankBand").toBeLessThan(90);
    },
    60000
  );

  it("fits all 20 lucky rank moodDesc sentences cleanly in 2 lines without dropping endings", () => {
    for (const rank of LUCKY_RANKS) {
      for (const maxWidthPx of [820, 864, 888]) {
        const fitted = fitBalancedServerLines(rank.moodDesc, {
          maxWidthPx,
          baseFontSize: 29,
          minFontSize: 22,
          maxLines: 2,
        });
        expect(fitted.lines.length, `${rank.id} (${maxWidthPx}px)`).toBeLessThanOrEqual(2);
        expect(fitted.lines.join(" "), `${rank.id} (${maxWidthPx}px)`).toBe(rank.moodDesc);
      }
    }
  });
});
