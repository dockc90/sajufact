import {
  formatShortLuckyColor,
  formatShortLuckyTime,
  getStemEditorialMeta,
  type LuckyFrameId,
  type SajuFrameId,
} from "@/lib/card-frames";
import {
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
import type { ElementKey, SajuReport, TodayFortuneReport } from "@/lib/saju-types";
import {
  fitBalancedCanvasText,
  type FittedBalancedTextResult,
} from "@/lib/text-balance";

export interface CanvasFonts {
  sans: string;
  serif: string;
  jua?: string;
  gaegu?: string;
  gowunBatang?: string;
  gowunDodum?: string;
  yeonSung?: string;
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
 * Full-bleed edge-to-edge storybook artwork slots (w = 1080 across all 8 frames).
 * Upper 82% (9:16 = 1080x1580) / 90% (4:5 = 1080x1220) renders razor-sharp from y = 0,
 * seamlessly dissolving into a color-matched painterly canvas at the very bottom.
 */
const FULL_BLEED_SLOT_916 = { w: 1080, h: 1580 } as const;
const FULL_BLEED_SLOT_45 = { w: 1080, h: 1220 } as const;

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

const FOOTER_BRAND = "daltosaju.com";

const ELEMENT_CARD_THEME: Record<
  ElementKey,
  {
    darkBg: string;
    duskRgb: string;
    softChipBg: string;
    accentHex: string;
    deepInk: string;
    lightText: string;
    lightBorder: string;
    prismTint: string;
    dotHex: string;
  }
> = {
  wood: {
    darkBg: "#12211c",
    duskRgb: "16, 30, 26",
    softChipBg: "#e6faee",
    accentHex: "#15803d",
    deepInk: "#14532d",
    lightText: "#dcfce7",
    lightBorder: "rgba(187, 247, 208, 0.52)",
    prismTint: "rgba(167, 243, 208, 0.16)",
    dotHex: "#4ade80",
  },
  fire: {
    darkBg: "#271422",
    duskRgb: "38, 16, 32",
    softChipBg: "#ffe8ee",
    accentHex: "#be185d",
    deepInk: "#881337",
    lightText: "#ffe4e6",
    lightBorder: "rgba(253, 164, 175, 0.55)",
    prismTint: "rgba(251, 207, 232, 0.18)",
    dotHex: "#fb7185",
  },
  earth: {
    darkBg: "#241b12",
    duskRgb: "36, 26, 16",
    softChipBg: "#fef5df",
    accentHex: "#b45309",
    deepInk: "#78350f",
    lightText: "#fef3c7",
    lightBorder: "rgba(253, 230, 138, 0.55)",
    prismTint: "rgba(253, 230, 138, 0.16)",
    dotHex: "#f59e0b",
  },
  metal: {
    darkBg: "#1a182b",
    duskRgb: "26, 24, 46",
    softChipBg: "#eef2ff",
    accentHex: "#4f46e5",
    deepInk: "#312e81",
    lightText: "#e0e7ff",
    lightBorder: "rgba(199, 210, 254, 0.55)",
    prismTint: "rgba(199, 210, 254, 0.18)",
    dotHex: "#a5b4fc",
  },
  water: {
    darkBg: "#111b2e",
    duskRgb: "16, 26, 48",
    softChipBg: "#e0efff",
    accentHex: "#1d4ed8",
    deepInk: "#1e3a8a",
    lightText: "#dbeafe",
    lightBorder: "rgba(147, 197, 253, 0.55)",
    prismTint: "rgba(186, 230, 253, 0.18)",
    dotHex: "#60a5fa",
  },
};

const PILLAR_STICKER_STYLES: Record<ElementKey, { bg: string; ink: string; dot: string }> = {
  wood: { bg: "#dcfce7", ink: "#14532d", dot: "#4ade80" },
  fire: { bg: "#ffe4e6", ink: "#9f1239", dot: "#fb7185" },
  earth: { bg: "#fef3c7", ink: "#78350f", dot: "#f59e0b" },
  metal: { bg: "#eef2ff", ink: "#312e81", dot: "#a5b4fc" },
  water: { bg: "#e0eaff", ink: "#1e3a8a", dot: "#60a5fa" },
};

function resolveFonts(f: CanvasFonts) {
  return {
    sans: f.sans,
    serif: f.serif,
    jua: f.jua || f.sans,
    gaegu: f.gaegu || f.sans,
    gowunBatang: f.gowunBatang || f.serif,
    gowunDodum: f.gowunDodum || f.sans,
    yeonSung: f.yeonSung || f.serif,
  };
}

function parseKoreanDateParts(todayDateShort: string, todayGanZhiLabel: string) {
  const mMatch = todayDateShort.match(/(\d{1,2}월)/);
  const dMatch = todayDateShort.match(/(\d{1,2}일)/);
  const hMatch = todayGanZhiLabel.match(/\(([^)]+)\)/);
  return {
    monthText: mMatch?.[1] || "오늘",
    dayText: dMatch?.[1] || "운세",
    hanjaGanZhi: hMatch?.[1] || "吉日",
  };
}

function resolveLuckSealText(score: number): string {
  if (score >= 85) return "대길(大吉)";
  if (score >= 70) return "길운(吉運)";
  if (score >= 55) return "평온(平穩)";
  return "충전(充電)";
}

/**
 * Draws the 82%–90% full-bleed sharp edge-to-edge hero from y = 0 with a silky
 * multi-stop feathered dissolve into a color-matched ambient continuation at the bottom.
 */
function drawFullBleedArtworkStage(
  ctx: CanvasRenderingContext2D,
  heroImg: HTMLImageElement,
  width: number,
  height: number,
  is916: boolean,
  u: CanvasDrawUtils,
  opts?: { brightness?: number; fallbackBg?: string }
) {
  ctx.save();
  ctx.fillStyle = opts?.fallbackBg ?? "#1e1538";
  ctx.fillRect(0, 0, width, height);

  // 1) Soft ambient painterly canvas underneath (1/8-scale downsampled blur for fast mobile canvas paint)
  if (typeof document !== "undefined") {
    const blurW = Math.max(96, Math.round(width / 8));
    const blurH = Math.max(120, Math.round(height / 8));
    const blurCanvas = document.createElement("canvas");
    blurCanvas.width = blurW;
    blurCanvas.height = blurH;
    const bctx = blurCanvas.getContext("2d");
    if (bctx) {
      bctx.filter = `blur(5.5px) saturate(1.12) brightness(${opts?.brightness ?? 0.9})`;
      u.drawImageCoverAnchored(bctx, heroImg, -8, -8, blurW + 16, blurH + 16, 0.85);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(blurCanvas, 0, 0, width, height);
      ctx.restore();
    } else {
      ctx.save();
      ctx.filter = `blur(44px) saturate(1.12) brightness(${opts?.brightness ?? 0.9})`;
      u.drawImageCoverAnchored(ctx, heroImg, -48, -48, width + 96, height + 96, 0.85);
      ctx.restore();
    }
  } else {
    ctx.save();
    ctx.filter = `blur(44px) saturate(1.12) brightness(${opts?.brightness ?? 0.9})`;
    u.drawImageCoverAnchored(ctx, heroImg, -48, -48, width + 96, height + 96, 0.85);
    ctx.restore();
  }

  // 2) Crisp hero artwork from y = 0 down to sharpH with smooth bottom cosine feather
  const sharpH = is916 ? FULL_BLEED_SLOT_916.h : FULL_BLEED_SLOT_45.h;
  if (typeof document !== "undefined") {
    const tmp = document.createElement("canvas");
    tmp.width = width;
    tmp.height = sharpH;
    const tctx = tmp.getContext("2d");
    if (tctx) {
      u.drawImageCoverAnchored(tctx, heroImg, 0, 0, width, sharpH, 0.44);
      tctx.globalCompositeOperation = "destination-in";
      const mask = tctx.createLinearGradient(0, 0, 0, sharpH);
      mask.addColorStop(0, "rgba(0,0,0,1)");
      mask.addColorStop(0.74, "rgba(0,0,0,1)");
      mask.addColorStop(0.82, "rgba(0,0,0,0.82)");
      mask.addColorStop(0.91, "rgba(0,0,0,0.34)");
      mask.addColorStop(1, "rgba(0,0,0,0)");
      tctx.fillStyle = mask;
      tctx.fillRect(0, 0, width, sharpH);
      ctx.drawImage(tmp, 0, 0);
    } else {
      u.drawImageCoverAnchored(ctx, heroImg, 0, 0, width, sharpH, 0.44);
    }
  } else {
    u.drawImageCoverAnchored(ctx, heroImg, 0, 0, width, sharpH, 0.44);
  }
  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  const s = size / 24;
  ctx.save();
  ctx.translate(cx - 12 * s, cy - 12 * s);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(12, 21.35);
  ctx.bezierCurveTo(5.4, 15.36, 2, 12.28, 2, 8.5);
  ctx.bezierCurveTo(2, 5.42, 4.42, 3, 7.5, 3);
  ctx.bezierCurveTo(9.24, 3, 10.91, 3.81, 12, 5.09);
  ctx.bezierCurveTo(13.09, 3.81, 14.76, 3, 16.5, 3);
  ctx.bezierCurveTo(19.58, 3, 22, 5.42, 22, 8.5);
  ctx.bezierCurveTo(22, 12.28, 18.6, 15.36, 13.45, 20.04);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSpeechTail(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  baseY: number,
  w: number,
  h: number,
  fill: string,
  stroke: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(tipX - w / 2, baseY + 3);
  ctx.lineTo(tipX, baseY - h);
  ctx.lineTo(tipX + w / 2, baseY + 3);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(tipX - w / 2, baseY + 1);
  ctx.lineTo(tipX, baseY - h);
  ctx.lineTo(tipX + w / 2, baseY + 1);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

function drawOrientalCorners(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  size: number,
  color: string
) {
  const inset = 28;
  const drawOne = (x: number, y: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, size);
    ctx.lineTo(0, 12);
    ctx.quadraticCurveTo(0, 0, 12, 0);
    ctx.lineTo(size, 0);
    ctx.stroke();

    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(12, size * 0.72);
    ctx.lineTo(12, 12);
    ctx.lineTo(size * 0.72, 12);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(12, 12, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawOne(inset, inset, 1, 1);
  drawOne(width - inset, inset, -1, 1);
  drawOne(inset, height - inset, 1, -1);
  drawOne(width - inset, height - inset, -1, -1);
}

function drawVermilionStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rotRad: number,
  topText: string,
  mainText: string,
  fontYeonSung: string,
  mainFontSize: number,
  topFontSize: number,
  u: CanvasDrawUtils
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotRad);
  ctx.shadowColor = "rgba(120, 20, 32, 0.34)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  u.fillRoundedBox(ctx, -size / 2, -size / 2, size, size, 24, "rgba(186, 46, 62, 0.92)", "#ffd9de", 4);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  u.fillRoundedBox(ctx, -size / 2 + 10, -size / 2 + 10, size - 20, size - 20, 16, "rgba(0,0,0,0)", "rgba(255,232,236,0.75)", 2.5);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${topFontSize}px ${fontYeonSung}`;
  ctx.fillStyle = "#ffe8ec";
  ctx.fillText(topText, 0, -size * 0.2);
  ctx.font = `400 ${mainFontSize}px ${fontYeonSung}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(mainText, 0, size * 0.14);
  ctx.restore();
}

function drawAcrylicShellDecor(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  is916: boolean,
  prismTint: string,
  u: CanvasDrawUtils
) {
  ctx.save();
  const holo = ctx.createLinearGradient(0, 0, width, height * 0.82);
  holo.addColorStop(0.14, "rgba(255,255,255,0)");
  holo.addColorStop(0.22, "rgba(255,255,255,0.20)");
  holo.addColorStop(0.28, prismTint);
  holo.addColorStop(0.36, "rgba(255,255,255,0)");
  holo.addColorStop(0.74, "rgba(186,230,253,0.14)");
  holo.addColorStop(0.90, "rgba(255,255,255,0)");
  ctx.fillStyle = holo;
  ctx.fillRect(0, 0, width, height);

  // Outer clear acrylic hairline rim
  u.drawRoundedRectPath(ctx, 16, 16, width - 32, height - 32, 46);
  ctx.strokeStyle = "rgba(255,255,255,0.60)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Cute top keyring eyelet hole
  const holeR = is916 ? 21 : 17;
  const holeCy = (is916 ? 34 : 24) + holeR;
  ctx.beginPath();
  ctx.arc(width / 2, holeCy, holeR, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.26)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.86)";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

// =========================================================================
// 4 LUCKY FRAMES:
//   aurora   -> A. 다꾸 스티커 & 말풍선 포카
//   letter   -> B. 지브리 감성 포스터 (박스 0개)
//   receipt  -> C. 동양화 낙관 & 한지 띠지
//   wishcore -> D. 투명 아크릴 키링 포카 (히든 전용)
// =========================================================================

// A. LUCKY — 다꾸 스티커 & 말풍선 포카
function drawLuckySticker({
  ctx,
  width,
  height,
  is916,
  fonts: rawFonts,
  heroImg,
  report,
  liveToday,
  todayStory,
  todayRank,
  u,
}: DrawLuckyFrameContext) {
  const f = resolveFonts(rawFonts);
  const centerX = width / 2;
  const padX = is916 ? 44 : 38;
  const gradeShort = todayStory.scoreGradeLabel.split("·")[0].trim();

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, { fallbackBg: "#2a1e44" });

  // Soft bottom mist strictly for sticker readability
  const mistH = is916 ? 640 : 450;
  const mist = ctx.createLinearGradient(0, height - mistH, 0, height);
  mist.addColorStop(0, "rgba(42,26,64,0)");
  mist.addColorStop(0.55, "rgba(42,26,64,0.34)");
  mist.addColorStop(1, "rgba(42,26,64,0.58)");
  ctx.fillStyle = mist;
  ctx.fillRect(0, height - mistH, width, mistH);

  // Corner deco
  drawHeart(ctx, width - 94, is916 ? 310 : 238, is916 ? 32 : 26, "#ffc2df");

  // TOP: Tilted die-cut date sticker + round pink score sticker
  const topY = is916 ? 50 : 34;
  const dateClean = todayStory.todayDateShort.replace(/\s*\([^)]*\)/, "");
  const dateLabel = `${dateClean} · 오늘의 달토`;
  ctx.save();
  ctx.font = `400 ${is916 ? 30 : 25}px ${f.jua}`;
  const dW = Math.ceil(ctx.measureText(dateLabel).width) + 52;
  const dH = is916 ? 60 : 48;
  ctx.translate(padX + dW / 2, topY + dH / 2);
  ctx.rotate((-3 * Math.PI) / 180);
  ctx.shadowColor = "rgba(38,24,62,0.22)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  u.fillRoundedBox(ctx, -dW / 2, -dH / 2, dW, dH, 24, "rgba(255,251,240,0.95)", "#ffffff", is916 ? 6 : 5);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = "#3b2458";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(dateLabel, 0, 2);
  ctx.restore();

  const scoreD = is916 ? 178 : 146;
  const scoreR = scoreD / 2;
  const scX = width - padX - scoreR;
  const scY = topY + scoreR;
  ctx.save();
  ctx.translate(scX, scY);
  ctx.rotate((7 * Math.PI) / 180);
  ctx.shadowColor = "rgba(82,24,68,0.34)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 14;
  const sGrad = ctx.createLinearGradient(-scoreR, -scoreR, scoreR, scoreR);
  sGrad.addColorStop(0, "#ff7eb3");
  sGrad.addColorStop(1, "#c0488e");
  ctx.beginPath();
  ctx.arc(0, 0, scoreR, 0, Math.PI * 2);
  ctx.fillStyle = sGrad;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = is916 ? 10 : 8;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${is916 ? 22 : 18}px ${f.jua}`;
  ctx.fillStyle = "#fff0f7";
  ctx.fillText("LUCKY!", 0, -scoreR * 0.5);
  ctx.font = `400 ${is916 ? 72 : 58}px ${f.jua}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(String(todayStory.score), 0, 2);
  ctx.font = `400 ${is916 ? 21 : 18}px ${f.jua}`;
  ctx.fillStyle = "#ffe4f0";
  ctx.fillText(`${gradeShort} ★`, 0, scoreR * 0.54);
  ctx.restore();

  // BOTTOM: Measure Speech Bubble + Chips + Footer
  const bubbleW = width - padX * 2;
  const bubbleInnerW = bubbleW - 76;
  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 400,
    fontFamily: f.jua,
    baseFontSize: is916 ? 44 : 38,
    minFontSize: 28,
    lineHeightRatio: 1.24,
    maxWidth: bubbleInnerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 700,
    fontFamily: f.gaegu,
    baseFontSize: is916 ? 35 : 30,
    minFontSize: 23,
    lineHeightRatio: 1.28,
    maxWidth: bubbleInnerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padBot = is916 ? 42 : 30;
  const footH = is916 ? 28 : 24;
  const chipH = is916 ? 50 : 42;
  const gapChipFoot = is916 ? 18 : 12;
  const gapBubChip = is916 ? 18 : 12;
  const bubPadTop = is916 ? 30 : 22;
  const bubPadBot = is916 ? 26 : 18;
  const gapHlDesc = is916 ? 10 : 6;
  const bubH = bubPadTop + hlFit.totalHeight + gapHlDesc + descFit.totalHeight + bubPadBot;

  const footY = height - padBot;
  const chipY = footY - footH - gapChipFoot - chipH;
  const bubY = chipY - gapBubChip - bubH;

  // Speech Bubble Tail (right-center so left rank pill never collides!)
  const tailX = width - padX - 150;
  drawSpeechTail(ctx, tailX, bubY, is916 ? 46 : 38, is916 ? 28 : 22, "#fffdf7", "#4e3a8f");

  // Comic Speech Bubble Body
  ctx.save();
  ctx.shadowColor = "rgba(78, 58, 143, 0.28)";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 8;
  ctx.shadowOffsetY = 10;
  u.fillRoundedBox(ctx, padX, bubY, bubbleW, bubH, is916 ? 42 : 34, "rgba(255, 253, 247, 0.96)", "#4e3a8f", 5);
  ctx.restore();

  // Fill tiny seam under speech tail
  ctx.fillStyle = "rgba(255, 253, 247, 0.98)";
  ctx.fillRect(tailX - 18, bubY - 1, 36, 8);

  // Floating Die-cut Rank Pill (top-left above bubble)
  const rankText = `${todayRank.rank}위 ${todayRank.titleKo} · ${todayRank.subtitleKo}`;
  ctx.save();
  ctx.font = `400 ${is916 ? 31 : 26}px ${f.jua}`;
  const rW = Math.min(bubbleW - 220, Math.ceil(ctx.measureText(rankText).width) + 56);
  const rH = is916 ? 56 : 46;
  const [gStart, gEnd] = u.resolveTailwindGradient(todayRank.pillBg, "#5e3db8", "#9b4dca");
  ctx.translate(padX + 18 + rW / 2, bubY - rH / 2 + 2);
  ctx.rotate((-2.5 * Math.PI) / 180);
  ctx.shadowColor = "rgba(42,20,76,0.28)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  const rGrad = ctx.createLinearGradient(-rW / 2, 0, rW / 2, 0);
  rGrad.addColorStop(0, gStart);
  rGrad.addColorStop(1, gEnd);
  u.fillRoundedBox(ctx, -rW / 2, -rH / 2, rW, rH, rH / 2, rGrad, "#ffffff", is916 ? 7 : 6);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(u.truncateSingleLine(ctx, rankText, rW - 36), 0, 2);
  ctx.restore();

  // Bubble Headline + Gaegu Handwritten Note
  let cy = bubY + bubPadTop;
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 400, f.jua, centerX, cy, "center");
  cy += usedH + gapHlDesc;
  ctx.fillStyle = "#5b4875";
  u.drawFittedLines(ctx, descFit, 700, f.gaegu, centerX, cy, "center");

  // 3 Tilted Die-Cut Mini Chips
  const chips = [
    { label: `길시 ${formatShortLuckyTime(liveToday.luckyTime)}`, bg: "#fff0f6", rot: -2, ink: "#9f2d5e" },
    { label: `방위 ${liveToday.luckyDirection}`, bg: "#f3ecff", rot: 1.5, ink: "#4e3a8f" },
    { label: formatShortLuckyColor(report.talisman.luckyColor), bg: "#fff8e6", rot: -1.5, ink: "#925b0c" },
  ];
  ctx.save();
  ctx.font = `400 ${is916 ? 25 : 21}px ${f.jua}`;
  const chipWidths = chips.map((c) => Math.ceil(ctx.measureText(c.label).width) + (is916 ? 44 : 36));
  const chipGap = 14;
  const totalChipsW = chipWidths.reduce((a, b) => a + b, 0) + chipGap * (chips.length - 1);
  let cx = centerX - totalChipsW / 2;
  chips.forEach((c, idx) => {
    const cw = chipWidths[idx];
    ctx.save();
    ctx.translate(cx + cw / 2, chipY + chipH / 2);
    ctx.rotate((c.rot * Math.PI) / 180);
    ctx.shadowColor = "rgba(34,20,58,0.22)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;
    u.fillRoundedBox(ctx, -cw / 2, -chipH / 2, cw, chipH, chipH / 2, c.bg, "#ffffff", is916 ? 5 : 4);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = c.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c.label, 0, 1);
    ctx.restore();
    cx += cw + chipGap;
  });
  ctx.restore();

  // Footer
  ctx.save();
  ctx.font = `400 ${is916 ? 23 : 20}px ${f.jua}`;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(FOOTER_BRAND, centerX, footY);
  ctx.restore();
}

// B. LUCKY — 지브리 감성 포스터 (박스 0개!)
function drawLuckyPoster({
  ctx,
  width,
  height,
  is916,
  fonts: rawFonts,
  heroImg,
  report,
  liveToday,
  todayStory,
  todayRank,
  u,
}: DrawLuckyFrameContext) {
  const f = resolveFonts(rawFonts);
  const centerX = width / 2;
  const contentW = width - (is916 ? 128 : 112);
  const gradeShort = todayStory.scoreGradeLabel.split("·")[0].trim();

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, { brightness: 0.84, fallbackBg: "#1c132c" });

  // Top & bottom smooth cinematic gradients (ZERO boxes!)
  const topScrim = ctx.createLinearGradient(0, 0, 0, is916 ? 260 : 200);
  topScrim.addColorStop(0, "rgba(24,14,42,0.54)");
  topScrim.addColorStop(1, "rgba(24,14,42,0)");
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, is916 ? 260 : 200);

  const botH = is916 ? 820 : 560;
  const botScrim = ctx.createLinearGradient(0, height - botH, 0, height);
  botScrim.addColorStop(0, "rgba(26,16,44,0)");
  botScrim.addColorStop(0.36, "rgba(26,16,44,0.46)");
  botScrim.addColorStop(0.76, "rgba(26,16,44,0.88)");
  botScrim.addColorStop(1, "rgba(22,13,38,0.97)");
  ctx.fillStyle = botScrim;
  ctx.fillRect(0, height - botH, width, botH);

  // Delicate Header
  const topY = is916 ? 62 : 42;
  const dateClean = todayStory.todayDateShort.replace(/\s*\([^)]*\)/, "");
  const headerStr = `${dateClean} · ${todayStory.todayGanZhiLabel}`;
  ctx.save();
  ctx.font = `400 ${is916 ? 25 : 22}px ${f.gowunDodum}`;
  const hw = ctx.measureText(headerStr).width;
  ctx.fillStyle = "rgba(255,243,214,0.65)";
  ctx.fillRect(centerX - hw / 2 - 92, topY + 12, 74, 1.5);
  ctx.fillRect(centerX + hw / 2 + 18, topY + 12, 74, 1.5);
  ctx.fillStyle = "#fff3d6";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(headerStr, centerX, topY);
  ctx.font = `700 ${is916 ? 21 : 18}px ${f.gowunBatang}`;
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.fillText("DALTO MOONLIGHT TALE", centerX, topY + (is916 ? 38 : 30));
  ctx.restore();

  // Bottom Pure Typography Layout (anchored upward from bottom)
  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 700,
    fontFamily: f.gowunBatang,
    baseFontSize: is916 ? 42 : 34,
    minFontSize: 26,
    lineHeightRatio: 1.34,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 400,
    fontFamily: f.gowunDodum,
    baseFontSize: is916 ? 29 : 24,
    minFontSize: 20,
    lineHeightRatio: 1.48,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padBot = is916 ? 56 : 36;
  const footH = is916 ? 28 : 24;
  const chipH = is916 ? 46 : 38;
  const g1 = is916 ? 22 : 14;
  const g2 = is916 ? 20 : 12;
  const titleH = is916 ? 94 : 74;
  const eyeH = is916 ? 32 : 26;

  const footY = height - padBot;
  const chipY = footY - footH - g1 - chipH;
  const descY = chipY - g2 - descFit.totalHeight;
  const hlY = descY - (is916 ? 12 : 8) - hlFit.totalHeight;
  const divY = hlY - g2;
  const titleY = divY - g2 - titleH;
  const eyeY = titleY - (is916 ? 20 : 12) - eyeH;

  // Eyebrow
  ctx.save();
  ctx.font = `400 ${is916 ? 27 : 23}px ${f.gowunDodum}`;
  ctx.fillStyle = "#f7d78c";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(`오늘의 신분 · ${todayRank.rank}위 · ${gradeShort}`, centerX, eyeY);

  // Big Poetic Title + Score
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  ctx.font = `700 ${is916 ? 90 : 72}px ${f.gowunBatang}`;
  const tW = ctx.measureText(todayRank.titleKo).width;
  const scoreTxt = `${todayStory.score}점`;
  ctx.font = `700 ${is916 ? 50 : 40}px ${f.gowunBatang}`;
  const sW = ctx.measureText(scoreTxt).width;
  const gapTS = 18;
  const startX = centerX - (tW + gapTS + sW) / 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.font = `700 ${is916 ? 90 : 72}px ${f.gowunBatang}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(todayRank.titleKo, startX, titleY + titleH);
  ctx.font = `700 ${is916 ? 50 : 40}px ${f.gowunBatang}`;
  ctx.fillStyle = "#fde68a";
  ctx.fillText(scoreTxt, startX + tW + gapTS, titleY + titleH - 6);
  ctx.restore();

  // Thin moon gold divider
  const divGrad = ctx.createLinearGradient(centerX - 60, 0, centerX + 60, 0);
  divGrad.addColorStop(0, "rgba(247,215,140,0)");
  divGrad.addColorStop(0.5, "rgba(247,215,140,0.85)");
  divGrad.addColorStop(1, "rgba(247,215,140,0)");
  ctx.fillStyle = divGrad;
  ctx.fillRect(centerX - 60, divY, 120, 2);

  // Subtitle Reading
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#fff6db";
  u.drawFittedLines(ctx, hlFit, 700, f.gowunBatang, centerX, hlY, "center");
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255,250,242,0.88)";
  u.drawFittedLines(ctx, descFit, 400, f.gowunDodum, centerX, descY, "center");
  ctx.restore();

  // Whisper Translucent Pills
  const chips = [
    `길시 ${formatShortLuckyTime(liveToday.luckyTime)}`,
    `방위 ${liveToday.luckyDirection}`,
    formatShortLuckyColor(report.talisman.luckyColor),
  ];
  ctx.save();
  ctx.font = `400 ${is916 ? 23 : 20}px ${f.gowunDodum}`;
  const cWidths = chips.map((c) => Math.ceil(ctx.measureText(c).width) + (is916 ? 44 : 36));
  const cGap = 14;
  let cx = centerX - (cWidths.reduce((a, b) => a + b, 0) + cGap * (chips.length - 1)) / 2;
  chips.forEach((c, idx) => {
    const cw = cWidths[idx];
    u.fillRoundedBox(ctx, cx, chipY, cw, chipH, chipH / 2, "rgba(255,255,255,0.11)", "rgba(247,215,140,0.42)", 1.5);
    ctx.fillStyle = "#fff5dc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c, cx + cw / 2, chipY + chipH / 2 + 1);
    cx += cw + cGap;
  });

  ctx.font = `700 ${is916 ? 23 : 20}px ${f.gowunBatang}`;
  ctx.fillStyle = "rgba(255,243,214,0.68)";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(FOOTER_BRAND, centerX, footY);
  ctx.restore();
}

// C. LUCKY — 동양화 낙관 & 한지 띠지 (book-obi)
function drawLuckySealObi({
  ctx,
  width,
  height,
  is916,
  fonts: rawFonts,
  heroImg,
  report,
  liveToday,
  todayStory,
  todayRank,
  u,
}: DrawLuckyFrameContext) {
  const f = resolveFonts(rawFonts);
  const padX = is916 ? 62 : 52;
  const contentW = width - padX * 2;
  const { monthText, dayText, hanjaGanZhi } = parseKoreanDateParts(
    todayStory.todayDateShort,
    todayStory.todayGanZhiLabel
  );
  const sealLabel = resolveLuckSealText(todayStory.score);
  const gradeShort = todayStory.scoreGradeLabel.split("·")[0].trim();

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, { fallbackBg: "#261b30" });
  drawOrientalCorners(ctx, width, height, is916 ? 54 : 44, "rgba(255,234,185,0.88)");

  // TOP LEFT: Vertical Cream Hanji Bookmark Strip
  const topY = is916 ? 62 : 42;
  const bmW = is916 ? 78 : 66;
  const bmH = is916 ? 196 : 158;
  ctx.save();
  ctx.shadowColor = "rgba(32,18,12,0.22)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  u.fillRoundedBox(ctx, padX, topY, bmW, bmH, 14, "rgba(255,250,240,0.90)", "#d4a359", 2.5);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  const bmCx = padX + bmW / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${is916 ? 26 : 22}px ${f.yeonSung}`;
  ctx.fillStyle = "#9f2d5e";
  ctx.fillText("달토", bmCx, topY + bmH * 0.16);
  ctx.fillStyle = "#d4a359";
  ctx.fillRect(bmCx - 12, topY + bmH * 0.27, 24, 1.5);
  ctx.font = `700 ${is916 ? 24 : 20}px ${f.gowunBatang}`;
  ctx.fillStyle = "#2b2038";
  ctx.fillText(monthText, bmCx, topY + bmH * 0.44);
  ctx.fillText(dayText, bmCx, topY + bmH * 0.64);
  ctx.font = `700 ${is916 ? 22 : 19}px ${f.gowunBatang}`;
  ctx.fillStyle = "#78583c";
  ctx.fillText(hanjaGanZhi, bmCx, topY + bmH * 0.84);
  ctx.restore();

  // TOP RIGHT: Vermilion Artist Stamp
  const stSize = is916 ? 138 : 114;
  drawVermilionStamp(
    ctx,
    width - padX - stSize / 2,
    topY + stSize / 2,
    stSize,
    (4 * Math.PI) / 180,
    `길운·${todayRank.rank}위`,
    String(todayStory.score),
    f.yeonSung,
    is916 ? 56 : 44,
    is916 ? 24 : 20,
    u
  );

  // BOTTOM: Slim Translucent Hanji Book-Obi (띠지) floating above bottom edge
  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 700,
    fontFamily: f.gowunBatang,
    baseFontSize: is916 ? 39 : 33,
    minFontSize: 25,
    lineHeightRatio: 1.32,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 400,
    fontFamily: f.gowunDodum,
    baseFontSize: is916 ? 27 : 23,
    minFontSize: 20,
    lineHeightRatio: 1.46,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const obiPadTop = is916 ? 30 : 22;
  const obiPadBot = is916 ? 28 : 20;
  const headerH = is916 ? 64 : 52;
  const gap1 = is916 ? 14 : 10;
  const footBarH = is916 ? 42 : 34;
  const obiH = obiPadTop + headerH + gap1 + hlFit.totalHeight + gap1 + descFit.totalHeight + gap1 + footBarH + obiPadBot;
  const obiY = height - (is916 ? 72 : 48) - obiH;

  const goldLine = ctx.createLinearGradient(0, 0, width, 0);
  goldLine.addColorStop(0, "rgba(212,163,89,0.25)");
  goldLine.addColorStop(0.5, "#e5be75");
  goldLine.addColorStop(1, "rgba(212,163,89,0.25)");
  ctx.fillStyle = "rgba(255, 250, 241, 0.87)";
  ctx.fillRect(0, obiY, width, obiH);
  ctx.fillStyle = goldLine;
  ctx.fillRect(0, obiY - 4, width, 4);
  ctx.fillRect(0, obiY + obiH, width, 4);

  let y = obiY + obiPadTop;
  // Brush Title + Subtitle + Red Seal Box
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${is916 ? 60 : 48}px ${f.yeonSung}`;
  ctx.fillStyle = "#261e3c";
  ctx.fillText(todayRank.titleKo, padX, y + headerH / 2);
  const titleW = ctx.measureText(todayRank.titleKo).width;
  ctx.font = `700 ${is916 ? 26 : 22}px ${f.gowunBatang}`;
  ctx.fillStyle = "#925b0c";
  ctx.fillText(`${todayRank.subtitleKo} · ${gradeShort}`, padX + titleW + 14, y + headerH / 2 + 6);

  ctx.font = `700 ${is916 ? 24 : 20}px ${f.gowunBatang}`;
  const slW = Math.ceil(ctx.measureText(sealLabel).width) + (is916 ? 36 : 28);
  const slH = is916 ? 44 : 36;
  u.fillRoundedBox(ctx, width - padX - slW, y + (headerH - slH) / 2, slW, slH, 10, "rgba(0,0,0,0)", "#b5384a", 2.5);
  ctx.fillStyle = "#b5384a";
  ctx.textAlign = "center";
  ctx.fillText(sealLabel, width - padX - slW / 2, y + headerH / 2 + 1);
  ctx.restore();

  y += headerH + gap1;
  ctx.fillStyle = "#261e3c";
  const usedH = u.drawFittedLines(ctx, hlFit, 700, f.gowunBatang, padX, y, "left");
  y += usedH + gap1;
  ctx.fillStyle = "#4c435e";
  const usedD = u.drawFittedLines(ctx, descFit, 400, f.gowunDodum, padX, y, "left");
  y += usedD + gap1;

  // Obi Bottom Whisper Bar
  ctx.fillStyle = "rgba(180,140,86,0.38)";
  ctx.fillRect(padX, y, contentW, 1.5);
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = `400 ${is916 ? 23 : 20}px ${f.gowunDodum}`;
  ctx.fillStyle = "#78583c";
  ctx.textAlign = "left";
  ctx.fillText(
    u.truncateSingleLine(
      ctx,
      `길시 ${formatShortLuckyTime(liveToday.luckyTime)} · 방위 ${liveToday.luckyDirection} · ${formatShortLuckyColor(report.talisman.luckyColor)}`,
      contentW - 160
    ),
    padX,
    y + footBarH * 0.62
  );
  ctx.font = `400 ${is916 ? 26 : 22}px ${f.yeonSung}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText("달토사주", width - padX, y + footBarH * 0.62);
  ctx.restore();
}

