import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { injectPngTextChunks } from "@/lib/card-canvas-renderer";
import { DALTO_ASSET_VERSION, withAssetVersion } from "@/lib/asset-version";

describe("card WYSIWYG preview parity & clean brand footer", () => {
  const cardSourceFiles = [
    "src/lib/card-canvas-frames.ts",
    "src/lib/card-canvas-renderer.ts",
    "src/lib/dalto-card-server-renderer.tsx",
    "src/components/CardFramePreviews.tsx",
    "src/components/LiveCardCanvasPreview.tsx",
    "src/components/LuckyWallpaperCard.tsx",
    "src/components/DestinyMatchCard.tsx",
    "src/components/ShareCardStudio.tsx",
  ];

  it("removes visible 'AI 생성 콘텐츠' / 'AI 생성 컨텐츠' watermark text from all card renderers and previews", () => {
    for (const rel of cardSourceFiles) {
      const content = readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(content, `${rel} should not render visible AI 생성 콘텐츠 text`).not.toMatch(
        /AI\s*생성\s*[콘컨]텐츠/
      );
    }
  });

  it("wires ShareCardStudio and LuckyWallpaperCard previews to the shared Canvas renderer for 1:1 WYSIWYG saves", () => {
    const studioSrc = readFileSync(
      path.join(process.cwd(), "src/components/ShareCardStudio.tsx"),
      "utf8"
    );
    const livePreviewSrc = readFileSync(
      path.join(process.cwd(), "src/components/LiveCardCanvasPreview.tsx"),
      "utf8"
    );
    const wallpaperSrc = readFileSync(
      path.join(process.cwd(), "src/components/LuckyWallpaperCard.tsx"),
      "utf8"
    );

    expect(studioSrc).toContain("<LiveCardCanvasPreview");
    expect(livePreviewSrc).toContain("renderDaltoCardToCanvas");
    expect(wallpaperSrc).toContain("renderLuckyWallpaperToCanvas");
  });

  it("embeds invisible standard PNG tEXt metadata chunks without corrupting PNG decoding", async () => {
    const samplePng = await sharp({
      create: {
        width: 32,
        height: 48,
        channels: 4,
        background: { r: 253, g: 247, b: 242, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const tagged = injectPngTextChunks(new Uint8Array(samplePng), {
      Software: "DaltoSaju",
      Comment: "AI-assisted content - daltosaju.com",
    });

    expect(tagged.length).toBeGreaterThan(samplePng.length);
    const decoded = await sharp(Buffer.from(tagged)).metadata();
    expect(decoded.format).toBe("png");
    expect(decoded.width).toBe(32);
    expect(decoded.height).toBe(48);

    const ascii = Buffer.from(tagged).toString("latin1");
    expect(ascii).toContain("tEXtSoftware\0DaltoSaju");
    expect(ascii).toContain("tEXtComment\0AI-assisted content - daltosaju.com");
  });

  it("removes all 4-pointed Gemini-like star watermarks (✦ / drawSparkle / SparkleSvg / SparkleIcon / SparkleMark) across cards and previews", () => {
    const filesToCheck = [
      ...cardSourceFiles,
      "src/components/HeroPreviewCards.tsx",
      "src/components/FortuneCatcherDevice.tsx",
    ];
    for (const rel of filesToCheck) {
      const content = readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(content, `${rel} should not contain ✦ or ✧`).not.toMatch(/[✦✧]/);
      expect(content, `${rel} should not contain 4-pointed sparkle helpers`).not.toMatch(
        /\b(drawSparkle|SparkleSvg|SparkleIcon|SparkleMark)\b/
      );
    }
  });

  it("versions static card/mascot/logo URLs consistently so main canvas and 12-card preview strip never drift across deploys", () => {
    const ranked = withAssetVersion("/images/ranks/rank-03-prime.webp");
    expect(ranked).toBe(`/images/ranks/rank-03-prime.webp?v=${DALTO_ASSET_VERSION}`);
    // Idempotent when already versioned
    expect(withAssetVersion(ranked)).toBe(ranked);
    expect(withAssetVersion("/mascot/dalto-basic-v3.webp")).toBe(
      `/mascot/dalto-basic-v3.webp?v=${DALTO_ASSET_VERSION}`
    );
    expect(withAssetVersion("/logo/dalto-logo.png")).toBe(
      `/logo/dalto-logo.png?v=${DALTO_ASSET_VERSION}`
    );
    // Leaves data URLs and non-asset URLs untouched
    expect(withAssetVersion("data:image/png;base64,abc")).toBe("data:image/png;base64,abc");
    expect(withAssetVersion("https://example.com/a.webp")).toBe("https://example.com/a.webp");
  });

  it("keeps HeroPreviewCards and CardFramePreviews synced with real 8-frame canvas signatures", () => {
    const heroSrc = readFileSync(
      path.join(process.cwd(), "src/components/HeroPreviewCards.tsx"),
      "utf8"
    );
    const previewSrc = readFileSync(
      path.join(process.cwd(), "src/components/CardFramePreviews.tsx"),
      "utf8"
    );

    for (const [name, src] of [
      ["HeroPreviewCards.tsx", heroSrc],
      ["CardFramePreviews.tsx", previewSrc],
    ] as const) {
      expect(src, `${name} should use real poster header`).toContain("DALTO MOONLIGHT TALE");
      expect(src, `${name} should not use stale DALTO CINEMA header`).not.toContain("DALTO CINEMA");
      expect(src, `${name} should include LUCKY! circular sticker`).toContain("LUCKY!");
      expect(src, `${name} should include OrientalCornersOverlay`).toContain("OrientalCornersOverlay");
      expect(src, `${name} should include 사주 물상 도감 poster subtitle`).toContain("사주 물상 도감");
      expect(src, `${name} should include 4-pillar sticker palette`).toContain("PILLAR_STICKER_STYLES");
    }
  });
});
