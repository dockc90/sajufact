/* eslint-disable @next/next/no-img-element -- Satori (next/og ImageResponse) requires native <img> tags */
import fs from "node:fs/promises";
import path from "node:path";
import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { formatShortLuckyColor } from "./card-frames";
import {
  STEM_BG_VARIANT_META,
  type StemBgVariant,
} from "./elementVisuals";
import { LUCKY_RANK_VARIANT_META } from "./luckyRanks";
import {
  sanitizeDaltoCardText,
  type ResolvedDaltoCardApiPayload,
} from "./dalto-card-api-specs";
import type { ElementKey } from "./saju-types";

const FOOTER_BRAND_TEXT = "daltosaju.com";
const GOOGLE_FONTS_TTF_UA =
  "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1";

const rawArtworkCache = new Map<string, Buffer>();
const fontBufferCache = new Map<string, ArrayBuffer>();
const fontInflightCache = new Map<string, Promise<ArrayBuffer | null>>();
const maskPngCache = new Map<string, Buffer>();
const backdropUriCache = new Map<string, string>();
const backdropInflightCache = new Map<string, Promise<string>>();

type SupportedGoogleFont =
  | "Jua"
  | "Gaegu"
  | "Gowun+Batang"
  | "Gowun+Dodum"
  | "Yeon+Sung"
  | "Noto+Serif+KR"
  | "Noto+Sans+KR";

function setLru<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number) {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

export async function loadDaltoStaticAssetBytes(
  assetPath: string,
  requestUrl?: string
): Promise<Buffer> {
  const safePath = assetPath.startsWith("/") ? assetPath : `/${assetPath}`;
  const cached = rawArtworkCache.get(safePath);
  if (cached) {
    setLru(rawArtworkCache, safePath, cached, 48);
    return cached;
  }

  try {
    const publicRoot = path.resolve(process.cwd(), "public");
    const resolved = path.resolve(publicRoot, safePath.replace(/^\/+/, ""));
    if (resolved.startsWith(publicRoot + path.sep)) {
      const buf = await fs.readFile(resolved);
      setLru(rawArtworkCache, safePath, buf, 48);
      return buf;
    }
  } catch {
    // Fallback to HTTP CDN fetch on Vercel
  }

  const origin = (() => {
    if (requestUrl) {
      try {
        return new URL(requestUrl).origin;
      } catch {
        // ignore invalid requestUrl
      }
    }
    return (
      process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "https://daltosaju.com")
    );
  })();

  const candidates = Array.from(
    new Set([`${origin}${safePath}`, `https://daltosaju.com${safePath}`])
  );
  let lastStatus = 0;
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        cache: "force-cache",
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        setLru(rawArtworkCache, safePath, buf, 48);
        return buf;
      }
      lastStatus = res.status;
    } catch {
      // try next candidate
    }
  }

  throw new Error(`Dalto artwork fetch failed (${safePath}, status=${lastStatus})`);
}

async function loadGoogleFontSubset(
  family: SupportedGoogleFont,
  weight: 400 | 500 | 700,
  text: string
): Promise<ArrayBuffer | null> {
  const baseChars =
    " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz★♥·.,!?~()-/%“”'#:<>";
  const uniqueChars = Array.from(new Set(Array.from(`${baseChars}${text}`)))
    .sort()
    .join("");
  const cacheKey = `${family}:${weight}:${uniqueChars}`;

  const cached = fontBufferCache.get(cacheKey);
  if (cached) {
    setLru(fontBufferCache, cacheKey, cached, 64);
    return cached;
  }

  const inflight = fontInflightCache.get(cacheKey);
  if (inflight) return inflight;

  const task = (async (): Promise<ArrayBuffer | null> => {
    try {
      const cssUrl = `https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&text=${encodeURIComponent(uniqueChars)}`;
      const cssRes = await fetch(cssUrl, {
        headers: { "User-Agent": GOOGLE_FONTS_TTF_UA },
        signal: AbortSignal.timeout(6000),
      });
      if (!cssRes.ok) return null;
      const css = await cssRes.text();
      const match =
        css.match(/src:\s*url\(([^)]+\.ttf)\)/i) ||
        css.match(/src:\s*url\(([^)]+)\)\s*format\(['"](?:truetype|opentype)['"]\)/i) ||
        css.match(/src:\s*url\(([^)]+)\)/i);
      const fontUrl = match?.[1]?.replace(/['"]/g, "");
      if (!fontUrl) return null;

      const fontRes = await fetch(fontUrl, {
        signal: AbortSignal.timeout(6000),
      });
      if (!fontRes.ok) return null;
      const ab = await fontRes.arrayBuffer();
      if (ab.byteLength > 0) {
        setLru(fontBufferCache, cacheKey, ab, 64);
      }
      return ab;
    } catch {
      return null;
    } finally {
      fontInflightCache.delete(cacheKey);
    }
  })();

  fontInflightCache.set(cacheKey, task);
  return task;
}

async function getFeatherMaskPng(slotW: number, slotH: number): Promise<Buffer> {
  const key = `${slotW}x${slotH}`;
  const cached = maskPngCache.get(key);
  if (cached) return cached;

  const maskSvg = Buffer.from(
    `<svg width="${slotW}" height="${slotH}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="white" stop-opacity="1"/>
          <stop offset="74%" stop-color="white" stop-opacity="1"/>
          <stop offset="82%" stop-color="white" stop-opacity="0.82"/>
          <stop offset="91%" stop-color="white" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="white" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
    </svg>`
  );
  const maskPng = await sharp(maskSvg)
    .resize(slotW, slotH)
    .ensureAlpha()
    .png({ compressionLevel: 0 })
    .toBuffer();
  setLru(maskPngCache, key, maskPng, 8);
  return maskPng;
}

/**
 * Exact server-side port of drawImageCoverAnchored(..., anchorY = 0.42).
 */
async function extractAnchoredArtworkBuffer(
  rawBuf: Buffer,
  slotW: number,
  slotH: number,
  anchorY = 0.42
): Promise<Buffer> {
  const meta = await sharp(rawBuf).metadata();
  const srcW = meta.width || 1200;
  const srcH = meta.height || 896;
  const srcRatio = srcW / srcH;
  const dstRatio = slotW / slotH;

  let left = 0;
  let top = 0;
  let extractW = srcW;
  let extractH = srcH;

  if (srcRatio > dstRatio) {
    extractW = Math.max(1, Math.min(srcW, Math.round(srcH * dstRatio)));
    left = Math.max(0, Math.round((srcW - extractW) / 2));
  } else if (srcRatio < dstRatio) {
    extractH = Math.max(1, Math.min(srcH, Math.round(srcW / dstRatio)));
    top = Math.max(0, Math.min(srcH - extractH, Math.round((srcH - extractH) * anchorY)));
  }

  return sharp(rawBuf)
    .extract({ left, top, width: extractW, height: extractH })
    .resize(slotW, slotH, { fit: "fill" })
    .ensureAlpha()
    .png({ compressionLevel: 0 })
    .toBuffer();
}

/**
 * Seamless 82%–90% full-bleed storybook backdrop:
 * - Upper 82% (9:16) / 90% (4:5): razor-sharp edge-to-edge illustration from y = 0.
 * - Bottom tail: smooth cosine-curved feather dissolve into painterly ambient canvas (zero seam).
 */
async function prepareFullBleedCardBackdropUri(
  rawBuf: Buffer,
  width: number,
  height: number,
  slotW: number,
  slotH: number,
  opts?: { brightness?: number; artworkKey?: string }
): Promise<string> {
  const brightness = opts?.brightness ?? 0.9;
  const cacheKey = opts?.artworkKey
    ? `${opts.artworkKey}:${width}x${height}:${slotW}x${slotH}:${brightness}`
    : null;

  if (cacheKey) {
    const hit = backdropUriCache.get(cacheKey);
    if (hit) {
      setLru(backdropUriCache, cacheKey, hit, 32);
      return hit;
    }
    const inflight = backdropInflightCache.get(cacheKey);
    if (inflight) return inflight;
  }

  const buildTask = (async (): Promise<string> => {
    const smallW = Math.round(width / 4);
    const smallH = Math.round(height / 4);

    const [blurredBg, heroPng, maskPng] = await Promise.all([
      sharp(rawBuf)
        .resize(smallW, smallH, { fit: "cover", position: "bottom" })
        .blur(18)
        .modulate({
          saturation: 1.12,
          brightness,
        })
        .resize(width, height, { fit: "fill" })
        .png({ compressionLevel: 0 })
        .toBuffer(),
      extractAnchoredArtworkBuffer(rawBuf, slotW, slotH, 0.44),
      getFeatherMaskPng(slotW, slotH),
    ]);

    const maskedHero = await sharp(heroPng)
      .composite([{ input: maskPng, blend: "dest-in" }])
      .png({ compressionLevel: 0 })
      .toBuffer();

    const mergedJpg = await sharp(blurredBg)
      .composite([{ input: maskedHero, left: 0, top: 0 }])
      .jpeg({ quality: 93, mozjpeg: false })
      .toBuffer();

    const dataUri = `data:image/jpeg;base64,${mergedJpg.toString("base64")}`;
    if (cacheKey) {
      setLru(backdropUriCache, cacheKey, dataUri, 32);
    }
    return dataUri;
  })();

  if (cacheKey) {
    backdropInflightCache.set(cacheKey, buildTask);
    try {
      return await buildTask;
    } finally {
      backdropInflightCache.delete(cacheKey);
    }
  }

  return buildTask;
}

function measureTextUnits(str: string): number {
  let u = 0;
  for (const ch of str) {
    u += /[ -~]/.test(ch) ? 0.56 : 1;
  }
  return u;
}

function splitBalancedLines(raw: string, maxUnitsPerLine: number, maxLines: number): string[] {
  const cleaned = sanitizeDaltoCardText(raw, 160);
  if (!cleaned) return [];
  const words = cleaned.split(" ");
  if (words.length <= 1) return [cleaned];

  if (measureTextUnits(cleaned) <= maxUnitsPerLine) return [cleaned];

  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (!cur || measureTextUnits(next) <= maxUnitsPerLine) {
      cur = next;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);

  if (lines.length === 2 && words.length >= 3) {
    let bestSplit = -1;
    let bestScore = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" ");
      const b = words.slice(i).join(" ");
      const ua = measureTextUnits(a);
      const ub = measureTextUnits(b);
      if (ua <= maxUnitsPerLine * 1.06 && ub <= maxUnitsPerLine * 1.06) {
        const diff = Math.abs(ua - ub) + (ub < 3.2 ? 6 : 0);
        if (diff < bestScore) {
          bestScore = diff;
          bestSplit = i;
        }
      }
    }
    if (bestSplit > 0) {
      return [
        words.slice(0, bestSplit).join(" "),
        words.slice(bestSplit).join(" "),
      ];
    }
  }

  return lines.slice(0, maxLines);
}

