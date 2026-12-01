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

function resolveAppFonts(): { sans: string; serif: string } {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { sans: SANS_FONT, serif: SERIF_FONT };
  }
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = getComputedStyle(document.body);
  const notoSansVar = rootStyle.getPropertyValue("--font-noto-sans").trim();
  const notoSerifVar = rootStyle.getPropertyValue("--font-noto-serif").trim();
  return {
    sans: notoSansVar
      ? `${notoSansVar}, ${SANS_FONT}`
      : bodyStyle.fontFamily || SANS_FONT,
    serif: notoSerifVar ? `${notoSerifVar}, ${SERIF_FONT}` : SERIF_FONT,
  };
}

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

const TAILWIND_HEX: Record<string, string> = {
  "amber-500": "#f59e0b",
  "amber-600": "#d97706",
  "rose-400": "#fb7185",
  "rose-500": "#f43f5e",
  "rose-600": "#e11d48",
  "violet-500": "#8b5cf6",
  "violet-600": "#7c3aed",
  "indigo-500": "#6366f1",
  "indigo-600": "#4f46e5",
  "orange-500": "#f97316",
  "emerald-500": "#10b981",
  "emerald-600": "#059669",
  "teal-500": "#14b8a6",
  "sky-500": "#0ea5e9",
  "sky-600": "#0284c7",
  "pink-500": "#ec4899",
  "purple-500": "#a855f7",
  "yellow-500": "#eab308",
  "fuchsia-500": "#d946ef",
  "slate-600": "#475569",
  "slate-700": "#334155",
  "stone-500": "#78716c",
  "stone-600": "#57534e",
  "lime-600": "#65a30d",
  "red-600": "#dc2626",
  "zinc-600": "#52525b",
};

function resolveTailwindGradient(
  className: string | undefined,
  fallbackStart: string,
  fallbackEnd: string
): [string, string] {
  if (!className) return [fallbackStart, fallbackEnd];
  const fromMatch = className.match(/from-([a-z]+-\d+)/);
  const toMatch = className.match(/to-([a-z]+-\d+)/);
  const start = (fromMatch && TAILWIND_HEX[fromMatch[1]]) || fallbackStart;
  const end = (toMatch && TAILWIND_HEX[toMatch[1]]) || fallbackEnd;
  return [start, end];
}

