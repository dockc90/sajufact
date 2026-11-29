import type { CardTierKey, CardVariant } from "@/lib/card-collection";
import { resolveStemVisual } from "@/lib/elementVisuals";
import { getLuckyRankByScore } from "@/lib/luckyRanks";
import { buildNatureStory, buildTodayCardStory } from "@/lib/nature-story";
import type { SajuReport, TodayFortuneReport } from "@/lib/saju-types";

export interface RenderDaltoCardParams {
  kind: "today" | "saju";
  ratio: "9:16" | "4:5";
  variant: CardVariant;
  report: SajuReport;
  liveToday: TodayFortuneReport;
  fileName: string;
  imageSrc?: string;
  isStemScene?: boolean;
}

export interface RenderedCardResult {
  blob: Blob;
  dataUrl: string;
  file: File;
  fileName: string;
  width: number;
  height: number;
}

interface TierCanvasPalette {
  bgTop: string;
  bgBottom: string;
  panelTop: string;
  panelBottom: string;
  pillGradStart: string;
  pillGradEnd: string;
  accentText: string;
}

const TIER_PALETTE: Record<CardTierKey, TierCanvasPalette> = {
  SSR: {
    bgTop: "#fef3c7",
    bgBottom: "#f3e8ff",
    panelTop: "#fffaf0",
    panelBottom: "#faf5ff",
    pillGradStart: "#d97706",
    pillGradEnd: "#7c3aed",
    accentText: "#8a4b08",
  },
  SR: {
    bgTop: "#ede9fe",
    bgBottom: "#fff7ed",
    panelTop: "#faf7ff",
    panelBottom: "#fff9f3",
    pillGradStart: "#7c3aed",
    pillGradEnd: "#ec4899",
    accentText: "#5b21b6",
  },
  S: {
    bgTop: "#fce7f3",
    bgBottom: "#f4ecff",
    panelTop: "#fff8fc",
    panelBottom: "#fdf6ff",
    pillGradStart: "#ec4899",
    pillGradEnd: "#f97316",
    accentText: "#9d174d",
  },
  A: {
    bgTop: "#e0e7ff",
    bgBottom: "#fff7ed",
    panelTop: "#f8f9ff",
    panelBottom: "#fffaf4",
    pillGradStart: "#4f46e5",
    pillGradEnd: "#8b5cf6",
    accentText: "#3730a3",
  },
};

const SANS_FONT =
  '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", -apple-system, sans-serif';
const SERIF_FONT =
  '"Noto Serif KR", "AppleMyungjo", Georgia, "Malgun Gothic", serif';

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = async () => {
      try {
        if (typeof img.decode === "function") {
          await img.decode();
        }
      } catch {
        // ignore decode rejection after onload
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lineWidth = 2
) {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function drawImageCoverAnchored(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  anchorY = 0.2
) {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  const srcRatio = iw / ih;
  const dstRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (srcRatio > dstRatio) {
    // Source wider than target: crop horizontally centered
    sw = ih * dstRatio;
    sx = (iw - sw) * 0.5;
  } else {
    // Source taller than target: crop vertically using anchorY (0.2 keeps ears/head)
    sh = iw / dstRatio;
    sy = (ih - sh) * anchorY;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function truncateSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const lines: string[] = [];
  let current = "";
  const chars = Array.from(clean);

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const test = current + ch;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      // Try breaking cleanly on the last space within current line if available
      const lastSpace = current.lastIndexOf(" ");
      if (lastSpace > current.length * 0.45) {
        lines.push(current.slice(0, lastSpace).trim());
        current = `${current.slice(lastSpace + 1)}${ch}`.trimStart();
      } else {
        lines.push(current.trim());
        current = ch === " " ? "" : ch;
      }
      if (lines.length === maxLines - 1) {
        const rest = `${current}${chars.slice(i + 1).join("")}`.trim();
        if (rest) {
          lines.push(truncateSingleLine(ctx, rest, maxWidth));
        }
        return lines;
      }
    }
  }
  if (current.trim()) {
    lines.push(current.trim());
  }
  return lines.slice(0, maxLines);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
  align: CanvasTextAlign = "left"
): number {
  const lines = wrapLines(ctx, text, maxWidth, maxLines);
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });
  ctx.restore();
  return lines.length * lineHeight;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  text: string,
  fill: string | CanvasGradient,
  textColor: string,
  font: string,
  padX = 24,
  border?: string,
  alignRightAtX?: number
): number {
  ctx.save();
  ctx.font = font;
  const tw = Math.ceil(ctx.measureText(text).width);
  const w = tw + padX * 2;
  const drawX = alignRightAtX !== undefined ? alignRightAtX - w : x;
  fillRoundedBox(ctx, drawX, y, w, h, h / 2, fill, border, 2);
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, drawX + w / 2, y + h / 2 + 1);
  ctx.restore();
  return w;
}