/**
 * Steps font size down from baseFontSize to minFontSize so complete Korean sentences
 * fit within maxLines without cutting off mid-sentence or leaving tiny orphans.
 */
export function fitBalancedServerLines(
  raw: string,
  opts: {
    maxWidthPx: number;
    baseFontSize: number;
    minFontSize: number;
    maxLines: number;
    stepPx?: number;
  }
): { fontSize: number; lines: string[] } {
  const cleaned = sanitizeDaltoCardText(raw, 180);
  if (!cleaned) return { fontSize: opts.baseFontSize, lines: [] };

  const step = opts.stepPx ?? 2;
  const totalUnits = measureTextUnits(cleaned);
  let chosenSize = opts.minFontSize;
  let chosenLines: string[] = [];

  for (let size = opts.baseFontSize; size >= opts.minFontSize; size -= step) {
    const maxUnitsPerLine = Math.max(8, opts.maxWidthPx / (size * 0.94));
    const candidate = splitBalancedLines(cleaned, maxUnitsPerLine, opts.maxLines + 2);
    chosenSize = size;
    chosenLines = candidate;

    if (candidate.length <= opts.maxLines) {
      const last = candidate[candidate.length - 1] ?? "";
      const hasTinyOrphan = candidate.length > 1 && measureTextUnits(last) < 3.5;
      if (!hasTinyOrphan || size === opts.minFontSize) {
        return { fontSize: size, lines: candidate };
      }
    }
  }

  if (chosenLines.length > opts.maxLines) {
    const targetUnits = Math.ceil((totalUnits / opts.maxLines) * 1.08);
    const maxUnitsAtMin = opts.maxWidthPx / (opts.minFontSize * 0.94);
    if (targetUnits <= maxUnitsAtMin * 1.08) {
      return {
        fontSize: opts.minFontSize,
        lines: splitBalancedLines(cleaned, targetUnits, opts.maxLines),
      };
    }
    const trimmed = chosenLines.slice(0, opts.maxLines);
    const lastIdx = trimmed.length - 1;
    trimmed[lastIdx] = `${trimmed[lastIdx].replace(/[.,…\s]+$/, "")}…`;
    return { fontSize: opts.minFontSize, lines: trimmed };
  }

  return { fontSize: chosenSize, lines: chosenLines };
}

// =========================================================================
// ELEMENT PALETTES FOR A / B / C / D SAJU CARDS
// =========================================================================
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

// =========================================================================
// SHARED VECTOR DECORATORS
// =========================================================================
function HeartSvg({ size = 24, color = "#ffc2df" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
      <path
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        fill={color}
      />
    </svg>
  );
}

function SpeechTailSvg({
  color = "#fffdf7",
  borderColor = "#4e3a8f",
  width = 44,
  height = 26,
}: {
  color?: string;
  borderColor?: string;
  width?: number;
  height?: number;
}) {
  return (
    <svg width={width} height={height} viewBox="0 0 44 26">
      <path d="M6 26 L22 2 L38 26 Z" fill={color} />
      <path d="M6 26 L22 4 L38 26" fill="none" stroke={borderColor} strokeWidth="4.5" strokeLinejoin="round" />
    </svg>
  );
}

function CornerBracketSvg({
  flipX = false,
  flipY = false,
  color = "rgba(255,234,185,0.88)",
  size = 54,
}: {
  flipX?: boolean;
  flipY?: boolean;
  color?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      style={{ transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})` }}
    >
      <path d="M4 52 L4 14 Q4 4 14 4 L52 4" fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
      <path d="M14 40 L14 14 L40 14" fill="none" stroke={color} strokeWidth="1.8" strokeOpacity="0.65" />
      <circle cx="14" cy="14" r="3" fill={color} />
    </svg>
  );
}

function FooterBrandRow({
  color = "rgba(255,255,255,0.9)",
  fontSize = 24,
  fontFamily = "Jua, sans-serif",
  text = FOOTER_BRAND_TEXT,
}: {
  color?: string;
  fontSize?: number;
  fontFamily?: string;
  text?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <span style={{ fontFamily, fontSize: `${fontSize}px`, fontWeight: 400, color, letterSpacing: "0.5px" }}>
        {text}
      </span>
    </div>
  );
}

function parseKoreanDateParts(todayDateShort: string, todayGanZhiLabel: string): {
  monthText: string;
  dayText: string;
  hanjaGanZhi: string;
} {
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

// =========================================================================
// 4 LUCKY FRAMES:
//   aurora   -> A. 다꾸 스티커 & 말풍선 포카
//   letter   -> B. 지브리 감성 포스터 (박스 0개)
//   receipt  -> C. 동양화 낙관 & 한지 띠지
//   wishcore -> D. 투명 아크릴 키링 포카 (히든 전용)
// =========================================================================

// A. LUCKY — 다꾸 스티커 & 말풍선 포카
function renderLuckyStickerElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const padX = is916 ? 44 : 38;
  const bubbleInnerW = p.width - padX * 2 - 76;
  const [gStart, gEnd] = p.pillGradient;
  const gradeShort = p.todayStory.scoreGradeLabel.split("·")[0].trim();

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: bubbleInnerW,
    baseFontSize: is916 ? 44 : 38,
    minFontSize: 28,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: bubbleInnerW,
    baseFontSize: is916 ? 35 : 30,
    minFontSize: 23,
    maxLines: 2,
  });

  const dateClean = p.todayStory.todayDateShort.replace(/\s*\([^)]*\)/, "");
  const chips = [
    { label: `길시 ${p.shortLuckyTime}`, bg: "#fff0f6", rot: "-2deg", ink: "#9f2d5e" },
    { label: `방위 ${p.liveToday.luckyDirection}`, bg: "#f3ecff", rot: "1.5deg", ink: "#4e3a8f" },
    { label: p.shortLuckyColor, bg: "#fff8e6", rot: "-1.5deg", ink: "#925b0c" },
  ];
  const scoreSize = is916 ? 178 : 146;

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        background: "#2a1e44",
        fontFamily: "GowunDodum, sans-serif",
      }}
    >
      <img
        src={bgUri}
        width={p.width}
        height={p.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px`, objectFit: "cover" }}
      />

      {/* Soft warm mist strictly behind lower stickers */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${is916 ? 640 : 450}px`,
          background: "linear-gradient(180deg, rgba(42,26,64,0) 0%, rgba(42,26,64,0.34) 55%, rgba(42,26,64,0.58) 100%)",
          display: "flex",
        }}
      />

      {/* Playful corner deco */}
      <div style={{ position: "absolute", top: `${is916 ? 295 : 225}px`, right: "80px", display: "flex" }}>
        <HeartSvg size={is916 ? 32 : 26} color="#ffc2df" />
      </div>

      {/* TOP: Tilted Die-Cut Date Tag + Round Score Sticker */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          padding: `${is916 ? 50 : 34}px ${padX}px 0 ${padX}px`,
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            background: "rgba(255, 251, 240, 0.95)",
            border: `${is916 ? 6 : 5}px solid #ffffff`,
            borderRadius: "24px",
            padding: is916 ? "12px 26px" : "9px 22px",
            transform: "rotate(-3deg)",
            boxShadow: "0 10px 24px rgba(38,24,62,0.22)",
          }}
        >
          <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 30 : 25}px`, fontWeight: 400, color: "#3b2458" }}>
            {`${dateClean} · 오늘의 달토`}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: `${scoreSize}px`,
            height: `${scoreSize}px`,
            borderRadius: "999px",
            background: "linear-gradient(145deg, #ff7eb3 0%, #c0488e 100%)",
            border: `${is916 ? 10 : 8}px solid #ffffff`,
            transform: "rotate(7deg)",
            boxShadow: "0 14px 30px rgba(82, 24, 68, 0.34)",
          }}
        >
          <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 22 : 18}px`, fontWeight: 400, color: "#fff0f7", lineHeight: 1 }}>
            LUCKY!
          </span>
          <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 72 : 58}px`, fontWeight: 400, color: "#ffffff", lineHeight: 1.02 }}>
            {String(p.todayStory.score)}
          </span>
          <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 21 : 18}px`, fontWeight: 400, color: "#ffe4f0", lineHeight: 1 }}>
            {`${gradeShort} ★`}
          </span>
        </div>
      </div>

      {/* BOTTOM: Rank Sticker (left) + Speech Bubble with Tail (right-center, zero overlap!) + Mini Sticker Chips */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: `0 ${padX}px ${is916 ? 42 : 30}px ${padX}px`,
          gap: `${is916 ? 18 : 12}px`,
          position: "relative",
        }}
      >
        {/* Row above bubble: left tilted rank pill + right speech tail pointing up toward rabbit */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            width: "100%",
            paddingLeft: "14px",
            paddingRight: "130px",
            marginBottom: `${is916 ? -22 : -16}px`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              background: `linear-gradient(90deg, ${gStart}, ${gEnd})`,
              border: `${is916 ? 7 : 6}px solid #ffffff`,
              borderRadius: "999px",
              padding: is916 ? "10px 28px" : "8px 22px",
              transform: "rotate(-2.5deg)",
              boxShadow: "0 10px 24px rgba(42,20,76,0.28)",
              marginBottom: "14px",
            }}
          >
            <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 31 : 26}px`, fontWeight: 400, color: "#ffffff" }}>
              {`${p.todayRank.rank}위 ${p.todayRank.titleKo} · ${p.todayRank.subtitleKo}`}
            </span>
          </div>

          <div style={{ display: "flex", marginBottom: "-2px" }}>
            <SpeechTailSvg color="#fffdf7" borderColor="#4e3a8f" width={is916 ? 46 : 38} height={is916 ? 28 : 22} />
          </div>
        </div>

        {/* Cute Comic Speech Bubble */}
        <div
          style={{
            width: "100%",
            background: "rgba(255, 253, 247, 0.96)",
            border: "5px solid #4e3a8f",
            borderRadius: `${is916 ? 42 : 34}px`,
            padding: is916 ? "30px 38px 26px 38px" : "22px 32px 18px 32px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: is916 ? "10px" : "6px",
            boxShadow: "8px 10px 0px rgba(78, 58, 143, 0.28)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }}>
            {hlFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "Jua, sans-serif",
                  fontSize: `${hlFit.fontSize}px`,
                  fontWeight: 400,
                  color: "#261e3c",
                  textAlign: "center",
                  lineHeight: 1.24,
                }}
              >
                {line}
              </span>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }}>
            {descFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "Gaegu, sans-serif",
                  fontSize: `${descFit.fontSize}px`,
                  fontWeight: 700,
                  color: "#5b4875",
                  textAlign: "center",
                  lineHeight: 1.28,
                }}
              >
                {line}
              </span>
            ))}
          </div>
        </div>

        {/* 3 Playful Tilted Mini Sticker Chips */}
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "12px", width: "100%" }}>
          {chips.map((c) => (
            <div
              key={c.label}
              style={{
                display: "flex",
                alignItems: "center",
                background: c.bg,
                border: `${is916 ? 5 : 4}px solid #ffffff`,
                borderRadius: "999px",
                padding: is916 ? "10px 22px" : "8px 18px",
                transform: `rotate(${c.rot})`,
                boxShadow: "0 8px 18px rgba(34,20,58,0.22)",
                fontFamily: "Jua, sans-serif",
                fontSize: `${is916 ? 25 : 21}px`,
                fontWeight: 400,
                color: c.ink,
              }}
            >
              {c.label}
            </div>
          ))}
        </div>

        <FooterBrandRow color="rgba(255,255,255,0.92)" fontSize={is916 ? 23 : 20} fontFamily="Jua, sans-serif" />
      </div>
    </div>
  );
}

