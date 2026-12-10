import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CANVAS_ARTWORK_SLOTS } from "@/lib/card-canvas-frames";

const SOURCE_WIDTH = 1200;
const SOURCE_HEIGHT = 896;
const CARD_WIDTH = 1080;

// All 8 frames now render full-bleed edge-to-edge artwork (w = 1080, starting at y = 0)
// without picture-frame margins or top blur bands, while preserving the full central bunny
// and props (9:16 slot = 1080x1280 -> ratio 0.844; 4:5 slot = 1080x960 -> ratio 1.125).
const MIN_FULL_BLEED_RATIO = 0.8;
const MAX_FULL_BLEED_RATIO = 1.2;

function readWebpDimensions(filePath: string): [number, number] {
  const buf = readFileSync(filePath);
  const tag = buf.toString("ascii", 12, 16);
  if (tag === "VP8X") {
    return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
  }
  if (tag === "VP8 ") {
    return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  }
  if (tag === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  throw new Error(`Unsupported WebP chunk '${tag}' in ${filePath}`);
}

describe("card artwork framing & full-bleed geometry", () => {
  it("verifies all 240 lucky rank and 120 saju background artworks share the 1200x896 (4:3) canvas", () => {
    const publicDir = path.join(process.cwd(), "public", "images");
    const rankFiles = readdirSync(path.join(publicDir, "ranks")).filter((f) =>
      f.endsWith(".webp")
    );
    const bgFiles = readdirSync(path.join(publicDir, "bg")).filter((f) =>
      f.endsWith(".webp")
    );

    expect(rankFiles.length).toBeGreaterThanOrEqual(240);
    expect(bgFiles.length).toBeGreaterThanOrEqual(120);

    for (const file of rankFiles) {
      const [w, h] = readWebpDimensions(path.join(publicDir, "ranks", file));
      expect([w, h], `ranks/${file}`).toEqual([SOURCE_WIDTH, SOURCE_HEIGHT]);
    }

    for (const file of bgFiles) {
      const [w, h] = readWebpDimensions(path.join(publicDir, "bg", file));
      expect([w, h], `bg/${file}`).toEqual([SOURCE_WIDTH, SOURCE_HEIGHT]);
    }
  });

  it("renders every frame (all 8 frames x 9:16 and 4:5) full-bleed edge-to-edge without boxed framing", () => {
    for (const [kind, frames] of Object.entries(CANVAS_ARTWORK_SLOTS)) {
      for (const [frameId, ratios] of Object.entries(frames)) {
        for (const [ratioKey, box] of Object.entries(
          ratios as Record<string, { w: number; h: number }>
        )) {
          expect(
            box.w,
            `${kind}.${frameId} (${ratioKey}) must span full 1080px card width edge-to-edge`
          ).toBe(CARD_WIDTH);

          const dstRatio = box.w / box.h;
          expect(
            dstRatio,
            `${kind}.${frameId} (${ratioKey}) ratio ${dstRatio.toFixed(3)} too narrow — over-zooms 4:3 art`
          ).toBeGreaterThanOrEqual(MIN_FULL_BLEED_RATIO);

          expect(
            dstRatio,
            `${kind}.${frameId} (${ratioKey}) ratio ${dstRatio.toFixed(3)} too flat`
          ).toBeLessThanOrEqual(MAX_FULL_BLEED_RATIO);
        }
      }
    }
  });
});
