import {
  buildPassportMrz,
  buildPersonalColorSwatches,
  formatShortLuckyColor,
  formatShortLuckyTime,
  getStemEditorialMeta,
  type LuckyFrameId,
  type SajuFrameId,
} from "@/lib/card-frames";
import {
  ELEMENT_BADGE_STYLES,
  STEM_BG_VARIANT_META,
  type StemBgTheme,
  type StemBgVariant,
} from "@/lib/elementVisuals";
import {
  LUCKY_RANK_VARIANT_META,
  type LuckyRankInfo,
  type LuckyRankVariant,
} from "@/lib/luckyRanks";
import type { NatureStoryProfile, TodayCardStory } from "@/lib/nature-story";
import type { SajuReport, TodayFortuneReport } from "@/lib/saju-types";
import {
  fitBalancedCanvasText,
  type FittedBalancedTextResult,
} from "@/lib/text-balance";

export interface CanvasFonts {
  sans: string;
  serif: string;
}

export interface CanvasDrawUtils {
  drawRoundedRectPath: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ) => void;
  fillRoundedBox: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string | CanvasGradient,
    stroke?: string,
    lineWidth?: number
  ) => void;
  drawImageCoverAnchored: (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    anchorY?: number
  ) => void;
  truncateSingleLine: (
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
  ) => string;
  drawFittedLines: (
    ctx: CanvasRenderingContext2D,
    fitted: FittedBalancedTextResult,
    fontWeight: number,
    fontFamily: string,
    x: number,
    y: number,
    align?: CanvasTextAlign
  ) => number;
  resolveTailwindGradient: (
    className: string | undefined,
    fallbackStart: string,
    fallbackEnd: string
  ) => [string, string];
}

export interface DrawLuckyFrameContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  is916: boolean;
  frame: LuckyFrameId;
  fonts: CanvasFonts;
  heroImg: HTMLImageElement;
  report: SajuReport;
  liveToday: TodayFortuneReport;
  todayStory: TodayCardStory;
  todayRank: LuckyRankInfo;
  variantId: LuckyRankVariant;
  u: CanvasDrawUtils;
}

export interface DrawSajuFrameContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  is916: boolean;
  frame: SajuFrameId;
  fonts: CanvasFonts;
  heroImg: HTMLImageElement;
  report: SajuReport;
  nature: NatureStoryProfile;
  stemVisual: StemBgTheme & { badgeLabel: string };
  cleanHeadline: string;
  variantId: StemBgVariant;
  u: CanvasDrawUtils;
}

export const CANVAS_ARTWORK_SLOTS = {
  lucky: {
    aurora: { "9:16": { w: 1080, h: 840 }, "4:5": { w: 1080, h: 750 } },
    letter: { "9:16": { w: 888, h: 672 }, "4:5": { w: 756, h: 510 } },
    receipt: { "9:16": { w: 860, h: 600 }, "4:5": { w: 636, h: 430 } },
    wishcore: { "9:16": { w: 860, h: 668 }, "4:5": { w: 768, h: 520 } },
  },
  saju: {
    personalColor: { "9:16": { w: 912, h: 612 }, "4:5": { w: 668, h: 454 } },
    dreamCover: { "9:16": { w: 1080, h: 840 }, "4:5": { w: 1080, h: 750 } },
    passport: { "9:16": { w: 972, h: 652 }, "4:5": { w: 680, h: 458 } },
    opalHidden: { "9:16": { w: 912, h: 672 }, "4:5": { w: 694, h: 468 } },
  },
} as const;

const FOOTER_BRAND = "✦ daltosaju.com";
const RECEIPT_FOOTER_BRAND = "✦ daltosaju.com · HAVE A LUCKY DAY ♥";

function drawFeatheredHero(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  u: CanvasDrawUtils,
  fadeInStop = 0.12,
  fadeOutStop = 0.82
) {
  const off = document.createElement("canvas");
  off.width = dw;
  off.height = dh;
  const octx = off.getContext("2d");
  if (!octx) {
    u.drawImageCoverAnchored(ctx, img, dx, dy, dw, dh, 0.42);
    return;
  }
  u.drawImageCoverAnchored(octx, img, 0, 0, dw, dh, 0.42);
  octx.globalCompositeOperation = "destination-in";
  const mask = octx.createLinearGradient(0, 0, 0, dh);
  mask.addColorStop(0, "rgba(0,0,0,0)");
  mask.addColorStop(fadeInStop, "rgba(0,0,0,1)");
  mask.addColorStop(fadeOutStop, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  octx.fillStyle = mask;
  octx.fillRect(0, 0, dw, dh);
  ctx.drawImage(off, dx, dy);
}

/** Distributes vertical space evenly between blocks (flex-col justify-between). */
function computeJustifyBetweenStarts(
  top: number,
  bottom: number,
  heights: number[],
  minGap = 16
): number[] {
  const count = heights.length;
  if (count === 0) return [];
  if (count === 1) return [top];
  const totalBlockH = heights.reduce((acc, h) => acc + h, 0);
  const availH = Math.max(0, bottom - top);
  const gap = Math.max(minGap, (availH - totalBlockH) / (count - 1));
  const starts: number[] = [];
  let cursor = top;
  for (let i = 0; i < count; i++) {
    starts.push(cursor);
    cursor += heights[i] + gap;
  }
  return starts;
}

function drawBlurredBackdrop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  u: CanvasDrawUtils
) {
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, "#f5e9fa");
  baseGrad.addColorStop(0.5, "#fceff5");
  baseGrad.addColorStop(1, "#fff4ea");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  try {
    ctx.filter = "blur(58px) saturate(1.22) brightness(1.03)";
    u.drawImageCoverAnchored(ctx, img, -70, -70, w + 140, h + 140, 0.5);
  } catch {
    // Fallback gradient already drawn
  }
  ctx.restore();

  const wash = ctx.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, "rgba(64, 38, 108, 0.24)");
  wash.addColorStop(0.26, "rgba(255, 244, 250, 0.04)");
  wash.addColorStop(0.68, "rgba(247, 232, 250, 0.14)");
  wash.addColorStop(1, "rgba(42, 24, 78, 0.26)");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
}

function drawArchPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bottomR: number
) {
  // Soft cathedral arch keeps upper-left/right corners open so off-center rabbit ears are never clipped
  const topR = Math.min(w * 0.24, h * 0.34);
  ctx.beginPath();
  ctx.moveTo(x + topR, y);
  ctx.lineTo(x + w - topR, y);
  ctx.arcTo(x + w, y, x + w, y + topR, topR);
  ctx.lineTo(x + w, y + h - bottomR);
  ctx.arcTo(x + w, y + h, x + w - bottomR, y + h, bottomR);
  ctx.lineTo(x + bottomR, y + h);
  ctx.arcTo(x, y + h, x, y + h - bottomR, bottomR);
  ctx.lineTo(x, y + topR);
  ctx.arcTo(x, y, x + topR, y, topR);
  ctx.closePath();
}