// B. LUCKY — 지브리 감성 포스터 (박스 0개!)
function renderLuckyPosterElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const contentW = p.width - (is916 ? 128 : 112);
  const gradeShort = p.todayStory.scoreGradeLabel.split("·")[0].trim();

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 42 : 34,
    minFontSize: 26,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 29 : 24,
    minFontSize: 20,
    maxLines: 2,
  });

  const dateClean = p.todayStory.todayDateShort.replace(/\s*\([^)]*\)/, "");
  const chips = [`길시 ${p.shortLuckyTime}`, `방위 ${p.liveToday.luckyDirection}`, p.shortLuckyColor];

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        background: "#1c132c",
        fontFamily: "GowunBatang, serif",
      }}
    >
      <img
        src={bgUri}
        width={p.width}
        height={p.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px`, objectFit: "cover" }}
      />

      {/* Top delicate editorial scrim */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${is916 ? 260 : 200}px`,
          background: "linear-gradient(180deg, rgba(24,14,42,0.54) 0%, rgba(24,14,42,0) 100%)",
          display: "flex",
        }}
      />

      {/* Bottom smooth cinematic dusk gradient (ZERO box borders!) */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${is916 ? 820 : 560}px`,
          background:
            "linear-gradient(180deg, rgba(26,16,44,0) 0%, rgba(26,16,44,0.46) 36%, rgba(26,16,44,0.88) 76%, rgba(22,13,38,0.97) 100%)",
          display: "flex",
        }}
      />

      {/* Minimal delicate poster header */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: `${is916 ? 58 : 38}px`,
          gap: "10px",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div style={{ width: "74px", height: "1.5px", background: "rgba(255,243,214,0.65)", display: "flex" }} />
          <span
            style={{
              fontFamily: "GowunDodum, sans-serif",
              fontSize: `${is916 ? 25 : 22}px`,
              fontWeight: 400,
              color: "#fff3d6",
              letterSpacing: "3px",
            }}
          >
            {`${dateClean} · ${p.todayStory.todayGanZhiLabel}`}
          </span>
          <div style={{ width: "74px", height: "1.5px", background: "rgba(255,243,214,0.65)", display: "flex" }} />
        </div>
        <span
          style={{
            fontFamily: "GowunBatang, serif",
            fontSize: `${is916 ? 21 : 18}px`,
            fontWeight: 700,
            color: "rgba(255,255,255,0.78)",
            letterSpacing: "5px",
          }}
        >
          DALTO MOONLIGHT TALE
        </span>
      </div>

      {/* Bottom Pure Cinematic Typography — ZERO boxes! */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: `0 ${is916 ? 64 : 56}px ${is916 ? 58 : 38}px ${is916 ? 64 : 56}px`,
          gap: `${is916 ? 20 : 12}px`,
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <span
            style={{
              fontFamily: "GowunDodum, sans-serif",
              fontSize: `${is916 ? 27 : 23}px`,
              fontWeight: 400,
              color: "#f7d78c",
              letterSpacing: "2.5px",
            }}
          >
            {`오늘의 신분 · ${p.todayRank.rank}위 · ${gradeShort}`}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", gap: "18px" }}>
          <span
            style={{
              fontFamily: "GowunBatang, serif",
              fontSize: `${is916 ? 90 : 72}px`,
              fontWeight: 700,
              color: "#ffffff",
              lineHeight: 1.05,
              textShadow: "0 6px 28px rgba(0,0,0,0.45)",
            }}
          >
            {p.todayRank.titleKo}
          </span>
          <span
            style={{
              fontFamily: "GowunBatang, serif",
              fontSize: `${is916 ? 50 : 40}px`,
              fontWeight: 700,
              color: "#fde68a",
              lineHeight: 1,
            }}
          >
            {`${p.todayStory.score}점`}
          </span>
        </div>

        <div
          style={{
            width: "120px",
            height: "2px",
            background: "linear-gradient(90deg, rgba(247,215,140,0), rgba(247,215,140,0.85), rgba(247,215,140,0))",
            display: "flex",
          }}
        />

        {/* Cinema Subtitle style Saju reading */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: is916 ? "10px" : "6px" }}>
          {hlFit.lines.map((line, i) => (
            <span
              key={i}
              style={{
                fontFamily: "GowunBatang, serif",
                fontSize: `${hlFit.fontSize}px`,
                fontWeight: 700,
                color: "#fff6db",
                textAlign: "center",
                lineHeight: 1.34,
                textShadow: "0 4px 16px rgba(0,0,0,0.65)",
              }}
            >
              {line}
            </span>
          ))}
          {descFit.lines.map((line, i) => (
            <span
              key={i}
              style={{
                fontFamily: "GowunDodum, sans-serif",
                fontSize: `${descFit.fontSize}px`,
                fontWeight: 400,
                color: "rgba(255,250,242,0.88)",
                textAlign: "center",
                lineHeight: 1.48,
              }}
            >
              {line}
            </span>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "14px", marginTop: "4px" }}>
          {chips.map((t) => (
            <div
              key={t}
              style={{
                display: "flex",
                padding: is916 ? "10px 22px" : "8px 18px",
                borderRadius: "999px",
                background: "rgba(255,255,255,0.11)",
                border: "1.5px solid rgba(247,215,140,0.42)",
                color: "#fff5dc",
                fontFamily: "GowunDodum, sans-serif",
                fontSize: `${is916 ? 23 : 20}px`,
                fontWeight: 400,
              }}
            >
              {t}
            </div>
          ))}
        </div>

        <FooterBrandRow color="rgba(255,243,214,0.68)" fontSize={is916 ? 23 : 20} fontFamily="GowunBatang, serif" />
      </div>
    </div>
  );
}

// C. LUCKY — 동양화 낙관 & 한지 띠지 (book-obi)
function renderLuckySealObiElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const padX = is916 ? 62 : 52;
  const contentW = p.width - padX * 2;
  const { monthText, dayText, hanjaGanZhi } = parseKoreanDateParts(
    p.todayStory.todayDateShort,
    p.todayStory.todayGanZhiLabel
  );
  const sealLabel = resolveLuckSealText(p.todayStory.score);
  const gradeShort = p.todayStory.scoreGradeLabel.split("·")[0].trim();

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 39 : 33,
    minFontSize: 25,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 27 : 23,
    minFontSize: 20,
    maxLines: 2,
  });
  const stampSize = is916 ? 138 : 114;

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        background: "#261b30",
        fontFamily: "GowunBatang, serif",
      }}
    >
      <img
        src={bgUri}
        width={p.width}
        height={p.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px`, objectFit: "cover" }}
      />

      {/* Delicate 4-corner oriental gold hairlines */}
      <div style={{ position: "absolute", top: "26px", left: "26px", display: "flex" }}>
        <CornerBracketSvg size={is916 ? 54 : 44} color="rgba(255,234,185,0.88)" />
      </div>
      <div style={{ position: "absolute", top: "26px", right: "26px", display: "flex" }}>
        <CornerBracketSvg flipX size={is916 ? 54 : 44} color="rgba(255,234,185,0.88)" />
      </div>
      <div style={{ position: "absolute", bottom: "26px", left: "26px", display: "flex" }}>
        <CornerBracketSvg flipY size={is916 ? 54 : 44} color="rgba(255,234,185,0.88)" />
      </div>
      <div style={{ position: "absolute", bottom: "26px", right: "26px", display: "flex" }}>
        <CornerBracketSvg flipX flipY size={is916 ? 54 : 44} color="rgba(255,234,185,0.88)" />
      </div>

      {/* TOP: Vertical Cream Hanji Bookmark + Vermilion Artist Stamp */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          padding: `${is916 ? 62 : 42}px ${padX}px 0 ${padX}px`,
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            background: "rgba(255, 250, 240, 0.90)",
            border: "2.5px solid #d4a359",
            borderRadius: "14px",
            padding: is916 ? "18px 18px" : "12px 14px",
            gap: is916 ? "6px" : "4px",
            boxShadow: "0 10px 24px rgba(32,18,12,0.22)",
          }}
        >
          <span style={{ fontFamily: "YeonSung, serif", fontSize: `${is916 ? 26 : 22}px`, fontWeight: 400, color: "#9f2d5e" }}>
            달토
          </span>
          <div style={{ width: "24px", height: "1.5px", background: "#d4a359", display: "flex" }} />
          <span style={{ fontFamily: "GowunBatang, serif", fontSize: `${is916 ? 24 : 20}px`, fontWeight: 700, color: "#2b2038" }}>
            {monthText}
          </span>
          <span style={{ fontFamily: "GowunBatang, serif", fontSize: `${is916 ? 24 : 20}px`, fontWeight: 700, color: "#2b2038" }}>
            {dayText}
          </span>
          <span style={{ fontFamily: "GowunBatang, serif", fontSize: `${is916 ? 22 : 19}px`, fontWeight: 700, color: "#78583c" }}>
            {hanjaGanZhi}
          </span>
        </div>

        {/* Vermilion Oriental Stamp (낙관) */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: `${stampSize}px`,
            height: `${stampSize}px`,
            borderRadius: "24px",
            background: "rgba(186, 46, 62, 0.92)",
            border: "4px solid #ffd9de",
            transform: "rotate(4deg)",
            boxShadow: "0 12px 26px rgba(120, 20, 32, 0.34)",
            padding: "8px",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              borderRadius: "16px",
              border: "2.5px solid rgba(255,232,236,0.75)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span style={{ fontFamily: "YeonSung, serif", fontSize: `${is916 ? 24 : 20}px`, fontWeight: 400, color: "#ffe8ec", lineHeight: 1 }}>
              {`길운·${p.todayRank.rank}위`}
            </span>
            <span style={{ fontFamily: "YeonSung, serif", fontSize: `${is916 ? 56 : 44}px`, fontWeight: 400, color: "#ffffff", lineHeight: 1.05 }}>
              {String(p.todayStory.score)}
            </span>
          </div>
        </div>
      </div>

      {/* BOTTOM: Slim Full-Width Translucent Hanji Book-Obi (띠지) floating above bottom edge */}
      <div style={{ display: "flex", flexDirection: "column", width: "100%", paddingBottom: `${is916 ? 72 : 48}px`, position: "relative" }}>
        <div
          style={{
            width: "100%",
            height: "4px",
            background: "linear-gradient(90deg, rgba(212,163,89,0.25), #e5be75, rgba(212,163,89,0.25))",
            display: "flex",
          }}
        />
        <div
          style={{
            width: "100%",
            background: "rgba(255, 250, 241, 0.87)",
            padding: is916 ? `30px ${padX}px 28px ${padX}px` : `22px ${padX}px 20px ${padX}px`,
            display: "flex",
            flexDirection: "column",
            gap: is916 ? "14px" : "10px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "14px" }}>
              <span style={{ fontFamily: "YeonSung, serif", fontSize: `${is916 ? 60 : 48}px`, fontWeight: 400, color: "#261e3c", lineHeight: 1 }}>
                {p.todayRank.titleKo}
              </span>
              <span style={{ fontFamily: "GowunBatang, serif", fontSize: `${is916 ? 26 : 22}px`, fontWeight: 700, color: "#925b0c" }}>
                {`${p.todayRank.subtitleKo} · ${gradeShort}`}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: is916 ? "6px 18px" : "5px 14px",
                borderRadius: "10px",
                border: "2.5px solid #b5384a",
                color: "#b5384a",
                fontFamily: "GowunBatang, serif",
                fontSize: `${is916 ? 24 : 20}px`,
                fontWeight: 700,
              }}
            >
              {sealLabel}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            {hlFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "GowunBatang, serif",
                  fontSize: `${hlFit.fontSize}px`,
                  fontWeight: 700,
                  color: "#261e3c",
                  lineHeight: 1.32,
                }}
              >
                {line}
              </span>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            {descFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "GowunDodum, sans-serif",
                  fontSize: `${descFit.fontSize}px`,
                  fontWeight: 400,
                  color: "#4c435e",
                  lineHeight: 1.46,
                }}
              >
                {line}
              </span>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: "10px",
              borderTop: "1.5px solid rgba(180,140,86,0.38)",
            }}
          >
            <span style={{ fontFamily: "GowunDodum, sans-serif", fontSize: `${is916 ? 23 : 20}px`, fontWeight: 400, color: "#78583c" }}>
              {`길시 ${p.shortLuckyTime} · 방위 ${p.liveToday.luckyDirection} · ${p.shortLuckyColor}`}
            </span>
            <FooterBrandRow color="#4e3a8f" fontSize={is916 ? 26 : 22} fontFamily="YeonSung, serif" text="달토사주" />
          </div>
        </div>
        <div
          style={{
            width: "100%",
            height: "4px",
            background: "linear-gradient(90deg, rgba(212,163,89,0.25), #e5be75, rgba(212,163,89,0.25))",
            display: "flex",
          }}
        />
      </div>
    </div>
  );
}

