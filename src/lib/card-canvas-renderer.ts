import type { CardVariant } from "@/lib/card-collection";
import {
  drawLuckyCardFrame,
  drawSajuCardFrame,
} from "@/lib/card-canvas-frames";
import type { LuckyFrameId, SajuFrameId } from "@/lib/card-frames";
import { resolveStemVisual, type StemBgVariant } from "@/lib/elementVisuals";
import {
  getLuckyRankByScore,
  getLuckyRankImage,
  type LuckyRankVariant,
} from "@/lib/luckyRanks";
import { buildNatureStory, buildTodayCardStory } from "@/lib/nature-story";
import type { ResolvedDestinyMatch } from "@/lib/destiny-matches";
import type { ElementKey, SajuReport, TodayFortuneReport } from "@/lib/saju-types";
import {
  fitBalancedCanvasText,
  type FittedBalancedTextResult,
} from "@/lib/text-balance";

export interface RenderDaltoCardParams {
  kind: "today" | "saju";
  ratio: "9:16" | "4:5";
  variant: CardVariant;
  report: SajuReport;
  liveToday: TodayFortuneReport;
  fileName: string;
  imageSrc?: string;
  isStemScene?: boolean;
  luckyFrame?: LuckyFrameId;
  sajuFrame?: SajuFrameId;
  variantId?: number;
}

export interface RenderedCardResult {
  blob: Blob;
  dataUrl: string;
  file: File;
  fileName: string;
  width: number;
  height: number;
}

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

