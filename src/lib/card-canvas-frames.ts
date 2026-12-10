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

/**
 * Full-bleed edge-to-edge artwork slots (w = 1080 across all 8 frames).
 * Top pixel starts at y = 0 with zero picture-frame borders and zero top blur strips,
 * preserving full-width subject visibility while smoothly meeting cute bottom reading overlays.
 */
const FULL_BLEED_SLOT_916 = { w: 1080, h: 1280 } as const;
const FULL_BLEED_SLOT_45 = { w: 1080, h: 960 } as const;

export const CANVAS_ARTWORK_SLOTS = {
  lucky: {
    aurora: { "9:16": FULL_BLEED_SLOT_916, "4:5": FULL_BLEED_SLOT_45 },
    letter: { "9:16": FULL_BLEED_SLOT_916, "4:5": FULL_BLEED_SLOT_45 },
    receipt: { "9:16": FULL_BLEED_SLOT_916, "4:5": FULL_BLEED_SLOT_45 },
    wishcore: { "9:16": FULL_BLEED_SLOT_916, "4:5": FULL_BLEED_SLOT_45 },
  },
  saju: {
    personalColor: { "9:16": FULL_BLEED_SLOT_916, "4:5": FULL_BLEED_SLOT_45 },
    dreamCover: { "9:16": FULL_BLEED_SLOT_916, "4:5": FULL_BLEED_SLOT_45 },
    passport: { "9:16": FULL_BLEED_SLOT_916, "4:5": FULL_BLEED_SLOT_45 },
    opalHidden: { "9:16": FULL_BLEED_SLOT_916, "4:5": FULL_BLEED_SLOT_45 },
  },
} as const;

const FOOTER_BRAND = "✦ daltosaju.com";
const RECEIPT_FOOTER_BRAND = "✦ daltosaju.com · HAVE A LUCKY DAY ♥";

interface FullBleedStageOptions {
  bottomTint?: string;
  topScrimAlpha?: number;
  backdropBrightness?: number;
  iridescentSheen?: boolean;
}

/**
 * Draws full-bleed edge-to-edge hero artwork from y = 0 with zero top blur and zero picture-frame borders.
 * Only the very bottom rim (strictly behind the floating reading overlay) feathers seamlessly into
 * a color-matched ambient continuation of the same artwork.
 */
function drawFullBleedArtworkStage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  is916: boolean,
  u: CanvasDrawUtils,
  opts: FullBleedStageOptions = {}
) {
  const {
    bottomTint = "rgba(42, 24, 78, 0.28)",
    topScrimAlpha = 0.22,
    backdropBrightness = 1.0,
    iridescentSheen = false,
  } = opts;

  // 1. Ambient color-matched lower continuation behind the floating reading sheet
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, "#f5e9fa");
  baseGrad.addColorStop(0.5, "#fceff5");
  baseGrad.addColorStop(1, "#fff4ea");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  try {
    ctx.filter = `blur(48px) saturate(1.22) brightness(${backdropBrightness})`;
    u.drawImageCoverAnchored(ctx, img, -64, -64, w + 128, h + 128, 0.55);
  } catch {
    // fallback pastel base already painted
  }
  ctx.restore();

  // 2. Razor-sharp full-bleed edge-to-edge artwork from y = 0 (ZERO top blur!)
  const slot = is916 ? FULL_BLEED_SLOT_916 : FULL_BLEED_SLOT_45;
  const off = document.createElement("canvas");
  off.width = slot.w;
  off.height = slot.h;
  const octx = off.getContext("2d");
  if (octx) {
    u.drawImageCoverAnchored(octx, img, 0, 0, slot.w, slot.h, 0.42);
    octx.globalCompositeOperation = "destination-in";
    const mask = octx.createLinearGradient(0, 0, 0, slot.h);
    mask.addColorStop(0, "rgba(0,0,0,1)");
    mask.addColorStop(0.84, "rgba(0,0,0,1)");
    mask.addColorStop(1, "rgba(0,0,0,0)");
    octx.fillStyle = mask;
    octx.fillRect(0, 0, slot.w, slot.h);
    ctx.drawImage(off, 0, 0);
  } else {
    u.drawImageCoverAnchored(ctx, img, 0, 0, slot.w, slot.h, 0.42);
  }

  // 3. Subtle top whisper gradient so floating top pills / lock-clock remain effortlessly legible
  if (topScrimAlpha > 0) {
    const topScrim = ctx.createLinearGradient(0, 0, 0, Math.round(h * 0.16));
    topScrim.addColorStop(0, `rgba(27, 19, 52, ${topScrimAlpha})`);
    topScrim.addColorStop(1, "rgba(27, 19, 52, 0)");
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, w, Math.round(h * 0.16));
  }

  // 4. Soft bottom mood wash strictly in the lower card region
  const botGrad = ctx.createLinearGradient(0, Math.round(h * 0.56), 0, h);
  botGrad.addColorStop(0, "rgba(0,0,0,0)");
  botGrad.addColorStop(1, bottomTint);
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, Math.round(h * 0.56), w, h - Math.round(h * 0.56));

  // 5. Optional diagonal holographic sheen for Hidden Photocard / Opal frames
  if (iridescentSheen) {
    ctx.save();
    const sheen = ctx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0.14, "rgba(255,255,255,0)");
    sheen.addColorStop(0.24, "rgba(255,255,255,0.22)");
    sheen.addColorStop(0.32, "rgba(216,180,254,0.10)");
    sheen.addColorStop(0.42, "rgba(255,255,255,0)");
    sheen.addColorStop(0.68, "rgba(251,207,232,0.12)");
    sheen.addColorStop(0.78, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    // Subtle iridescent edge sparkle hairline (never obscures art)
    const rimGrad = ctx.createLinearGradient(0, 0, w, h);
    rimGrad.addColorStop(0, "rgba(255,255,255,0.72)");
    rimGrad.addColorStop(0.35, "rgba(216,180,254,0.65)");
    rimGrad.addColorStop(0.7, "rgba(251,207,232,0.65)");
    rimGrad.addColorStop(1, "rgba(186,230,253,0.72)");
    u.drawRoundedRectPath(ctx, 14, 14, w - 28, h - 28, 38);
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }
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

  ctx.shadowColor = "rgba(78, 58, 143, 0.28)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;

  // Tails
  ctx.strokeStyle = "#e9d5ff";
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.quadraticCurveTo(-18, 22, -34, 34);
  ctx.moveTo(4, 4);
  ctx.quadraticCurveTo(18, 22, 34, 34);
  ctx.stroke();

  // Left wing
  ctx.fillStyle = "rgba(255,255,255,0.95)";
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
  ctx.shadowBlur = 0;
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
  const scale = 3.0;
  const gap = 7;
  const totalW =
    pattern.reduce((sum, v) => sum + v * scale, 0) + (pattern.length - 1) * gap;
  let curX = centerX - totalW / 2;
  ctx.save();
  pattern.forEach((w, idx) => {
    const bw = w * scale;
    ctx.fillStyle =
      idx % 4 === 0 ? "rgba(109, 66, 199, 0.72)" : "rgba(109, 66, 199, 0.44)";
    ctx.fillRect(curX, y, bw, barH);
    curX += bw + gap;
  });
  ctx.restore();
}

