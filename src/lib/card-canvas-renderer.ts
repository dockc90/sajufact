import type { CardVariant } from "@/lib/card-collection";
import { withAssetVersion } from "@/lib/asset-version";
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

export interface ResolvedCardFonts {
  sans: string;
  serif: string;
  jua: string;
  gaegu: string;
  gowunBatang: string;
  gowunDodum: string;
  yeonSung: string;
}

const SANS_FONT =
  '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", -apple-system, sans-serif';
const SERIF_FONT =
  '"Noto Serif KR", "AppleMyungjo", Georgia, "Malgun Gothic", serif';

function resolveAppFonts(): ResolvedCardFonts {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      sans: SANS_FONT,
      serif: SERIF_FONT,
      jua: `"Jua", ${SANS_FONT}`,
      gaegu: `"Gaegu", ${SANS_FONT}`,
      gowunBatang: `"Gowun Batang", ${SERIF_FONT}`,
      gowunDodum: `"Gowun Dodum", ${SANS_FONT}`,
      yeonSung: `"Yeon Sung", ${SERIF_FONT}`,
    };
  }
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = getComputedStyle(document.body);
  const readVar = (name: string) => rootStyle.getPropertyValue(name).trim();
  const sans = readVar("--font-noto-sans")
    ? `${readVar("--font-noto-sans")}, ${SANS_FONT}`
    : bodyStyle.fontFamily || SANS_FONT;
  const serif = readVar("--font-noto-serif")
    ? `${readVar("--font-noto-serif")}, ${SERIF_FONT}`
    : SERIF_FONT;
  const withFallback = (varName: string, name: string, fallback: string) => {
    const v = readVar(varName);
    return v ? `${v}, "${name}", ${fallback}` : `"${name}", ${fallback}`;
  };
  return {
    sans,
    serif,
    jua: withFallback("--font-dalto-jua", "Jua", sans),
    gaegu: withFallback("--font-dalto-gaegu", "Gaegu", sans),
    gowunBatang: withFallback("--font-dalto-gowun-batang", "Gowun Batang", serif),
    gowunDodum: withFallback("--font-dalto-gowun-dodum", "Gowun Dodum", sans),
    yeonSung: withFallback("--font-dalto-yeon-sung", "Yeon Sung", serif),
  };
}

const IMAGE_CACHE = new Map<string, Promise<HTMLImageElement>>();
const MAX_IMAGE_CACHE_SIZE = 48;

function loadRawImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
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
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  const versionedSrc = withAssetVersion(src);
  const cached = IMAGE_CACHE.get(versionedSrc);
  if (cached) return cached;

  const canUseNextImageOptimizer =
    typeof window !== "undefined" &&
    (versionedSrc.startsWith("/images/") || versionedSrc.startsWith("/mascot/"));
  const optimizedSrc = canUseNextImageOptimizer
    ? `/_next/image?url=${encodeURIComponent(versionedSrc)}&w=1080&q=80`
    : versionedSrc;

  const promise = (async () => {
    try {
      return await loadRawImageElement(optimizedSrc);
    } catch (err) {
      if (optimizedSrc !== versionedSrc) {
        return await loadRawImageElement(versionedSrc);
      }
      throw err;
    }
  })().catch((err) => {
    IMAGE_CACHE.delete(versionedSrc);
    throw err;
  });

  if (IMAGE_CACHE.size >= MAX_IMAGE_CACHE_SIZE) {
    const oldestKey = IMAGE_CACHE.keys().next().value;
    if (oldestKey) IMAGE_CACHE.delete(oldestKey);
  }
  IMAGE_CACHE.set(versionedSrc, promise);
  return promise;
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10] as const;
const DEFAULT_PNG_METADATA: Record<string, string> = {
  Software: "DaltoSaju",
  Comment: "AI-assisted content - daltosaju.com",
};

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function encodeLatin1(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    out[i] = code <= 0xff ? code : 0x3f;
  }
  return out;
}

function buildPngTextChunk(keyword: string, value: string): Uint8Array {
  const keyBytes = encodeLatin1(keyword.slice(0, 79));
  const valBytes = encodeLatin1(value);
  const dataLen = keyBytes.length + 1 + valBytes.length;
  const chunk = new Uint8Array(4 + 4 + dataLen + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, dataLen, false);
  chunk[4] = 0x74; // t
  chunk[5] = 0x45; // E
  chunk[6] = 0x58; // X
  chunk[7] = 0x74; // t
  chunk.set(keyBytes, 8);
  chunk[8 + keyBytes.length] = 0;
  chunk.set(valBytes, 8 + keyBytes.length + 1);
  const checksum = crc32(chunk.subarray(4, 8 + dataLen));
  view.setUint32(8 + dataLen, checksum, false);
  return chunk;
}