// D. LUCKY — 투명 아크릴 키링 포카 (히든 전용)
function renderLuckyAcrylicElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const padX = is916 ? 46 : 38;
  const orbSize = is916 ? 158 : 132;
  const bubbleW = p.width - padX * 2 - orbSize - 18 - 60;
  const variantMeta = LUCKY_RANK_VARIANT_META[p.variant as keyof typeof LUCKY_RANK_VARIANT_META];
  const gradeShort = p.todayStory.scoreGradeLabel.split("·")[0].trim();

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: bubbleW,
    baseFontSize: is916 ? 37 : 31,
    minFontSize: 24,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: bubbleW,
    baseFontSize: is916 ? 25 : 21,
    minFontSize: 19,
    maxLines: 2,
  });

  const dateClean = p.todayStory.todayDateShort.replace(/\s*\([^)]*\)/, "");

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        background: "#1f1538",
        fontFamily: "GowunDodum, sans-serif",
      }}
    >
      <img
        src={bgUri}
        width={p.width}
        height={p.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px`, objectFit: "cover" }}
      />

      {/* Sheer Holographic Prism Overlay */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${p.height}px`,
          background:
            "linear-gradient(128deg, rgba(255,255,255,0) 14%, rgba(255,255,255,0.20) 22%, rgba(216,180,254,0.12) 28%, rgba(255,255,255,0) 36%, rgba(251,207,232,0.12) 72%, rgba(165,243,252,0.12) 82%, rgba(255,255,255,0) 90%)",
          display: "flex",
        }}
      />

      {/* Thin iridescent acrylic rim */}
      <div
        style={{
          position: "absolute",
          top: "16px",
          left: "16px",
          width: `${p.width - 32}px`,
          height: `${p.height - 32}px`,
          borderRadius: "46px",
          border: "3px solid rgba(255,255,255,0.60)",
          display: "flex",
        }}
      />

      {/* Soft violet prism depth behind sheer widgets */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${is916 ? 680 : 470}px`,
          background: "linear-gradient(180deg, rgba(35,20,66,0) 0%, rgba(35,20,66,0.52) 58%, rgba(35,20,66,0.80) 100%)",
          display: "flex",
        }}
      />

      {/* TOP: Cute Keyring Eyelet Hole + Translucent Pills */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: `${is916 ? 34 : 24}px ${padX}px 0 ${padX}px`,
          gap: `${is916 ? 14 : 10}px`,
          position: "relative",
        }}
      >
        <div
          style={{
            width: `${is916 ? 42 : 34}px`,
            height: `${is916 ? 42 : 34}px`,
            borderRadius: "999px",
            background: "rgba(255,255,255,0.26)",
            border: "4px solid rgba(255,255,255,0.86)",
            display: "flex",
          }}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: is916 ? "10px 24px" : "8px 20px",
              borderRadius: "999px",
              background: "rgba(28, 18, 52, 0.46)",
              border: "2px solid rgba(255,255,255,0.58)",
              color: "#ffffff",
              fontSize: `${is916 ? 25 : 21}px`,
              fontFamily: "Jua, sans-serif",
            }}
          >
            <span>{`${dateClean} · #${p.variant} ${variantMeta?.label ?? "히든"}`}</span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: is916 ? "10px 24px" : "8px 20px",
              borderRadius: "999px",
              background: "rgba(255, 255, 255, 0.26)",
              border: "2px solid rgba(255,255,255,0.75)",
              color: "#ffffff",
              fontSize: `${is916 ? 25 : 21}px`,
              fontFamily: "Jua, sans-serif",
            }}
          >
            {`NO.${String(p.todayRank.rank).padStart(2, "0")} ${p.todayRank.titleKo}`}
          </div>
        </div>
      </div>

      {/* BOTTOM: Separated Translucent Glass Widgets (NO giant solid slab!) */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: `0 ${padX}px ${is916 ? 48 : 32}px ${padX}px`,
          gap: `${is916 ? 16 : 12}px`,
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "stretch", gap: "16px", width: "100%" }}>
          <div
            style={{
              width: `${orbSize}px`,
              minHeight: `${orbSize}px`,
              borderRadius: `${is916 ? 40 : 32}px`,
              background: "linear-gradient(145deg, rgba(168,85,247,0.72), rgba(236,72,153,0.72))",
              border: "3px solid rgba(255,255,255,0.82)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 66 : 54}px`, color: "#ffffff", lineHeight: 1 }}>
              {String(p.todayStory.score)}
            </span>
            <span style={{ fontFamily: "GowunDodum, sans-serif", fontSize: `${is916 ? 21 : 18}px`, color: "#fff0f8", marginTop: "4px" }}>
              {`점 · ${gradeShort}`}
            </span>
          </div>

          <div
            style={{
              flex: 1,
              borderRadius: `${is916 ? 38 : 30}px`,
              background: "rgba(255, 255, 255, 0.22)",
              border: "2.5px solid rgba(255, 255, 255, 0.64)",
              padding: is916 ? "24px 30px" : "18px 24px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              {hlFit.lines.map((line, i) => (
                <span
                  key={i}
                  style={{
                    fontFamily: "Jua, sans-serif",
                    fontSize: `${hlFit.fontSize}px`,
                    color: "#ffffff",
                    lineHeight: 1.24,
                    textShadow: "0 2px 12px rgba(24,10,48,0.45)",
                  }}
                >
                  {line}
                </span>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              {descFit.lines.map((line, i) => (
                <span
                  key={i}
                  style={{
                    fontFamily: "GowunDodum, sans-serif",
                    fontSize: `${descFit.fontSize}px`,
                    color: "rgba(255,255,255,0.92)",
                    lineHeight: 1.4,
                  }}
                >
                  {line}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* 3 Floating Dark Frosted Mini Widgets */}
        <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", width: "100%" }}>
          {[
            { k: "행운 길시", v: p.shortLuckyTime },
            { k: "행운 방위", v: p.liveToday.luckyDirection },
            { k: "행운 컬러", v: p.shortLuckyColor },
          ].map((w) => (
            <div
              key={w.k}
              style={{
                flex: 1,
                borderRadius: `${is916 ? 26 : 22}px`,
                background: "rgba(24, 15, 48, 0.46)",
                border: "2px solid rgba(255,255,255,0.46)",
                padding: is916 ? "14px 14px" : "10px 10px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <span style={{ fontSize: `${is916 ? 19 : 17}px`, color: "#f9a8d4" }}>{w.k}</span>
              <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 24 : 20}px`, color: "#ffffff" }}>{w.v}</span>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "center" }}>
          <FooterBrandRow
            color="rgba(255,255,255,0.88)"
            fontSize={is916 ? 22 : 19}
            fontFamily="Jua, sans-serif"
            text="daltosaju.com · CLEAR ACRYLIC EDITION"
          />
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 4 SAJU FRAMES:
//   personalColor -> A. 다꾸 사주 스티커 & 말풍선
//   dreamCover    -> B. 물상 감성 포스터 (박스 0개)
//   passport      -> C. 명리 낙관 & 한지 띠지
//   opalHidden    -> D. 오팔 아크릴 키링 포카 (히든 전용)
// =========================================================================

// A. SAJU — 다꾸 사주 스티커 & 말풍선
function renderSajuStickerElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const padX = is916 ? 44 : 38;
  const bubbleInnerW = p.width - padX * 2 - 76;
  const theme = ELEMENT_CARD_THEME[p.stemTheme.element];
  const tierShort = p.report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR · 상위 3%";
  const tierTop = tierShort.split("·")[0]?.trim() || "SSR";
  const tierBot = tierShort.split("·")[1]?.trim() || "상위 3%";

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: bubbleInnerW,
    baseFontSize: is916 ? 43 : 37,
    minFontSize: 28,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: bubbleInnerW,
    baseFontSize: is916 ? 34 : 29,
    minFontSize: 22,
    maxLines: 2,
  });

  const rots = ["-3deg", "2deg", "-1.5deg", "3deg"];

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        background: theme.darkBg,
        fontFamily: "GowunDodum, sans-serif",
      }}
    >
      <img
        src={bgUri}
        width={p.width}
        height={p.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px`, objectFit: "cover" }}
      />

      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${is916 ? 660 : 460}px`,
          background: `linear-gradient(180deg, rgba(${theme.duskRgb},0) 0%, rgba(${theme.duskRgb},0.36) 55%, rgba(${theme.duskRgb},0.64) 100%)`,
          display: "flex",
        }}
      />

      {/* TOP: Die-cut Stem Pill + Rarity Sticker */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          padding: `${is916 ? 50 : 34}px ${padX}px 0 ${padX}px`,
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            background: theme.softChipBg,
            border: `${is916 ? 6 : 5}px solid #ffffff`,
            borderRadius: "999px",
            padding: is916 ? "12px 28px" : "9px 22px",
            transform: "rotate(-3deg)",
            boxShadow: "0 10px 24px rgba(16,32,26,0.26)",
          }}
        >
          <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 32 : 27}px`, fontWeight: 400, color: theme.deepInk }}>
            {`${p.stemTheme.stemLabelKo}(${p.stemTheme.stemHanja}) · ${p.stemTheme.themeLabel}`}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            background: "linear-gradient(135deg, #fde68a, #f59e0b)",
            border: `${is916 ? 7 : 6}px solid #ffffff`,
            borderRadius: "26px",
            padding: is916 ? "12px 24px" : "9px 18px",
            transform: "rotate(5deg)",
            boxShadow: "0 12px 26px rgba(42,26,10,0.28)",
          }}
        >
          <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 20 : 17}px`, color: "#78350f", lineHeight: 1 }}>
            {tierTop}
          </span>
          <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 34 : 28}px`, color: "#ffffff", lineHeight: 1.1 }}>
            {tierBot}
          </span>
        </div>
      </div>

      {/* BOTTOM: Speech Bubble + 4 Tilted Die-Cut Pillar Stickers */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: `0 ${padX}px ${is916 ? 42 : 30}px ${padX}px`,
          gap: `${is916 ? 18 : 12}px`,
          position: "relative",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
          <div style={{ display: "flex", marginBottom: "-4px", paddingLeft: "110px" }}>
            <SpeechTailSvg color="#fffef8" borderColor={theme.accentHex} width={is916 ? 46 : 38} height={is916 ? 28 : 22} />
          </div>
          <div
            style={{
              width: "100%",
              background: "rgba(255, 254, 248, 0.96)",
              border: `5px solid ${theme.accentHex}`,
              borderRadius: `${is916 ? 42 : 34}px`,
              padding: is916 ? "28px 36px 24px 36px" : "20px 30px 16px 30px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: is916 ? "8px" : "5px",
              boxShadow: `8px 10px 0px rgba(${theme.duskRgb}, 0.36)`,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }}>
              {hlFit.lines.map((line, i) => (
                <span
                  key={i}
                  style={{
                    fontFamily: "Jua, sans-serif",
                    fontSize: `${hlFit.fontSize}px`,
                    fontWeight: 400,
                    color: theme.deepInk,
                    textAlign: "center",
                    lineHeight: 1.24,
                  }}
                >
                  {line}
                </span>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }}>
              {descFit.lines.map((line, i) => (
                <span
                  key={i}
                  style={{
                    fontFamily: "Gaegu, sans-serif",
                    fontSize: `${descFit.fontSize}px`,
                    fontWeight: 700,
                    color: "#3d4652",
                    textAlign: "center",
                    lineHeight: 1.28,
                  }}
                >
                  {line}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* 4 Mini Tilted Die-Cut Pillar Stickers */}
        <div style={{ display: "flex", justifyContent: "center", gap: is916 ? "16px" : "12px", width: "100%" }}>
          {p.report.pillars.slice(0, 4).map((pil, idx) => {
            const st = PILLAR_STICKER_STYLES[pil.stemElement];
            const isMe = pil.label === "일주";
            return (
              <div
                key={pil.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  flex: 1,
                  background: st.bg,
                  border: `${is916 ? 6 : 5}px solid ${isMe ? "#fde047" : "#ffffff"}`,
                  borderRadius: `${is916 ? 26 : 22}px`,
                  padding: is916 ? "14px 8px" : "10px 6px",
                  transform: `rotate(${rots[idx] ?? "0deg"})`,
                  boxShadow: "0 10px 20px rgba(16,24,32,0.28)",
                }}
              >
                <span style={{ fontFamily: "Jua, sans-serif", fontSize: `${is916 ? 21 : 18}px`, color: st.ink }}>
                  {`${pil.label}${isMe ? " ★" : ""}`}
                </span>
                <span
                  style={{
                    fontFamily: "GowunBatang, serif",
                    fontSize: `${is916 ? 40 : 32}px`,
                    fontWeight: 700,
                    color: st.ink,
                    lineHeight: 1.15,
                  }}
                >
                  {pil.hanja}
                </span>
              </div>
            );
          })}
        </div>

        <FooterBrandRow
          color="rgba(255,255,255,0.92)"
          fontSize={is916 ? 23 : 20}
          fontFamily="Jua, sans-serif"
          text={`개운 컬러 ${formatShortLuckyColor(p.nature.missingColorShort)} · 행운숫자 ${p.nature.missingNumbers} · daltosaju.com`}
        />
      </div>
    </div>
  );
}

// B. SAJU — 물상 감성 포스터 (박스 0개!)
function renderSajuPosterElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const contentW = p.width - (is916 ? 128 : 112);
  const theme = ELEMENT_CARD_THEME[p.stemTheme.element];
  const tierShort = p.report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR · 상위 3%";

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 40 : 33,
    minFontSize: 26,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 28 : 23,
    minFontSize: 20,
    maxLines: 2,
  });

  const chips = [
    p.nature.dominantSummary,
    `${p.nature.missingNameKo} ${p.nature.missingPct}% 보완`,
    `개운 ${formatShortLuckyColor(p.nature.missingColorShort)} · ${p.nature.missingNumbers}`,
  ];

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        background: theme.darkBg,
        fontFamily: "GowunBatang, serif",
      }}
    >
      <img
        src={bgUri}
        width={p.width}
        height={p.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px`, objectFit: "cover" }}
      />

      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${is916 ? 260 : 200}px`,
          background: `linear-gradient(180deg, rgba(${theme.duskRgb},0.54) 0%, rgba(${theme.duskRgb},0) 100%)`,
          display: "flex",
        }}
      />

      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${is916 ? 830 : 580}px`,
          background: `linear-gradient(180deg, rgba(${theme.duskRgb},0) 0%, rgba(${theme.duskRgb},0.48) 34%, rgba(${theme.duskRgb},0.90) 76%, rgba(${theme.duskRgb},0.97) 100%)`,
          display: "flex",
        }}
      />

      {/* Minimal Header */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: `${is916 ? 58 : 38}px`,
          gap: "10px",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{ width: "70px", height: "1.5px", background: theme.lightBorder, display: "flex" }} />
          <span
            style={{
              fontFamily: "GowunDodum, sans-serif",
              fontSize: `${is916 ? 24 : 21}px`,
              color: theme.lightText,
              letterSpacing: "3px",
            }}
          >
            {`NO.${p.stemEditorial.stemNo} · ${p.stemTheme.stemLabelKo}(${p.stemTheme.stemHanja}${p.stemEditorial.elementHanja}) · ${tierShort}`}
          </span>
          <div style={{ width: "70px", height: "1.5px", background: theme.lightBorder, display: "flex" }} />
        </div>
        <span
          style={{
            fontFamily: "GowunBatang, serif",
            fontSize: `${is916 ? 21 : 18}px`,
            fontWeight: 700,
            color: "rgba(255,255,255,0.74)",
            letterSpacing: "5px",
          }}
        >
          {`${p.stemEditorial.editorialTitle} · 사주 물상 도감`}
        </span>
      </div>

      {/* Bottom Pure Cinematic Typography — ZERO boxes! */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: `0 ${is916 ? 64 : 56}px ${is916 ? 56 : 36}px ${is916 ? 64 : 56}px`,
          gap: `${is916 ? 18 : 11}px`,
          position: "relative",
        }}
      >
        <span
          style={{
            fontFamily: "GowunBatang, serif",
            fontSize: `${is916 ? 88 : 70}px`,
            fontWeight: 700,
            color: "#ffffff",
            lineHeight: 1.05,
            textShadow: "0 6px 28px rgba(0,0,0,0.45)",
          }}
        >
          {p.stemTheme.themeLabel}
        </span>

        {/* Inline 4-Pillar Calligraphy */}
        <div style={{ display: "flex", alignItems: "center", gap: is916 ? "34px" : "26px" }}>
          {p.report.pillars.slice(0, 4).map((pil) => {
            const isMe = pil.label === "일주";
            return (
              <div key={pil.label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }}>
                <span
                  style={{
                    fontFamily: "GowunDodum, sans-serif",
                    fontSize: `${is916 ? 20 : 18}px`,
                    color: isMe ? "#fde68a" : "rgba(255,255,255,0.68)",
                  }}
                >
                  {`${pil.label}${isMe ? " ★" : ""}`}
                </span>
                <span
                  style={{
                    fontFamily: "GowunBatang, serif",
                    fontSize: `${is916 ? 38 : 32}px`,
                    fontWeight: 700,
                    color: isMe ? theme.lightText : "#ffffff",
                  }}
                >
                  {pil.hanja}
                </span>
              </div>
            );
          })}
        </div>

        <div
          style={{
            width: "120px",
            height: "2px",
            background: `linear-gradient(90deg, rgba(255,255,255,0), ${theme.lightText}, rgba(255,255,255,0))`,
            display: "flex",
          }}
        />

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: is916 ? "8px" : "5px" }}>
          {hlFit.lines.map((line, i) => (
            <span
              key={i}
              style={{
                fontFamily: "GowunBatang, serif",
                fontSize: `${hlFit.fontSize}px`,
                fontWeight: 700,
                color: theme.lightText,
                textAlign: "center",
                lineHeight: 1.32,
              }}
            >
              {line}
            </span>
          ))}
          {descFit.lines.map((line, i) => (
            <span
              key={i}
              style={{
                fontFamily: "GowunDodum, sans-serif",
                fontSize: `${descFit.fontSize}px`,
                fontWeight: 400,
                color: "rgba(255,255,255,0.88)",
                textAlign: "center",
                lineHeight: 1.48,
              }}
            >
              {line}
            </span>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "14px", marginTop: "4px" }}>
          {chips.map((t) => (
            <div
              key={t}
              style={{
                display: "flex",
                padding: is916 ? "10px 22px" : "8px 18px",
                borderRadius: "999px",
                background: "rgba(255,255,255,0.11)",
                border: `1.5px solid ${theme.lightBorder}`,
                color: theme.lightText,
                fontFamily: "GowunDodum, sans-serif",
                fontSize: `${is916 ? 23 : 20}px`,
                fontWeight: 400,
              }}
            >
              {t}
            </div>
          ))}
        </div>

        <FooterBrandRow color="rgba(255,255,255,0.68)" fontSize={is916 ? 23 : 20} fontFamily="GowunBatang, serif" />
      </div>
    </div>
  );
}

// C. SAJU — 명리 낙관 & 한지 띠지 (book-obi)
function renderSajuSealObiElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const padX = is916 ? 62 : 52;
  const contentW = p.width - padX * 2;
  const theme = ELEMENT_CARD_THEME[p.stemTheme.element];
  const tierShort = p.report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR · 상위 3%";
  const tierPercent = tierShort.split("·")[1]?.trim() || tierShort;

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 38 : 32,
    minFontSize: 24,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 26 : 22,
    minFontSize: 19,
    maxLines: 2,
  });
  const stampSize = is916 ? 136 : 112;

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        background: theme.darkBg,
        fontFamily: "GowunBatang, serif",
      }}
    >
      <img
        src={bgUri}
        width={p.width}
        height={p.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px`, objectFit: "cover" }}
      />

      {/* 4-corner oriental hairlines */}
      <div style={{ position: "absolute", top: "26px", left: "26px", display: "flex" }}>
        <CornerBracketSvg size={is916 ? 54 : 44} color={theme.lightText} />
      </div>
      <div style={{ position: "absolute", top: "26px", right: "26px", display: "flex" }}>
        <CornerBracketSvg flipX size={is916 ? 54 : 44} color={theme.lightText} />
      </div>
      <div style={{ position: "absolute", bottom: "26px", left: "26px", display: "flex" }}>
        <CornerBracketSvg flipY size={is916 ? 54 : 44} color={theme.lightText} />
      </div>
      <div style={{ position: "absolute", bottom: "26px", right: "26px", display: "flex" }}>
        <CornerBracketSvg flipX flipY size={is916 ? 54 : 44} color={theme.lightText} />
      </div>

      {/* TOP: Vertical Hanja Bookmark + Vermilion Stamp */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          padding: `${is916 ? 62 : 42}px ${padX}px 0 ${padX}px`,
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            background: "rgba(252, 254, 250, 0.90)",
            border: `2.5px solid ${theme.accentHex}`,
            borderRadius: "14px",
            padding: is916 ? "18px 18px" : "12px 14px",
            gap: is916 ? "6px" : "4px",
            boxShadow: "0 10px 24px rgba(16,24,20,0.22)",
          }}
        >
          <span style={{ fontFamily: "YeonSung, serif", fontSize: `${is916 ? 26 : 22}px`, color: theme.accentHex }}>물상</span>
          <div style={{ width: "24px", height: "1.5px", background: theme.accentHex, display: "flex" }} />
          <span style={{ fontFamily: "GowunBatang, serif", fontSize: `${is916 ? 32 : 26}px`, fontWeight: 700, color: theme.deepInk }}>
            {p.stemTheme.stemHanja}
          </span>
          <span style={{ fontFamily: "GowunBatang, serif", fontSize: `${is916 ? 32 : 26}px`, fontWeight: 700, color: theme.deepInk }}>
            {p.stemEditorial.elementHanja}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: `${stampSize}px`,
            height: `${stampSize}px`,
            borderRadius: "24px",
            background: "rgba(186, 46, 62, 0.92)",
            border: "4px solid #ffd9de",
            transform: "rotate(-4deg)",
            boxShadow: "0 12px 26px rgba(120, 20, 32, 0.34)",
            padding: "8px",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              borderRadius: "16px",
              border: "2.5px solid rgba(255,232,236,0.75)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span style={{ fontFamily: "YeonSung, serif", fontSize: `${is916 ? 22 : 18}px`, color: "#ffe8ec" }}>
              {tierPercent}
            </span>
            <span style={{ fontFamily: "YeonSung, serif", fontSize: `${is916 ? 38 : 30}px`, color: "#ffffff", lineHeight: 1.08 }}>
              {p.stemTheme.themeLabel}
            </span>
          </div>
        </div>
      </div>

      {/* BOTTOM: Slim Translucent Hanji Book-Obi (띠지) */}
      <div style={{ display: "flex", flexDirection: "column", width: "100%", paddingBottom: `${is916 ? 72 : 48}px`, position: "relative" }}>
        <div
          style={{
            width: "100%",
            height: "4px",
            background: `linear-gradient(90deg, rgba(255,255,255,0.2), ${theme.dotHex}, rgba(255,255,255,0.2))`,
            display: "flex",
          }}
        />
        <div
          style={{
            width: "100%",
            background: "rgba(252, 253, 248, 0.88)",
            padding: is916 ? `28px ${padX}px 26px ${padX}px` : `20px ${padX}px 18px ${padX}px`,
            display: "flex",
            flexDirection: "column",
            gap: is916 ? "14px" : "10px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
            <span style={{ fontFamily: "YeonSung, serif", fontSize: `${is916 ? 56 : 46}px`, color: theme.deepInk, lineHeight: 1 }}>
              {`${p.stemTheme.stemLabelKo} · ${p.stemTheme.themeLabel}`}
            </span>

            {/* Inline 4 Mini Hanja Seals */}
            <div style={{ display: "flex", gap: "8px" }}>
              {p.report.pillars.slice(0, 4).map((pil) => {
                const st = PILLAR_STICKER_STYLES[pil.stemElement];
                const isMe = pil.label === "일주";
                return (
                  <div
                    key={pil.label}
                    style={{
                      display: "flex",
                      padding: is916 ? "6px 13px" : "5px 10px",
                      borderRadius: "10px",
                      background: isMe ? theme.accentHex : st.bg,
                      color: isMe ? "#ffffff" : st.ink,
                      fontFamily: "GowunBatang, serif",
                      fontSize: `${is916 ? 25 : 21}px`,
                      fontWeight: 700,
                    }}
                  >
                    {pil.hanja}
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            {hlFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "GowunBatang, serif",
                  fontSize: `${hlFit.fontSize}px`,
                  fontWeight: 700,
                  color: "#1d2432",
                  lineHeight: 1.32,
                }}
              >
                {line}
              </span>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            {descFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "GowunDodum, sans-serif",
                  fontSize: `${descFit.fontSize}px`,
                  fontWeight: 400,
                  color: "#3f4a56",
                  lineHeight: 1.46,
                }}
              >
                {line}
              </span>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: "10px",
              borderTop: `1.5px solid rgba(${theme.duskRgb}, 0.22)`,
            }}
          >
            <span style={{ fontFamily: "GowunDodum, sans-serif", fontSize: `${is916 ? 22 : 19}px`, color: theme.accentHex }}>
              {`오행 ${p.nature.dominantSummary} · 보완 ${p.nature.missingNameKo} · 개운 ${formatShortLuckyColor(p.nature.missingColorShort)} · ${p.nature.missingNumbers}`}
            </span>
            <FooterBrandRow color="#4e3a8f" fontSize={is916 ? 26 : 22} fontFamily="YeonSung, serif" text="달토사주" />
          </div>
        </div>
        <div
          style={{
            width: "100%",
            height: "4px",
            background: `linear-gradient(90deg, rgba(255,255,255,0.2), ${theme.dotHex}, rgba(255,255,255,0.2))`,
            display: "flex",
          }}
        />
      </div>
    </div>
  );
}