function drawPearlBow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale = 1
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Tails
  ctx.strokeStyle = "#d8b4fe";
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.quadraticCurveTo(-18, 22, -34, 34);
  ctx.moveTo(4, 4);
  ctx.quadraticCurveTo(18, 22, 34, 34);
  ctx.stroke();

  // Left wing
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.strokeStyle = "#d8b4fe";
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-28, -28, -76, -26, -68, 0);
  ctx.bezierCurveTo(-60, 24, -22, 12, 0, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right wing
  ctx.strokeStyle = "#f9a8d4";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(28, -28, 76, -26, 68, 0);
  ctx.bezierCurveTo(60, 24, 22, 12, 0, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Center pearl
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#c084fc";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = "#f472b6";
  ctx.fill();
  ctx.restore();
}

function drawReceiptTeeth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  count: number,
  pointingUp: boolean,
  fill: string
) {
  const step = w / count;
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (pointingUp) {
    ctx.moveTo(x, y + h);
    for (let i = 0; i < count; i++) {
      ctx.lineTo(x + i * step + step / 2, y);
      ctx.lineTo(x + (i + 1) * step, y + h);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    for (let i = count; i > 0; i--) {
      ctx.lineTo(x + i * step - step / 2, y + h);
      ctx.lineTo(x + (i - 1) * step, y);
    }
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

function drawPastelBarcode(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  y: number,
  barH: number
) {
  const pattern = [
    3.2, 1.8, 1.2, 3.2, 1.8, 2.4, 3.2, 1.2, 2.0, 3.2, 1.8, 1.2, 3.2, 1.8, 2.4,
    3.2, 1.4, 2.0, 3.2, 1.8, 1.2, 3.2, 2.0, 1.4, 3.2, 1.8,
  ];
  const scale = 3.2;
  const gap = 8;
  const totalW =
    pattern.reduce((sum, v) => sum + v * scale, 0) + (pattern.length - 1) * gap;
  let curX = centerX - totalW / 2;
  ctx.save();
  pattern.forEach((w, idx) => {
    const bw = w * scale;
    ctx.fillStyle =
      idx % 4 === 0 ? "rgba(109, 66, 199, 0.72)" : "rgba(109, 66, 199, 0.46)";
    ctx.fillRect(curX, y, bw, barH);
    curX += bw + gap;
  });
  ctx.restore();
}

function drawImageInRoundedBox(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  u: CanvasDrawUtils,
  stroke?: string,
  lineWidth = 4
) {
  ctx.save();
  u.drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  u.drawImageCoverAnchored(ctx, img, x, y, w, h, 0.42);
  ctx.restore();
  if (stroke) {
    ctx.save();
    u.drawRoundedRectPath(ctx, x, y, w, h, r);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    ctx.restore();
  }
}

function drawChipRow(
  ctx: CanvasRenderingContext2D,
  chips: string[],
  centerX: number,
  y: number,
  font: string,
  bg: string,
  border: string,
  color: string,
  padX: number,
  chipH: number,
  gap: number,
  u: CanvasDrawUtils
) {
  ctx.save();
  ctx.font = font;
  const widths = chips.map((c) => Math.ceil(ctx.measureText(c).width) + padX * 2);
  const totalW = widths.reduce((a, b) => a + b, 0) + gap * (chips.length - 1);
  let curX = centerX - totalW / 2;
  chips.forEach((label, idx) => {
    const cw = widths[idx];
    u.fillRoundedBox(ctx, curX, y, cw, chipH, chipH / 2, bg, border, 2);
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, curX + cw / 2, y + chipH / 2 + 1);
    curX += cw + gap;
  });
  ctx.restore();
}

// =========================================================================
// LUCKY FRAME RENDERERS (FL1 aurora | FL3 letter | FL4 receipt | FL2 wishcore)
// =========================================================================

export function drawLuckyCardFrame(p: DrawLuckyFrameContext) {
  switch (p.frame) {
    case "letter":
      drawLuckyLetter(p);
      return;
    case "receipt":
      drawLuckyReceipt(p);
      return;
    case "wishcore":
      drawLuckyWishcore(p);
      return;
    case "aurora":
    default:
      drawLuckyAurora(p);
  }
}

function drawLuckyAurora({
  ctx,
  width,
  height,
  is916,
  fonts,
  heroImg,
  report,
  liveToday,
  todayStory,
  todayRank,
  u,
}: DrawLuckyFrameContext) {
  const centerX = width / 2;
  drawBlurredBackdrop(ctx, heroImg, width, height, u);

  // Feathered hero artwork (aspect ~1.29 in 9:16 prevents left/right rabbit clipping)
  const heroY = is916 ? 224 : 52;
  const heroH = is916
    ? CANVAS_ARTWORK_SLOTS.lucky.aurora["9:16"].h
    : CANVAS_ARTWORK_SLOTS.lucky.aurora["4:5"].h;
  drawFeatheredHero(ctx, heroImg, 0, heroY, width, heroH, u);

  // Top translucent pill
  const topPillText = `✦ ${todayStory.todayDateShort} · ${todayStory.todayGanZhiLabel} · DALTO`;
  ctx.save();
  ctx.font = `800 ${is916 ? 28 : 25}px ${fonts.sans}`;
  const tpW = Math.min(width - 120, Math.ceil(ctx.measureText(topPillText).width) + 74);
  const tpH = is916 ? 62 : 54;
  const tpY = is916 ? 52 : 34;
  u.fillRoundedBox(
    ctx,
    centerX - tpW / 2,
    tpY,
    tpW,
    tpH,
    tpH / 2,
    "rgba(38, 24, 74, 0.46)",
    "rgba(255, 255, 255, 0.48)",
    2.5
  );
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(topPillText, centerX, tpY + tpH / 2 + 1);
  ctx.restore();

  // Bottom Liquid Frosted Glass Sheet (content-driven height so there is zero empty void)
  const sheetMargin = 44;
  const sheetW = width - sheetMargin * 2;
  const sheetX = sheetMargin;
  const innerX = sheetX + 52;
  const innerRight = sheetX + sheetW - 52;
  const innerW = innerRight - innerX;

  const headlineFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 48 : 41,
    minFontSize: is916 ? 38 : 34,
    lineHeightRatio: 1.36,
    maxWidth: innerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 500,
    fontFamily: fonts.sans,
    baseFontSize: is916 ? 32 : 28,
    minFontSize: is916 ? 26 : 24,
    lineHeightRatio: 1.5,
    maxWidth: innerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padTop = is916 ? 46 : 36;
  const headerBlockH = is916 ? 118 : 98;
  const gapAfterHeader = is916 ? 22 : 16;
  const gapAfterDivider = is916 ? 26 : 18;
  const gapHlDesc = is916 ? 18 : 12;
  const gapDescChips = is916 ? 26 : 18;
  const chipH = is916 ? 54 : 46;
  const gapChipsFooter = is916 ? 26 : 18;
  const footerTextH = is916 ? 30 : 26;
  const padBot = is916 ? 36 : 28;

  const sheetH =
    padTop +
    headerBlockH +
    gapAfterHeader +
    2.5 +
    gapAfterDivider +
    headlineFit.totalHeight +
    gapHlDesc +
    descFit.totalHeight +
    gapDescChips +
    chipH +
    gapChipsFooter +
    footerTextH +
    padBot;
  const sheetY = height - sheetMargin - sheetH;

  ctx.save();
  ctx.shadowColor = "rgba(48, 26, 84, 0.22)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  u.fillRoundedBox(
    ctx,
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    62,
    "rgba(255, 252, 250, 0.90)",
    "rgba(255, 255, 255, 0.98)",
    4
  );
  ctx.restore();

  // Big Serif Score on left
  ctx.save();
  const scoreY = sheetY + padTop;
  ctx.font = `900 ${is916 ? 108 : 88}px ${fonts.serif}`;
  ctx.fillStyle = "#261e3c";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const scoreStr = String(todayStory.score);
  ctx.fillText(scoreStr, innerX, scoreY);
  const scoreW = ctx.measureText(scoreStr).width;
  ctx.font = `800 ${is916 ? 32 : 28}px ${fonts.sans}`;
  ctx.fillStyle = "#6a5f7d";
  ctx.fillText("/100", innerX + scoreW + 8, scoreY + (is916 ? 62 : 48));

  // Rank pill + subtitle on right
  const rankText = `✦ ${todayRank.rank}위 ${todayRank.titleKo}`;
  ctx.font = `900 ${is916 ? 31 : 28}px ${fonts.sans}`;
  const rPillW = Math.ceil(ctx.measureText(rankText).width) + 56;
  const rPillH = is916 ? 60 : 52;
  const [gStart, gEnd] = u.resolveTailwindGradient(
    todayRank.pillBg,
    "#9f2d5e",
    "#b54872"
  );
  const rGrad = ctx.createLinearGradient(innerRight - rPillW, 0, innerRight, 0);
  rGrad.addColorStop(0, gStart);
  rGrad.addColorStop(1, gEnd);
  u.fillRoundedBox(
    ctx,
    innerRight - rPillW,
    scoreY + 4,
    rPillW,
    rPillH,
    rPillH / 2,
    rGrad
  );
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(rankText, innerRight - rPillW / 2, scoreY + 4 + rPillH / 2 + 1);

  ctx.font = `700 ${is916 ? 27 : 24}px ${fonts.sans}`;
  ctx.fillStyle = "#6a5f7d";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(
    `${todayRank.subtitleKo} · ${todayStory.scoreGradeLabel.split("·")[0].trim()}`,
    innerRight,
    scoreY + rPillH + 14
  );
  ctx.restore();

  // Divider line
  const lineY = scoreY + headerBlockH + gapAfterHeader;
  ctx.fillStyle = "rgba(159, 45, 94, 0.14)";
  ctx.fillRect(innerX, lineY, innerW, 2.5);

  // Headline + Desc (left-aligned editorial)
  const hlY = lineY + 2.5 + gapAfterDivider;
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(
    ctx,
    headlineFit,
    900,
    fonts.serif,
    innerX,
    hlY,
    "left"
  );

  const descY = hlY + usedH + gapHlDesc;
  ctx.fillStyle = "#4c435e";
  const usedD = u.drawFittedLines(
    ctx,
    descFit,
    500,
    fonts.sans,
    innerX,
    descY,
    "left"
  );

  // 3 Blush Chips
  const shortTime = formatShortLuckyTime(liveToday.luckyTime);
  const shortColor = formatShortLuckyColor(report.talisman.luckyColor);
  const chipsY = descY + usedD + gapDescChips;
  const chips = [
    `길시 ${shortTime}`,
    `방위 ${liveToday.luckyDirection}`,
    shortColor,
  ];
  ctx.save();
  ctx.font = `800 ${is916 ? 27 : 24}px ${fonts.sans}`;
  let cx = innerX;
  chips.forEach((chip) => {
    const cw = Math.ceil(ctx.measureText(chip).width) + 46;
    if (cx + cw <= innerRight + 10) {
      u.fillRoundedBox(
        ctx,
        cx,
        chipsY,
        cw,
        chipH,
        chipH / 2,
        "#fdf2f7",
        "#f5d0e3",
        2.5
      );
      ctx.fillStyle = "#83224e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(chip, cx + cw / 2, chipsY + chipH / 2 + 1);
      cx += cw + 14;
    }
  });
  ctx.restore();

  // Clean brand footer
  ctx.save();
  ctx.font = `900 ${is916 ? 28 : 26}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(FOOTER_BRAND, innerRight, sheetY + sheetH - padBot);
  ctx.restore();
}

function drawLuckyLetter({
  ctx,
  width,
  height,
  is916,
  fonts,
  heroImg,
  report,
  liveToday,
  todayStory,
  todayRank,
  u,
}: DrawLuckyFrameContext) {
  const centerX = width / 2;
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#f9edf2");
  bg.addColorStop(0.52, "#f5eefb");
  bg.addColorStop(1, "#fdf3eb");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const m = 36;
  const lx = m;
  const ly = m;
  const lw = width - m * 2;
  const lh = height - m * 2;
  u.fillRoundedBox(ctx, lx, ly, lw, lh, 54, "#fffcf8", "#f0dbe4", 4);
  u.fillRoundedBox(
    ctx,
    lx + 14,
    ly + 14,
    lw - 28,
    lh - 28,
    44,
    "rgba(0,0,0,0)",
    "rgba(181, 72, 114, 0.12)",
    2
  );

  const padX = lx + 56;
  const rightX = lx + lw - 56;
  const contentW = rightX - padX;

  // Pre-measure blocks for balanced justify-between vertical rhythm (zero dead gaps)
  const artW = is916
    ? CANVAS_ARTWORK_SLOTS.lucky.letter["9:16"].w
    : CANVAS_ARTWORK_SLOTS.lucky.letter["4:5"].w;
  const artH = is916
    ? CANVAS_ARTWORK_SLOTS.lucky.letter["9:16"].h
    : CANVAS_ARTWORK_SLOTS.lucky.letter["4:5"].h;
  const sealR = is916 ? 78 : 64;

  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 50 : 42,
    minFontSize: 34,
    lineHeightRatio: 1.38,
    maxWidth: contentW - 24,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 500,
    fontFamily: fonts.sans,
    baseFontSize: is916 ? 32 : 28,
    minFontSize: 24,
    lineHeightRatio: 1.52,
    maxWidth: contentW - 32,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const hHeader = is916 ? 68 : 58;
  const hPhoto = artH + sealR + 8;
  const kickerGap = is916 ? 52 : 42;
  const descGap = is916 ? 22 : 14;
  const hCopy = kickerGap + hlFit.totalHeight + descGap + descFit.totalHeight;
  const hPs = is916 ? 152 : 0;
  const hFooter = is916 ? 74 : 64;

  const innerTop = ly + (is916 ? 56 : 42);
  const innerBot = ly + lh - (is916 ? 44 : 34);
  const blockHeights = is916
    ? [hHeader, hPhoto, hCopy, hPs, hFooter]
    : [hHeader, hPhoto, hCopy, hFooter];
  const starts = computeJustifyBetweenStarts(innerTop, innerBot, blockHeights, 18);

  const headY = starts[0];
  const artY = starts[1];
  const bodyTop = starts[2];
  const psY = is916 ? starts[3] : 0;
  const footLineY = is916 ? starts[4] : starts[3];

  // Header
  ctx.save();
  ctx.font = `900 ${is916 ? 38 : 34}px ${fonts.serif}`;
  ctx.fillStyle = "#261e3c";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(
    u.truncateSingleLine(ctx, `TO. ${report.input.name || "오늘의 나"}님에게`, contentW * 0.65),
    padX,
    headY
  );

  ctx.font = `800 ${is916 ? 30 : 26}px ${fonts.sans}`;
  ctx.fillStyle = "#9f2d5e";
  ctx.textAlign = "right";
  ctx.fillText(todayStory.todayDateShort, rightX, headY + 5);
  ctx.fillStyle = "#efe1e8";
  ctx.fillRect(padX, headY + hHeader - 4, contentW, 2.5);
  ctx.restore();

  // Artwork (centered 4:3-safe box on 4:5 so ears/paws never clip vertically)
  const artX = centerX - artW / 2;
  drawImageInRoundedBox(ctx, heroImg, artX, artY, artW, artH, 34, u, "#ffffff", 6);

  // Dusty Rose Wax Seal overlapping bottom center of photo
  const sealCy = artY + artH + 8;
  ctx.save();
  ctx.shadowColor = "rgba(116, 26, 67, 0.36)";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  const wGrad = ctx.createRadialGradient(
    centerX - sealR * 0.3,
    sealCy - sealR * 0.35,
    sealR * 0.1,
    centerX,
    sealCy,
    sealR
  );
  wGrad.addColorStop(0, "#d46992");
  wGrad.addColorStop(0.62, "#9f2d5e");
  wGrad.addColorStop(1, "#741a43");
  ctx.beginPath();
  ctx.arc(centerX, sealCy, sealR, 0, Math.PI * 2);
  ctx.fillStyle = wGrad;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, sealCy, sealR - 14, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 232, 240, 0.58)";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#fff7fa";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${is916 ? 48 : 42}px ${fonts.serif}`;
  ctx.fillText(String(todayStory.score), centerX, sealCy - 10);
  ctx.font = `900 ${is916 ? 18 : 16}px ${fonts.sans}`;
  ctx.fillStyle = "rgba(255,247,250,0.85)";
  ctx.fillText("LUCKY", centerX, sealCy + (is916 ? 32 : 26));
  ctx.restore();

  // Rank kicker + Headline + Desc
  ctx.save();
  ctx.font = `900 ${is916 ? 31 : 27}px ${fonts.sans}`;
  ctx.fillStyle = "#9f2d5e";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(`✦ ${todayRank.rank}위 ${todayRank.titleKo} · ${todayRank.subtitleKo}`, centerX, bodyTop);
  ctx.restore();

  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, bodyTop + kickerGap, "center");

  ctx.fillStyle = "#4c435e";
  u.drawFittedLines(
    ctx,
    descFit,
    500,
    fonts.sans,
    centerX,
    bodyTop + kickerGap + usedH + descGap,
    "center"
  );

  // P.S. Tip box on 9:16
  if (is916) {
    u.fillRoundedBox(ctx, padX, psY, contentW, hPs, 32, "#fdf5f8", "#f4d9e4", 2.5);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `900 27px ${fonts.sans}`;
    ctx.fillStyle = "#9f2d5e";
    ctx.fillText("P.S. 오늘의 작은 행운 팁", centerX, psY + 30);
    ctx.font = `700 31px ${fonts.sans}`;
    ctx.fillStyle = "#3d3452";
    const tipText = `${formatShortLuckyTime(liveToday.luckyTime)} · ${formatShortLuckyColor(report.talisman.luckyColor)} 포인트 · ${liveToday.luckyDirection}`;
    ctx.fillText(u.truncateSingleLine(ctx, tipText, contentW - 60), centerX, psY + 80);
    ctx.restore();
  }

  // Footer
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "#e9d7e0";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, footLineY);
  ctx.lineTo(rightX, footLineY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `800 ${is916 ? 26 : 24}px ${fonts.sans}`;
  ctx.fillStyle = "#6a5f7d";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("FROM. 달토 아틀리에", padX, footLineY + hFooter * 0.62);
  ctx.font = `900 ${is916 ? 29 : 26}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(FOOTER_BRAND, rightX, footLineY + hFooter * 0.62);
  ctx.restore();
}

function drawLuckyReceipt({
  ctx,
  width,
  height,
  is916,
  fonts,
  heroImg,
  report,
  liveToday,
  todayStory,
  todayRank,
  u,
}: DrawLuckyFrameContext) {
  const centerX = width / 2;
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#eee4fc");
  bg.addColorStop(0.52, "#fcebf4");
  bg.addColorStop(1, "#fff1e8");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const px = 64;
  const py = is916 ? 56 : 42;
  const pw = width - px * 2;
  const toothH = 20;
  const bodyY = py + toothH;
  const bodyH = height - py * 2 - toothH * 2;

  ctx.save();
  ctx.shadowColor = "rgba(109, 66, 199, 0.16)";
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = "#fffdf9";
  ctx.fillRect(px, bodyY, pw, bodyH);
  ctx.restore();

  drawReceiptTeeth(ctx, px, py, pw, toothH, 24, true, "#fffdf9");
  drawReceiptTeeth(ctx, px, bodyY + bodyH, pw, toothH, 24, false, "#fffdf9");

  const innerX = px + 54;
  const innerRight = px + pw - 54;
  const innerW = innerRight - innerX;

  // Pre-measure blocks for balanced justify-between layout (zero dead whitespace)
  const artW = is916
    ? CANVAS_ARTWORK_SLOTS.lucky.receipt["9:16"].w
    : CANVAS_ARTWORK_SLOTS.lucky.receipt["4:5"].w;
  const artH = is916
    ? CANVAS_ARTWORK_SLOTS.lucky.receipt["9:16"].h
    : CANVAS_ARTWORK_SLOTS.lucky.receipt["4:5"].h;

  const rows: Array<[string, string]> = is916
    ? [
        ["오늘의 캐릭터", `✦ ${todayRank.rank}위 ${todayRank.titleKo}`],
        ["행운 골든타임", formatShortLuckyTime(liveToday.luckyTime)],
        ["럭키 컬러", formatShortLuckyColor(report.talisman.luckyColor)],
      ]
    : [
        ["오늘의 캐릭터", `✦ ${todayRank.rank}위 ${todayRank.titleKo}`],
        ["행운 골든타임", formatShortLuckyTime(liveToday.luckyTime)],
      ];
  const rowStep = is916 ? 70 : 54;
  const hRows = rows.length * rowStep - 20;

  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 46 : 38,
    minFontSize: 32,
    lineHeightRatio: 1.36,
    maxWidth: innerW - 20,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descFit = is916
    ? fitBalancedCanvasText(ctx, todayRank.moodDesc, {
        fontWeight: 500,
        fontFamily: fonts.sans,
        baseFontSize: 30,
        minFontSize: 25,
        lineHeightRatio: 1.48,
        maxWidth: innerW - 36,
        maxLines: 2,
        minOrphanChars: 2,
        preferKoreanPhrasing: true,
      })
    : null;

  const hHeader = is916 ? 86 : 70;
  const msgKickerGap = is916 ? 42 : 34;
  const hMsg =
    msgKickerGap +
    hlFit.totalHeight +
    (descFit ? 18 + descFit.totalHeight : 0);
  const bcH = is916 ? 54 : 44;
  const hFoot = bcH + 18 + (is916 ? 30 : 26);

  const innerTop = bodyY + (is916 ? 44 : 30);
  const innerBot = bodyY + bodyH - (is916 ? 42 : 30);
  const starts = computeJustifyBetweenStarts(
    innerTop,
    innerBot,
    [hHeader, artH, hRows, hMsg, hFoot],
    28
  );

  const headY = starts[0];
  const artY = starts[1];
  const rowsStartY = starts[2];
  const msgY = starts[3];
  const bcY = starts[4];

  // Header
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `900 ${is916 ? 34 : 30}px ${fonts.sans}`;
  ctx.fillStyle = "#6d42c7";
  ctx.fillText("✦ DALTO LUCKY ATELIER ✦", centerX, headY);
  ctx.font = `700 ${is916 ? 25 : 22}px monospace`;
  ctx.fillStyle = "#6a5f7d";
  ctx.fillText(
    `${todayStory.todayDateShort} (${todayStory.todayGanZhiLabel}) · LUCKY RECEIPT`,
    centerX,
    headY + (is916 ? 48 : 40)
  );
  ctx.restore();

  // Dashed divider centered in the gap between Header & Artwork
  const d1Y = Math.round((headY + hHeader + artY) / 2);
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = "#dfd3f2";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(innerX, d1Y);
  ctx.lineTo(innerRight, d1Y);
  ctx.stroke();
  ctx.restore();

  // Artwork (centered 4:3-safe box on 4:5 so ears/paws never clip vertically)
  const artX = centerX - artW / 2;
  drawImageInRoundedBox(ctx, heroImg, artX, artY, artW, artH, 28, u, "#efe5f8", 4);

  // Tilted Rose Stamp
  ctx.save();
  const stX = artX + artW - 108;
  const stY = artY + 86;
  ctx.translate(stX, stY);
  ctx.rotate((4 * Math.PI) / 180);
  u.fillRoundedBox(ctx, -84, -56, 168, 112, 22, "rgba(255,253,249,0.94)", "#b54872", 4.5);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#b54872";
  ctx.font = `900 22px ${fonts.sans}`;
  ctx.fillText(`RANK ${String(todayRank.rank).padStart(2, "0")}`, 0, -22);
  ctx.font = `900 40px ${fonts.serif}`;
  ctx.fillText(`${todayStory.score}점`, 0, 20);
  ctx.restore();

  // Itemized Ledger Rows
  let curY = rowsStartY;
  ctx.save();
  rows.forEach(([k, v], idx) => {
    ctx.font = `700 ${is916 ? 29 : 26}px ${fonts.sans}`;
    ctx.fillStyle = "#6a5f7d";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(k, innerX, curY);
    ctx.font = `900 ${is916 ? 29 : 26}px ${fonts.sans}`;
    ctx.fillStyle = "#261e3c";
    ctx.textAlign = "right";
    ctx.fillText(v, innerRight, curY);
    if (idx < rows.length - 1) {
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = "#e7dcf6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(innerX, curY + rowStep - 16);
      ctx.lineTo(innerRight, curY + rowStep - 16);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    curY += rowStep;
  });
  ctx.restore();

  // Solid rose total bar centered between Ledger & Message
  const d2Y = Math.round((rowsStartY + hRows + msgY) / 2);
  ctx.fillStyle = "#b54872";
  ctx.fillRect(innerX, d2Y - 2, innerW, 4);

  // Verdict Message
  ctx.save();
  ctx.font = `900 ${is916 ? 24 : 21}px ${fonts.sans}`;
  ctx.fillStyle = "#b54872";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("TODAY'S FORTUNE MESSAGE", centerX, msgY);
  ctx.restore();

  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, msgY + msgKickerGap, "center");

  if (descFit) {
    ctx.fillStyle = "#4c435e";
    u.drawFittedLines(ctx, descFit, 500, fonts.sans, centerX, msgY + msgKickerGap + usedH + 18, "center");
  }

  // Barcode + Footer
  drawPastelBarcode(ctx, centerX, bcY, bcH);
  ctx.save();
  ctx.font = `800 ${is916 ? 25 : 23}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(RECEIPT_FOOTER_BRAND, centerX, bcY + bcH + 18);
  ctx.restore();
}