function measureWrappedTextHeight(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const lines = wrapLines(ctx, text, maxWidth, maxLines);
  return Math.max(1, lines.length) * lineHeight;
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

  const fonts = resolveAppFonts();
  const palette = TIER_PALETTE[variant.tier];
  const nature = buildNatureStory(report);
  const todayStory = buildTodayCardStory(report, liveToday);
  const stemVisual = resolveStemVisual(report.dayMasterHanja);
  const todayRank = getLuckyRankByScore(todayStory.score);
  const cleanSajuHeadline = nature.cardHeadline.replace(/\s*팔자$/u, "");

  // Outer Pastel Moonlight Atelier background
  const outerBgGrad = ctx.createLinearGradient(0, 0, width, height);
  outerBgGrad.addColorStop(0, "#fdf6f0");
  outerBgGrad.addColorStop(0.5, "#fdf4fc");
  outerBgGrad.addColorStop(1, "#fff9f3");
  ctx.fillStyle = outerBgGrad;
  ctx.fillRect(0, 0, width, height);

  // Rounded card frame (matches preview's rounded-[28px] border-2 border-white + shadow)
  const framePad = 36;
  const cardX = framePad;
  const cardY = framePad;
  const cardW = width - framePad * 2;
  const cardH = height - framePad * 2;
  const cardRadius = 86;

  // Soft drop shadow behind card
  ctx.save();
  ctx.shadowColor = "rgba(139, 92, 246, 0.22)";
  ctx.shadowBlur = 44;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 18;
  fillRoundedBox(ctx, cardX, cardY, cardW, cardH, cardRadius, palette.bgTop);
  ctx.restore();

  // Clip all card contents inside the rounded frame
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.clip();

  // Inner card background
  const bgGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  const is916 = ratio === "9:16";
  const imgHeight = is916 ? 1290 : 820;
  const imgBottomY = cardY + imgHeight;

  // Load and draw clean full-bleed hero illustration (NO top pills / overlay boxes)
  const heroSrc =
    imageSrc || (kind === "today" ? todayRank.image : stemVisual.bgImage);
  const heroImg = await loadImageElement(heroSrc);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX, cardY, cardW, imgHeight);
  ctx.clip();
  drawImageCoverAnchored(
    ctx,
    heroImg,
    cardX,
    cardY,
    cardW,
    imgHeight,
    isStemScene ? 0.52 : 0.25
  );

  // Soft bottom fade blend into panel
  const fadeGrad = ctx.createLinearGradient(0, imgBottomY - 135, 0, imgBottomY);
  fadeGrad.addColorStop(0, "rgba(255,250,240,0)");
  fadeGrad.addColorStop(1, palette.panelTop);
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(cardX, imgBottomY - 135, cardW, 135);
  ctx.restore();

  // Lower minimalist typography panel
  const panelH = cardH - imgHeight;
  const panelGrad = ctx.createLinearGradient(0, imgBottomY, 0, cardY + cardH);
  panelGrad.addColorStop(0, palette.panelTop);
  panelGrad.addColorStop(1, palette.panelBottom);
  ctx.fillStyle = panelGrad;
  ctx.fillRect(cardX, imgBottomY, cardW, panelH);

  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.fillRect(cardX, imgBottomY, cardW, 4);

  const padX = 56;
  const contentW = cardW - padX * 2;
  const centerX = cardX + cardW / 2;

  if (kind === "today") {
    // 1) Measure all elements to vertically center them in the panel (matching preview)
    const rankPillText = `${todayRank.emoji} ${todayRank.titleKo} · ${todayStory.score}점`;
    const dateText = todayStory.todayDateShort;
    const pillH = is916 ? 68 : 58;
    const headlineLineH = is916 ? 70 : 58;
    const descLineH = is916 ? 56 : 48;
    const gapAfterPill = is916 ? 38 : 28;
    const gapAfterHeadline = is916 ? 28 : 22;
    const gapBeforeFooter = is916 ? 44 : 34;
    const footerH = is916 ? 42 : 38;

    ctx.font = `900 ${is916 ? 52 : 44}px ${fonts.serif}`;
    const headlineH = measureWrappedTextHeight(
      ctx,
      `“${todayRank.moodHeadline}”`,
      contentW,
      headlineLineH,
      2
    );
    ctx.font = `500 ${is916 ? 38 : 33}px ${fonts.sans}`;
    const descH = measureWrappedTextHeight(
      ctx,
      todayRank.moodDesc,
      contentW - 16,
      descLineH,
      3
    );

    const totalBlockH =
      pillH +
      gapAfterPill +
      headlineH +
      gapAfterHeadline +
      descH +
      gapBeforeFooter +
      footerH;
    const startY =
      imgBottomY + Math.max(is916 ? 36 : 24, Math.round((panelH - totalBlockH) / 2));

    // Rank pill + date side-by-side (matching preview)
    ctx.save();
    ctx.font = `900 ${is916 ? 34 : 30}px ${fonts.sans}`;
    const pillTextW = Math.ceil(ctx.measureText(rankPillText).width);
    const pillW = pillTextW + 62;

    ctx.font = `700 ${is916 ? 32 : 28}px ${fonts.sans}`;
    const dateTextW = Math.ceil(ctx.measureText(dateText).width);
    const rowGap = 24;
    const totalRowW = pillW + rowGap + dateTextW;
    const rowStartX = Math.round(centerX - totalRowW / 2);

    const [pillStart, pillEnd] = resolveTailwindGradient(
      todayRank.pillBg,
      palette.pillGradStart,
      palette.pillGradEnd
    );
    const rankPillGrad = ctx.createLinearGradient(
      rowStartX,
      startY,
      rowStartX + pillW,
      startY
    );
    rankPillGrad.addColorStop(0, pillStart);
    rankPillGrad.addColorStop(1, pillEnd);

    fillRoundedBox(ctx, rowStartX, startY, pillW, pillH, pillH / 2, rankPillGrad);
    ctx.font = `900 ${is916 ? 34 : 30}px ${fonts.sans}`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(rankPillText, rowStartX + pillW / 2, startY + pillH / 2 + 1);

    ctx.font = `700 ${is916 ? 32 : 28}px ${fonts.sans}`;
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(dateText, rowStartX + pillW + rowGap, startY + pillH / 2 + 1);
    ctx.restore();

    // 2) Core headline & concise atmosphere description
    const headlineY = startY + pillH + gapAfterPill;
    ctx.save();
    ctx.fillStyle = "#2b2242";
    ctx.font = `900 ${is916 ? 52 : 44}px ${fonts.serif}`;
    const usedH = drawWrappedText(
      ctx,
      `“${todayRank.moodHeadline}”`,
      centerX,
      headlineY,
      contentW,
      headlineLineH,
      2,
      "center"
    );

    const descY = headlineY + usedH + gapAfterHeadline;
    ctx.fillStyle = "#475569";
    ctx.font = `500 ${is916 ? 38 : 33}px ${fonts.sans}`;
    const usedDescH = drawWrappedText(
      ctx,
      todayRank.moodDesc,
      centerX,
      descY,
      contentW - 16,
      descLineH,
      3,
      "center"
    );
    ctx.restore();

    // 3) Minimal brand footer directly below description
    ctx.save();
    ctx.textBaseline = "top";
    ctx.font = `900 ${is916 ? 36 : 32}px ${fonts.serif}`;
    ctx.fillStyle = "#55447a";
    ctx.textAlign = "center";
    ctx.fillText("🐇 daltosaju.com", centerX, descY + usedDescH + gapBeforeFooter);
    ctx.restore();
  } else {
    // SAJU MODE (Minimalist 10-stem artwork + concise essence, vertically centered)
    const subH = is916 ? 44 : 38;
    const headlineLineH = is916 ? 70 : 58;
    const descLineH = is916 ? 56 : 48;
    const gapAfterSub = is916 ? 32 : 24;
    const gapAfterHeadline = is916 ? 28 : 22;
    const gapBeforeFooter = is916 ? 44 : 34;
    const footerH = is916 ? 42 : 38;

    ctx.font = `900 ${is916 ? 52 : 44}px ${fonts.serif}`;
    const headlineH = measureWrappedTextHeight(
      ctx,
      `“${cleanSajuHeadline}”`,
      contentW,
      headlineLineH,
      2
    );
    ctx.font = `500 ${is916 ? 38 : 33}px ${fonts.sans}`;
    const descH = measureWrappedTextHeight(
      ctx,
      nature.metaphorDesc,
      contentW - 16,
      descLineH,
      3
    );

    const totalBlockH =
      subH +
      gapAfterSub +
      headlineH +
      gapAfterHeadline +
      descH +
      gapBeforeFooter +
      footerH;
    const subY =
      imgBottomY + Math.max(is916 ? 36 : 24, Math.round((panelH - totalBlockH) / 2));

    ctx.save();
    ctx.font = `800 ${is916 ? 35 : 30}px ${fonts.sans}`;
    ctx.fillStyle = palette.accentText;
    ctx.textBaseline = "top";
    ctx.textAlign = "center";
    ctx.fillText(
      truncateSingleLine(
        ctx,
        `${stemVisual.emoji} ${stemVisual.themeLabel}(${stemVisual.stemLabelKo})`,
        contentW
      ),
      centerX,
      subY
    );
    ctx.restore();

    const headlineY = subY + subH + gapAfterSub;
    ctx.save();
    ctx.fillStyle = "#2b2242";
    ctx.font = `900 ${is916 ? 52 : 44}px ${fonts.serif}`;
    const usedH = drawWrappedText(
      ctx,
      `“${cleanSajuHeadline}”`,
      centerX,
      headlineY,
      contentW,
      headlineLineH,
      2,
      "center"
    );

    const descY = headlineY + usedH + gapAfterHeadline;
    ctx.fillStyle = "#475569";
    ctx.font = `500 ${is916 ? 38 : 33}px ${fonts.sans}`;
    const usedDescH = drawWrappedText(
      ctx,
      nature.metaphorDesc,
      centerX,
      descY,
      contentW - 16,
      descLineH,
      3,
      "center"
    );
    ctx.restore();

    ctx.save();
    ctx.textBaseline = "top";
    ctx.font = `900 ${is916 ? 36 : 32}px ${fonts.serif}`;
    ctx.fillStyle = "#55447a";
    ctx.textAlign = "center";
    ctx.fillText("🐇 daltosaju.com", centerX, descY + usedDescH + gapBeforeFooter);
    ctx.restore();
  }

  // Restore outer rounded card clip and draw crisp white border (border-2 border-white)
  ctx.restore();
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();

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
