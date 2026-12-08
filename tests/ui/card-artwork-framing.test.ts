import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CANVAS_ARTWORK_SLOTS } from "@/lib/card-canvas-frames";

const SOURCE_WIDTH = 1200;
const SOURCE_HEIGHT = 896;
const SOURCE_RATIO = SOURCE_WIDTH / SOURCE_HEIGHT; // ~1.3393 (4:3)

// Off-center rabbit artworks (e.g., #7 소원 연등제, #3 노을/창가) occupy up to ~x=88% or ~x=15%,
// and ears/paws occupy ~y=12%~93%. Keeping every card artwork slot inside [1.24, 1.54] caps
// horizontal crop to <= 3.7% per side and vertical crop to <= 13% total (<= 5.5% top with anchorY=0.42).
const MIN_SAFE_ARTWORK_RATIO = 1.24;
const MAX_SAFE_ARTWORK_RATIO = 1.54;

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

describe("card artwork framing & zero-clip geometry", () => {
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

  it("keeps every PNG generator artwork slot (all 8 frames x 9:16 and 4:5) within the safe zero-clip ratio envelope", () => {
    for (const [kind, frames] of Object.entries(CANVAS_ARTWORK_SLOTS)) {
      for (const [frameId, ratios] of Object.entries(frames)) {
        for (const [ratioKey, box] of Object.entries(
          ratios as Record<string, { w: number; h: number }>
        )) {
          const dstRatio = box.w / box.h;
          const horizCropPerSide =
            dstRatio < SOURCE_RATIO ? (1 - dstRatio / SOURCE_RATIO) / 2 : 0;
          const vertCropTotal =
            dstRatio > SOURCE_RATIO ? 1 - SOURCE_RATIO / dstRatio : 0;

          expect(
            dstRatio,
            `${kind}.${frameId} (${ratioKey}) ratio ${dstRatio.toFixed(3)} too narrow — clips left/right rabbits`
          ).toBeGreaterThanOrEqual(MIN_SAFE_ARTWORK_RATIO);

          expect(
            dstRatio,
            `${kind}.${frameId} (${ratioKey}) ratio ${dstRatio.toFixed(3)} too flat — clips ears/paws`
          ).toBeLessThanOrEqual(MAX_SAFE_ARTWORK_RATIO);

          expect(horizCropPerSide).toBeLessThanOrEqual(0.04);
          expect(vertCropTotal).toBeLessThanOrEqual(0.13);
        }
      }
    }
  });
});