// D. SAJU — 오팔 투명 아크릴 키링 포카 (히든 전용)
function renderSajuAcrylicElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const padX = is916 ? 46 : 38;
  const bubbleInnerW = p.width - padX * 2 - 72;
  const theme = ELEMENT_CARD_THEME[p.stemTheme.element];
  const variantMeta = STEM_BG_VARIANT_META[p.variant as StemBgVariant];

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: bubbleInnerW,
    baseFontSize: is916 ? 40 : 33,
    minFontSize: 25,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: bubbleInnerW,
    baseFontSize: is916 ? 26 : 22,
    minFontSize: 19,
    maxLines: 2,
  });

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
        background: theme.darkBg,
        fontFamily: "GowunDodum, sans-serif",
      }}
    >
      <img
        src={bgUri}
        width={p.width}
        height={p.height}
        alt=""
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px`, objectFit: "cover" }}
      />

      {/* Opal Holographic Prism Sheen */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${p.height}px`,
          background: `linear-gradient(128deg, rgba(255,255,255,0) 14%, rgba(255,255,255,0.20) 22%, ${theme.prismTint} 28%, rgba(255,255,255,0) 36%, rgba(186,230,253,0.14) 74%, rgba(255,255,255,0) 90%)`,
          display: "flex",
        }}
      />

      <div
        style={{
          position: "absolute",
          top: "16px",
          left: "16px",
          width: `${p.width - 32}px`,
          height: `${p.height - 32}px`,
          borderRadius: "46px",
          border: "3px solid rgba(255,255,255,0.60)",
          display: "flex",
        }}
      />

      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: `${p.width}px`,
          height: `${is916 ? 700 : 480}px`,
          background: `linear-gradient(180deg, rgba(${theme.duskRgb},0) 0%, rgba(${theme.duskRgb},0.52) 56%, rgba(${theme.duskRgb},0.82) 100%)`,
          display: "flex",
        }}
      />

      {/* TOP: Keyring Eyelet + Sheer Opal Pills */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: `${is916 ? 34 : 24}px ${padX}px 0 ${padX}px`,
          gap: `${is916 ? 14 : 10}px`,
          position: "relative",
        }}
      >
        <div
          style={{
            width: `${is916 ? 42 : 34}px`,
            height: `${is916 ? 42 : 34}px`,
            borderRadius: "999px",
            background: "rgba(255,255,255,0.26)",
            border: "4px solid rgba(255,255,255,0.86)",
            display: "flex",
          }}
        />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: is916 ? "10px 24px" : "8px 20px",
              borderRadius: "999px",
              background: `rgba(${theme.duskRgb}, 0.50)`,
              border: `2px solid ${theme.lightBorder}`,
              color: "#ffffff",
              fontSize: `${is916 ? 25 : 21}px`,
              fontFamily: "Jua, sans-serif",
            }}
          >
            <span>{`${p.stemTheme.stemLabelKo}(${p.stemTheme.stemHanja}) · ${p.stemTheme.themeLabel}`}</span>
          </div>

          <div
            style={{
              display: "flex",
              padding: is916 ? "10px 24px" : "8px 20px",
              borderRadius: "999px",
              background: "rgba(255,255,255,0.26)",
              border: "2px solid rgba(255,255,255,0.74)",
              color: "#ffffff",
              fontSize: `${is916 ? 24 : 20}px`,
              fontFamily: "Jua, sans-serif",
            }}
          >
            {`★ #${p.variant} ${variantMeta?.label ?? "히든"}`}
          </div>
        </div>
      </div>

      {/* BOTTOM: Floating Sheer Glass Widgets */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: `0 ${padX}px ${is916 ? 48 : 32}px ${padX}px`,
          gap: `${is916 ? 16 : 12}px`,
          position: "relative",
        }}
      >
        <div
          style={{
            width: "100%",
            borderRadius: `${is916 ? 38 : 30}px`,
            background: "rgba(255, 255, 255, 0.21)",
            border: "2.5px solid rgba(255, 255, 255, 0.64)",
            padding: is916 ? "24px 34px" : "18px 26px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }}>
            {hlFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "Jua, sans-serif",
                  fontSize: `${hlFit.fontSize}px`,
                  color: "#ffffff",
                  textAlign: "center",
                  lineHeight: 1.24,
                  textShadow: "0 2px 12px rgba(10,20,30,0.5)",
                }}
              >
                {line}
              </span>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }}>
            {descFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "GowunDodum, sans-serif",
                  fontSize: `${descFit.fontSize}px`,
                  color: "rgba(255,255,255,0.92)",
                  textAlign: "center",
                  lineHeight: 1.4,
                }}
              >
                {line}
              </span>
            ))}
          </div>
        </div>

        {/* 4 Floating Color-Dot Sheer Pillar Capsules */}
        <div style={{ display: "flex", gap: "12px", width: "100%" }}>
          {p.report.pillars.slice(0, 4).map((pil) => {
            const st = PILLAR_STICKER_STYLES[pil.stemElement];
            const isMe = pil.label === "일주";
            return (
              <div
                key={pil.label}
                style={{
                  flex: 1,
                  borderRadius: `${is916 ? 26 : 22}px`,
                  background: isMe ? "rgba(255,255,255,0.30)" : `rgba(${theme.duskRgb}, 0.48)`,
                  border: `2.5px solid ${isMe ? theme.lightText : "rgba(255,255,255,0.44)"}`,
                  padding: is916 ? "14px 8px" : "10px 6px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <div style={{ width: "10px", height: "10px", borderRadius: "999px", background: st.dot, display: "flex" }} />
                  <span style={{ fontSize: `${is916 ? 19 : 17}px`, color: "rgba(255,255,255,0.88)" }}>
                    {`${pil.label}${isMe ? " ★" : ""}`}
                  </span>
                </div>
                <span style={{ fontFamily: "GowunBatang, serif", fontSize: `${is916 ? 36 : 30}px`, fontWeight: 700, color: "#ffffff" }}>
                  {pil.hanja}
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: "flex", justifyContent: "center" }}>
          <FooterBrandRow
            color="rgba(255,255,255,0.88)"
            fontSize={is916 ? 22 : 19}
            fontFamily="Jua, sans-serif"
            text={`보완 ${p.nature.missingNameKo} · 개운 ${formatShortLuckyColor(p.nature.missingColorShort)} · ${p.nature.missingNumbers} · daltosaju.com`}
          />
        </div>
      </div>
    </div>
  );
}

function collectPayloadChars(p: ResolvedDaltoCardApiPayload): string {
  return [
    FOOTER_BRAND_TEXT,
    p.todayStory.todayDateShort,
    p.todayStory.todayGanZhiLabel,
    p.todayStory.scoreGradeLabel,
    p.todayStory.scoreTier,
    p.todayRank.titleKo,
    p.todayRank.subtitleKo,
    p.headline,
    p.description,
    p.recipientName,
    p.shortLuckyTime,
    p.shortLuckyColor,
    p.liveToday.luckyDirection,
    p.stemTheme.stemLabelKo,
    p.stemTheme.stemHanja,
    p.stemTheme.themeLabel,
    p.stemEditorial.elementHanja,
    p.stemEditorial.editorialTitle,
    p.nature.dominantNameKo,
    p.nature.dominantSummary,
    p.nature.missingNameKo,
    p.nature.missingColorShort,
    p.nature.missingNumbers,
    p.report.tierBadge,
    ...(p.report.hashtags || []),
    ...p.swatches.map((s) => s.label),
    ...p.report.pillars.map((pil) => `${pil.label}${pil.hanja}${pil.hangul}`),
    LUCKY_RANK_VARIANT_META[p.variant]?.label || "",
    STEM_BG_VARIANT_META[p.variant as StemBgVariant]?.label || "",
    "월일위점길시방위행운개운컬러숫자시주일주월주연주오늘의달토신분사주물상도감강세보완대길大吉길운吉運평온平穩충전充電길일吉日달토사주상위히든스페셜오행",
  ].join("");
}

export async function renderDaltoCardJpeg(
  payload: ResolvedDaltoCardApiPayload,
  opts?: { requestUrl?: string; quality?: number }
): Promise<Buffer> {
  const allChars = collectPayloadChars(payload);
  const rawArtPromise = loadDaltoStaticAssetBytes(payload.artworkPath, opts?.requestUrl);

  // Determine which concept (A/B/C/D) is active so we only fetch its 2-3 tiny TTF subsets
  const concept: "A" | "B" | "C" | "D" =
    payload.kind === "today_card"
      ? payload.luckyFrame === "letter"
        ? "B"
        : payload.luckyFrame === "receipt"
          ? "C"
          : payload.luckyFrame === "wishcore"
            ? "D"
            : "A"
      : payload.sajuFrame === "dreamCover"
        ? "B"
        : payload.sajuFrame === "passport"
          ? "C"
          : payload.sajuFrame === "opalHidden"
            ? "D"
            : "A";

  const fontRequests: Array<{
    name: string;
    family: SupportedGoogleFont;
    weight: 400 | 700;
  }> =
    concept === "A"
      ? [
          { name: "Jua", family: "Jua", weight: 400 },
          { name: "Gaegu", family: "Gaegu", weight: 700 },
          { name: "GowunBatang", family: "Gowun+Batang", weight: 700 },
          { name: "GowunDodum", family: "Gowun+Dodum", weight: 400 },
        ]
      : concept === "B"
        ? [
            { name: "GowunBatang", family: "Gowun+Batang", weight: 700 },
            { name: "GowunDodum", family: "Gowun+Dodum", weight: 400 },
          ]
        : concept === "C"
          ? [
              { name: "YeonSung", family: "Yeon+Sung", weight: 400 },
              { name: "GowunBatang", family: "Gowun+Batang", weight: 700 },
              { name: "GowunDodum", family: "Gowun+Dodum", weight: 400 },
            ]
          : [
              { name: "Jua", family: "Jua", weight: 400 },
              { name: "GowunDodum", family: "Gowun+Dodum", weight: 400 },
              { name: "GowunBatang", family: "Gowun+Batang", weight: 700 },
            ];

  const bgUriPromise = rawArtPromise.then((rawArt) =>
    prepareFullBleedCardBackdropUri(
      rawArt,
      payload.width,
      payload.height,
      payload.artworkSlot.w,
      payload.artworkSlot.h,
      {
        brightness: concept === "B" ? 0.84 : 0.9,
        artworkKey: payload.artworkPath,
      }
    )
  );

  const [bgUri, ...loadedBuffers] = await Promise.all([
    bgUriPromise,
    ...fontRequests.map((req) => loadGoogleFontSubset(req.family, req.weight, allChars)),
  ]);

  const fonts: Array<{
    name: string;
    data: ArrayBuffer;
    weight: 400 | 700;
    style: "normal";
  }> = [];
  fontRequests.forEach((req, idx) => {
    const ab = loadedBuffers[idx];
    if (ab) {
      fonts.push({ name: req.name, data: ab, weight: req.weight, style: "normal" });
    }
  });

  let element: ReactElement;
  if (payload.kind === "today_card") {
    if (payload.luckyFrame === "letter") {
      element = renderLuckyPosterElement(payload, bgUri);
    } else if (payload.luckyFrame === "receipt") {
      element = renderLuckySealObiElement(payload, bgUri);
    } else if (payload.luckyFrame === "wishcore") {
      element = renderLuckyAcrylicElement(payload, bgUri);
    } else {
      element = renderLuckyStickerElement(payload, bgUri);
    }
  } else if (payload.sajuFrame === "dreamCover") {
    element = renderSajuPosterElement(payload, bgUri);
  } else if (payload.sajuFrame === "passport") {
    element = renderSajuSealObiElement(payload, bgUri);
  } else if (payload.sajuFrame === "opalHidden") {
    element = renderSajuAcrylicElement(payload, bgUri);
  } else {
    element = renderSajuStickerElement(payload, bgUri);
  }

  const imageResponse = new ImageResponse(element, {
    width: payload.width,
    height: payload.height,
    fonts: fonts.length > 0 ? fonts : undefined,
  });

  const pngBuf = Buffer.from(await imageResponse.arrayBuffer());
  return sharp(pngBuf)
    .jpeg({ quality: opts?.quality ?? 90, mozjpeg: true })
    .toBuffer();
}