function drawChipRow(
  ctx: CanvasRenderingContext2D,
  chips: string[],
  centerX: number,
  y: number,
  fontSpec: string,
  fill: string,
  stroke: string,
  color: string,
  padX: number,
  chipH: number,
  gap: number,
  u: CanvasDrawUtils,
  maxTotalWidth = 920
) {
  ctx.save();
  ctx.font = fontSpec;
  const widths = chips.map((c) => Math.ceil(ctx.measureText(c).width) + padX * 2);
  let totalW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, chips.length - 1);
  let visibleCount = chips.length;
  while (totalW > maxTotalWidth && visibleCount > 1) {
    visibleCount -= 1;
    totalW =
      widths.slice(0, visibleCount).reduce((a, b) => a + b, 0) +
      gap * Math.max(0, visibleCount - 1);
  }
  let curX = centerX - totalW / 2;
  chips.slice(0, visibleCount).forEach((label, i) => {
    const cw = widths[i];
    u.fillRoundedBox(ctx, curX, y, cw, chipH, chipH / 2, fill, stroke, 2);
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
// All 4 frames feature 100% full-bleed artwork + cute floating fortune overlays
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
  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, {
    bottomTint: "rgba(42, 24, 78, 0.30)",
    topScrimAlpha: 0.24,
  });

  // Top floating translucent pill
  const topPillText = `✦ ${todayStory.todayDateShort} · ${todayStory.todayGanZhiLabel} · DALTO`;
  ctx.save();
  ctx.font = `800 ${is916 ? 28 : 25}px ${fonts.sans}`;
  const tpW = Math.min(width - 112, Math.ceil(ctx.measureText(topPillText).width) + 74);
  const tpH = is916 ? 60 : 52;
  const tpY = is916 ? 48 : 34;
  u.fillRoundedBox(
    ctx,
    centerX - tpW / 2,
    tpY,
    tpW,
    tpH,
    tpH / 2,
    "rgba(32, 20, 62, 0.56)",
    "rgba(255, 255, 255, 0.52)",
    2.5
  );
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(topPillText, centerX, tpY + tpH / 2 + 1);
  ctx.restore();

  // Bottom Liquid Frosted Glass Sheet floating over full-bleed artwork
  const sheetMargin = is916 ? 40 : 34;
  const sheetW = width - sheetMargin * 2;
  const sheetX = sheetMargin;
  const innerX = sheetX + 48;
  const innerRight = sheetX + sheetW - 48;
  const innerW = innerRight - innerX;

  const headlineFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 46 : 38,
    minFontSize: is916 ? 36 : 31,
    lineHeightRatio: 1.35,
    maxWidth: innerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 500,
    fontFamily: fonts.sans,
    baseFontSize: is916 ? 31 : 26,
    minFontSize: is916 ? 25 : 22,
    lineHeightRatio: 1.48,
    maxWidth: innerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padTop = is916 ? 42 : 30;
  const headerBlockH = is916 ? 112 : 90;
  const gapAfterHeader = is916 ? 18 : 14;
  const gapAfterDivider = is916 ? 22 : 16;
  const gapHlDesc = is916 ? 16 : 10;
  const gapDescChips = is916 ? 24 : 16;
  const chipH = is916 ? 52 : 44;
  const gapChipsFooter = is916 ? 22 : 14;
  const footerTextH = is916 ? 28 : 24;
  const padBot = is916 ? 34 : 24;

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
  ctx.shadowColor = "rgba(42, 22, 78, 0.24)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 16;
  u.fillRoundedBox(
    ctx,
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    56,
    "rgba(255, 252, 250, 0.88)",
    "rgba(255, 255, 255, 0.96)",
    4
  );
  ctx.restore();

  // Score + Rank Pill
  ctx.save();
  const scoreY = sheetY + padTop;
  ctx.font = `900 ${is916 ? 104 : 84}px ${fonts.serif}`;
  ctx.fillStyle = "#261e3c";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const scoreStr = String(todayStory.score);
  ctx.fillText(scoreStr, innerX, scoreY);
  const scoreW = ctx.measureText(scoreStr).width;
  ctx.font = `800 ${is916 ? 31 : 26}px ${fonts.sans}`;
  ctx.fillStyle = "#6a5f7d";
  ctx.fillText("/100", innerX + scoreW + 8, scoreY + (is916 ? 60 : 46));

  const rankText = `✦ ${todayRank.rank}위 ${todayRank.titleKo}`;
  ctx.font = `900 ${is916 ? 30 : 26}px ${fonts.sans}`;
  const rPillW = Math.ceil(ctx.measureText(rankText).width) + 52;
  const rPillH = is916 ? 58 : 48;
  const [gStart, gEnd] = u.resolveTailwindGradient(
    todayRank.pillBg,
    "#9f2d5e",
    "#b54872"
  );
  const rGrad = ctx.createLinearGradient(innerRight - rPillW, 0, innerRight, 0);
  rGrad.addColorStop(0, gStart);
  rGrad.addColorStop(1, gEnd);
  u.fillRoundedBox(ctx, innerRight - rPillW, scoreY + 4, rPillW, rPillH, rPillH / 2, rGrad);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(rankText, innerRight - rPillW / 2, scoreY + 4 + rPillH / 2 + 1);

  ctx.font = `700 ${is916 ? 26 : 23}px ${fonts.sans}`;
  ctx.fillStyle = "#6a5f7d";
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(
    `${todayRank.subtitleKo} · ${todayStory.scoreGradeLabel.split("·")[0].trim()}`,
    innerRight,
    scoreY + rPillH + 12
  );
  ctx.restore();

  // Divider
  const lineY = scoreY + headerBlockH + gapAfterHeader;
  ctx.fillStyle = "rgba(159, 45, 94, 0.14)";
  ctx.fillRect(innerX, lineY, innerW, 2.5);

  // Cute Editorial Fortune Headline & Reading
  const hlY = lineY + 2.5 + gapAfterDivider;
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, headlineFit, 900, fonts.serif, innerX, hlY, "left");

  const descY = hlY + usedH + gapHlDesc;
  ctx.fillStyle = "#4c435e";
  const usedD = u.drawFittedLines(ctx, descFit, 500, fonts.sans, innerX, descY, "left");

  // 3 Cute Blush Lucky Chips
  const shortTime = formatShortLuckyTime(liveToday.luckyTime);
  const shortColor = formatShortLuckyColor(report.talisman.luckyColor);
  const chipsY = descY + usedD + gapDescChips;
  const chips = [`길시 ${shortTime}`, `방위 ${liveToday.luckyDirection}`, shortColor];
  ctx.save();
  ctx.font = `800 ${is916 ? 26 : 23}px ${fonts.sans}`;
  let cx = innerX;
  chips.forEach((chip) => {
    const cw = Math.ceil(ctx.measureText(chip).width) + 42;
    if (cx + cw <= innerRight + 10) {
      u.fillRoundedBox(ctx, cx, chipsY, cw, chipH, chipH / 2, "#fdf2f7", "#f5d0e3", 2.5);
      ctx.fillStyle = "#83224e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(chip, cx + cw / 2, chipsY + chipH / 2 + 1);
      cx += cw + 12;
    }
  });
  ctx.restore();

  // Footer
  ctx.save();
  ctx.font = `900 ${is916 ? 27 : 24}px ${fonts.serif}`;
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
  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, {
    bottomTint: "rgba(148, 56, 98, 0.28)",
    topScrimAlpha: 0.2,
  });

  // Top floating translucent rose airmail greeting pills (zero outer frame!)
  const topY = is916 ? 48 : 34;
  const padOut = is916 ? 40 : 34;
  const toText = u.truncateSingleLine(
    ctx,
    `♥ TO. ${report.input.name || "오늘의 나"}님에게`,
    540
  );
  ctx.save();
  ctx.font = `900 ${is916 ? 28 : 25}px ${fonts.serif}`;
  const toW = Math.min(620, Math.ceil(ctx.measureText(toText).width) + 56);
  const topPillH = is916 ? 58 : 50;
  u.fillRoundedBox(
    ctx,
    padOut,
    topY,
    toW,
    topPillH,
    topPillH / 2,
    "rgba(255, 250, 248, 0.88)",
    "rgba(240, 200, 218, 0.95)",
    2.5
  );
  ctx.fillStyle = "#261e3c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(toText, padOut + toW / 2, topY + topPillH / 2 + 1);

  ctx.font = `800 ${is916 ? 25 : 22}px ${fonts.sans}`;
  const dateText = todayStory.todayDateShort;
  const dateW = Math.ceil(ctx.measureText(dateText).width) + 46;
  u.fillRoundedBox(
    ctx,
    width - padOut - dateW,
    topY,
    dateW,
    topPillH,
    topPillH / 2,
    "rgba(159, 45, 94, 0.86)",
    "rgba(255, 232, 240, 0.65)",
    2.5
  );
  ctx.fillStyle = "#fff7fa";
  ctx.fillText(dateText, width - padOut - dateW / 2, topY + topPillH / 2 + 1);
  ctx.restore();

  // Floating Rose-Vellum Love-Letter Card at bottom crowned by 3D Wax Seal
  const sheetX = padOut;
  const sheetW = width - padOut * 2;
  const innerX = sheetX + 52;
  const innerRight = sheetX + sheetW - 52;
  const innerW = innerRight - innerX;
  const sealR = is916 ? 70 : 56;

  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 46 : 38,
    minFontSize: 31,
    lineHeightRatio: 1.36,
    maxWidth: innerW - 16,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 500,
    fontFamily: fonts.sans,
    baseFontSize: is916 ? 31 : 26,
    minFontSize: 22,
    lineHeightRatio: 1.48,
    maxWidth: innerW - 24,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padTop = sealR + (is916 ? 24 : 18);
  const kickerH = is916 ? 34 : 28;
  const gapKickerHl = is916 ? 18 : 12;
  const gapHlDesc = is916 ? 16 : 10;
  const gapDescPs = is916 ? 24 : 16;
  const psH = is916 ? 106 : 64;
  const gapPsFoot = is916 ? 22 : 16;
  const footH = is916 ? 44 : 36;
  const padBot = is916 ? 30 : 22;

  const sheetH =
    padTop +
    kickerH +
    gapKickerHl +
    hlFit.totalHeight +
    gapHlDesc +
    descFit.totalHeight +
    gapDescPs +
    psH +
    gapPsFoot +
    footH +
    padBot;
  const sheetY = height - padOut - sheetH;

  // Translucent Rose-Vellum Card with double hairline border
  ctx.save();
  ctx.shadowColor = "rgba(116, 26, 67, 0.24)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 16;
  u.fillRoundedBox(
    ctx,
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    50,
    "rgba(255, 251, 249, 0.90)",
    "rgba(242, 208, 222, 0.96)",
    4
  );
  ctx.restore();
  u.fillRoundedBox(
    ctx,
    sheetX + 14,
    sheetY + 14,
    sheetW - 28,
    sheetH - 28,
    40,
    "rgba(0,0,0,0)",
    "rgba(181, 72, 114, 0.16)",
    2
  );

  // Dusty Rose 3D Wax Seal perched on top rim of letter card
  const sealCy = sheetY;
  ctx.save();
  ctx.shadowColor = "rgba(116, 26, 67, 0.36)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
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
  ctx.arc(centerX, sealCy, sealR - 12, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 232, 240, 0.62)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#fff7fa";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${is916 ? 44 : 36}px ${fonts.serif}`;
  ctx.fillText(String(todayStory.score), centerX, sealCy - 9);
  ctx.font = `900 ${is916 ? 16 : 14}px ${fonts.sans}`;
  ctx.fillStyle = "rgba(255,247,250,0.88)";
  ctx.fillText("LUCKY", centerX, sealCy + (is916 ? 28 : 22));
  ctx.restore();

  // Rank kicker + Headline + Reading
  let cursorY = sheetY + padTop;
  ctx.save();
  ctx.font = `900 ${is916 ? 29 : 25}px ${fonts.sans}`;
  ctx.fillStyle = "#9f2d5e";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(`✦ ${todayRank.rank}위 ${todayRank.titleKo} · ${todayRank.subtitleKo}`, centerX, cursorY);
  ctx.restore();
  cursorY += kickerH + gapKickerHl;

  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, cursorY, "center");
  cursorY += usedH + gapHlDesc;

  ctx.fillStyle = "#4c435e";
  const usedD = u.drawFittedLines(ctx, descFit, 500, fonts.sans, centerX, cursorY, "center");
  cursorY += usedD + gapDescPs;

  // Cute P.S. Lucky Tip Ribbon Strip
  u.fillRoundedBox(ctx, innerX, cursorY, innerW, psH, 26, "#fdf4f8", "#f3d6e3", 2.5);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const tipText = `${formatShortLuckyTime(liveToday.luckyTime)} · ${formatShortLuckyColor(report.talisman.luckyColor)} · ${liveToday.luckyDirection}`;
  if (is916) {
    ctx.font = `900 24px ${fonts.sans}`;
    ctx.fillStyle = "#9f2d5e";
    ctx.fillText("P.S. 오늘의 작은 행운 팁", centerX, cursorY + 34);
    ctx.font = `700 28px ${fonts.sans}`;
    ctx.fillStyle = "#3d3452";
    ctx.fillText(u.truncateSingleLine(ctx, tipText, innerW - 44), centerX, cursorY + 74);
  } else {
    ctx.font = `800 23px ${fonts.sans}`;
    ctx.fillStyle = "#83224e";
    ctx.fillText(u.truncateSingleLine(ctx, `P.S. ${tipText}`, innerW - 40), centerX, cursorY + psH / 2 + 1);
  }
  ctx.restore();

  // Dashed Stationery Footer
  const footLineY = cursorY + psH + gapPsFoot;
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "#e8d2de";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(innerX, footLineY);
  ctx.lineTo(innerRight, footLineY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `800 ${is916 ? 24 : 21}px ${fonts.sans}`;
  ctx.fillStyle = "#6a5f7d";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("FROM. 달토 아틀리에", innerX, footLineY + footH * 0.65);
  ctx.font = `900 ${is916 ? 27 : 24}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(FOOTER_BRAND, innerRight, footLineY + footH * 0.65);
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
  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, {
    bottomTint: "rgba(92, 56, 152, 0.28)",
    topScrimAlpha: 0.22,
  });

  // Top floating store tag + tilted rank stamp sticker on full-bleed sky
  const padOut = is916 ? 40 : 34;
  const topY = is916 ? 48 : 34;
  const tagText = `✦ DALTO LUCKY LAB · ${todayStory.todayDateShort}`;
  ctx.save();
  ctx.font = `800 ${is916 ? 25 : 22}px monospace`;
  const tagW = Math.min(620, Math.ceil(ctx.measureText(tagText).width) + 48);
  const tagH = is916 ? 54 : 48;
  u.fillRoundedBox(
    ctx,
    padOut,
    topY,
    tagW,
    tagH,
    tagH / 2,
    "rgba(255, 253, 249, 0.90)",
    "rgba(223, 211, 242, 0.95)",
    2.5
  );
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tagText, padOut + tagW / 2, topY + tagH / 2 + 1);

  // Tilted rose score stamp in upper right
  ctx.translate(width - padOut - 82, topY + 52);
  ctx.rotate((5 * Math.PI) / 180);
  u.fillRoundedBox(ctx, -78, -48, 156, 96, 20, "rgba(255,253,249,0.92)", "#b54872", 4);
  ctx.fillStyle = "#b54872";
  ctx.font = `900 20px ${fonts.sans}`;
  ctx.fillText(`RANK ${String(todayRank.rank).padStart(2, "0")}`, 0, -18);
  ctx.font = `900 36px ${fonts.serif}`;
  ctx.fillText(`${todayStory.score}점`, 0, 18);
  ctx.restore();

  // Floating Serrated-Edge Pastel Receipt Stub at bottom
  const px = is916 ? 48 : 40;
  const pw = width - px * 2;
  const innerX = px + 48;
  const innerRight = px + pw - 48;
  const innerW = innerRight - innerX;
  const toothH = 18;

  const rows: Array<[string, string]> = is916
    ? [
        ["오늘의 캐릭터", `✦ ${todayRank.rank}위 ${todayRank.titleKo}`],
        ["행운 골든타임", formatShortLuckyTime(liveToday.luckyTime)],
        ["럭키 컬러 · 방위", `${formatShortLuckyColor(report.talisman.luckyColor)} · ${liveToday.luckyDirection}`],
      ]
    : [
        ["오늘의 캐릭터", `✦ ${todayRank.rank}위 ${todayRank.titleKo}`],
        ["골든타임 · 컬러", `${formatShortLuckyTime(liveToday.luckyTime)} · ${formatShortLuckyColor(report.talisman.luckyColor)}`],
      ];
  const rowStep = is916 ? 56 : 44;
  const hRows = rows.length * rowStep - 12;

  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 42 : 35,
    minFontSize: 29,
    lineHeightRatio: 1.35,
    maxWidth: innerW - 12,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descFit = is916
    ? fitBalancedCanvasText(ctx, todayRank.moodDesc, {
        fontWeight: 500,
        fontFamily: fonts.sans,
        baseFontSize: 28,
        minFontSize: 23,
        lineHeightRatio: 1.46,
        maxWidth: innerW - 20,
        maxLines: 2,
        minOrphanChars: 2,
        preferKoreanPhrasing: true,
      })
    : null;

  const padTop = is916 ? 34 : 24;
  const gapAfterRows = is916 ? 26 : 18;
  const msgKickerH = is916 ? 32 : 26;
  const gapHlDesc = is916 ? 12 : 0;
  const gapMsgBc = is916 ? 22 : 16;
  const bcH = is916 ? 44 : 34;
  const gapBcFoot = is916 ? 16 : 12;
  const footH = is916 ? 26 : 22;
  const padBot = is916 ? 26 : 18;

  const bodyH =
    padTop +
    hRows +
    gapAfterRows +
    msgKickerH +
    hlFit.totalHeight +
    (descFit ? gapHlDesc + descFit.totalHeight : 0) +
    gapMsgBc +
    bcH +
    gapBcFoot +
    footH +
    padBot;

  const bottomMargin = is916 ? 36 : 28;
  const bodyY = height - bottomMargin - toothH - bodyH;
  const paperFill = "rgba(255, 253, 249, 0.92)";

  ctx.save();
  ctx.shadowColor = "rgba(62, 34, 114, 0.24)";
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = paperFill;
  ctx.fillRect(px, bodyY, pw, bodyH);
  ctx.restore();

  drawReceiptTeeth(ctx, px, bodyY - toothH, pw, toothH, 24, true, paperFill);
  drawReceiptTeeth(ctx, px, bodyY + bodyH, pw, toothH, 24, false, paperFill);

  // Itemized Ledger Rows
  let curY = bodyY + padTop;
  ctx.save();
  rows.forEach(([k, v], idx) => {
    ctx.font = `700 ${is916 ? 26 : 23}px ${fonts.sans}`;
    ctx.fillStyle = "#6a5f7d";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(k, innerX, curY);
    ctx.font = `900 ${is916 ? 26 : 23}px ${fonts.sans}`;
    ctx.fillStyle = "#261e3c";
    ctx.textAlign = "right";
    ctx.fillText(u.truncateSingleLine(ctx, v, innerW * 0.62), innerRight, curY);
    if (idx < rows.length - 1) {
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = "#e6daf5";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(innerX, curY + rowStep - 12);
      ctx.lineTo(innerRight, curY + rowStep - 12);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    curY += rowStep;
  });
  ctx.restore();

  // Rose accent bar
  const barY = bodyY + padTop + hRows + Math.round(gapAfterRows / 2);
  ctx.fillStyle = "#b54872";
  ctx.fillRect(innerX, barY - 1.5, innerW, 3.5);

  // Cute Fortune Verdict
  const msgY = bodyY + padTop + hRows + gapAfterRows;
  ctx.save();
  ctx.font = `900 ${is916 ? 22 : 19}px ${fonts.sans}`;
  ctx.fillStyle = "#b54872";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("TODAY'S FORTUNE MESSAGE", centerX, msgY);
  ctx.restore();

  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, msgY + msgKickerH, "center");
  let afterMsgY = msgY + msgKickerH + usedH;
  if (descFit) {
    ctx.fillStyle = "#4c435e";
    const usedD = u.drawFittedLines(ctx, descFit, 500, fonts.sans, centerX, afterMsgY + gapHlDesc, "center");
    afterMsgY += gapHlDesc + usedD;
  }

  // Pastel Barcode + Footer
  const bcY = afterMsgY + gapMsgBc;
  drawPastelBarcode(ctx, centerX, bcY, bcH);
  ctx.save();
  ctx.font = `800 ${is916 ? 23 : 20}px monospace`;
  ctx.fillStyle = "#6d42c7";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(RECEIPT_FOOTER_BRAND, centerX, bcY + bcH + gapBcFoot);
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
  const variantMeta = LUCKY_RANK_VARIANT_META[variantId];
  const isHiddenArt = variantMeta?.tier === "hidden";

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, {
    bottomTint: "rgba(98, 56, 168, 0.30)",
    topScrimAlpha: 0.22,
    iridescentSheen: true,
  });

  // Top floating Holographic Tier Pill + Pearl Score Diamond + Pearl Ribbon Bow
  const padOut = is916 ? 40 : 34;
  const topY = is916 ? 48 : 34;
  const tH = is916 ? 56 : 48;
  const tierLabel = `✦ ${isHiddenArt ? "HIDDEN" : "WISHCORE"} · ${todayStory.scoreTier}`;
  ctx.save();
  ctx.font = `900 ${is916 ? 26 : 23}px ${fonts.sans}`;
  const tW = Math.ceil(ctx.measureText(tierLabel).width) + 52;
  const tGrad = ctx.createLinearGradient(padOut, 0, padOut + tW, 0);
  tGrad.addColorStop(0, "#4e3a8f");
  tGrad.addColorStop(0.52, "#6d42c7");
  tGrad.addColorStop(1, "#b54872");
  u.fillRoundedBox(ctx, padOut, topY, tW, tH, tH / 2, tGrad, "rgba(255,255,255,0.7)", 2.5);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tierLabel, padOut + tW / 2, topY + tH / 2 + 1);

  // Score pearl badge
  const scW = is916 ? 146 : 132;
  const scH = tH + 4;
  u.fillRoundedBox(
    ctx,
    width - padOut - scW,
    topY - 2,
    scW,
    scH,
    24,
    "rgba(255,255,255,0.90)",
    "#e4d4fc",
    3.5
  );
  ctx.font = `900 ${is916 ? 44 : 38}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(String(todayStory.score), width - padOut - 52, topY - 2 + scH / 2);
  ctx.font = `900 20px ${fonts.sans}`;
  ctx.fillStyle = "#b54872";
  ctx.textAlign = "left";
  ctx.fillText("PT", width - padOut - 46, topY - 2 + scH / 2 + 5);
  ctx.restore();

  // Floating Pearl Ribbon Bow at top center
  drawPearlBow(ctx, centerX, topY + tH + (is916 ? 18 : 10), is916 ? 1.25 : 1.05);

  // Floating Opalescent Pearl Collector Plate at bottom
  const sheetX = padOut;
  const sheetW = width - padOut * 2;
  const innerW = sheetW - 84;
  const rbH = is916 ? 62 : 52;

  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 46 : 38,
    minFontSize: 31,
    lineHeightRatio: 1.35,
    maxWidth: innerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 500,
    fontFamily: fonts.sans,
    baseFontSize: is916 ? 30 : 25,
    minFontSize: 22,
    lineHeightRatio: 1.48,
    maxWidth: innerW - 12,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padTop = rbH / 2 + (is916 ? 30 : 22);
  const gapHlDesc = is916 ? 16 : 12;
  const gapDescChips = is916 ? 24 : 16;
  const chipH = is916 ? 48 : 42;
  const gapChipsFoot = is916 ? 22 : 16;
  const footH = is916 ? 28 : 24;
  const padBot = is916 ? 30 : 22;

  const sheetH =
    padTop +
    hlFit.totalHeight +
    gapHlDesc +
    descFit.totalHeight +
    gapDescChips +
    chipH +
    gapChipsFoot +
    footH +
    padBot;
  const sheetY = height - padOut - sheetH;

  // Edition sparkle chip sitting right above the bottom collector plate (right side)
  const edText = `★ #${variantId} ${variantMeta?.label ?? "스페셜"}`;
  ctx.save();
  ctx.font = `800 ${is916 ? 23 : 20}px ${fonts.sans}`;
  const edW = Math.ceil(ctx.measureText(edText).width) + 38;
  const edH = is916 ? 44 : 38;
  u.fillRoundedBox(
    ctx,
    sheetX + sheetW - edW - 12,
    sheetY - edH - 22,
    edW,
    edH,
    edH / 2,
    "rgba(32, 20, 62, 0.78)",
    "rgba(247, 215, 140, 0.65)",
    2
  );
  ctx.fillStyle = "#fef08a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(edText, sheetX + sheetW - edW / 2 - 12, sheetY - edH / 2 - 21);
  ctx.restore();

  // Translucent Pearl-Glass Collector Sheet
  ctx.save();
  ctx.shadowColor = "rgba(109, 66, 199, 0.24)";
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 16;
  u.fillRoundedBox(
    ctx,
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    52,
    "rgba(255, 252, 255, 0.88)",
    "rgba(235, 218, 255, 0.96)",
    4
  );
  ctx.restore();

  // Overlapping Rank Ribbon Pill straddling top rim of collector sheet
  const rankLabel = `✦ ${todayRank.rank}위 ${todayRank.titleKo} · ${todayRank.subtitleKo}`;
  ctx.save();
  ctx.font = `900 ${is916 ? 30 : 26}px ${fonts.sans}`;
  const rbW = Math.min(sheetW - 44, Math.ceil(ctx.measureText(rankLabel).width) + 68);
  const rbY = sheetY - rbH / 2;
  const [pS, pE] = u.resolveTailwindGradient(todayRank.pillBg, "#4e3a8f", "#b54872");
  const rbGrad = ctx.createLinearGradient(centerX - rbW / 2, 0, centerX + rbW / 2, 0);
  rbGrad.addColorStop(0, pS);
  rbGrad.addColorStop(1, pE);
  u.fillRoundedBox(ctx, centerX - rbW / 2, rbY, rbW, rbH, rbH / 2, rbGrad, "#ffffff", 4.5);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(rankLabel, centerX, rbY + rbH / 2 + 1);
  ctx.restore();

  // Fortune Headline + Description + Pastel Chips
  let cursorY = sheetY + padTop;
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, cursorY, "center");
  cursorY += usedH + gapHlDesc;

  ctx.fillStyle = "#4c435e";
  const usedD = u.drawFittedLines(ctx, descFit, 500, fonts.sans, centerX, cursorY, "center");
  cursorY += usedD + gapDescChips;

  drawChipRow(
    ctx,
    [
      `길시 ${formatShortLuckyTime(liveToday.luckyTime)}`,
      `방위 ${liveToday.luckyDirection}`,
      formatShortLuckyColor(report.talisman.luckyColor),
    ],
    centerX,
    cursorY,
    `800 ${is916 ? 25 : 22}px ${fonts.sans}`,
    "#f8f0ff",
    "#e4d4fc",
    "#4e3a8f",
    22,
    chipH,
    12,
    u,
    innerW
  );

  // Footer
  ctx.save();
  ctx.font = `900 ${is916 ? 27 : 24}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(FOOTER_BRAND, centerX, sheetY + sheetH - padBot);
  ctx.restore();
}

// =========================================================================
// SAJU FRAME RENDERERS (FS1 personalColor | FS6 dreamCover | FS2 passport | FS7 opalHidden)
// All 4 frames feature 100% full-bleed artwork + cute floating Saju reading overlays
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

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, {
    bottomTint: "rgba(56, 36, 98, 0.28)",
    topScrimAlpha: 0.22,
  });

  // Top floating Stem Pill + Element Tier Badge
  const padOut = is916 ? 40 : 34;
  const topY = is916 ? 48 : 34;
  const topPillH = is916 ? 58 : 50;
  const stemPillText = `✦ ${stemVisual.stemLabelKo}(${stemVisual.stemHanja}) · ${stemVisual.themeLabel}`;
  ctx.save();
  ctx.font = `900 ${is916 ? 29 : 25}px ${fonts.serif}`;
  const spW = Math.min(680, Math.ceil(ctx.measureText(stemPillText).width) + 56);
  u.fillRoundedBox(
    ctx,
    padOut,
    topY,
    spW,
    topPillH,
    topPillH / 2,
    "rgba(255, 252, 250, 0.90)",
    "rgba(255, 255, 255, 0.98)",
    2.5
  );
  ctx.fillStyle = "#261e3c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(stemPillText, padOut + spW / 2, topY + topPillH / 2 + 1);

  ctx.font = `900 ${is916 ? 26 : 23}px ${fonts.sans}`;
  const tpW = Math.ceil(ctx.measureText(tierShort).width) + 46;
  u.fillRoundedBox(
    ctx,
    width - padOut - tpW,
    topY,
    tpW,
    topPillH,
    topPillH / 2,
    elStyle.softBgHex,
    elStyle.accentHex,
    2.5
  );
  ctx.fillStyle = elStyle.inkHex;
  ctx.fillText(tierShort, width - padOut - tpW / 2, topY + topPillH / 2 + 1);
  ctx.restore();

  // Floating Translucent Personal Color & 4-Pillars Reading Card at bottom
  const sheetX = padOut;
  const sheetW = width - padOut * 2;
  const innerX = sheetX + 44;
  const innerRight = sheetX + sheetW - 44;
  const innerW = innerRight - innerX;

  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 42 : 35,
    minFontSize: 29,
    lineHeightRatio: 1.34,
    maxWidth: innerW - 12,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descFit = is916
    ? fitBalancedCanvasText(ctx, nature.metaphorDesc, {
        fontWeight: 500,
        fontFamily: fonts.sans,
        baseFontSize: 28,
        minFontSize: 23,
        lineHeightRatio: 1.46,
        maxWidth: innerW - 20,
        maxLines: 2,
        minOrphanChars: 2,
        preferKoreanPhrasing: true,
      })
    : null;

  const padTop = is916 ? 34 : 24;
  const swH = is916 ? 124 : 98;
  const gapSwPil = is916 ? 18 : 12;
  const pilH = is916 ? 138 : 110;
  const gapPilHl = is916 ? 22 : 16;
  const gapHlDesc = is916 ? 12 : 0;
  const gapCopyFoot = is916 ? 22 : 14;
  const footH = is916 ? 44 : 36;
  const padBot = is916 ? 26 : 18;

  const sheetH =
    padTop +
    swH +
    gapSwPil +
    pilH +
    gapPilHl +
    hlFit.totalHeight +
    (descFit ? gapHlDesc + descFit.totalHeight : 0) +
    gapCopyFoot +
    footH +
    padBot;
  const sheetY = height - padOut - sheetH;

  ctx.save();
  ctx.shadowColor = "rgba(48, 26, 84, 0.24)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 16;
  u.fillRoundedBox(
    ctx,
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    52,
    "rgba(255, 252, 250, 0.89)",
    "rgba(255, 255, 255, 0.96)",
    4
  );
  ctx.restore();

  // 1) Cute 5 Personal Ohaeng Color Swatch Beads
  const swY = sheetY + padTop;
  u.fillRoundedBox(ctx, innerX, swY, innerW, swH, 26, "rgba(255,255,255,0.92)", "#ede4f5", 2);
  const cellW = innerW / 5;
  swatches.forEach((sw, idx) => {
    const scx = innerX + cellW * idx + cellW / 2;
    const dotR = is916 ? 28 : 22;
    const dotY = swY + (is916 ? 46 : 36);
    ctx.save();
    ctx.shadowColor = "rgba(38,30,60,0.14)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.arc(scx, dotY, dotR, 0, Math.PI * 2);
    ctx.fillStyle = sw.hex;
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.font = `800 ${is916 ? 22 : 19}px ${fonts.sans}`;
    ctx.fillStyle = sw.isMissing ? "#9f2d5e" : "#4c435e";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(sw.label, scx, dotY + dotR + 8);
    ctx.restore();
  });

  // 2) Cute 4 Pillars Chips (연주·월주·일주★·시주)
  const pilY = swY + swH + gapSwPil;
  const pilGap = 14;
  const pilW = (innerW - pilGap * 3) / 4;
  pillars.forEach((p, idx) => {
    const pStyle = ELEMENT_BADGE_STYLES[p.stemElement];
    const isMe = p.label === "일주";
    const px = innerX + idx * (pilW + pilGap);
    u.fillRoundedBox(
      ctx,
      px,
      pilY,
      pilW,
      pilH,
      22,
      pStyle.softBgHex,
      isMe ? pStyle.accentHex : "#e9dff2",
      isMe ? 3.5 : 2
    );
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `800 ${is916 ? 20 : 18}px ${fonts.sans}`;
    ctx.fillStyle = "#4c435e";
    ctx.fillText(`${p.label}${isMe ? " ★" : ""}`, px + pilW / 2, pilY + (is916 ? 14 : 10));
    ctx.font = `900 ${is916 ? 36 : 30}px ${fonts.serif}`;
    ctx.fillStyle = pStyle.inkHex;
    ctx.fillText(p.hanja, px + pilW / 2, pilY + (is916 ? 44 : 34));
    ctx.font = `700 ${is916 ? 21 : 18}px ${fonts.sans}`;
    ctx.fillStyle = "#6a5f7d";
    ctx.fillText(p.hangul, px + pilW / 2, pilY + (is916 ? 94 : 74));
    ctx.restore();
  });

  // 3) Headline + Cute Saju Reading
  let cursorY = pilY + pilH + gapPilHl;
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, cursorY, "center");
  cursorY += usedH;
  if (descFit) {
    ctx.fillStyle = "#4c435e";
    const usedD = u.drawFittedLines(ctx, descFit, 500, fonts.sans, centerX, cursorY + gapHlDesc, "center");
    cursorY += gapHlDesc + usedD;
  }

  // 4) Footer
  const footY = cursorY + gapCopyFoot;
  ctx.fillStyle = "#ede2f6";
  ctx.fillRect(innerX, footY, innerW, 2);
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = `800 ${is916 ? 24 : 21}px ${fonts.sans}`;
  ctx.fillStyle = "#9f2d5e";
  ctx.textAlign = "left";
  ctx.fillText(
    u.truncateSingleLine(
      ctx,
      `개운 · ${formatShortLuckyColor(nature.missingColorShort)} · ${nature.missingNumbers}`,
      innerW * 0.62
    ),
    innerX,
    footY + footH * 0.65
  );
  ctx.font = `900 ${is916 ? 26 : 23}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(FOOTER_BRAND, innerRight, footY + footH * 0.65);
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

  // 100% Full-Bleed Sharp Edge-to-Edge Artwork from y = 0 (ZERO top blur band!)
  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, {
    bottomTint: "rgba(33, 21, 62, 0.96)",
    topScrimAlpha: 0.34,
    backdropBrightness: 0.78,
  });

  // Rich bottom twilight-plum editorial gradient directly behind white typography
  const botScrimH = Math.round(height * (is916 ? 0.50 : 0.52));
  const botScrimY = height - botScrimH;
  const botScrim = ctx.createLinearGradient(0, botScrimY, 0, height);
  botScrim.addColorStop(0, "rgba(33, 21, 62, 0)");
  botScrim.addColorStop(0.32, "rgba(33, 21, 62, 0.74)");
  botScrim.addColorStop(0.84, "rgba(33, 21, 62, 0.95)");
  botScrim.addColorStop(1, "rgba(33, 21, 62, 0.98)");
  ctx.fillStyle = botScrim;
  ctx.fillRect(0, botScrimY, width, botScrimH);

  const padX = 58;
  const rightX = width - 58;
  const contentW = rightX - padX;

  // Top Editorial Masthead
  const mastY = is916 ? 52 : 38;
  const pillText = `✦ ${stemVisual.stemLabelKo}(${stemVisual.stemHanja})`;
  ctx.save();
  ctx.font = `900 ${is916 ? 29 : 25}px ${fonts.sans}`;
  const mpW = Math.ceil(ctx.measureText(pillText).width) + 52;
  const mpH = is916 ? 56 : 48;

  ctx.shadowColor = "rgba(15, 8, 34, 0.45)";
  ctx.shadowBlur = 14;
  ctx.font = `900 ${is916 ? 33 : 28}px ${fonts.serif}`;
  ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("DALTO ATELIER", padX, mastY + mpH / 2);
  ctx.shadowBlur = 0;

  u.fillRoundedBox(ctx, rightX - mpW, mastY, mpW, mpH, mpH / 2, "rgba(255, 255, 255, 0.92)");
  ctx.font = `900 ${is916 ? 29 : 25}px ${fonts.sans}`;
  ctx.fillStyle = "#261e3c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, rightX - mpW / 2, mastY + mpH / 2 + 1);
  ctx.restore();

  // Bottom Editorial Saju Story
  const footY = height - (is916 ? 48 : 36);
  const chipH = is916 ? 56 : 48;
  const chipY = footY - (is916 ? 100 : 86);

  // Subtle translucent Hanja watermark behind lower typography
  ctx.save();
  ctx.font = `900 ${is916 ? 380 : 290}px ${fonts.serif}`;
  ctx.fillStyle = "#f9a8d4";
  ctx.globalAlpha = 0.14;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(stemVisual.stemHanja, rightX + 18, chipY + 20);
  ctx.restore();

  const descFit = fitBalancedCanvasText(ctx, nature.metaphorDesc, {
    fontWeight: 500,
    fontFamily: fonts.sans,
    baseFontSize: is916 ? 33 : 27,
    minFontSize: is916 ? 26 : 22,
    lineHeightRatio: is916 ? 1.5 : 1.44,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const quoteFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 700,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 43 : 35,
    minFontSize: is916 ? 33 : 28,
    lineHeightRatio: 1.36,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const descY = chipY - (is916 ? 30 : 22) - descFit.totalHeight;
  const quoteY = descY - (is916 ? 18 : 12) - quoteFit.totalHeight;
  const titleSize = is916 ? 88 : 70;
  const titleY = quoteY - (is916 ? 20 : 14) - titleSize;
  const kickerSize = is916 ? 26 : 22;
  const kickerY = titleY - (is916 ? 14 : 10) - kickerSize;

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
  ctx.font = `900 ${titleSize}px ${fonts.serif}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(stemVisual.themeLabel, padX, titleY);
  ctx.restore();

  ctx.fillStyle = "#fde2d2";
  u.drawFittedLines(ctx, quoteFit, 700, fonts.serif, padX, quoteY, "left");

  ctx.fillStyle = "rgba(246, 238, 255, 0.90)";
  u.drawFittedLines(ctx, descFit, 500, fonts.sans, padX, descY, "left");

  // 3 Frosted Glass Saju Pills
  const chips = [
    nature.dominantSummary,
    `${nature.missingNameKo} ${nature.missingPct}% 보완`,
    `행운 ${nature.missingNumbers}`,
  ];
  ctx.save();
  let chipFont = is916 ? 27 : 23;
  let chipPadX = is916 ? 26 : 20;
  const chipGap = 12;
  const measureRow = (fontSize: number, pad: number) => {
    ctx.font = `800 ${fontSize}px ${fonts.sans}`;
    return chips.map((c) => Math.ceil(ctx.measureText(c).width) + pad * 2);
  };
  let widths = measureRow(chipFont, chipPadX);
  let totalW = widths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);
  while (totalW > contentW && chipFont > 18) {
    chipFont -= 1;
    chipPadX = Math.max(14, chipPadX - 1);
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
      "rgba(255, 255, 255, 0.16)",
      "rgba(255, 255, 255, 0.34)",
      2
    );
    ctx.font = `800 ${chipFont}px ${fonts.sans}`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, curX + cw / 2, chipY + chipH / 2 + 1);
    curX += cw + chipGap;
  });

  ctx.font = `900 ${is916 ? 27 : 24}px ${fonts.serif}`;
  ctx.fillStyle = "#f7d78c";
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
  const elStyle = ELEMENT_BADGE_STYLES[stemVisual.element];
  const missStyle = ELEMENT_BADGE_STYLES[nature.missingKey];
  const stemMeta = getStemEditorialMeta(report.dayMasterHanja);

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, {
    bottomTint: "rgba(44, 28, 86, 0.30)",
    topScrimAlpha: 0.24,
  });

  // Top floating Twilight Passport Header Pill + Playful Tilted Dashed Immigration Stamp
  const padOut = is916 ? 40 : 34;
  const topY = is916 ? 48 : 34;
  const topH = is916 ? 58 : 50;
  ctx.save();
  const passText = `✦ PASSPORT · 사주 여권 · NO.${stemMeta.stemNo}`;
  ctx.font = `900 ${is916 ? 25 : 22}px ${fonts.sans}`;
  const passW = Math.min(640, Math.ceil(ctx.measureText(passText).width) + 52);
  const pGrad = ctx.createLinearGradient(padOut, 0, padOut + passW, 0);
  pGrad.addColorStop(0, "rgba(41, 28, 77, 0.86)");
  pGrad.addColorStop(1, "rgba(109, 66, 199, 0.84)");
  u.fillRoundedBox(ctx, padOut, topY, passW, topH, topH / 2, pGrad, "rgba(247, 215, 140, 0.65)", 2.5);
  ctx.fillStyle = "#fff9ec";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(passText, padOut + passW / 2, topY + topH / 2 + 1);
  ctx.restore();

  // Adorable Tilted Circular Immigration Stamp floating upper-right on the full-bleed sky
  const stR = is916 ? 78 : 62;
  const stCx = width - padOut - stR - 4;
  const stCy = topY + stR + 4;
  ctx.save();
  ctx.translate(stCx, stCy);
  ctx.rotate((10 * Math.PI) / 180);
  ctx.shadowColor = "rgba(38, 24, 74, 0.22)";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(0, 0, stR, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 252, 250, 0.90)";
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.setLineDash([7, 5]);
  ctx.strokeStyle = elStyle.accentHex;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = elStyle.inkHex;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${is916 ? 17 : 14}px ${fonts.sans}`;
  ctx.fillText("DALTO", 0, -stR * 0.45);
  ctx.font = `900 ${is916 ? 38 : 30}px ${fonts.serif}`;
  ctx.fillText(`${stemVisual.stemHanja}${stemMeta.elementHanja}`, 0, 2);
  ctx.font = `800 ${is916 ? 19 : 16}px ${fonts.sans}`;
  ctx.fillText(stemVisual.themeLabel, 0, stR * 0.46);
  ctx.restore();

  // Floating Translucent Pastel Passport Visa Card at bottom
  const sheetX = padOut;
  const sheetW = width - padOut * 2;
  const innerX = sheetX + 44;
  const innerRight = sheetX + sheetW - 44;
  const innerW = innerRight - innerX;

  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 42 : 35,
    minFontSize: 28,
    lineHeightRatio: 1.35,
    maxWidth: innerW - 16,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const tags = (report.hashtags || [])
    .slice(0, 3)
    .map((t) => (t.startsWith("#") ? t : `#${t}`));

  const padTop = is916 ? 34 : 24;
  const cellGap = is916 ? 16 : 12;
  const cellW = (innerW - cellGap) / 2;
  const cellH = is916 ? 116 : 90;
  const gridH = cellH * 2 + cellGap;
  const gapGridHl = is916 ? 24 : 16;
  const gapHlTags = tags.length > 0 ? (is916 ? 18 : 12) : 0;
  const tagH = tags.length > 0 ? (is916 ? 46 : 40) : 0;
  const gapTagsMrz = is916 ? 22 : 14;
  const footH = is916 ? 44 : 36;
  const padBot = is916 ? 26 : 18;

  const sheetH =
    padTop +
    gridH +
    gapGridHl +
    hlFit.totalHeight +
    gapHlTags +
    tagH +
    gapTagsMrz +
    footH +
    padBot;
  const sheetY = height - padOut - sheetH;

  ctx.save();
  ctx.shadowColor = "rgba(42, 24, 78, 0.24)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 16;
  u.fillRoundedBox(
    ctx,
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    50,
    "rgba(255, 252, 249, 0.90)",
    "rgba(235, 224, 246, 0.96)",
    4
  );
  ctx.restore();

  // 2x2 Cute Saju Spec Grid
  const specs: Array<{ k: string; v: string; color: string }> = [
    { k: "타고난 물상", v: `${stemVisual.stemLabelKo} · ${stemVisual.themeLabel}`, color: "#261e3c" },
    { k: "핵심 매력", v: nature.dominantSummary, color: elStyle.inkHex },
    { k: "채워줄 오행", v: `${nature.missingNameKo} ${nature.missingPct}% 보완`, color: missStyle.inkHex },
    { k: "개운 컬러·숫자", v: `${formatShortLuckyColor(nature.missingColorShort)} · ${nature.missingNumbers}`, color: "#261e3c" },
  ];
  const gridY = sheetY + padTop;
  specs.forEach((sp, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = innerX + col * (cellW + cellGap);
    const cy = gridY + row * (cellH + cellGap);
    u.fillRoundedBox(ctx, cx, cy, cellW, cellH, 24, "rgba(255,255,255,0.92)", "#ede2f4", 2);
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `700 ${is916 ? 21 : 19}px ${fonts.sans}`;
    ctx.fillStyle = "#6a5f7d";
    ctx.fillText(sp.k, cx + 24, cy + (is916 ? 18 : 12));
    ctx.font = `900 ${is916 ? 29 : 24}px ${fonts.sans}`;
    ctx.fillStyle = sp.color;
    ctx.fillText(u.truncateSingleLine(ctx, sp.v, cellW - 48), cx + 24, cy + (is916 ? 56 : 42));
    ctx.restore();
  });

  // Headline + Tags
  const hlY = gridY + gridH + gapGridHl;
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, hlY, "center");

  if (tags.length > 0) {
    drawChipRow(
      ctx,
      tags,
      centerX,
      hlY + usedH + gapHlTags,
      `800 ${is916 ? 24 : 21}px ${fonts.sans}`,
      "#fdf2f7",
      "#f5d0e3",
      "#9f2d5e",
      22,
      tagH,
      12,
      u,
      innerW
    );
  }

  // MRZ Passport Footer
  const mrzLineY = hlY + usedH + gapHlTags + tagH + gapTagsMrz;
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "#e2d1ea";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, mrzLineY);
  ctx.lineTo(innerRight, mrzLineY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textBaseline = "middle";
  ctx.font = `700 ${is916 ? 22 : 19}px monospace`;
  ctx.fillStyle = "#6a5f7d";
  ctx.textAlign = "left";
  ctx.fillText(
    u.truncateSingleLine(ctx, buildPassportMrz(report), innerW * 0.64),
    innerX,
    mrzLineY + footH * 0.65
  );
  ctx.font = `900 ${is916 ? 26 : 23}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText(FOOTER_BRAND, innerRight, mrzLineY + footH * 0.65);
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
  const elStyle = ELEMENT_BADGE_STYLES[stemVisual.element];

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, {
    bottomTint: "rgba(72, 46, 134, 0.30)",
    topScrimAlpha: 0.22,
    iridescentSheen: true,
  });

  // Top Floating Hidden Opal Badge + Stem Ribbon Pill + Pearl Bow
  const padOut = is916 ? 40 : 34;
  const topY = is916 ? 48 : 34;
  const bH = is916 ? 54 : 46;
  const badgeText = "✦ HIDDEN OPAL EDITION";
  ctx.save();
  ctx.font = `900 ${is916 ? 24 : 21}px ${fonts.sans}`;
  const bW = Math.ceil(ctx.measureText(badgeText).width) + 46;
  const bGrad = ctx.createLinearGradient(padOut, 0, padOut + bW, 0);
  bGrad.addColorStop(0, "#1b1334");
  bGrad.addColorStop(1, "#5b3cc4");
  u.fillRoundedBox(ctx, padOut, topY, bW, bH, bH / 2, bGrad, "rgba(247,215,140,0.85)", 2.5);
  ctx.fillStyle = "#fde68a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeText, padOut + bW / 2, topY + bH / 2 + 1);

  const edText = `★ #${variantId} ${variantMeta?.label ?? "히든"}`;
  ctx.font = `800 ${is916 ? 23 : 20}px ${fonts.sans}`;
  const edW = Math.ceil(ctx.measureText(edText).width) + 40;
  u.fillRoundedBox(
    ctx,
    width - padOut - edW,
    topY,
    edW,
    bH,
    bH / 2,
    "rgba(255, 252, 255, 0.90)",
    "#d8b4fe",
    2.5
  );
  ctx.fillStyle = "#4e3a8f";
  ctx.fillText(edText, width - padOut - edW / 2, topY + bH / 2 + 1);
  ctx.restore();

  drawPearlBow(ctx, centerX, topY + bH + (is916 ? 18 : 10), is916 ? 1.25 : 1.05);

  // Bottom Floating Milky-Opal Collector Card
  const sheetX = padOut;
  const sheetW = width - padOut * 2;
  const innerX = sheetX + 44;
  const innerRight = sheetX + sheetW - 44;
  const innerW = innerRight - innerX;
  const rbH = is916 ? 58 : 48;

  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: is916 ? 43 : 35,
    minFontSize: 29,
    lineHeightRatio: 1.35,
    maxWidth: innerW - 12,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = is916
    ? fitBalancedCanvasText(ctx, nature.metaphorDesc, {
        fontWeight: 500,
        fontFamily: fonts.sans,
        baseFontSize: 28,
        minFontSize: 23,
        lineHeightRatio: 1.46,
        maxWidth: innerW - 20,
        maxLines: 2,
        minOrphanChars: 2,
        preferKoreanPhrasing: true,
      })
    : null;

  const padTop = rbH / 2 + (is916 ? 26 : 18);
  const pilH = is916 ? 142 : 114;
  const gapPilHl = is916 ? 22 : 16;
  const gapHlDesc = is916 ? 12 : 0;
  const gapDescRx = is916 ? 20 : 14;
  const rxH = is916 ? 56 : 44;
  const gapRxFoot = is916 ? 20 : 14;
  const footH = is916 ? 28 : 24;
  const padBot = is916 ? 26 : 18;

  const sheetH =
    padTop +
    pilH +
    gapPilHl +
    hlFit.totalHeight +
    (descFit ? gapHlDesc + descFit.totalHeight : 0) +
    gapDescRx +
    rxH +
    gapRxFoot +
    footH +
    padBot;
  const sheetY = height - padOut - sheetH;

  ctx.save();
  ctx.shadowColor = "rgba(88, 52, 168, 0.24)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 16;
  u.fillRoundedBox(
    ctx,
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    52,
    "rgba(255, 252, 255, 0.89)",
    "rgba(228, 212, 252, 0.96)",
    4
  );
  ctx.restore();

  // Overlapping Stem Ribbon Pill straddling top rim
  const stemRibbon = `✦ ${stemVisual.stemLabelKo}(${stemVisual.stemHanja}) · ${stemVisual.themeLabel}`;
  ctx.save();
  ctx.font = `900 ${is916 ? 29 : 25}px ${fonts.sans}`;
  const rbW = Math.min(sheetW - 44, Math.ceil(ctx.measureText(stemRibbon).width) + 64);
  const rbY = sheetY - rbH / 2;
  const rbGrad = ctx.createLinearGradient(centerX - rbW / 2, 0, centerX + rbW / 2, 0);
  rbGrad.addColorStop(0, "#4e3a8f");
  rbGrad.addColorStop(0.55, elStyle.accentHex);
  rbGrad.addColorStop(1, "#b54872");
  u.fillRoundedBox(ctx, centerX - rbW / 2, rbY, rbW, rbH, rbH / 2, rbGrad, "#ffffff", 4.5);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(stemRibbon, centerX, rbY + rbH / 2 + 1);
  ctx.restore();

  // 4 Pearl Pillars Chips
  const pilY = sheetY + padTop;
  const pilGap = 14;
  const pilW = (innerW - pilGap * 3) / 4;
  pillars.forEach((p, idx) => {
    const isMe = p.label === "일주";
    const px = innerX + idx * (pilW + pilGap);
    const pFill = isMe
      ? (() => {
          const g = ctx.createLinearGradient(px, pilY, px, pilY + pilH);
          g.addColorStop(0, "#f3e8ff");
          g.addColorStop(1, "#fdf2f8");
          return g;
        })()
      : "rgba(255,255,255,0.92)";
    u.fillRoundedBox(ctx, px, pilY, pilW, pilH, 24, pFill, isMe ? "#b54872" : "#e4d4fc", isMe ? 3.5 : 2);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `800 ${is916 ? 20 : 18}px ${fonts.sans}`;
    ctx.fillStyle = "#6a5f7d";
    ctx.fillText(`${p.label}${isMe ? " ★" : ""}`, px + pilW / 2, pilY + (is916 ? 14 : 10));
    ctx.font = `900 ${is916 ? 38 : 31}px ${fonts.serif}`;
    ctx.fillStyle = "#261e3c";
    ctx.fillText(p.hanja, px + pilW / 2, pilY + (is916 ? 44 : 34));
    ctx.font = `700 ${is916 ? 21 : 18}px ${fonts.sans}`;
    ctx.fillStyle = "#6d42c7";
    ctx.fillText(p.hangul, px + pilW / 2, pilY + (is916 ? 96 : 76));
    ctx.restore();
  });

  // Headline + Reading
  let cursorY = pilY + pilH + gapPilHl;
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 900, fonts.serif, centerX, cursorY, "center");
  cursorY += usedH;
  if (descFit) {
    ctx.fillStyle = "#4c435e";
    const usedD = u.drawFittedLines(ctx, descFit, 500, fonts.sans, centerX, cursorY + gapHlDesc, "center");
    cursorY += gapHlDesc + usedD;
  }

  // Lucky Rx Pill
  const rxY = cursorY + gapDescRx;
  u.fillRoundedBox(ctx, innerX, rxY, innerW, rxH, rxH / 2, "#f8f0ff", "#e4d4fc", 2);
  ctx.save();
  ctx.font = `800 ${is916 ? 25 : 22}px ${fonts.sans}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    u.truncateSingleLine(
      ctx,
      `✦ 개운 · ${nature.missingNameKo} · ${formatShortLuckyColor(nature.missingColorShort)} · ${nature.missingNumbers}`,
      innerW - 44
    ),
    centerX,
    rxY + rxH / 2 + 1
  );
  ctx.restore();

  // Footer
  ctx.save();
  ctx.font = `900 ${is916 ? 27 : 24}px ${fonts.serif}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(FOOTER_BRAND, centerX, sheetY + sheetH - padBot);
  ctx.restore();
}