function drawLuckyWishcore({
  ctx,
  width,
  height,
  is916,
  fonts,
  heroImg,
  report,
  liveToday,
  todayStory,
  todayRank,
  variantId,
  u,
}: DrawLuckyFrameContext) {
  const centerX = width / 2;
  // Holographic outer bezel
  const bezel = ctx.createLinearGradient(0, 0, width, height);
  bezel.addColorStop(0, "#fde6f3");
  bezel.addColorStop(0.28, "#ddd6fe");
  bezel.addColorStop(0.56, "#bae6fd");
  bezel.addColorStop(0.82, "#fef3c7");
  bezel.addColorStop(1, "#fbcfe8");
  ctx.fillStyle = bezel;
  ctx.fillRect(0, 0, width, height);

  const bPad = 22;
  const ix = bPad;
  const iy = bPad;
  const iw = width - bPad * 2;
  const ih = height - bPad * 2;

  const innerGrad = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
  innerGrad.addColorStop(0, "#fcf8ff");
  innerGrad.addColorStop(0.52, "#fff4f9");
  innerGrad.addColorStop(1, "#f4f7ff");
  u.fillRoundedBox(ctx, ix, iy, iw, ih, 62, innerGrad, "#ffffff", 4);

  // Subtle holographic diagonal shimmer
  ctx.save();
  u.drawRoundedRectPath(ctx, ix, iy, iw, ih, 62);
  ctx.clip();
  const shimmer = ctx.createLinearGradient(0, 0, width, height);
  shimmer.addColorStop(0.2, "rgba(255,255,255,0)");
  shimmer.addColorStop(0.34, "rgba(255,255,255,0.52)");
  shimmer.addColorStop(0.46, "rgba(255,255,255,0)");
  shimmer.addColorStop(0.68, "rgba(216,180,254,0.16)");
  shimmer.addColorStop(0.8, "rgba(255,255,255,0)");
  ctx.fillStyle = shimmer;
  ctx.fillRect(ix, iy, iw, ih);
  ctx.restore();

  const padX = ix + 48;
  const rightX = ix + iw - 48;
  const plateW = rightX - padX;
  const variantMeta = LUCKY_RANK_VARIANT_META[variantId];
  const isHiddenArt = variantMeta?.tier === "hidden";

  // Pre-measure blocks for balanced justify-between layout (snug Quote Plate, zero 600px empty box)
  const tH = is916 ? 56 : 48;
  const scH = tH + 6;
  const inPad = 14;
  const archW =
    (is916
      ? CANVAS_ARTWORK_SLOTS.lucky.wishcore["9:16"].w
      : CANVAS_ARTWORK_SLOTS.lucky.wishcore["4:5"].w) +
    inPad * 2;
  const archH =
    (is916
      ? CANVAS_ARTWORK_SLOTS.lucky.wishcore["9:16"].h
      : CANVAS_ARTWORK_SLOTS.lucky.wishcore["4:5"].h) +
    inPad * 2;
  const bowScale = is916 ? 1.55 : 1.25;
  const bowAbove = is916 ? 56 : 44;
  const rbH = is916 ? 64 : 56;
  const hHeroBlock = bowAbove + archH + rbH / 2;

  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 48 : 40,
    minFontSize: 32,
    lineHeightRatio: 1.36,
    maxWidth: plateW - 72,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 500,
    fontFamily: fonts.sans,
    baseFontSize: is916 ? 31 : 26,
    minFontSize: 23,
    lineHeightRatio: 1.5,
    maxWidth: plateW - 84,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const platePadY = is916 ? 50 : 32;
  const gapHlDesc = is916 ? 20 : 14;
  const chipsBlockH = is916 ? 26 + 48 : 0;
  const plateContentH = hlFit.totalHeight + gapHlDesc + descFit.totalHeight + chipsBlockH;
  const plateH = plateContentH + platePadY * 2;
  const hFooter = is916 ? 34 : 30;

  const innerTop = iy + (is916 ? 54 : 36);
  const innerBot = iy + ih - (is916 ? 44 : 32);
  const starts = computeJustifyBetweenStarts(
    innerTop,
    innerBot,
    [scH, hHeroBlock, plateH, hFooter],
    22
  );

  const topY = starts[0] + 3;
  const archX = centerX - archW / 2;
  const archY = starts[1] + bowAbove;
  const plateY = starts[2];
  const footerBotY = starts[3] + hFooter;

  // Top Bar
  const tierLabel = `✦ ${isHiddenArt ? "HIDDEN" : "WISHCORE"} · ${todayStory.scoreTier}`;
  ctx.save();
  ctx.font = `900 ${is916 ? 27 : 24}px ${fonts.sans}`;
  const tW = Math.ceil(ctx.measureText(tierLabel).width) + 56;
  const tGrad = ctx.createLinearGradient(padX, 0, padX + tW, 0);
  tGrad.addColorStop(0, "#4e3a8f");
  tGrad.addColorStop(0.52, "#6d42c7");
  tGrad.addColorStop(1, "#b54872");
  u.fillRoundedBox(ctx, padX, topY, tW, tH, tH / 2, tGrad);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tierLabel, padX + tW / 2, topY + tH / 2 + 1);

  // Score diamond badge
  const scW = 148;
  u.fillRoundedBox(ctx, rightX - scW, topY - 3, scW, scH, 24, "rgba(255,255,255,0.92)", "#e4d4fc", 3.5);
  ctx.font = `900 ${is916 ? 46 : 40}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(String(todayStory.score), rightX - 54, topY - 3 + scH / 2);
  ctx.font = `900 22px ${fonts.sans}`;
  ctx.fillStyle = "#b54872";
  ctx.textAlign = "left";
  ctx.fillText("PT", rightX - 48, topY - 3 + scH / 2 + 5);
  ctx.restore();

  // Outer iridescent arch frame
  ctx.save();
  ctx.shadowColor = "rgba(109, 66, 199, 0.2)";
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  drawArchPath(ctx, archX, archY, archW, archH, 60);
  const aGrad = ctx.createLinearGradient(archX, archY, archX + archW, archY + archH);
  aGrad.addColorStop(0, "#ffffff");
  aGrad.addColorStop(0.36, "#ddd6fe");
  aGrad.addColorStop(0.7, "#fbcfe8");
  aGrad.addColorStop(1, "#bae6fd");
  ctx.fillStyle = aGrad;
  ctx.fill();
  ctx.restore();

  // Inner clipped arch illustration
  ctx.save();
  drawArchPath(ctx, archX + inPad, archY + inPad, archW - inPad * 2, archH - inPad * 2, 48);
  ctx.clip();
  u.drawImageCoverAnchored(
    ctx,
    heroImg,
    archX + inPad,
    archY + inPad,
    archW - inPad * 2,
    archH - inPad * 2,
    0.42
  );
  ctx.restore();
  ctx.save();
  drawArchPath(ctx, archX + inPad, archY + inPad, archW - inPad * 2, archH - inPad * 2, 48);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Edition chip inside bottom-right of arch
  const edText = `★ #${variantId} ${variantMeta?.label ?? "스페셜"}`;
  ctx.save();
  ctx.font = `800 24px ${fonts.sans}`;
  const edW = Math.ceil(ctx.measureText(edText).width) + 40;
  u.fillRoundedBox(
    ctx,
    archX + archW - inPad - edW - 22,
    archY + archH - inPad - 82,
    edW,
    46,
    23,
    "rgba(38, 24, 74, 0.78)",
    "rgba(255,255,255,0.5)",
    2
  );
  ctx.fillStyle = "#fef08a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(edText, archX + archW - inPad - edW / 2 - 22, archY + archH - inPad - 58);
  ctx.restore();

  // Pearl Bow perched on top of arch
  drawPearlBow(ctx, centerX, archY - 8, bowScale);

  // Overlapping Rank Ribbon Pill
  const rankLabel = `✦ ${todayRank.rank}위 ${todayRank.titleKo} · ${todayRank.subtitleKo}`;
  ctx.save();
  ctx.font = `900 ${is916 ? 31 : 27}px ${fonts.sans}`;
  const rbW = Math.ceil(ctx.measureText(rankLabel).width) + 74;
  const rbY = archY + archH - rbH / 2;
  const [pS, pE] = u.resolveTailwindGradient(todayRank.pillBg, "#4e3a8f", "#b54872");
  const rbGrad = ctx.createLinearGradient(centerX - rbW / 2, 0, centerX + rbW / 2, 0);
  rbGrad.addColorStop(0, pS);
  rbGrad.addColorStop(1, pE);
  u.fillRoundedBox(ctx, centerX - rbW / 2, rbY, rbW, rbH, rbH / 2, rbGrad, "#ffffff", 5);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(rankLabel, centerX, rbY + rbH / 2 + 1);
  ctx.restore();

  // Snug Quote Plate
  u.fillRoundedBox(ctx, padX, plateY, plateW, plateH, 46, "rgba(255,255,255,0.88)", "#ffffff", 4);
  const startY = plateY + platePadY;

  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, startY, "center");
  ctx.fillStyle = "#4c435e";
  const usedD = u.drawFittedLines(ctx, descFit, 500, fonts.sans, centerX, startY + usedH + gapHlDesc, "center");

  if (is916) {
    drawChipRow(
      ctx,
      [
        `♥ ${formatShortLuckyTime(liveToday.luckyTime)}`,
        `✦ ${formatShortLuckyColor(report.talisman.luckyColor)}`,
        `☾ #${variantId}/12`,
      ],
      centerX,
      startY + usedH + gapHlDesc + usedD + 26,
      `800 25px ${fonts.sans}`,
      "#f8f0ff",
      "#e9d8fc",
      "#5b379c",
      24,
      46,
      14,
      u
    );
  }

  // Footer
  ctx.save();
  ctx.font = `800 24px ${fonts.sans}`;
  ctx.fillStyle = "#6a5f7d";
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText("WISHCORE PHOTOCARD", padX, footerBotY);
  ctx.font = `900 27px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(FOOTER_BRAND, rightX, footerBotY);
  ctx.restore();
}

// =========================================================================
// SAJU FRAME RENDERERS (FS1 personalColor | FS6 dreamCover | FS2 passport | FS7 opalHidden)
// =========================================================================

export function drawSajuCardFrame(p: DrawSajuFrameContext) {
  switch (p.frame) {
    case "dreamCover":
      drawSajuDreamCover(p);
      return;
    case "passport":
      drawSajuPassport(p);
      return;
    case "opalHidden":
      drawSajuOpalHidden(p);
      return;
    case "personalColor":
    default:
      drawSajuPersonalColor(p);
  }
}

function drawSajuPersonalColor({
  ctx,
  width,
  height,
  is916,
  fonts,
  heroImg,
  report,
  nature,
  stemVisual,
  cleanHeadline,
  u,
}: DrawSajuFrameContext) {
  const centerX = width / 2;
  const elStyle = ELEMENT_BADGE_STYLES[stemVisual.element];
  const swatches = buildPersonalColorSwatches(report);
  const pillars = report.pillars.slice(0, 4);
  const tierShort = report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR";

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#fdf8f5");
  bg.addColorStop(0.52, "#f7effc");
  bg.addColorStop(1, "#fffaf4");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const m = 34;
  const ix = m;
  const iy = m;
  const iw = width - m * 2;
  const ih = height - m * 2;
  u.fillRoundedBox(ctx, ix, iy, iw, ih, 54, "rgba(255,255,255,0.88)", "#ffffff", 4);

  const padX = ix + 46;
  const rightX = ix + iw - 46;
  const contentW = rightX - padX;

  // Pre-measure blocks for balanced justify-between layout (zero dead whitespace)
  const artW = is916
    ? CANVAS_ARTWORK_SLOTS.saju.personalColor["9:16"].w
    : CANVAS_ARTWORK_SLOTS.saju.personalColor["4:5"].w;
  const artH = is916
    ? CANVAS_ARTWORK_SLOTS.saju.personalColor["9:16"].h
    : CANVAS_ARTWORK_SLOTS.saju.personalColor["4:5"].h;
  const swH = is916 ? 156 : 126;
  const pilH = is916 ? 172 : 136;

  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 48 : 40,
    minFontSize: 32,
    lineHeightRatio: 1.36,
    maxWidth: contentW - 24,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descFit = is916
    ? fitBalancedCanvasText(ctx, nature.metaphorDesc, {
        fontWeight: 500,
        fontFamily: fonts.sans,
        baseFontSize: 31,
        minFontSize: 25,
        lineHeightRatio: 1.5,
        maxWidth: contentW - 40,
        maxLines: 2,
        minOrphanChars: 2,
        preferKoreanPhrasing: true,
      })
    : null;

  const hHeader = is916 ? 82 : 74;
  const descGap = 20;
  const hCopy = hlFit.totalHeight + (descFit ? descGap + descFit.totalHeight : 0);
  const hFoot = is916 ? 70 : 60;

  const innerTop = iy + (is916 ? 48 : 36);
  const innerBot = iy + ih - (is916 ? 38 : 30);
  const starts = computeJustifyBetweenStarts(
    innerTop,
    innerBot,
    [hHeader, artH, swH, pilH, hCopy, hFoot],
    18
  );

  const headY = starts[0];
  const artY = starts[1];
  const swY = starts[2];
  const pilY = starts[3];
  const copyTop = starts[4];
  const footY = starts[5];

  // Header
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `900 ${is916 ? 24 : 21}px ${fonts.sans}`;
  ctx.fillStyle = "#9f2d5e";
  ctx.fillText("PERSONAL OHAENG COLOR", padX, headY);
  ctx.font = `900 ${is916 ? 41 : 36}px ${fonts.serif}`;
  ctx.fillStyle = "#261e3c";
  ctx.fillText(`${stemVisual.stemLabelKo}(${stemVisual.stemHanja}) · ${stemVisual.themeLabel}`, padX, headY + 32);

  // Tier pill
  ctx.font = `900 ${is916 ? 27 : 24}px ${fonts.sans}`;
  const tpW = Math.ceil(ctx.measureText(tierShort).width) + 46;
  const tpH = is916 ? 52 : 46;
  u.fillRoundedBox(ctx, rightX - tpW, headY + 18, tpW, tpH, tpH / 2, elStyle.softBgHex, elStyle.accentHex, 2);
  ctx.fillStyle = elStyle.inkHex;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tierShort, rightX - tpW / 2, headY + 18 + tpH / 2 + 1);
  ctx.restore();

  // Artwork (centered 4:3-safe box on 4:5 so ears/paws never clip vertically)
  const artX = centerX - artW / 2;
  drawImageInRoundedBox(ctx, heroImg, artX, artY, artW, artH, 38, u, "#ffffff", 6);

  // 5 Personal Color Swatches Box
  u.fillRoundedBox(ctx, padX, swY, contentW, swH, 32, "#ffffff", "#ede4f5", 2.5);
  const cellW = contentW / 5;
  swatches.forEach((sw, idx) => {
    const scx = padX + cellW * idx + cellW / 2;
    const dotR = is916 ? 34 : 28;
    const dotY = swY + (is916 ? 56 : 46);
    ctx.save();
    ctx.shadowColor = "rgba(38,30,60,0.16)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.arc(scx, dotY, dotR, 0, Math.PI * 2);
    ctx.fillStyle = sw.hex;
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.font = `800 ${is916 ? 25 : 22}px ${fonts.sans}`;
    ctx.fillStyle = sw.isMissing ? "#9f2d5e" : "#4c435e";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(sw.label, scx, dotY + dotR + 12);
    ctx.restore();
  });

  // 4 Pillars Chips
  const pilGap = 18;
  const pilW = (contentW - pilGap * 3) / 4;
  pillars.forEach((p, idx) => {
    const pStyle = ELEMENT_BADGE_STYLES[p.stemElement];
    const isMe = p.label === "일주";
    const px = padX + idx * (pilW + pilGap);
    u.fillRoundedBox(
      ctx,
      px,
      pilY,
      pilW,
      pilH,
      26,
      pStyle.softBgHex,
      isMe ? pStyle.accentHex : "#e9dff2",
      isMe ? 4 : 2.5
    );
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `800 ${is916 ? 23 : 20}px ${fonts.sans}`;
    ctx.fillStyle = "#4c435e";
    ctx.fillText(`${p.label}${isMe ? " ★" : ""}`, px + pilW / 2, pilY + (is916 ? 22 : 14));
    ctx.font = `900 ${is916 ? 42 : 34}px ${fonts.serif}`;
    ctx.fillStyle = pStyle.inkHex;
    ctx.fillText(p.hanja, px + pilW / 2, pilY + (is916 ? 60 : 44));
    ctx.font = `700 ${is916 ? 24 : 21}px ${fonts.sans}`;
    ctx.fillStyle = "#6a5f7d";
    ctx.fillText(p.hangul, px + pilW / 2, pilY + (is916 ? 120 : 94));
    ctx.restore();
  });

  // Headline & Description
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, copyTop, "center");

  if (descFit) {
    ctx.fillStyle = "#4c435e";
    u.drawFittedLines(ctx, descFit, 500, fonts.sans, centerX, copyTop + usedH + descGap, "center");
  }

  // Footer
  ctx.fillStyle = "#efe5f7";
  ctx.fillRect(padX, footY, contentW, 2.5);
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = `800 ${is916 ? 26 : 24}px ${fonts.sans}`;
  ctx.fillStyle = "#9f2d5e";
  ctx.textAlign = "left";
  ctx.fillText(
    u.truncateSingleLine(
      ctx,
      `개운 · ${formatShortLuckyColor(nature.missingColorShort)} · ${nature.missingNumbers}`,
      contentW * 0.62
    ),
    padX,
    footY + hFoot * 0.62
  );
  ctx.font = `900 ${is916 ? 28 : 26}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(FOOTER_BRAND, rightX, footY + hFoot * 0.62);
  ctx.restore();
}