export async function renderDaltoCardPng(
  params: RenderDaltoCardParams
): Promise<RenderedCardResult> {
  const {
    kind,
    ratio,
    variant,
    report,
    liveToday,
    fileName,
    imageSrc,
    isStemScene = true,
  } = params;

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise((r) => setTimeout(r, 1200)),
    ]);
  }

  const width = 1080;
  const height = ratio === "9:16" ? 1920 : 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }

  const palette = TIER_PALETTE[variant.tier];
  const nature = buildNatureStory(report);
  const todayStory = buildTodayCardStory(report, liveToday);
  const stemVisual = resolveStemVisual(report.dayMasterHanja);
  const todayRank = getLuckyRankByScore(todayStory.score);
  const cleanSajuHeadline = nature.cardHeadline.replace(/\s*팔자$/u, "");

  // Outer card background
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const is916 = ratio === "9:16";
  const imgHeight = is916 ? 1320 : 860;

  // Load and draw clean full-bleed hero illustration (NO top pills / overlay boxes)
  const heroSrc =
    imageSrc || (kind === "today" ? todayRank.image : stemVisual.bgImage);
  const heroImg = await loadImageElement(heroSrc);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, imgHeight);
  ctx.clip();
  drawImageCoverAnchored(
    ctx,
    heroImg,
    0,
    0,
    width,
    imgHeight,
    isStemScene ? 0.54 : 0.25
  );

  // Soft bottom fade blend into panel
  const fadeGrad = ctx.createLinearGradient(0, imgHeight - 135, 0, imgHeight);
  fadeGrad.addColorStop(0, "rgba(255,250,240,0)");
  fadeGrad.addColorStop(1, palette.panelTop);
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(0, imgHeight - 135, width, 135);
  ctx.restore();

  // Lower minimalist typography panel
  const panelGrad = ctx.createLinearGradient(0, imgHeight, 0, height);
  panelGrad.addColorStop(0, palette.panelTop);
  panelGrad.addColorStop(1, palette.panelBottom);
  ctx.fillStyle = panelGrad;
  ctx.fillRect(0, imgHeight, width, height - imgHeight);

  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.fillRect(0, imgHeight, width, 4);

  const padX = 72;
  const contentW = width - padX * 2;

  if (kind === "today") {
    // 1) Centered rank pill + date/name subtitle
    const rankPillText = `${todayRank.emoji} ${todayRank.titleKo} · ${todayStory.score}점`;
    const tierPillGrad = ctx.createLinearGradient(
      width / 2 - 180,
      imgHeight + 38,
      width / 2 + 180,
      imgHeight + 38
    );
    tierPillGrad.addColorStop(0, palette.pillGradStart);
    tierPillGrad.addColorStop(1, palette.pillGradEnd);

    ctx.save();
    const pillFont = `900 ${is916 ? 26 : 24}px ${SANS_FONT}`;
    ctx.font = pillFont;
    const tw = Math.ceil(ctx.measureText(rankPillText).width);
    const pillW = tw + 52;
    const pillY = imgHeight + (is916 ? 44 : 30);
    fillRoundedBox(
      ctx,
      Math.round((width - pillW) / 2),
      pillY,
      pillW,
      54,
      27,
      tierPillGrad
    );
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(rankPillText, width / 2, pillY + 28);

    ctx.font = `700 ${is916 ? 24 : 21}px ${SANS_FONT}`;
    ctx.fillStyle = "#64748b";
    ctx.textBaseline = "top";
    ctx.fillText(
      `${todayStory.todayDateShort} · ${report.input.name}님의 오늘 운세`,
      width / 2,
      pillY + (is916 ? 72 : 66)
    );
    ctx.restore();

    // 2) Core headline & concise atmosphere description
    const headlineY = imgHeight + (is916 ? 174 : 142);
    ctx.save();
    ctx.fillStyle = "#2b2242";
    ctx.font = `900 ${is916 ? 44 : 38}px ${SERIF_FONT}`;
    const usedH = drawWrappedText(
      ctx,
      `“${todayRank.moodHeadline}”`,
      width / 2,
      headlineY,
      contentW,
      is916 ? 58 : 48,
      2,
      "center"
    );

    ctx.fillStyle = "#475569";
    ctx.font = `500 ${is916 ? 29 : 25}px ${SANS_FONT}`;
    drawWrappedText(
      ctx,
      todayRank.moodDesc,
      width / 2,
      headlineY + usedH + (is916 ? 28 : 20),
      contentW - 24,
      is916 ? 46 : 38,
      3,
      "center"
    );
    ctx.restore();

    // 3) Minimal brand footer
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.font = `900 28px ${SERIF_FONT}`;
    ctx.fillStyle = "#4b3880";
    ctx.textAlign = "center";
    ctx.fillText("🐇 daltosaju.com", width / 2, height - (is916 ? 60 : 48));
    ctx.restore();
  } else {
    // SAJU MODE (Minimalist 10-stem artwork + concise essence)
    const subY = imgHeight + (is916 ? 56 : 40);
    ctx.save();
    ctx.font = `800 ${is916 ? 26 : 23}px ${SANS_FONT}`;
    ctx.fillStyle = palette.accentText;
    ctx.textBaseline = "top";
    ctx.textAlign = "center";
    ctx.fillText(
      truncateSingleLine(
        ctx,
        `${report.input.name} · ${stemVisual.emoji} ${stemVisual.themeLabel}(${stemVisual.stemLabelKo})`,
        contentW
      ),
      width / 2,
      subY
    );
    ctx.restore();

    const headlineY = subY + (is916 ? 60 : 48);
    ctx.save();
    ctx.fillStyle = "#2b2242";
    ctx.font = `900 ${is916 ? 44 : 38}px ${SERIF_FONT}`;
    const usedH = drawWrappedText(
      ctx,
      `“${cleanSajuHeadline}”`,
      width / 2,
      headlineY,
      contentW,
      is916 ? 58 : 48,
      2,
      "center"
    );

    ctx.fillStyle = "#475569";
    ctx.font = `500 ${is916 ? 29 : 25}px ${SANS_FONT}`;
    drawWrappedText(
      ctx,
      nature.metaphorDesc,
      width / 2,
      headlineY + usedH + (is916 ? 30 : 22),
      contentW - 24,
      is916 ? 46 : 38,
      3,
      "center"
    );
    ctx.restore();

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.font = `900 28px ${SERIF_FONT}`;
    ctx.fillStyle = "#4b3880";
    ctx.textAlign = "center";
    ctx.fillText("🐇 daltosaju.com", width / 2, height - (is916 ? 60 : 48));
    ctx.restore();
  }

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas toBlob returned null"))),
      "image/png"
    );
  });
  const dataUrl = canvas.toDataURL("image/png");
  const file = new File([blob], fileName, { type: "image/png" });

  return { blob, dataUrl, file, fileName, width, height };
}