function drawFittedLines(
  ctx: CanvasRenderingContext2D,
  fitted: FittedBalancedTextResult,
  fontWeight: number,
  fontFamily: string,
  x: number,
  y: number,
  align: CanvasTextAlign = "center"
): number {
  ctx.save();
  ctx.font = `${fontWeight} ${fitted.fontSize}px ${fontFamily}`;
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  fitted.lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * fitted.lineHeight);
  });
  ctx.restore();
  return fitted.totalHeight;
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
  const fromHex = className.match(/from-\[(#[0-9a-fA-F]{3,8})\]/);
  const toHex = className.match(/to-\[(#[0-9a-fA-F]{3,8})\]/);
  const fromMatch = className.match(/from-([a-z]+-\d+)/);
  const toMatch = className.match(/to-([a-z]+-\d+)/);
  const start =
    fromHex?.[1] || (fromMatch && TAILWIND_HEX[fromMatch[1]]) || fallbackStart;
  const end =
    toHex?.[1] || (toMatch && TAILWIND_HEX[toMatch[1]]) || fallbackEnd;
  return [start, end];
}

export async function renderDaltoCardPng(
  params: RenderDaltoCardParams
): Promise<RenderedCardResult> {
  const {
    kind,
    ratio,
    report,
    liveToday,
    fileName,
    imageSrc,
    luckyFrame = "aurora",
    sajuFrame = "personalColor",
    variantId = 1,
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
  const nature = buildNatureStory(report);
  const todayStory = buildTodayCardStory(report, liveToday);
  const safeVariantId = Math.max(1, Math.min(12, Math.round(variantId)));
  const stemVisual = resolveStemVisual(
    report.dayMasterHanja,
    report.input.gender,
    safeVariantId as StemBgVariant
  );
  const todayRank = getLuckyRankByScore(todayStory.score);
  const cleanSajuHeadline = nature.cardHeadline.replace(/\s*팔자$/u, "");

  const cardRadius = 88;
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, width, height, cardRadius);
  ctx.clip();

  const heroSrc =
    imageSrc ||
    (kind === "today"
      ? getLuckyRankImage(
          todayRank,
          safeVariantId as LuckyRankVariant,
          report.input.gender
        )
      : stemVisual.bgImage);
  const heroImg = await loadImageElement(heroSrc);

  const is916 = ratio === "9:16";
  const u = {
    drawRoundedRectPath,
    fillRoundedBox,
    drawImageCoverAnchored,
    truncateSingleLine,
    drawFittedLines,
    resolveTailwindGradient,
  };

  if (kind === "today") {
    drawLuckyCardFrame({
      ctx,
      width,
      height,
      is916,
      frame: luckyFrame,
      fonts,
      heroImg,
      report,
      liveToday,
      todayStory,
      todayRank,
      variantId: safeVariantId as LuckyRankVariant,
      u,
    });
  } else {
    drawSajuCardFrame({
      ctx,
      width,
      height,
      is916,
      frame: sajuFrame,
      fonts,
      heroImg,
      report,
      nature,
      stemVisual,
      cleanHeadline: cleanSajuHeadline,
      variantId: safeVariantId as StemBgVariant,
      u,
    });
  }

  // Subtle clean outer rim inside clip so transparent corners stay crisp
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, width, height, cardRadius);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();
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

const ELEMENT_WALLPAPER_PALETTE: Record<
  ElementKey,
  { top: string; mid: string; bottom: string; orb: string; badge: string; accent: string }
> = {
  wood: {
    top: "#ecfdf5",
    mid: "#f5f3ff",
    bottom: "#fff9f3",
    orb: "rgba(52, 211, 153, 0.24)",
    badge: "#047857",
    accent: "#065f46",
  },
  fire: {
    top: "#fff1f2",
    mid: "#fdf4fc",
    bottom: "#fffbeb",
    orb: "rgba(244, 114, 182, 0.24)",
    badge: "#be185d",
    accent: "#9d174d",
  },
  earth: {
    top: "#fffbeb",
    mid: "#fdf6f0",
    bottom: "#f5f3ff",
    orb: "rgba(251, 191, 36, 0.24)",
    badge: "#b45309",
    accent: "#92400e",
  },
  metal: {
    top: "#f8fafc",
    mid: "#eef2ff",
    bottom: "#fdf4fc",
    orb: "rgba(129, 140, 248, 0.24)",
    badge: "#4338ca",
    accent: "#3730a3",
  },
  water: {
    top: "#eef2ff",
    mid: "#f5f3ff",
    bottom: "#fdf2f8",
    orb: "rgba(99, 102, 241, 0.24)",
    badge: "#4c3787",
    accent: "#312e81",
  },
};

/**
 * 9:16 (1080x1920) 감성 개운 잠금화면 배경 PNG 렌더러
 * 상단 30%는 아이폰·갤럭시 잠금화면 시계 안전 영역(Safe Area)으로 비워 둔다.
 */
export async function renderLuckyWallpaperPng(params: {
  report: SajuReport;
  fileName?: string;
}): Promise<RenderedCardResult> {
  const { report } = params;
  const fileName =
    params.fileName ||
    `dalto_wallpaper_${Date.now().toString(36).slice(-5)}.png`;
  const nature = buildNatureStory(report);
  const pal = ELEMENT_WALLPAPER_PALETTE[report.talisman.missingElement];
  const fonts = resolveAppFonts();

  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const width = 1080;
  const height = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  // 1) 파스텔 문라이트 아틀리에 3단 배경 그라데이션
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, pal.top);
  bg.addColorStop(0.52, pal.mid);
  bg.addColorStop(1, pal.bottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2) 부드러운 달빛 아우라 오브 2개 (시계 영역 방해 없이 중앙·하단 배치)
  const drawOrb = (cx: number, cy: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawOrb(width * 0.22, height * 0.44, 420, pal.orb);
  drawOrb(width * 0.82, height * 0.72, 460, "rgba(139, 92, 246, 0.16)");

  // 3) 중앙 초승달 엠블럼 (y=680 부근 — 상단 시계 Safe Area 아래)
  const centerX = width / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, 660, 128, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(139, 92, 246, 0.25)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 104px ${fonts.serif}`;
  ctx.fillStyle = pal.accent;
  ctx.fillText(nature.missingEmoji, centerX, 656);
  ctx.restore();

  // 4) 하단 글래스 카드
  const cardX = 88;
  const cardY = 850;
  const cardW = width - 176;
  const cardH = 740;
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 52);
  ctx.fillStyle = "rgba(255, 255, 255, 0.84)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
  ctx.stroke();

  // 상단 배지
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `800 32px ${fonts.sans}`;
  ctx.fillStyle = pal.badge;
  ctx.fillText(
    `✨ ${report.input.name}님만의 ${nature.missingNameKo} 개운 잠금화면`,
    centerX,
    cardY + 58
  );

  // 타이틀
  const titleFit = fitBalancedCanvasText(ctx, report.talisman.talismanTitle, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: 54,
    minFontSize: 40,
    lineHeightRatio: 1.32,
    maxWidth: cardW - 100,
    maxLines: 2,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  ctx.fillStyle = "#261e3c";
  const usedTitleH = drawFittedLines(
    ctx,
    titleFit,
    900,
    fonts.serif,
    centerX,
    cardY + 126,
    "center"
  );

  // 만트라 문구
  const mantraFit = fitBalancedCanvasText(
    ctx,
    `“${report.talisman.talismanMantra}”`,
    {
      fontWeight: 600,
      fontFamily: fonts.sans,
      baseFontSize: 36,
      minFontSize: 28,
      lineHeightRatio: 1.5,
      maxWidth: cardW - 110,
      maxLines: 3,
      minOrphanChars: 2,
      preferKoreanPhrasing: true,
    }
  );
  ctx.fillStyle = "#475569";
  drawFittedLines(
    ctx,
    mantraFit,
    600,
    fonts.sans,
    centerX,
    cardY + 150 + usedTitleH,
    "center"
  );

  // 3개 개운 키워드 박스
  const pillY = cardY + cardH - 220;
  const pillW = (cardW - 120) / 3;
  const chips = [
    { label: "행운 컬러", val: nature.missingColorShort },
    { label: "행운 숫자", val: nature.missingNumbers },
    { label: "길방위", val: report.talisman.luckyDirection },
  ];
  chips.forEach((chip, i) => {
    const px = cardX + 44 + i * (pillW + 16);
    drawRoundedRectPath(ctx, px, pillY, pillW, 148, 28);
    ctx.fillStyle = "rgba(245, 243, 255, 0.9)";
    ctx.fill();
    ctx.font = `700 25px ${fonts.sans}`;
    ctx.fillStyle = "#6d28d9";
    ctx.fillText(chip.label, px + pillW / 2, pillY + 30);
    ctx.font = `900 30px ${fonts.sans}`;
    ctx.fillStyle = "#261e3c";
    ctx.fillText(
      truncateSingleLine(ctx, chip.val, pillW - 24),
      px + pillW / 2,
      pillY + 78
    );
  });
  ctx.restore();

  // 하단 워터마크 (AI 기본법 제31조 생성형 AI 결과물 표시)
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `900 30px ${fonts.serif}`;
  ctx.fillStyle = "rgba(85, 68, 122, 0.72)";
  ctx.fillText("🐇 daltosaju.com · AI 생성 콘텐츠", centerX, 1730);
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

/**
 * 9:16 (1080x1920) 내 배우자궁이 그린 운명의 상대 몽타주 카드 PNG 렌더러
 */
export async function renderDestinyMatchCardPng(params: {
  report: SajuReport;
  match: ResolvedDestinyMatch;
  fileName?: string;
}): Promise<RenderedCardResult> {
  const { report, match } = params;
  const { profile, chemistryScore, peakLoveMonths } = match;
  const fileName =
    params.fileName ||
    `dalto_destiny_${Date.now().toString(36).slice(-5)}.png`;
  const fonts = resolveAppFonts();

  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const width = 1080;
  const height = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, profile.palette.bgFrom);
  bg.addColorStop(0.5, profile.palette.bgVia);
  bg.addColorStop(1, profile.palette.bgTo);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const centerX = width / 2;

  // 메인 카드 프레임
  const cardX = 64;
  const cardY = 120;
  const cardW = width - 128;
  const cardH = height - 240;
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 60);
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `800 32px ${fonts.sans}`;
  ctx.fillStyle = profile.palette.accent;
  ctx.fillText(
    `💘 ${report.input.name}님의 배우자궁 운명 몽타주`,
    centerX,
    cardY + 72
  );

  // 아키타입 배지 + 케미 점수
  drawRoundedRectPath(ctx, centerX - 240, cardY + 136, 480, 68, 34);
  const pillGrad = ctx.createLinearGradient(centerX - 240, 0, centerX + 240, 0);
  pillGrad.addColorStop(0, "#4e3a8f");
  pillGrad.addColorStop(0.5, "#6d42c7");
  pillGrad.addColorStop(1, "#b54872");
  ctx.fillStyle = pillGrad;
  ctx.fill();
  ctx.font = `900 34px ${fonts.sans}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(
    `${profile.emoji} ${profile.archetypeBadge} · 케미 ${chemistryScore}%`,
    centerX,
    cardY + 153
  );

  // 메인 타이틀
  const titleFit = fitBalancedCanvasText(ctx, `“${profile.title}”`, {
    fontWeight: 900,
    fontFamily: fonts.serif,
    baseFontSize: 56,
    minFontSize: 42,
    lineHeightRatio: 1.34,
    maxWidth: cardW - 110,
    maxLines: 3,
    minOrphanChars: 2,
    preferKoreanPhrasing: true,
  });
  ctx.fillStyle = "#261e3c";
  const titleH = drawFittedLines(
    ctx,
    titleFit,
    900,
    fonts.serif,
    centerX,
    cardY + 258,
    "center"
  );

  // 키워드 3개
  const kwY = cardY + 296 + titleH;
  ctx.font = `800 30px ${fonts.sans}`;
  ctx.fillStyle = "#6d28d9";
  ctx.fillText(
    profile.keywords.map((k) => `#${k}`).join("   "),
    centerX,
    kwY
  );

  // 상세 3블록 (첫인상, 만날 장소, 달토 한마디)
  const blocks = [
    { label: "✨ 첫인상 & 분위기", body: profile.firstImpression },
    { label: "📍 인연이 닿는 장소", body: profile.meetingPlaces },
    { label: "📅 인연 피크 & 달토 팁", body: `${peakLoveMonths} · ${profile.daltoNote}` },
  ];

  let curY = kwY + 78;
  for (const b of blocks) {
    drawRoundedRectPath(ctx, cardX + 56, curY, cardW - 112, 232, 32);
    ctx.fillStyle = "rgba(248, 244, 255, 0.9)";
    ctx.fill();

    ctx.textAlign = "left";
    ctx.font = `800 29px ${fonts.sans}`;
    ctx.fillStyle = profile.palette.accent;
    ctx.fillText(b.label, cardX + 90, curY + 34);

    const bodyFit = fitBalancedCanvasText(ctx, b.body, {
      fontWeight: 600,
      fontFamily: fonts.sans,
      baseFontSize: 31,
      minFontSize: 25,
      lineHeightRatio: 1.45,
      maxWidth: cardW - 180,
      maxLines: 3,
      minOrphanChars: 2,
      preferKoreanPhrasing: true,
    });
    ctx.fillStyle = "#334155";
    drawFittedLines(
      ctx,
      bodyFit,
      600,
      fonts.sans,
      cardX + 90,
      curY + 84,
      "left"
    );
    curY += 260;
  }

  ctx.textAlign = "center";
  ctx.font = `900 32px ${fonts.serif}`;
  ctx.fillStyle = "#55447a";
  ctx.fillText("🐇 daltosaju.com · AI 생성 콘텐츠", centerX, cardY + cardH - 94);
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