function drawSajuDreamCover({
  ctx,
  width,
  height,
  is916,
  fonts,
  heroImg,
  report,
  nature,
  stemVisual,
  cleanHeadline,
  u,
}: DrawSajuFrameContext) {
  const stemMeta = getStemEditorialMeta(report.dayMasterHanja);
  const tierShort = report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR";

  // 1. Deep plum base + blurred full-bleed ambient artwork
  ctx.fillStyle = "#1e1538";
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  try {
    ctx.filter = "blur(58px) saturate(1.25) brightness(0.8)";
    u.drawImageCoverAnchored(ctx, heroImg, -72, -72, width + 144, height + 144, 0.5);
  } catch {
    // Fallback solid plum base already drawn
  }
  ctx.restore();

  // Top-to-bottom plum wash
  const topScrim = ctx.createLinearGradient(0, 0, 0, height);
  topScrim.addColorStop(0, "rgba(30, 20, 56, 0.48)");
  topScrim.addColorStop(0.25, "rgba(30, 20, 56, 0)");
  topScrim.addColorStop(0.48, "rgba(30, 20, 56, 0)");
  topScrim.addColorStop(0.92, "#21153e");
  topScrim.addColorStop(1, "#21153e");
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, height);

  // 2. Feathered 4:3-safe full-bleed hero artwork
  const heroSlot = is916
    ? CANVAS_ARTWORK_SLOTS.saju.dreamCover["9:16"]
    : CANVAS_ARTWORK_SLOTS.saju.dreamCover["4:5"];
  const heroY = is916 ? 210 : 48;
  drawFeatheredHero(ctx, heroImg, 0, heroY, heroSlot.w, heroSlot.h, u, 0.14, 0.78);

  // 3. Rich bottom plum editorial scrim
  const botScrimH = Math.round(height * 0.52);
  const botScrimY = height - botScrimH;
  const botScrim = ctx.createLinearGradient(0, botScrimY, 0, height);
  botScrim.addColorStop(0, "rgba(33, 21, 62, 0)");
  botScrim.addColorStop(0.34, "rgba(33, 21, 62, 0.74)");
  botScrim.addColorStop(0.86, "rgba(33, 21, 62, 0.96)");
  botScrim.addColorStop(1, "rgba(33, 21, 62, 0.98)");
  ctx.fillStyle = botScrim;
  ctx.fillRect(0, botScrimY, width, botScrimH);

  const padX = 62;
  const rightX = width - 62;
  const contentW = rightX - padX;

  // 4. Top Masthead ("DALTO ATELIER" + white stem pill)
  const mastY = is916 ? 56 : 42;
  const pillText = `✦ ${stemVisual.stemLabelKo}(${stemVisual.stemHanja})`;
  ctx.save();
  ctx.font = `900 ${is916 ? 30 : 27}px ${fonts.sans}`;
  const mpW = Math.ceil(ctx.measureText(pillText).width) + 56;
  const mpH = is916 ? 58 : 50;

  ctx.font = `900 ${is916 ? 34 : 30}px ${fonts.serif}`;
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("DALTO ATELIER", padX, mastY + mpH / 2);

  u.fillRoundedBox(
    ctx,
    rightX - mpW,
    mastY,
    mpW,
    mpH,
    mpH / 2,
    "rgba(255, 255, 255, 0.92)"
  );
  ctx.font = `900 ${is916 ? 30 : 27}px ${fonts.sans}`;
  ctx.fillStyle = "#261e3c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, rightX - mpW / 2, mastY + mpH / 2 + 1);
  ctx.restore();

  // 5. Bottom Editorial Copy (bottom-anchored so hero artwork is never obstructed)
  const footY = height - (is916 ? 50 : 40);
  const chipH = is916 ? 58 : 50;
  const chipY = footY - (is916 ? 106 : 92);

  // Faint rose-pink Hanja watermark behind copy
  ctx.save();
  ctx.font = `900 ${is916 ? 400 : 310}px ${fonts.serif}`;
  ctx.fillStyle = "#f9a8d4";
  ctx.globalAlpha = 0.14;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(stemVisual.stemHanja, rightX + 18, chipY + 24);
  ctx.restore();

  const descFit = fitBalancedCanvasText(ctx, nature.metaphorDesc, {
    fontWeight: 500,
    fontFamily: fonts.sans,
    baseFontSize: is916 ? 34 : 28,
    minFontSize: is916 ? 27 : 23,
    lineHeightRatio: is916 ? 1.52 : 1.46,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const quoteFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 700,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 44 : 36,
    minFontSize: is916 ? 34 : 29,
    lineHeightRatio: 1.38,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descY = chipY - (is916 ? 34 : 24) - descFit.totalHeight;
  const quoteY = descY - (is916 ? 20 : 14) - quoteFit.totalHeight;
  const titleSize = is916 ? 92 : 74;
  const titleY = quoteY - (is916 ? 22 : 16) - titleSize;
  const kickerSize = is916 ? 27 : 23;
  const kickerY = titleY - (is916 ? 16 : 12) - kickerSize;

  // Kicker
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `800 ${kickerSize}px ${fonts.sans}`;
  ctx.fillStyle = "#f9a8d4";
  ctx.fillText(
    u.truncateSingleLine(ctx, `${stemMeta.editorialTitle}  ·  ${tierShort}`, contentW),
    padX,
    kickerY
  );

  // Large white serif theme title
  ctx.font = `900 ${titleSize}px ${fonts.serif}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(stemVisual.themeLabel, padX, titleY);
  ctx.restore();

  // Warm champagne-blush quote
  ctx.fillStyle = "#fde2d2";
  u.drawFittedLines(ctx, quoteFit, 700, fonts.serif, padX, quoteY, "left");

  // Soft lilac-white description
  ctx.fillStyle = "rgba(246, 238, 255, 0.88)";
  u.drawFittedLines(ctx, descFit, 500, fonts.sans, padX, descY, "left");

  // 3 Frosted Glass Chips
  const chips = [
    nature.dominantSummary,
    `${nature.missingNameKo} ${nature.missingPct}% 보완`,
    `행운 ${nature.missingNumbers}`,
  ];
  ctx.save();
  let chipFont = is916 ? 28 : 24;
  let chipPadX = is916 ? 28 : 22;
  const chipGap = 14;
  const measureRow = (fontSize: number, pad: number) => {
    ctx.font = `800 ${fontSize}px ${fonts.sans}`;
    return chips.map((c) => Math.ceil(ctx.measureText(c).width) + pad * 2);
  };
  let widths = measureRow(chipFont, chipPadX);
  let totalW = widths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);
  while (totalW > contentW && chipFont > 19) {
    chipFont -= 1;
    chipPadX = Math.max(16, chipPadX - 1);
    widths = measureRow(chipFont, chipPadX);
    totalW = widths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);
  }

  let curX = padX;
  chips.forEach((label, idx) => {
    const cw = widths[idx];
    u.fillRoundedBox(
      ctx,
      curX,
      chipY,
      cw,
      chipH,
      chipH / 2,
      "rgba(255, 255, 255, 0.14)",
      "rgba(255, 255, 255, 0.28)",
      2
    );
    ctx.font = `800 ${chipFont}px ${fonts.sans}`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, curX + cw / 2, chipY + chipH / 2 + 1);
    curX += cw + chipGap;
  });
  ctx.restore();

  // Clean brand footer
  ctx.save();
  ctx.font = `900 ${is916 ? 28 : 26}px ${fonts.serif}`;
  ctx.fillStyle = "#f5c6aa";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(FOOTER_BRAND, rightX, footY);
  ctx.restore();
}

function drawSajuPassport({
  ctx,
  width,
  height,
  is916,
  fonts,
  heroImg,
  report,
  nature,
  stemVisual,
  cleanHeadline,
  u,
}: DrawSajuFrameContext) {
  const centerX = width / 2;
  const stemMeta = getStemEditorialMeta(report.dayMasterHanja);
  const elStyle = ELEMENT_BADGE_STYLES[stemVisual.element];
  const missStyle = ELEMENT_BADGE_STYLES[nature.missingKey];

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#fdf7f8");
  bg.addColorStop(0.55, "#f6effd");
  bg.addColorStop(1, "#fff9f2");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Top Gradient Banner
  const banH = is916 ? 156 : 126;
  const bGrad = ctx.createLinearGradient(0, 0, width, 0);
  bGrad.addColorStop(0, "#4e3a8f");
  bGrad.addColorStop(0.5, "#7c47c9");
  bGrad.addColorStop(1, "#c1507e");
  ctx.fillStyle = bGrad;
  ctx.fillRect(0, 0, width, banH);

  const padX = 54;
  const rightX = width - 54;
  const contentW = rightX - padX;

  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.font = `800 ${is916 ? 24 : 21}px ${fonts.sans}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("DALTO DESTINY ID", padX, is916 ? 34 : 24);
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 ${is916 ? 40 : 34}px ${fonts.serif}`;
  ctx.fillText("나의 천명 신분증", padX, is916 ? 70 : 54);

  const idLabel = `${stemVisual.stemHanja}${stemMeta.elementHanja} · ID`;
  ctx.font = `900 28px ${fonts.sans}`;
  const idW = Math.ceil(ctx.measureText(idLabel).width) + 50;
  u.fillRoundedBox(ctx, rightX - idW, banH / 2 - 28, idW, 56, 28, "rgba(255,255,255,0.2)", "rgba(255,255,255,0.45)", 2.5);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(idLabel, rightX - idW / 2, banH / 2 + 1);
  ctx.restore();

  // Pre-measure blocks below banner for balanced justify-between layout (snug Quote+Tags box)
  const artW = is916
    ? CANVAS_ARTWORK_SLOTS.saju.passport["9:16"].w
    : CANVAS_ARTWORK_SLOTS.saju.passport["4:5"].w;
  const artH = is916
    ? CANVAS_ARTWORK_SLOTS.saju.passport["9:16"].h
    : CANVAS_ARTWORK_SLOTS.saju.passport["4:5"].h;
  const cellGap = is916 ? 20 : 16;
  const cellW = (contentW - cellGap) / 2;
  const cellH = is916 ? 142 : 108;
  const hGrid = cellH * 2 + cellGap;

  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 45 : 37,
    minFontSize: 30,
    lineHeightRatio: 1.36,
    maxWidth: contentW - 64,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const tags = (report.hashtags || [])
    .slice(0, 3)
    .map((t) => (t.startsWith("#") ? t : `#${t}`));
  const qPadY = is916 ? 48 : 28;
  const qTagGap = is916 ? 24 : 18;
  const qTagH = is916 ? 48 : 44;
  const qContentH = hlFit.totalHeight + (tags.length > 0 ? qTagGap + qTagH : 0);
  const qH = qContentH + qPadY * 2;
  const hFoot = is916 ? 70 : 60;

  const bodyTop = banH + (is916 ? 46 : 28);
  const bodyBot = height - (is916 ? 38 : 28);
  const starts = computeJustifyBetweenStarts(
    bodyTop,
    bodyBot,
    [artH, hGrid, qH, hFoot],
    22
  );

  const artY = starts[0];
  const gridY = starts[1];
  const qY = starts[2];
  const mrzLineY = starts[3];

  // Portrait + Circular Dashed Stamp (centered 4:3-safe box on 4:5)
  const artX = centerX - artW / 2;
  drawImageInRoundedBox(ctx, heroImg, artX, artY, artW, artH, 42, u, "#ffffff", 6);

  const stR = is916 ? 84 : 68;
  const stCx = artX + artW - stR - 22;
  const stCy = artY + stR + 22;
  ctx.save();
  ctx.translate(stCx, stCy);
  ctx.rotate((10 * Math.PI) / 180);
  ctx.beginPath();
  ctx.arc(0, 0, stR, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,252,250,0.92)";
  ctx.fill();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = elStyle.accentHex;
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = elStyle.inkHex;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${is916 ? 19 : 16}px ${fonts.sans}`;
  ctx.fillText("DALTO", 0, -stR * 0.45);
  ctx.font = `900 ${is916 ? 40 : 34}px ${fonts.serif}`;
  ctx.fillText(`${stemVisual.stemHanja}${stemMeta.elementHanja}`, 0, 2);
  ctx.font = `800 ${is916 ? 21 : 18}px ${fonts.sans}`;
  ctx.fillText(stemVisual.themeLabel, 0, stR * 0.46);
  ctx.restore();

  // 2x2 Spec Grid
  const specs: Array<{ k: string; v: string; color: string }> = [
    { k: "타고난 물상", v: `${stemVisual.stemLabelKo} · ${stemVisual.themeLabel}`, color: "#261e3c" },
    { k: "핵심 매력", v: nature.dominantSummary, color: elStyle.inkHex },
    { k: "채워줄 오행", v: `${nature.missingNameKo} ${nature.missingPct}% 보완`, color: missStyle.inkHex },
    { k: "개운 컬러·숫자", v: `${formatShortLuckyColor(nature.missingColorShort)} · ${nature.missingNumbers}`, color: "#261e3c" },
  ];
  specs.forEach((sp, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = padX + col * (cellW + cellGap);
    const cy = gridY + row * (cellH + cellGap);
    u.fillRoundedBox(ctx, cx, cy, cellW, cellH, 30, "rgba(255,255,255,0.92)", "#ede2f4", 2.5);
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `700 ${is916 ? 24 : 21}px ${fonts.sans}`;
    ctx.fillStyle = "#6a5f7d";
    ctx.fillText(sp.k, cx + 28, cy + (is916 ? 26 : 16));
    ctx.font = `900 ${is916 ? 32 : 27}px ${fonts.sans}`;
    ctx.fillStyle = sp.color;
    ctx.fillText(u.truncateSingleLine(ctx, sp.v, cellW - 56), cx + 28, cy + (is916 ? 68 : 48));
    ctx.restore();
  });

  // Snug Quote + Tags Box
  u.fillRoundedBox(ctx, padX, qY, contentW, qH, 38, "rgba(255,255,255,0.86)", "#ede2f4", 2.5);
  const qStartY = qY + qPadY;

  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, qStartY, "center");
  if (tags.length > 0) {
    drawChipRow(
      ctx,
      tags,
      centerX,
      qStartY + usedH + qTagGap,
      `800 ${is916 ? 26 : 23}px ${fonts.sans}`,
      "#fdf2f7",
      "#f5d0e3",
      "#9f2d5e",
      24,
      qTagH,
      14,
      u
    );
  }

  // MRZ Footer
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "#e2d1ea";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, mrzLineY);
  ctx.lineTo(rightX, mrzLineY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textBaseline = "middle";
  ctx.font = `700 ${is916 ? 24 : 22}px monospace`;
  ctx.fillStyle = "#6a5f7d";
  ctx.textAlign = "left";
  ctx.fillText(
    u.truncateSingleLine(ctx, buildPassportMrz(report), contentW * 0.64),
    padX,
    mrzLineY + hFoot * 0.62
  );
  ctx.font = `900 ${is916 ? 28 : 25}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(FOOTER_BRAND, rightX, mrzLineY + hFoot * 0.62);
  ctx.restore();
}

function drawSajuOpalHidden({
  ctx,
  width,
  height,
  is916,
  fonts,
  heroImg,
  report,
  nature,
  stemVisual,
  cleanHeadline,
  variantId,
  u,
}: DrawSajuFrameContext) {
  const centerX = width / 2;
  const pillars = report.pillars.slice(0, 4);
  const variantMeta = STEM_BG_VARIANT_META[variantId];

  // Iridescent Milky Opal Bezel
  const bezel = ctx.createLinearGradient(0, 0, width, height);
  bezel.addColorStop(0, "#bae6fd");
  bezel.addColorStop(0.28, "#ddd6fe");
  bezel.addColorStop(0.56, "#fbcfe8");
  bezel.addColorStop(0.84, "#fef3c7");
  bezel.addColorStop(1, "#a7f3d0");
  ctx.fillStyle = bezel;
  ctx.fillRect(0, 0, width, height);

  const bPad = 22;
  const ix = bPad;
  const iy = bPad;
  const iw = width - bPad * 2;
  const ih = height - bPad * 2;

  const innerGrad = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
  innerGrad.addColorStop(0, "#faf6ff");
  innerGrad.addColorStop(0.5, "#fff4fa");
  innerGrad.addColorStop(1, "#f1f7ff");
  u.fillRoundedBox(ctx, ix, iy, iw, ih, 62, innerGrad, "#ffffff", 4);

  // Subtle iridescent diagonal shimmer (matches preview)
  ctx.save();
  u.drawRoundedRectPath(ctx, ix, iy, iw, ih, 62);
  ctx.clip();
  const shimmer = ctx.createLinearGradient(0, 0, width, height);
  shimmer.addColorStop(0.22, "rgba(255,255,255,0)");
  shimmer.addColorStop(0.34, "rgba(255,255,255,0.52)");
  shimmer.addColorStop(0.45, "rgba(255,255,255,0)");
  shimmer.addColorStop(0.66, "rgba(186,230,253,0.18)");
  shimmer.addColorStop(0.78, "rgba(255,255,255,0)");
  ctx.fillStyle = shimmer;
  ctx.fillRect(ix, iy, iw, ih);
  ctx.restore();

  const padX = ix + 46;
  const rightX = ix + iw - 46;
  const contentW = rightX - padX;

  // Pre-measure blocks for balanced justify-between layout (zero 380px dead gap)
  const bH = is916 ? 52 : 46;
  const artW = is916
    ? CANVAS_ARTWORK_SLOTS.saju.opalHidden["9:16"].w
    : CANVAS_ARTWORK_SLOTS.saju.opalHidden["4:5"].w;
  const artH = is916
    ? CANVAS_ARTWORK_SLOTS.saju.opalHidden["9:16"].h
    : CANVAS_ARTWORK_SLOTS.saju.opalHidden["4:5"].h;
  const hBevelArt = artH + 16;
  const pilH = is916 ? 174 : 140;

  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 48 : 40,
    minFontSize: 32,
    lineHeightRatio: 1.36,
    maxWidth: contentW - 24,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, nature.metaphorDesc, {
    fontWeight: 500,
    fontFamily: fonts.sans,
    baseFontSize: is916 ? 31 : 26,
    minFontSize: 23,
    lineHeightRatio: 1.5,
    maxWidth: contentW - 44,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descGap = is916 ? 20 : 14;
  const hCopy = hlFit.totalHeight + descGap + descFit.totalHeight;
  const hRx = is916 ? 68 : 0;
  const hFoot = is916 ? 34 : 30;

  const innerTop = iy + (is916 ? 50 : 34);
  const innerBot = iy + ih - (is916 ? 44 : 32);
  const blockHeights = is916
    ? [bH, hBevelArt, pilH, hCopy, hRx, hFoot]
    : [bH, hBevelArt, pilH, hCopy, hFoot];
  const starts = computeJustifyBetweenStarts(innerTop, innerBot, blockHeights, 20);

  const headY = starts[0];
  const artY = starts[1] + 8;
  const pilY = starts[2];
  const bodyY = starts[3];
  const rxY = is916 ? starts[4] : 0;
  const footBotY = (is916 ? starts[5] : starts[4]) + hFoot;

  // Header
  const badgeText = "✦ HIDDEN OPAL EDITION";
  ctx.save();
  ctx.font = `900 ${is916 ? 25 : 22}px ${fonts.sans}`;
  const bW = Math.ceil(ctx.measureText(badgeText).width) + 52;
  const bGrad = ctx.createLinearGradient(padX, 0, padX + bW, 0);
  bGrad.addColorStop(0, "#1b1334");
  bGrad.addColorStop(1, "#5b3cc4");
  u.fillRoundedBox(ctx, padX, headY, bW, bH, bH / 2, bGrad, "rgba(247,215,140,0.85)", 2.5);
  ctx.fillStyle = "#fde68a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeText, padX + bW / 2, headY + bH / 2 + 1);

  ctx.font = `900 ${is916 ? 29 : 26}px ${fonts.sans}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(`${stemVisual.stemLabelKo}(${stemVisual.stemHanja}) · #${variantId}`, rightX, headY + bH / 2 + 1);
  ctx.restore();

  // Opal-Beveled Artwork (centered 4:3-safe box on 4:5)
  const artX = centerX - artW / 2;
  const artRight = artX + artW;
  const opalGrad = ctx.createLinearGradient(artX, artY, artRight, artY + artH);
  opalGrad.addColorStop(0, "#a7f3d0");
  opalGrad.addColorStop(0.35, "#c4b5fd");
  opalGrad.addColorStop(0.7, "#f9a8d4");
  opalGrad.addColorStop(1, "#fde68a");
  u.fillRoundedBox(ctx, artX - 8, artY - 8, artW + 16, artH + 16, 46, opalGrad);
  drawImageInRoundedBox(ctx, heroImg, artX, artY, artW, artH, 38, u, "#ffffff", 4);

  // Edition pill bottom-right of art
  const edText = `★ #${variantId} ${variantMeta?.label ?? "히든"}`;
  ctx.save();
  ctx.font = `800 24px ${fonts.sans}`;
  const edW = Math.ceil(ctx.measureText(edText).width) + 42;
  u.fillRoundedBox(
    ctx,
    artRight - edW - 22,
    artY + artH - 68,
    edW,
    46,
    23,
    "rgba(27, 19, 52, 0.78)",
    "rgba(247,215,140,0.65)",
    2
  );
  ctx.fillStyle = "#fef08a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(edText, artRight - edW / 2 - 22, artY + artH - 44);
  ctx.restore();

  // 4 Pearl Pillars Chips
  const pilGap = 18;
  const pilW = (contentW - pilGap * 3) / 4;
  pillars.forEach((p, idx) => {
    const isMe = p.label === "일주";
    const px = padX + idx * (pilW + pilGap);
    const pFill = isMe
      ? (() => {
          const g = ctx.createLinearGradient(px, pilY, px, pilY + pilH);
          g.addColorStop(0, "#f3e8ff");
          g.addColorStop(1, "#fdf2f8");
          return g;
        })()
      : "rgba(255,255,255,0.9)";
    u.fillRoundedBox(ctx, px, pilY, pilW, pilH, 28, pFill, isMe ? "#b54872" : "#e4d4fc", isMe ? 4 : 2.5);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `800 ${is916 ? 23 : 20}px ${fonts.sans}`;
    ctx.fillStyle = "#6a5f7d";
    ctx.fillText(`${p.label}${isMe ? " ★" : ""}`, px + pilW / 2, pilY + (is916 ? 22 : 15));
    ctx.font = `900 ${is916 ? 42 : 34}px ${fonts.serif}`;
    ctx.fillStyle = "#261e3c";
    ctx.fillText(p.hanja, px + pilW / 2, pilY + (is916 ? 60 : 46));
    ctx.font = `700 ${is916 ? 24 : 21}px ${fonts.sans}`;
    ctx.fillStyle = "#6d42c7";
    ctx.fillText(p.hangul, px + pilW / 2, pilY + (is916 ? 120 : 94));
    ctx.restore();
  });

  // Headline + Desc
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, bodyY, "center");

  ctx.fillStyle = "#4c435e";
  u.drawFittedLines(ctx, descFit, 500, fonts.sans, centerX, bodyY + usedH + descGap, "center");

  // Lucky Rx Bar on 9:16
  if (is916) {
    u.fillRoundedBox(ctx, padX, rxY, contentW, hRx, 28, "rgba(255,255,255,0.88)", "#e4d4fc", 2.5);
    ctx.save();
    ctx.font = `800 27px ${fonts.sans}`;
    ctx.fillStyle = "#4e3a8f";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      u.truncateSingleLine(
        ctx,
        `✦ 개운 · ${nature.missingNameKo} · ${nature.missingColorShort} · ${nature.missingNumbers}`,
        contentW - 48
      ),
      centerX,
      rxY + hRx / 2 + 1
    );
    ctx.restore();
  }

  // Footer
  ctx.save();
  ctx.font = `900 ${is916 ? 28 : 26}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(FOOTER_BRAND, centerX, footBotY);
  ctx.restore();
}