// D. LUCKY — 투명 아크릴 키링 포카 (히든 전용)
function drawLuckyAcrylic({
  ctx,
  width,
  height,
  is916,
  fonts: rawFonts,
  heroImg,
  report,
  liveToday,
  todayStory,
  todayRank,
  variantId,
  u,
}: DrawLuckyFrameContext) {
  const f = resolveFonts(rawFonts);
  const centerX = width / 2;
  const padX = is916 ? 46 : 38;
  const variantMeta = LUCKY_RANK_VARIANT_META[variantId];
  const gradeShort = todayStory.scoreGradeLabel.split("·")[0].trim();

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, { fallbackBg: "#1f1538" });
  drawAcrylicShellDecor(ctx, width, height, is916, "rgba(216,180,254,0.14)", u);

  // Soft violet bottom prism depth behind sheer widgets
  const botH = is916 ? 680 : 470;
  const botGrad = ctx.createLinearGradient(0, height - botH, 0, height);
  botGrad.addColorStop(0, "rgba(35,20,66,0)");
  botGrad.addColorStop(0.58, "rgba(35,20,66,0.52)");
  botGrad.addColorStop(1, "rgba(35,20,66,0.80)");
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, height - botH, width, botH);

  // TOP: Translucent Pills under keyring eyelet
  const pillY = (is916 ? 34 : 24) + (is916 ? 42 : 34) + (is916 ? 14 : 10);
  const pillH = is916 ? 50 : 42;
  const dateClean = todayStory.todayDateShort.replace(/\s*\([^)]*\)/, "");
  const leftPill = `${dateClean} · #${variantId} ${variantMeta?.label ?? "히든"}`;
  const rightPill = `NO.${String(todayRank.rank).padStart(2, "0")} ${todayRank.titleKo}`;
  ctx.save();
  ctx.font = `400 ${is916 ? 25 : 21}px ${f.jua}`;
  const lpW = Math.ceil(ctx.measureText(leftPill).width) + 46;
  const rpW = Math.ceil(ctx.measureText(rightPill).width) + 46;
  u.fillRoundedBox(ctx, padX, pillY, lpW, pillH, pillH / 2, "rgba(28,18,52,0.46)", "rgba(255,255,255,0.58)", 2);
  u.fillRoundedBox(ctx, width - padX - rpW, pillY, rpW, pillH, pillH / 2, "rgba(255,255,255,0.26)", "rgba(255,255,255,0.75)", 2);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(leftPill, padX + lpW / 2, pillY + pillH / 2 + 1);
  ctx.fillText(rightPill, width - padX - rpW / 2, pillY + pillH / 2 + 1);
  ctx.restore();

  // BOTTOM: Separated Sheer Glass Widgets
  const orbSize = is916 ? 158 : 132;
  const gapRow = 16;
  const bubW = width - padX * 2 - orbSize - gapRow;
  const bubInnerW = bubW - 60;

  const hlFit = fitBalancedCanvasText(ctx, `“${todayRank.moodHeadline}”`, {
    fontWeight: 400,
    fontFamily: f.jua,
    baseFontSize: is916 ? 37 : 31,
    minFontSize: 24,
    lineHeightRatio: 1.24,
    maxWidth: bubInnerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, todayRank.moodDesc, {
    fontWeight: 400,
    fontFamily: f.gowunDodum,
    baseFontSize: is916 ? 25 : 21,
    minFontSize: 19,
    lineHeightRatio: 1.4,
    maxWidth: bubInnerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padBot = is916 ? 48 : 32;
  const footH = is916 ? 26 : 22;
  const widH = is916 ? 88 : 70;
  const gapV = is916 ? 16 : 12;
  const row1H = Math.max(orbSize, (is916 ? 48 : 36) + hlFit.totalHeight + 8 + descFit.totalHeight);

  const footY = height - padBot;
  const widY = footY - footH - gapV - widH;
  const row1Y = widY - gapV - row1H;

  // Gradient Score Orb Widget
  const orbGrad = ctx.createLinearGradient(padX, row1Y, padX + orbSize, row1Y + row1H);
  orbGrad.addColorStop(0, "rgba(168,85,247,0.72)");
  orbGrad.addColorStop(1, "rgba(236,72,153,0.72)");
  u.fillRoundedBox(ctx, padX, row1Y, orbSize, row1H, is916 ? 40 : 32, orbGrad, "rgba(255,255,255,0.82)", 3);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${is916 ? 66 : 54}px ${f.jua}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(String(todayStory.score), padX + orbSize / 2, row1Y + row1H * 0.44);
  ctx.font = `400 ${is916 ? 21 : 18}px ${f.gowunDodum}`;
  ctx.fillStyle = "#fff0f8";
  ctx.fillText(`점 · ${gradeShort}`, padX + orbSize / 2, row1Y + row1H * 0.78);
  ctx.restore();

  // Sheer Glass Headline Bubble
  const bubX = padX + orbSize + gapRow;
  u.fillRoundedBox(ctx, bubX, row1Y, bubW, row1H, is916 ? 38 : 30, "rgba(255,255,255,0.22)", "rgba(255,255,255,0.64)", 2.5);
  const textBlockH = hlFit.totalHeight + 8 + descFit.totalHeight;
  let ty = row1Y + (row1H - textBlockH) / 2;
  ctx.save();
  ctx.shadowColor = "rgba(24,10,48,0.45)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#ffffff";
  const usedH = u.drawFittedLines(ctx, hlFit, 400, f.jua, bubX + 30, ty, "left");
  ctx.shadowBlur = 0;
  ty += usedH + 8;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  u.drawFittedLines(ctx, descFit, 400, f.gowunDodum, bubX + 30, ty, "left");
  ctx.restore();

  // 3 Dark Frosted Mini Widgets
  const widgets = [
    { k: "행운 길시", v: formatShortLuckyTime(liveToday.luckyTime) },
    { k: "행운 방위", v: liveToday.luckyDirection },
    { k: "행운 컬러", v: formatShortLuckyColor(report.talisman.luckyColor) },
  ];
  const widGap = 12;
  const widW = (width - padX * 2 - widGap * 2) / 3;
  widgets.forEach((w, idx) => {
    const wx = padX + idx * (widW + widGap);
    u.fillRoundedBox(ctx, wx, widY, widW, widH, is916 ? 26 : 22, "rgba(24,15,48,0.46)", "rgba(255,255,255,0.46)", 2);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `400 ${is916 ? 19 : 17}px ${f.gowunDodum}`;
    ctx.fillStyle = "#f9a8d4";
    ctx.fillText(w.k, wx + widW / 2, widY + widH * 0.32);
    ctx.font = `400 ${is916 ? 24 : 20}px ${f.jua}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(u.truncateSingleLine(ctx, w.v, widW - 22), wx + widW / 2, widY + widH * 0.68);
    ctx.restore();
  });

  ctx.save();
  ctx.font = `400 ${is916 ? 22 : 19}px ${f.jua}`;
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText("daltosaju.com · CLEAR ACRYLIC EDITION", centerX, footY);
  ctx.restore();
}

// =========================================================================
// 4 SAJU FRAMES:
//   personalColor -> A. 다꾸 사주 스티커 & 말풍선
//   dreamCover    -> B. 물상 감성 포스터 (박스 0개)
//   passport      -> C. 명리 낙관 & 한지 띠지
//   opalHidden    -> D. 오팔 아크릴 키링 포카 (히든 전용)
// =========================================================================

// A. SAJU — 다꾸 사주 스티커 & 말풍선
function drawSajuSticker({
  ctx,
  width,
  height,
  is916,
  fonts: rawFonts,
  heroImg,
  report,
  nature,
  stemVisual,
  cleanHeadline,
  u,
}: DrawSajuFrameContext) {
  const f = resolveFonts(rawFonts);
  const centerX = width / 2;
  const padX = is916 ? 44 : 38;
  const theme = ELEMENT_CARD_THEME[stemVisual.element];
  const tierShort = report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR · 상위 3%";
  const tierTop = tierShort.split("·")[0]?.trim() || "SSR";
  const tierBot = tierShort.split("·")[1]?.trim() || "상위 3%";

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, { fallbackBg: theme.darkBg });

  const mistH = is916 ? 660 : 460;
  const mist = ctx.createLinearGradient(0, height - mistH, 0, height);
  mist.addColorStop(0, `rgba(${theme.duskRgb},0)`);
  mist.addColorStop(0.55, `rgba(${theme.duskRgb},0.36)`);
  mist.addColorStop(1, `rgba(${theme.duskRgb},0.64)`);
  ctx.fillStyle = mist;
  ctx.fillRect(0, height - mistH, width, mistH);

  // TOP: Die-cut Stem Sticker + Gold Rarity Badge
  const topY = is916 ? 50 : 34;
  const stemLabel = `${stemVisual.stemLabelKo}(${stemVisual.stemHanja}) · ${stemVisual.themeLabel}`;
  ctx.save();
  ctx.font = `400 ${is916 ? 32 : 27}px ${f.jua}`;
  const sW = Math.ceil(ctx.measureText(stemLabel).width) + 56;
  const sH = is916 ? 62 : 50;
  ctx.translate(padX + sW / 2, topY + sH / 2);
  ctx.rotate((-3 * Math.PI) / 180);
  ctx.shadowColor = "rgba(16,32,26,0.26)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  u.fillRoundedBox(ctx, -sW / 2, -sH / 2, sW, sH, sH / 2, theme.softChipBg, "#ffffff", is916 ? 6 : 5);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = theme.deepInk;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(stemLabel, 0, 2);
  ctx.restore();

  const bW = is916 ? 164 : 136;
  const bH = is916 ? 88 : 74;
  ctx.save();
  ctx.translate(width - padX - bW / 2, topY + bH / 2);
  ctx.rotate((5 * Math.PI) / 180);
  ctx.shadowColor = "rgba(42,26,10,0.28)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 12;
  const gGrad = ctx.createLinearGradient(-bW / 2, -bH / 2, bW / 2, bH / 2);
  gGrad.addColorStop(0, "#fde68a");
  gGrad.addColorStop(1, "#f59e0b");
  u.fillRoundedBox(ctx, -bW / 2, -bH / 2, bW, bH, 26, gGrad, "#ffffff", is916 ? 7 : 6);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${is916 ? 20 : 17}px ${f.jua}`;
  ctx.fillStyle = "#78350f";
  ctx.fillText(tierTop, 0, -bH * 0.22);
  ctx.font = `400 ${is916 ? 34 : 28}px ${f.jua}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(tierBot, 0, bH * 0.16);
  ctx.restore();

  // BOTTOM: Speech Bubble + 4 Tilted Pillar Stickers
  const bubbleW = width - padX * 2;
  const bubbleInnerW = bubbleW - 76;
  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 400,
    fontFamily: f.jua,
    baseFontSize: is916 ? 43 : 37,
    minFontSize: 28,
    lineHeightRatio: 1.24,
    maxWidth: bubbleInnerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, nature.metaphorDesc, {
    fontWeight: 700,
    fontFamily: f.gaegu,
    baseFontSize: is916 ? 34 : 29,
    minFontSize: 22,
    lineHeightRatio: 1.28,
    maxWidth: bubbleInnerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padBot = is916 ? 42 : 30;
  const footH = is916 ? 28 : 24;
  const pilH = is916 ? 104 : 84;
  const gapV = is916 ? 18 : 12;
  const bubPadTop = is916 ? 28 : 20;
  const bubPadBot = is916 ? 24 : 16;
  const gapHlDesc = is916 ? 8 : 5;
  const bubH = bubPadTop + hlFit.totalHeight + gapHlDesc + descFit.totalHeight + bubPadBot;

  const footY = height - padBot;
  const pilY = footY - footH - gapV - pilH;
  const bubY = pilY - gapV - bubH;

  const tailX = centerX + 60;
  drawSpeechTail(ctx, tailX, bubY, is916 ? 46 : 38, is916 ? 28 : 22, "#fffef8", theme.accentHex);

  ctx.save();
  ctx.shadowColor = `rgba(${theme.duskRgb}, 0.36)`;
  ctx.shadowOffsetX = 8;
  ctx.shadowOffsetY = 10;
  u.fillRoundedBox(ctx, padX, bubY, bubbleW, bubH, is916 ? 42 : 34, "rgba(255,254,248,0.96)", theme.accentHex, 5);
  ctx.restore();
  ctx.fillStyle = "rgba(255,254,248,0.98)";
  ctx.fillRect(tailX - 18, bubY - 1, 36, 8);

  let cy = bubY + bubPadTop;
  ctx.fillStyle = theme.deepInk;
  const usedH = u.drawFittedLines(ctx, hlFit, 400, f.jua, centerX, cy, "center");
  cy += usedH + gapHlDesc;
  ctx.fillStyle = "#3d4652";
  u.drawFittedLines(ctx, descFit, 700, f.gaegu, centerX, cy, "center");

  // 4 Tilted Die-Cut Pillar Stickers
  const pillars = report.pillars.slice(0, 4);
  const pilGap = is916 ? 16 : 12;
  const pilW = (bubbleW - pilGap * 3) / 4;
  const rots = [-3, 2, -1.5, 3];
  pillars.forEach((p, idx) => {
    const st = PILLAR_STICKER_STYLES[p.stemElement];
    const isMe = p.label === "일주";
    const px = padX + idx * (pilW + pilGap);
    ctx.save();
    ctx.translate(px + pilW / 2, pilY + pilH / 2);
    ctx.rotate(((rots[idx] ?? 0) * Math.PI) / 180);
    ctx.shadowColor = "rgba(16,24,32,0.28)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 10;
    u.fillRoundedBox(ctx, -pilW / 2, -pilH / 2, pilW, pilH, is916 ? 26 : 22, st.bg, isMe ? "#fde047" : "#ffffff", is916 ? 6 : 5);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `400 ${is916 ? 21 : 18}px ${f.jua}`;
    ctx.fillStyle = st.ink;
    ctx.fillText(`${p.label}${isMe ? " ★" : ""}`, 0, -pilH * 0.22);
    ctx.font = `700 ${is916 ? 40 : 32}px ${f.gowunBatang}`;
    ctx.fillText(p.hanja, 0, pilH * 0.16);
    ctx.restore();
  });

  ctx.save();
  ctx.font = `400 ${is916 ? 23 : 20}px ${f.jua}`;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(
    `개운 컬러 ${formatShortLuckyColor(nature.missingColorShort)} · 행운숫자 ${nature.missingNumbers} · daltosaju.com`,
    centerX,
    footY
  );
  ctx.restore();
}

// B. SAJU — 물상 감성 포스터 (박스 0개!)
function drawSajuPoster({
  ctx,
  width,
  height,
  is916,
  fonts: rawFonts,
  heroImg,
  report,
  nature,
  stemVisual,
  cleanHeadline,
  u,
}: DrawSajuFrameContext) {
  const f = resolveFonts(rawFonts);
  const centerX = width / 2;
  const contentW = width - (is916 ? 128 : 112);
  const theme = ELEMENT_CARD_THEME[stemVisual.element];
  const stemMeta = getStemEditorialMeta(report.dayMasterHanja);
  const tierShort = report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR · 상위 3%";

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, { brightness: 0.84, fallbackBg: theme.darkBg });

  const topScrim = ctx.createLinearGradient(0, 0, 0, is916 ? 260 : 200);
  topScrim.addColorStop(0, `rgba(${theme.duskRgb},0.54)`);
  topScrim.addColorStop(1, `rgba(${theme.duskRgb},0)`);
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, is916 ? 260 : 200);

  const botH = is916 ? 830 : 580;
  const botScrim = ctx.createLinearGradient(0, height - botH, 0, height);
  botScrim.addColorStop(0, `rgba(${theme.duskRgb},0)`);
  botScrim.addColorStop(0.34, `rgba(${theme.duskRgb},0.48)`);
  botScrim.addColorStop(0.76, `rgba(${theme.duskRgb},0.90)`);
  botScrim.addColorStop(1, `rgba(${theme.duskRgb},0.97)`);
  ctx.fillStyle = botScrim;
  ctx.fillRect(0, height - botH, width, botH);

  // Delicate Header
  const topY = is916 ? 58 : 38;
  const headStr = `NO.${stemMeta.stemNo} · ${stemVisual.stemLabelKo}(${stemVisual.stemHanja}${stemMeta.elementHanja}) · ${tierShort}`;
  ctx.save();
  ctx.font = `400 ${is916 ? 24 : 21}px ${f.gowunDodum}`;
  const hw = ctx.measureText(headStr).width;
  ctx.fillStyle = theme.lightBorder;
  ctx.fillRect(centerX - hw / 2 - 86, topY + 12, 70, 1.5);
  ctx.fillRect(centerX + hw / 2 + 16, topY + 12, 70, 1.5);
  ctx.fillStyle = theme.lightText;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(headStr, centerX, topY);
  ctx.font = `700 ${is916 ? 21 : 18}px ${f.gowunBatang}`;
  ctx.fillStyle = "rgba(255,255,255,0.74)";
  ctx.fillText(`${stemMeta.editorialTitle} · 사주 물상 도감`, centerX, topY + (is916 ? 38 : 30));
  ctx.restore();

  // Bottom Pure Typography
  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 700,
    fontFamily: f.gowunBatang,
    baseFontSize: is916 ? 40 : 33,
    minFontSize: 26,
    lineHeightRatio: 1.32,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, nature.metaphorDesc, {
    fontWeight: 400,
    fontFamily: f.gowunDodum,
    baseFontSize: is916 ? 28 : 23,
    minFontSize: 20,
    lineHeightRatio: 1.48,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padBot = is916 ? 56 : 36;
  const footH = is916 ? 28 : 24;
  const chipH = is916 ? 46 : 38;
  const g1 = is916 ? 20 : 12;
  const g2 = is916 ? 18 : 11;
  const pilRowH = is916 ? 68 : 56;
  const titleH = is916 ? 90 : 72;

  const footY = height - padBot;
  const chipY = footY - footH - g1 - chipH;
  const descY = chipY - g2 - descFit.totalHeight;
  const hlY = descY - (is916 ? 10 : 6) - hlFit.totalHeight;
  const divY = hlY - g2;
  const pilY = divY - g2 - pilRowH;
  const titleY = pilY - g2 - titleH;

  // Big Poetic Title
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  ctx.font = `700 ${is916 ? 88 : 70}px ${f.gowunBatang}`;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(stemVisual.themeLabel, centerX, titleY + titleH);
  ctx.restore();

  // Inline 4-Pillar Calligraphy
  const pillars = report.pillars.slice(0, 4);
  const colStep = is916 ? 132 : 114;
  const startPx = centerX - (colStep * 3) / 2;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  pillars.forEach((p, idx) => {
    const isMe = p.label === "일주";
    const px = startPx + idx * colStep;
    ctx.font = `400 ${is916 ? 20 : 18}px ${f.gowunDodum}`;
    ctx.fillStyle = isMe ? "#fde68a" : "rgba(255,255,255,0.68)";
    ctx.fillText(`${p.label}${isMe ? " ★" : ""}`, px, pilY);
    ctx.font = `700 ${is916 ? 38 : 32}px ${f.gowunBatang}`;
    ctx.fillStyle = isMe ? theme.lightText : "#ffffff";
    ctx.fillText(p.hanja, px, pilY + (is916 ? 28 : 24));
  });
  ctx.restore();

  // Thin Divider
  const dGrad = ctx.createLinearGradient(centerX - 60, 0, centerX + 60, 0);
  dGrad.addColorStop(0, "rgba(255,255,255,0)");
  dGrad.addColorStop(0.5, theme.lightText);
  dGrad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = dGrad;
  ctx.fillRect(centerX - 60, divY, 120, 2);

  // Subtitle Reading
  ctx.fillStyle = theme.lightText;
  u.drawFittedLines(ctx, hlFit, 700, f.gowunBatang, centerX, hlY, "center");
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  u.drawFittedLines(ctx, descFit, 400, f.gowunDodum, centerX, descY, "center");

  // Whisper Chips
  const chips = [
    nature.dominantSummary,
    `${nature.missingNameKo} ${nature.missingPct}% 보완`,
    `개운 ${formatShortLuckyColor(nature.missingColorShort)} · ${nature.missingNumbers}`,
  ];
  ctx.save();
  ctx.font = `400 ${is916 ? 23 : 20}px ${f.gowunDodum}`;
  const cWidths = chips.map((c) => Math.ceil(ctx.measureText(c).width) + (is916 ? 44 : 36));
  const cGap = 14;
  let cx = centerX - (cWidths.reduce((a, b) => a + b, 0) + cGap * (chips.length - 1)) / 2;
  chips.forEach((c, idx) => {
    const cw = cWidths[idx];
    u.fillRoundedBox(ctx, cx, chipY, cw, chipH, chipH / 2, "rgba(255,255,255,0.11)", theme.lightBorder, 1.5);
    ctx.fillStyle = theme.lightText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c, cx + cw / 2, chipY + chipH / 2 + 1);
    cx += cw + cGap;
  });

  ctx.font = `700 ${is916 ? 23 : 20}px ${f.gowunBatang}`;
  ctx.fillStyle = "rgba(255,255,255,0.68)";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(FOOTER_BRAND, centerX, footY);
  ctx.restore();
}

// C. SAJU — 명리 낙관 & 한지 띠지 (book-obi)
function drawSajuSealObi({
  ctx,
  width,
  height,
  is916,
  fonts: rawFonts,
  heroImg,
  report,
  nature,
  stemVisual,
  cleanHeadline,
  u,
}: DrawSajuFrameContext) {
  const f = resolveFonts(rawFonts);
  const padX = is916 ? 62 : 52;
  const contentW = width - padX * 2;
  const theme = ELEMENT_CARD_THEME[stemVisual.element];
  const stemMeta = getStemEditorialMeta(report.dayMasterHanja);
  const tierShort = report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR · 상위 3%";
  const tierPercent = tierShort.split("·")[1]?.trim() || tierShort;

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, { fallbackBg: theme.darkBg });
  drawOrientalCorners(ctx, width, height, is916 ? 54 : 44, theme.lightText);

  // TOP LEFT: Vertical Hanja Bookmark
  const topY = is916 ? 62 : 42;
  const bmW = is916 ? 78 : 66;
  const bmH = is916 ? 176 : 144;
  ctx.save();
  ctx.shadowColor = "rgba(16,24,20,0.22)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  u.fillRoundedBox(ctx, padX, topY, bmW, bmH, 14, "rgba(252,254,250,0.90)", theme.accentHex, 2.5);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  const bmCx = padX + bmW / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${is916 ? 26 : 22}px ${f.yeonSung}`;
  ctx.fillStyle = theme.accentHex;
  ctx.fillText("물상", bmCx, topY + bmH * 0.19);
  ctx.fillStyle = theme.accentHex;
  ctx.fillRect(bmCx - 12, topY + bmH * 0.32, 24, 1.5);
  ctx.font = `700 ${is916 ? 32 : 26}px ${f.gowunBatang}`;
  ctx.fillStyle = theme.deepInk;
  ctx.fillText(stemVisual.stemHanja, bmCx, topY + bmH * 0.54);
  ctx.fillText(stemMeta.elementHanja, bmCx, topY + bmH * 0.80);
  ctx.restore();

  // TOP RIGHT: Vermilion Stamp
  const stSize = is916 ? 136 : 112;
  drawVermilionStamp(
    ctx,
    width - padX - stSize / 2,
    topY + stSize / 2,
    stSize,
    (-4 * Math.PI) / 180,
    tierPercent,
    stemVisual.themeLabel,
    f.yeonSung,
    is916 ? 38 : 30,
    is916 ? 22 : 18,
    u
  );

  // BOTTOM: Slim Translucent Hanji Book-Obi (띠지)
  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 700,
    fontFamily: f.gowunBatang,
    baseFontSize: is916 ? 38 : 32,
    minFontSize: 24,
    lineHeightRatio: 1.32,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, nature.metaphorDesc, {
    fontWeight: 400,
    fontFamily: f.gowunDodum,
    baseFontSize: is916 ? 26 : 22,
    minFontSize: 19,
    lineHeightRatio: 1.46,
    maxWidth: contentW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const obiPadTop = is916 ? 28 : 20;
  const obiPadBot = is916 ? 26 : 18;
  const headerH = is916 ? 60 : 48;
  const gap1 = is916 ? 14 : 10;
  const footBarH = is916 ? 40 : 34;
  const obiH = obiPadTop + headerH + gap1 + hlFit.totalHeight + gap1 + descFit.totalHeight + gap1 + footBarH + obiPadBot;
  const obiY = height - (is916 ? 72 : 48) - obiH;

  const accLine = ctx.createLinearGradient(0, 0, width, 0);
  accLine.addColorStop(0, "rgba(255,255,255,0.2)");
  accLine.addColorStop(0.5, theme.dotHex);
  accLine.addColorStop(1, "rgba(255,255,255,0.2)");
  ctx.fillStyle = "rgba(252, 253, 248, 0.88)";
  ctx.fillRect(0, obiY, width, obiH);
  ctx.fillStyle = accLine;
  ctx.fillRect(0, obiY - 4, width, 4);
  ctx.fillRect(0, obiY + obiH, width, 4);

  let y = obiY + obiPadTop;
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${is916 ? 56 : 46}px ${f.yeonSung}`;
  ctx.fillStyle = theme.deepInk;
  ctx.fillText(`${stemVisual.stemLabelKo} · ${stemVisual.themeLabel}`, padX, y + headerH / 2);

  // Inline 4 Mini Hanja Seals on right
  const pillars = report.pillars.slice(0, 4);
  const sealW = is916 ? 76 : 64;
  const sealH = is916 ? 42 : 34;
  const sealGap = 8;
  let sx = width - padX - (sealW * 4 + sealGap * 3);
  pillars.forEach((p) => {
    const st = PILLAR_STICKER_STYLES[p.stemElement];
    const isMe = p.label === "일주";
    u.fillRoundedBox(ctx, sx, y + (headerH - sealH) / 2, sealW, sealH, 10, isMe ? theme.accentHex : st.bg);
    ctx.font = `700 ${is916 ? 25 : 21}px ${f.gowunBatang}`;
    ctx.fillStyle = isMe ? "#ffffff" : st.ink;
    ctx.textAlign = "center";
    ctx.fillText(p.hanja, sx + sealW / 2, y + headerH / 2 + 1);
    sx += sealW + sealGap;
  });
  ctx.restore();

  y += headerH + gap1;
  ctx.fillStyle = "#1d2432";
  const usedH = u.drawFittedLines(ctx, hlFit, 700, f.gowunBatang, padX, y, "left");
  y += usedH + gap1;
  ctx.fillStyle = "#3f4a56";
  const usedD = u.drawFittedLines(ctx, descFit, 400, f.gowunDodum, padX, y, "left");
  y += usedD + gap1;

  ctx.fillStyle = `rgba(${theme.duskRgb}, 0.22)`;
  ctx.fillRect(padX, y, contentW, 1.5);
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = `400 ${is916 ? 22 : 19}px ${f.gowunDodum}`;
  ctx.fillStyle = theme.accentHex;
  ctx.textAlign = "left";
  ctx.fillText(
    u.truncateSingleLine(
      ctx,
      `오행 ${nature.dominantSummary} · 보완 ${nature.missingNameKo} · 개운 ${formatShortLuckyColor(nature.missingColorShort)} · ${nature.missingNumbers}`,
      contentW - 150
    ),
    padX,
    y + footBarH * 0.62
  );
  ctx.font = `400 ${is916 ? 26 : 22}px ${f.yeonSung}`;
  ctx.fillStyle = "#4e3a8f";
  ctx.textAlign = "right";
  ctx.fillText("달토사주", width - padX, y + footBarH * 0.62);
  ctx.restore();
}

// D. SAJU — 오팔 투명 아크릴 키링 포카 (히든 전용)
function drawSajuAcrylic({
  ctx,
  width,
  height,
  is916,
  fonts: rawFonts,
  heroImg,
  report,
  nature,
  stemVisual,
  cleanHeadline,
  variantId,
  u,
}: DrawSajuFrameContext) {
  const f = resolveFonts(rawFonts);
  const centerX = width / 2;
  const padX = is916 ? 46 : 38;
  const theme = ELEMENT_CARD_THEME[stemVisual.element];
  const variantMeta = STEM_BG_VARIANT_META[variantId];

  drawFullBleedArtworkStage(ctx, heroImg, width, height, is916, u, { fallbackBg: theme.darkBg });
  drawAcrylicShellDecor(ctx, width, height, is916, theme.prismTint, u);

  const botH = is916 ? 700 : 480;
  const botGrad = ctx.createLinearGradient(0, height - botH, 0, height);
  botGrad.addColorStop(0, `rgba(${theme.duskRgb},0)`);
  botGrad.addColorStop(0.56, `rgba(${theme.duskRgb},0.52)`);
  botGrad.addColorStop(1, `rgba(${theme.duskRgb},0.82)`);
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, height - botH, width, botH);

  // TOP: Translucent Pills under keyring eyelet
  const pillY = (is916 ? 34 : 24) + (is916 ? 42 : 34) + (is916 ? 14 : 10);
  const pillH = is916 ? 50 : 42;
  const leftPill = `${stemVisual.stemLabelKo}(${stemVisual.stemHanja}) · ${stemVisual.themeLabel}`;
  const rightPill = `★ #${variantId} ${variantMeta?.label ?? "히든"}`;
  ctx.save();
  ctx.font = `400 ${is916 ? 25 : 21}px ${f.jua}`;
  const lpW = Math.ceil(ctx.measureText(leftPill).width) + 46;
  const rpW = Math.ceil(ctx.measureText(rightPill).width) + 46;
  u.fillRoundedBox(ctx, padX, pillY, lpW, pillH, pillH / 2, `rgba(${theme.duskRgb},0.50)`, theme.lightBorder, 2);
  u.fillRoundedBox(ctx, width - padX - rpW, pillY, rpW, pillH, pillH / 2, "rgba(255,255,255,0.26)", "rgba(255,255,255,0.74)", 2);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(leftPill, padX + lpW / 2, pillY + pillH / 2 + 1);
  ctx.fillText(rightPill, width - padX - rpW / 2, pillY + pillH / 2 + 1);
  ctx.restore();

  // BOTTOM: Translucent Headline Bubble + 4 Color-Dot Pillar Capsules
  const bubW = width - padX * 2;
  const bubInnerW = bubW - 72;
  const hlFit = fitBalancedCanvasText(ctx, `“${cleanHeadline}”`, {
    fontWeight: 400,
    fontFamily: f.jua,
    baseFontSize: is916 ? 40 : 33,
    minFontSize: 25,
    lineHeightRatio: 1.24,
    maxWidth: bubInnerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  const descFit = fitBalancedCanvasText(ctx, nature.metaphorDesc, {
    fontWeight: 400,
    fontFamily: f.gowunDodum,
    baseFontSize: is916 ? 26 : 22,
    minFontSize: 19,
    lineHeightRatio: 1.4,
    maxWidth: bubInnerW,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });

  const padBot = is916 ? 48 : 32;
  const footH = is916 ? 26 : 22;
  const pilH = is916 ? 98 : 80;
  const gapV = is916 ? 16 : 12;
  const bubPadV = is916 ? 24 : 18;
  const bubH = bubPadV * 2 + hlFit.totalHeight + 8 + descFit.totalHeight;

  const footY = height - padBot;
  const pilY = footY - footH - gapV - pilH;
  const bubY = pilY - gapV - bubH;

  u.fillRoundedBox(ctx, padX, bubY, bubW, bubH, is916 ? 38 : 30, "rgba(255,255,255,0.21)", "rgba(255,255,255,0.64)", 2.5);
  let ty = bubY + bubPadV;
  ctx.save();
  ctx.shadowColor = "rgba(10,20,30,0.5)";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#ffffff";
  const usedH = u.drawFittedLines(ctx, hlFit, 400, f.jua, centerX, ty, "center");
  ctx.shadowBlur = 0;
  ty += usedH + 8;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  u.drawFittedLines(ctx, descFit, 400, f.gowunDodum, centerX, ty, "center");
  ctx.restore();

  // 4 Floating Color-Dot Pillar Capsules
  const pillars = report.pillars.slice(0, 4);
  const pilGap = 12;
  const pilW = (bubW - pilGap * 3) / 4;
  pillars.forEach((p, idx) => {
    const st = PILLAR_STICKER_STYLES[p.stemElement];
    const isMe = p.label === "일주";
    const px = padX + idx * (pilW + pilGap);
    u.fillRoundedBox(
      ctx,
      px,
      pilY,
      pilW,
      pilH,
      is916 ? 26 : 22,
      isMe ? "rgba(255,255,255,0.30)" : `rgba(${theme.duskRgb},0.48)`,
      isMe ? theme.lightText : "rgba(255,255,255,0.44)",
      2.5
    );
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lbl = `${p.label}${isMe ? " ★" : ""}`;
    ctx.font = `400 ${is916 ? 19 : 17}px ${f.gowunDodum}`;
    const lw = ctx.measureText(lbl).width;
    ctx.beginPath();
    ctx.arc(px + pilW / 2 - lw / 2 - 10, pilY + pilH * 0.28, 5, 0, Math.PI * 2);
    ctx.fillStyle = st.dot;
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.fillText(lbl, px + pilW / 2 + 5, pilY + pilH * 0.28);
    ctx.font = `700 ${is916 ? 36 : 30}px ${f.gowunBatang}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(p.hanja, px + pilW / 2, pilY + pilH * 0.68);
    ctx.restore();
  });

  ctx.save();
  ctx.font = `400 ${is916 ? 22 : 19}px ${f.jua}`;
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(
    `보완 ${nature.missingNameKo} · 개운 ${formatShortLuckyColor(nature.missingColorShort)} · ${nature.missingNumbers} · daltosaju.com`,
    centerX,
    footY
  );
  ctx.restore();
}

export function drawLuckyCardFrame(c: DrawLuckyFrameContext) {
  switch (c.frame) {
    case "letter":
      return drawLuckyPoster(c);
    case "receipt":
      return drawLuckySealObi(c);
    case "wishcore":
      return drawLuckyAcrylic(c);
    case "aurora":
    default:
      return drawLuckySticker(c);
  }
}

export function drawSajuCardFrame(c: DrawSajuFrameContext) {
  switch (c.frame) {
    case "dreamCover":
      return drawSajuPoster(c);
    case "passport":
      return drawSajuSealObi(c);
    case "opalHidden":
      return drawSajuAcrylic(c);
    case "personalColor":
    default:
      return drawSajuSticker(c);
  }
}