/**
 * Inserts standard invisible PNG tEXt metadata chunks right before IEND.
 * Preserves 100% PNG compatibility while embedding machine-readable metadata.
 */
export function injectPngTextChunks(
  pngBytes: Uint8Array,
  entries: Record<string, string> = DEFAULT_PNG_METADATA
): Uint8Array {
  if (pngBytes.length < 33) return pngBytes;
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (pngBytes[i] !== PNG_SIGNATURE[i]) return pngBytes;
  }

  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  let offset = 8;
  let iendOffset = -1;
  while (offset + 12 <= pngBytes.length) {
    const len = view.getUint32(offset, false);
    const t0 = pngBytes[offset + 4];
    const t1 = pngBytes[offset + 5];
    const t2 = pngBytes[offset + 6];
    const t3 = pngBytes[offset + 7];
    if (t0 === 0x49 && t1 === 0x45 && t2 === 0x4e && t3 === 0x44) {
      iendOffset = offset;
      break;
    }
    const next = offset + 12 + len;
    if (next <= offset || next > pngBytes.length) break;
    offset = next;
  }

  if (iendOffset < 8) return pngBytes;

  const chunks = Object.entries(entries).map(([k, v]) => buildPngTextChunk(k, v));
  const extraLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(pngBytes.length + extraLen);
  out.set(pngBytes.subarray(0, iendOffset), 0);
  let cursor = iendOffset;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.length;
  }
  out.set(pngBytes.subarray(iendOffset), cursor);
  return out;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Failed to encode PNG data URL"));
    };
    reader.onerror = () => reject(new Error("FileReader failed on PNG blob"));
    reader.readAsDataURL(blob);
  });
}

async function canvasToMetadataPngResult(
  canvas: HTMLCanvasElement,
  fileName: string
): Promise<RenderedCardResult> {
  const rawBlob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas toBlob returned null"))),
      "image/png"
    );
  });

  let finalBlob = rawBlob;
  try {
    const rawBuf = await rawBlob.arrayBuffer();
    const tagged = injectPngTextChunks(new Uint8Array(rawBuf), DEFAULT_PNG_METADATA);
    const copy = new Uint8Array(tagged.length);
    copy.set(tagged);
    finalBlob = new Blob([copy], { type: "image/png" });
  } catch {
    // Fallback to raw PNG blob if ArrayBuffer unavailable
  }

  let dataUrl: string;
  try {
    dataUrl = await blobToDataUrl(finalBlob);
  } catch {
    dataUrl = canvas.toDataURL("image/png");
  }
  const file = new File([finalBlob], fileName, { type: "image/png" });

  return {
    blob: finalBlob,
    dataUrl,
    file,
    fileName,
    width: canvas.width,
    height: canvas.height,
  };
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

export type RenderDaltoCardCanvasParams = Omit<RenderDaltoCardParams, "fileName">;

/**
 * Draws the exact 1080x1920 (9:16) or 1080x1350 (4:5) Dalto card onto a canvas.
 * Shared 1:1 by both the live on-screen preview and the PNG download pipeline.
 */
export async function renderDaltoCardToCanvas(
  canvas: HTMLCanvasElement,
  params: RenderDaltoCardCanvasParams
): Promise<{ width: number; height: number }> {
  const {
    kind,
    ratio,
    report,
    liveToday,
    imageSrc,
    luckyFrame = "aurora",
    sajuFrame = "personalColor",
    variantId = 1,
  } = params;

  const width = 1080;
  const height = ratio === "9:16" ? 1920 : 1350;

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

  const heroSrc =
    imageSrc ||
    (kind === "today"
      ? getLuckyRankImage(
          todayRank,
          safeVariantId as LuckyRankVariant,
          report.input.gender
        )
      : stemVisual.bgImage);

  const fonts = resolveAppFonts();

  // Load ONLY the 1-3 fonts required by the active frame + hero image in parallel
  const frameFontSpecs: Array<[string, string]> = (() => {
    const activeFrame = kind === "today" ? luckyFrame : sajuFrame;
    switch (activeFrame) {
      case "letter":
      case "dreamCover":
        return [
          [`700 44px ${fonts.gowunBatang}`, "영의정큰나무甲寅"],
          [`400 30px ${fonts.gowunDodum}`, "달토사주오늘의운세"],
        ];
      case "receipt":
      case "passport":
        return [
          [`400 44px ${fonts.yeonSung}`, "영의정대길달토사주"],
          [`700 44px ${fonts.gowunBatang}`, "영의정큰나무甲寅"],
          [`400 30px ${fonts.gowunDodum}`, "달토사주오늘의운세"],
        ];
      case "wishcore":
      case "opalHidden":
        return [
          [`400 40px ${fonts.jua}`, "달토사주영의정큰나무"],
          [`400 30px ${fonts.gowunDodum}`, "달토사주오늘의운세"],
          ...(kind === "saju"
            ? ([[`700 44px ${fonts.gowunBatang}`, "甲寅"]] as Array<[string, string]>)
            : []),
        ];
      case "aurora":
      case "personalColor":
      default:
        return [
          [`400 40px ${fonts.jua}`, "달토사주영의정큰나무"],
          [`700 36px ${fonts.gaegu}`, "달토사주오늘의행운"],
          ...(kind === "saju"
            ? ([[`700 44px ${fonts.gowunBatang}`, "甲寅"]] as Array<[string, string]>)
            : []),
        ];
    }
  })();

  const fontsReadyPromise =
    typeof document !== "undefined" && document.fonts
      ? Promise.race([
          Promise.allSettled(
            frameFontSpecs.map(([spec, sample]) => document.fonts.load(spec, sample))
          ).then(() => undefined),
          new Promise<void>((r) => setTimeout(r, 1000)),
        ])
      : Promise.resolve();

  const [, heroImg] = await Promise.all([
    fontsReadyPromise,
    loadImageElement(heroSrc),
  ]);

  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }
  ctx.clearRect(0, 0, width, height);

  const cardRadius = 88;
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, width, height, cardRadius);
  ctx.clip();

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

  return { width, height };
}

