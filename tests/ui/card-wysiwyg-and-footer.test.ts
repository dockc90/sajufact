import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { injectPngTextChunks } from "@/lib/card-canvas-renderer";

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
});