export async function renderDaltoCardPng(
  params: RenderDaltoCardParams
): Promise<RenderedCardResult> {
  const canvas = document.createElement("canvas");
  await renderDaltoCardToCanvas(canvas, params);
  return canvasToMetadataPngResult(canvas, params.fileName);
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
 * Draws the 9:16 (1080x1920) 감성 개운 잠금화면 onto a canvas.
 * Shared 1:1 by both LuckyWallpaperCard live preview and PNG download.
 */
export async function renderLuckyWallpaperToCanvas(
  canvas: HTMLCanvasElement,
  report: SajuReport
): Promise<{ width: number; height: number }> {
  const nature = buildNatureStory(report);
  const pal = ELEMENT_WALLPAPER_PALETTE[report.talisman.missingElement];

  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => setTimeout(r, 1200)),
      ]);
    } catch {
      // ignore
    }
  }

  const width = 1080;
  const height = 1920;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.clearRect(0, 0, width, height);

  const fonts = resolveAppFonts();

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

  // 3) 중앙 오행 엠블럼 (y=690 — 상단 시계 Safe Area 아래)
  const centerX = width / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, 680, 128, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.84)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(139, 92, 246, 0.25)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 104px ${fonts.serif}`;
  ctx.fillStyle = pal.accent;
  ctx.fillText(nature.missingEmoji, centerX, 676);
  ctx.restore();

  // 4) 하단 글래스 카드 (콘텐츠 중심의 균형 잡힌 여백)
  const cardX = 88;
  const cardW = width - 176;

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

  const badgeYOffset = 62;
  const titleYOffset = badgeYOffset + 68;
  const mantraYOffset = titleYOffset + titleFit.totalHeight + 28;
  const pillYOffset = mantraYOffset + mantraFit.totalHeight + 54;
  const pillH = 148;
  const cardH = Math.max(660, pillYOffset + pillH + 62);
  const cardY = Math.round(Math.min(920, Math.max(856, 1660 - cardH)));

  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 52);
  ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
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
    cardY + badgeYOffset
  );

  // 타이틀
  ctx.fillStyle = "#261e3c";
  drawFittedLines(
    ctx,
    titleFit,
    900,
    fonts.serif,
    centerX,
    cardY + titleYOffset,
    "center"
  );

  // 만트라 문구
  ctx.fillStyle = "#475569";
  drawFittedLines(
    ctx,
    mantraFit,
    600,
    fonts.sans,
    centerX,
    cardY + mantraYOffset,
    "center"
  );

  // 3개 개운 키워드 박스
  const pillY = cardY + pillYOffset;
  const pillW = (cardW - 120) / 3;
  const chips = [
    { label: "행운 컬러", val: nature.missingColorShort },
    { label: "행운 숫자", val: nature.missingNumbers },
    { label: "길방위", val: report.talisman.luckyDirection },
  ];
  chips.forEach((chip, i) => {
    const px = cardX + 44 + i * (pillW + 16);
    drawRoundedRectPath(ctx, px, pillY, pillW, pillH, 28);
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

  // 하단 클린 브랜드 워터마크
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `900 32px ${fonts.serif}`;
  ctx.fillStyle = "rgba(85, 68, 122, 0.78)";
  ctx.fillText("🐇 daltosaju.com", centerX, Math.min(1760, cardY + cardH + 64));
  ctx.restore();

  return { width, height };
}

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
  const canvas = document.createElement("canvas");
  await renderLuckyWallpaperToCanvas(canvas, report);
  return canvasToMetadataPngResult(canvas, fileName);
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

  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => setTimeout(r, 1200)),
      ]);
    } catch {
      // ignore
    }
  }

  const fonts = resolveAppFonts();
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
  const cardY = 100;
  const cardW = width - 128;
  const cardH = height - 200;
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 60);
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
  ctx.stroke();

  // Pre-measure blocks for balanced vertical layout (zero 350px bottom void)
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

  const blocks = [
    { label: "✨ 첫인상 & 분위기", body: profile.firstImpression },
    { label: "📍 인연이 닿기 쉬운 장소", body: profile.meetingPlaces },
    {
      label: `📅 인연 피크(${peakLoveMonths}) · 달토 시그널`,
      body: `${profile.chemiPoint} ${profile.daltoNote}`,
    },
  ].map((b) => {
    const bodyFit = fitBalancedCanvasText(ctx, b.body, {
      fontWeight: 600,
      fontFamily: fonts.sans,
      baseFontSize: 31,
      minFontSize: 25,
      lineHeightRatio: 1.48,
      maxWidth: cardW - 180,
      maxLines: 4,
      minOrphanChars: 2,
      preferKoreanPhrasing: true,
    });
    const boxH = Math.max(240, 96 + bodyFit.totalHeight + 38);
    return { ...b, bodyFit, boxH };
  });

  const blockGap = 28;
  const blocksTotalH =
    blocks.reduce((sum, b) => sum + b.boxH, 0) + blockGap * (blocks.length - 1);

  const innerTop = cardY + 74;
  const innerBot = cardY + cardH - 64;
  const hHeader = 44;
  const hPill = 70;
  const hTitle = titleFit.totalHeight;
  const hKeywords = 40;
  const hFooter = 42;
  const totalFixed = hHeader + hPill + hTitle + hKeywords + blocksTotalH + hFooter;
  const flexGap = Math.max(24, (innerBot - innerTop - totalFixed) / 5);

  let y = innerTop;

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `800 32px ${fonts.sans}`;
  ctx.fillStyle = profile.palette.accent;
  ctx.fillText(`💘 ${report.input.name}님의 배우자궁 운명 몽타주`, centerX, y);
  y += hHeader + flexGap * 0.72;

  // 아키타입 배지 + 케미 점수
  drawRoundedRectPath(ctx, centerX - 250, y, 500, hPill, hPill / 2);
  const pillGrad = ctx.createLinearGradient(centerX - 250, 0, centerX + 250, 0);
  pillGrad.addColorStop(0, "#4e3a8f");
  pillGrad.addColorStop(0.5, "#6d42c7");
  pillGrad.addColorStop(1, "#b54872");
  ctx.fillStyle = pillGrad;
  ctx.fill();
  ctx.font = `900 34px ${fonts.sans}`;
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.fillText(
    `${profile.emoji} ${profile.archetypeBadge} · 케미 ${chemistryScore}%`,
    centerX,
    y + hPill / 2 + 1
  );
  ctx.textBaseline = "top";
  y += hPill + flexGap * 1.05;

  // 메인 타이틀
  ctx.fillStyle = "#261e3c";
  drawFittedLines(ctx, titleFit, 900, fonts.serif, centerX, y, "center");
  y += hTitle + flexGap * 0.85;

  // 키워드 3개
  ctx.font = `800 31px ${fonts.sans}`;
  ctx.fillStyle = "#6d28d9";
  ctx.fillText(profile.keywords.map((k) => `#${k}`).join("   "), centerX, y);
  y += hKeywords + flexGap * 1.1;

  // 상세 3블록
  for (const b of blocks) {
    drawRoundedRectPath(ctx, cardX + 56, y, cardW - 112, b.boxH, 32);
    ctx.fillStyle = "rgba(248, 244, 255, 0.92)";
    ctx.fill();

    ctx.textAlign = "left";
    ctx.font = `800 29px ${fonts.sans}`;
    ctx.fillStyle = profile.palette.accent;
    ctx.fillText(b.label, cardX + 90, y + 34);

    ctx.fillStyle = "#334155";
    drawFittedLines(
      ctx,
      b.bodyFit,
      600,
      fonts.sans,
      cardX + 90,
      y + 88,
      "left"
    );
    y += b.boxH + blockGap;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.font = `900 34px ${fonts.serif}`;
  ctx.fillStyle = "#55447a";
  ctx.fillText("🐇 daltosaju.com", centerX, innerBot);
  ctx.restore();

  return canvasToMetadataPngResult(canvas, fileName);
}
