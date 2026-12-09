import fs from "node:fs/promises";
import path from "node:path";
import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import {
  formatShortLuckyColor,
} from "./card-frames";
import {
  ELEMENT_BADGE_STYLES,
  STEM_BG_VARIANT_META,
  type StemBgVariant,
} from "./elementVisuals";
import { LUCKY_RANK_VARIANT_META } from "./luckyRanks";
import {
  sanitizeDaltoCardText,
  type ResolvedDaltoCardApiPayload,
} from "./dalto-card-api-specs";

const FOOTER_BRAND_TEXT = "daltosaju.com";
const RECEIPT_FOOTER_BRAND_TEXT = "daltosaju.com · HAVE A LUCKY DAY ♥";
const GOOGLE_FONTS_TTF_UA =
  "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1";

const rawArtworkCache = new Map<string, Buffer>();
const fontBufferCache = new Map<string, ArrayBuffer>();
const fontInflightCache = new Map<string, Promise<ArrayBuffer | null>>();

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

  // 1) Local disk (dev, tests, or traced bundles)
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

  // 2) Same-origin or production domain HTTP fetch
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
  family: "Noto+Serif+KR" | "Noto+Sans+KR",
  weight: 500 | 700,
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
    setLru(fontBufferCache, cacheKey, cached, 48);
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
        setLru(fontBufferCache, cacheKey, ab, 48);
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

/**
 * Exact server-side port of drawImageCoverAnchored(..., anchorY = 0.42).
 * Guarantees zero-clip rabbit framing identical to CANVAS_ARTWORK_SLOTS.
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
    .png()
    .toBuffer();
}

async function prepareStandardArtworkDataUri(
  rawBuf: Buffer,
  slotW: number,
  slotH: number
): Promise<string> {
  const pngBuf = await extractAnchoredArtworkBuffer(rawBuf, slotW, slotH, 0.42);
  const jpgBuf = await sharp(pngBuf)
    .flatten({ background: "#f5edff" })
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();
  return `data:image/jpeg;base64,${jpgBuf.toString("base64")}`;
}

async function prepareBlurredBackdropDataUri(
  rawBuf: Buffer,
  width: number,
  height: number,
  opts?: { saturation?: number; brightness?: number }
): Promise<string> {
  const smallW = Math.round(width / 4);
  const smallH = Math.round(height / 4);
  const jpgBuf = await sharp(rawBuf)
    .resize(smallW, smallH, { fit: "cover", position: "centre" })
    .blur(18)
    .modulate({
      saturation: opts?.saturation ?? 1.22,
      brightness: opts?.brightness ?? 1.03,
    })
    .resize(width, height, { fit: "fill" })
    .jpeg({ quality: 82 })
    .toBuffer();
  return `data:image/jpeg;base64,${jpgBuf.toString("base64")}`;
}

async function prepareFeatheredHeroDataUri(
  rawBuf: Buffer,
  slotW: number,
  slotH: number
): Promise<string> {
  const basePng = await extractAnchoredArtworkBuffer(rawBuf, slotW, slotH, 0.42);
  const maskSvg = Buffer.from(
    `<svg width="${slotW}" height="${slotH}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="white" stop-opacity="0"/>
          <stop offset="12%" stop-color="white" stop-opacity="1"/>
          <stop offset="82%" stop-color="white" stop-opacity="1"/>
          <stop offset="100%" stop-color="white" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
    </svg>`
  );
  const maskPng = await sharp(maskSvg).resize(slotW, slotH).ensureAlpha().png().toBuffer();
  const featheredPng = await sharp(basePng)
    .composite([{ input: maskPng, blend: "dest-in" }])
    .png()
    .toBuffer();
  return `data:image/png;base64,${featheredPng.toString("base64")}`;
}

function buildArchSvgPath(w: number, h: number, bottomR: number): string {
  const topR = w / 2;
  return [
    `M 0 ${h - bottomR}`,
    `L 0 ${topR}`,
    `A ${topR} ${topR} 0 0 1 ${w} ${topR}`,
    `L ${w} ${h - bottomR}`,
    `Q ${w} ${h} ${w - bottomR} ${h}`,
    `L ${bottomR} ${h}`,
    `Q 0 ${h} 0 ${h - bottomR}`,
    "Z",
  ].join(" ");
}

async function prepareArchArtworkDataUri(
  rawBuf: Buffer,
  slotW: number,
  slotH: number
): Promise<string> {
  const basePng = await extractAnchoredArtworkBuffer(rawBuf, slotW, slotH, 0.42);
  const archPath = buildArchSvgPath(slotW, slotH, 48);
  const maskSvg = Buffer.from(
    `<svg width="${slotW}" height="${slotH}" xmlns="http://www.w3.org/2000/svg">
      <path d="${archPath}" fill="white"/>
    </svg>`
  );
  const maskPng = await sharp(maskSvg).resize(slotW, slotH).ensureAlpha().png().toBuffer();
  const maskedPng = await sharp(basePng)
    .composite([{ input: maskPng, blend: "dest-in" }])
    .png()
    .toBuffer();
  return `data:image/png;base64,${maskedPng.toString("base64")}`;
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

  // Rebalance 2 lines evenly when possible to avoid Korean orphan words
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
 * Steps font size down from baseFontSize to minFontSize (mirroring webapp fitBalancedCanvasText)
 * so complete Korean sentences fit within maxLines without cutting off mid-sentence.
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
    // Noto Sans/Serif KR glyph advance is slightly narrower than em-square (~0.94em)
    const maxUnitsPerLine = Math.max(8, (opts.maxWidthPx / (size * 0.94)));
    const candidate = splitBalancedLines(cleaned, maxUnitsPerLine, opts.maxLines + 2);
    chosenSize = size;
    chosenLines = candidate;

    if (candidate.length <= opts.maxLines) {
      // Avoid tiny 1-word orphan on last line when shrinking 1 step avoids it
      const last = candidate[candidate.length - 1] ?? "";
      const hasTinyOrphan = candidate.length > 1 && measureTextUnits(last) < 3.5;
      if (!hasTinyOrphan || size === opts.minFontSize) {
        return { fontSize: size, lines: candidate };
      }
    }
  }

  // Fallback: if text still exceeds maxLines even at minFontSize, try fitting within maxLines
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

function DashedLineSvg({ width, color = "#dfd3f2", strokeWidth = 3 }: { width: number; color?: string; strokeWidth?: number }) {
  return (
    <svg width={width} height={strokeWidth + 2} viewBox={`0 0 ${width} ${strokeWidth + 2}`}>
      <line
        x1={0}
        y1={(strokeWidth + 2) / 2}
        x2={width}
        y2={(strokeWidth + 2) / 2}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray="10 8"
      />
    </svg>
  );
}

function ReceiptSawtoothSvg({ width, height = 20, flip = false }: { width: number; height?: number; flip?: boolean }) {
  const count = 24;
  const step = width / count;
  const pts: string[] = [];
  if (!flip) {
    for (let i = 0; i < count; i++) {
      pts.push(`${(i * step).toFixed(1)},${height}`, `${((i + 0.5) * step).toFixed(1)},0`);
    }
    pts.push(`${width},${height}`);
  } else {
    pts.push(`0,0`, `${width},0`);
    for (let i = count; i > 0; i--) {
      pts.push(`${(i * step).toFixed(1)},0`, `${((i - 0.5) * step).toFixed(1)},${height}`);
    }
    pts.push(`0,0`);
  }
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <polygon points={pts.join(" ")} fill="#fffdf9" />
    </svg>
  );
}

function PastelBarcodeSvg({ width = 340, height = 38 }: { width?: number; height?: number }) {
  const bars = [
    0, 5, 9, 15, 19, 25, 30, 36, 41, 45, 51, 57, 62, 67, 73, 78, 84, 89, 94,
    100, 105, 111, 116, 121, 127, 132, 138, 143, 149, 155,
  ];
  return (
    <svg width={width} height={height} viewBox="0 0 160 20">
      {bars.map((x, i) => (
        <rect
          key={x}
          x={x}
          y={0}
          width={i % 3 === 0 ? 3.2 : i % 2 === 0 ? 1.8 : 1.2}
          height={20}
          fill="#6d42c7"
          opacity={i % 4 === 0 ? 0.72 : 0.48}
        />
      ))}
    </svg>
  );
}

function SparkleSvg({ size = 20, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
      <path
        d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
        fill={color}
      />
    </svg>
  );
}

function AiFooterMark({
  color = "#4e3a8f",
  fontSize = 24,
  text = FOOTER_BRAND_TEXT,
}: {
  color?: string;
  fontSize?: number;
  text?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <SparkleSvg size={Math.round(fontSize * 0.78)} color={color} />
      <span
        style={{
          fontFamily: "DaltoSerif, serif",
          fontSize: `${fontSize}px`,
          fontWeight: 700,
          color,
        }}
      >
        {text}
      </span>
    </div>
  );
}

function PearlBowSvg({ width = 180, height = 80 }: { width?: number; height?: number }) {
  return (
    <svg width={width} height={height} viewBox="0 0 96 42">
      <path
        d="M48 21 C35 7, 10 8, 14 21 C18 33, 38 27, 48 22 Z"
        fill="rgba(255,255,255,0.95)"
        stroke="#d8b4fe"
        strokeWidth="1.8"
      />
      <path
        d="M48 21 C61 7, 86 8, 82 21 C78 33, 58 27, 48 22 Z"
        fill="rgba(255,255,255,0.95)"
        stroke="#f9a8d4"
        strokeWidth="1.8"
      />
      <path
        d="M46 23 C42 30, 36 35, 31 39 M50 23 C54 30, 60 35, 65 39"
        stroke="#d8b4fe"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="48" cy="21" r="5.8" fill="#ffffff" stroke="#c084fc" strokeWidth="1.8" />
      <circle cx="48" cy="21" r="2.4" fill="#f472b6" />
    </svg>
  );
}

// =========================================================================
// 4 LUCKY FRAMES (aurora | letter | receipt | wishcore)
// =========================================================================

function renderLuckyAuroraElement(
  p: ResolvedDaltoCardApiPayload,
  backdropUri: string,
  featheredHeroUri: string
) {
  const is916 = p.ratio === "9:16";
  const topPillText = `${p.todayStory.todayDateShort} · ${p.todayStory.todayGanZhiLabel} · DALTO`;
  const [gStart, gEnd] = p.pillGradient;
  const heroY = is916 ? 224 : 52;
  const sheetInnerW = p.width - 88 - 104;
  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: sheetInnerW,
    baseFontSize: is916 ? 48 : 41,
    minFontSize: is916 ? 38 : 34,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: sheetInnerW,
    baseFontSize: is916 ? 30 : 27,
    minFontSize: is916 ? 24 : 22,
    maxLines: 2,
  });
  const chips = [
    `길시 ${p.shortLuckyTime}`,
    `방위 ${p.liveToday.luckyDirection}`,
    p.shortLuckyColor,
  ];
  const totalChipUnits = chips.reduce((sum, c) => sum + measureTextUnits(c), 0);
  const chipFontSize = totalChipUnits > 31 ? (is916 ? 23 : 22) : is916 ? 25 : 23;
  const chipPadX = totalChipUnits > 31 ? 18 : 21;

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        background: "linear-gradient(135deg, #f5e9fa 0%, #fceff5 50%, #fff4ea 100%)",
        fontFamily: "DaltoSans, sans-serif",
      }}
    >
      {/* Blurred full-bleed backdrop */}
      <img
        src={backdropUri}
        alt=""
        width={p.width}
        height={p.height}
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px` }}
      />
      {/* Moonlight wash */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          background:
            "linear-gradient(180deg, rgba(64,38,108,0.24) 0%, rgba(255,244,250,0.04) 26%, rgba(247,232,250,0.14) 68%, rgba(42,24,78,0.26) 100%)",
        }}
      />

      {/* Feathered 4:3 zero-clip hero artwork */}
      <img
        src={featheredHeroUri}
        alt=""
        width={p.artworkSlot.w}
        height={p.artworkSlot.h}
        style={{
          position: "absolute",
          top: `${heroY}px`,
          left: "0px",
          width: `${p.artworkSlot.w}px`,
          height: `${p.artworkSlot.h}px`,
        }}
      />

      {/* Top translucent pill */}
      <div
        style={{
          position: "absolute",
          top: `${is916 ? 52 : 34}px`,
          left: "0px",
          right: "0px",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
            padding: is916 ? "14px 36px" : "12px 32px",
            borderRadius: "999px",
            background: "rgba(38, 24, 74, 0.50)",
            border: "2.5px solid rgba(255, 255, 255, 0.52)",
            color: "#ffffff",
            fontSize: `${is916 ? 27 : 24}px`,
            fontWeight: 700,
          }}
        >
          <SparkleSvg size={is916 ? 22 : 19} color="#ffffff" />
          <span>{topPillText}</span>
        </div>
      </div>

      {/* Bottom Frosted Glass Sheet (content-driven height matching webapp drawLuckyAurora) */}
      <div
        style={{
          position: "absolute",
          left: "44px",
          right: "44px",
          bottom: "44px",
          borderRadius: "62px",
          background: "rgba(255, 252, 250, 0.90)",
          border: "4px solid rgba(255, 255, 255, 0.98)",
          boxShadow: "0 18px 50px rgba(48, 26, 84, 0.22)",
          padding: is916 ? "46px 52px 36px" : "36px 52px 28px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Top Row: Big Score + Rank Pill */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
            <span
              style={{
                fontFamily: "DaltoSerif, serif",
                fontSize: `${is916 ? 108 : 88}px`,
                fontWeight: 700,
                color: "#261e3c",
                lineHeight: 1,
              }}
            >
              {String(p.todayStory.score)}
            </span>
            <span
              style={{
                fontSize: `${is916 ? 32 : 28}px`,
                fontWeight: 700,
                color: "#6a5f7d",
              }}
            >
              /100
            </span>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: "12px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: is916 ? "12px 28px" : "10px 24px",
                borderRadius: "999px",
                background: `linear-gradient(90deg, ${gStart} 0%, ${gEnd} 100%)`,
                color: "#ffffff",
                fontSize: `${is916 ? 31 : 28}px`,
                fontWeight: 700,
              }}
            >
              <SparkleSvg size={is916 ? 24 : 21} color="#ffffff" />
              <span>{`${p.todayRank.rank}위 ${p.todayRank.titleKo}`}</span>
            </div>
            <span
              style={{
                fontSize: `${is916 ? 27 : 24}px`,
                fontWeight: 700,
                color: "#6a5f7d",
              }}
            >
              {`${p.todayRank.subtitleKo} · ${p.todayStory.scoreGradeLabel.split("·")[0].trim()}`}
            </span>
          </div>
        </div>

        {/* Hairline divider */}
        <div
          style={{
            height: "2.5px",
            background: "rgba(159, 45, 94, 0.14)",
            marginTop: is916 ? "22px" : "16px",
            marginBottom: is916 ? "26px" : "18px",
            display: "flex",
          }}
        />

        {/* Headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            fontFamily: "DaltoSerif, serif",
            fontSize: `${hlFit.fontSize}px`,
            fontWeight: 700,
            color: "#261e3c",
            lineHeight: 1.36,
          }}
        >
          {hlFit.lines.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </div>

        {/* Description */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            marginTop: is916 ? "18px" : "12px",
            fontSize: `${descFit.fontSize}px`,
            fontWeight: 500,
            color: "#4c435e",
            lineHeight: 1.5,
          }}
        >
          {descFit.lines.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </div>

        {/* 3 Blush Chips (guaranteed single-line pills) */}
        <div
          style={{
            display: "flex",
            gap: "12px",
            flexWrap: "nowrap",
            alignItems: "center",
            marginTop: is916 ? "26px" : "18px",
          }}
        >
          {chips.map((chip) => (
            <div
              key={chip}
              style={{
                display: "flex",
                alignItems: "center",
                flexShrink: 0,
                whiteSpace: "nowrap",
                padding: `${is916 ? 10 : 9}px ${chipPadX}px`,
                borderRadius: "999px",
                background: "#fdf2f7",
                border: "2.5px solid #f5d0e3",
                color: "#83224e",
                fontSize: `${chipFontSize}px`,
                fontWeight: 700,
              }}
            >
              {chip}
            </div>
          ))}
        </div>

        {/* Brand Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            marginTop: is916 ? "26px" : "18px",
          }}
        >
          <AiFooterMark color="#4e3a8f" fontSize={is916 ? 28 : 26} />
        </div>
      </div>
    </div>
  );
}

function renderLuckyLetterElement(
  p: ResolvedDaltoCardApiPayload,
  artworkUri: string
) {
  const is916 = p.ratio === "9:16";
  const contentW = p.width - 72 - 28 - 84;
  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: contentW - 24,
    baseFontSize: is916 ? 50 : 42,
    minFontSize: 34,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: contentW - 32,
    baseFontSize: is916 ? 30 : 27,
    minFontSize: 22,
    maxLines: 2,
  });
  const sealSize = is916 ? 156 : 128;
  const psTipText = `${p.shortLuckyTime} · ${p.shortLuckyColor} 포인트 · ${p.liveToday.luckyDirection}`;
  const psTipFontSize = measureTextUnits(psTipText) > 33 ? 24 : 28;

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        padding: "36px",
        display: "flex",
        background: "linear-gradient(135deg, #f9edf2 0%, #f5eefb 52%, #fdf3eb 100%)",
        fontFamily: "DaltoSans, sans-serif",
      }}
    >
      {/* Outer Ivory Stationery */}
      <div
        style={{
          flex: 1,
          borderRadius: "54px",
          background: "#fffcf8",
          border: "4px solid #f0dbe4",
          padding: "14px",
          display: "flex",
        }}
      >
        {/* Inner Hairline Frame (evenly distributes Header, Photo+Seal, Copy, [PS], Footer) */}
        <div
          style={{
            flex: 1,
            borderRadius: "44px",
            border: "2px solid rgba(181, 72, 114, 0.14)",
            padding: is916 ? "42px 42px 30px" : "28px 42px 24px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* 1. Header */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingBottom: "16px",
              borderBottom: "2.5px solid #efe1e8",
            }}
          >
            <span
              style={{
                fontFamily: "DaltoSerif, serif",
                fontSize: `${is916 ? 38 : 34}px`,
                fontWeight: 700,
                color: "#261e3c",
              }}
            >
              {`TO. ${p.recipientName}님에게`}
            </span>
            <span
              style={{
                fontSize: `${is916 ? 30 : 26}px`,
                fontWeight: 700,
                color: "#9f2d5e",
              }}
            >
              {p.todayStory.todayDateShort}
            </span>
          </div>

          {/* 2. Artwork + Overlapping Wax Seal */}
          <div
            style={{
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              paddingBottom: `${Math.round(sealSize * 0.56)}px`,
            }}
          >
            <div
              style={{
                width: `${p.artworkSlot.w}px`,
                height: `${p.artworkSlot.h}px`,
                borderRadius: "34px",
                overflow: "hidden",
                border: "6px solid #ffffff",
                boxShadow: "0 14px 32px rgba(159, 45, 94, 0.16)",
                display: "flex",
              }}
            >
              <img
                src={artworkUri}
                alt=""
                width={p.artworkSlot.w}
                height={p.artworkSlot.h}
                style={{ width: `${p.artworkSlot.w}px`, height: `${p.artworkSlot.h}px` }}
              />
            </div>

            {/* Dusty Rose Wax Seal */}
            <div
              style={{
                position: "absolute",
                bottom: "0px",
                left: "50%",
                marginLeft: `-${sealSize / 2}px`,
                width: `${sealSize}px`,
                height: `${sealSize}px`,
                borderRadius: "999px",
                background: "radial-gradient(circle at 32% 28%, #d46992 0%, #9f2d5e 62%, #741a43 100%)",
                boxShadow: "0 12px 30px rgba(116, 26, 67, 0.36)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  width: `${sealSize - 26}px`,
                  height: `${sealSize - 26}px`,
                  borderRadius: "999px",
                  border: "3px solid rgba(255, 232, 240, 0.58)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span
                  style={{
                    fontFamily: "DaltoSerif, serif",
                    fontSize: `${is916 ? 48 : 42}px`,
                    fontWeight: 700,
                    color: "#fff7fa",
                    lineHeight: 1,
                  }}
                >
                  {String(p.todayStory.score)}
                </span>
                <span
                  style={{
                    fontSize: `${is916 ? 18 : 16}px`,
                    fontWeight: 700,
                    color: "rgba(255, 247, 250, 0.88)",
                    marginTop: "4px",
                  }}
                >
                  LUCKY
                </span>
              </div>
            </div>
          </div>

          {/* 3. Rank kicker + Headline + Desc */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: `${is916 ? 31 : 27}px`,
                fontWeight: 700,
                color: "#9f2d5e",
              }}
            >
              <SparkleSvg size={is916 ? 22 : 19} color="#9f2d5e" />
              <span>{`${p.todayRank.rank}위 ${p.todayRank.titleKo} · ${p.todayRank.subtitleKo}`}</span>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                marginTop: is916 ? "16px" : "12px",
                fontFamily: "DaltoSerif, serif",
                fontSize: `${hlFit.fontSize}px`,
                fontWeight: 700,
                color: "#261e3c",
                lineHeight: 1.38,
              }}
            >
              {hlFit.lines.map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                marginTop: is916 ? "20px" : "14px",
                fontSize: `${descFit.fontSize}px`,
                fontWeight: 500,
                color: "#4c435e",
                lineHeight: 1.52,
              }}
            >
              {descFit.lines.map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </div>
          </div>

          {/* 4. P.S. Tip Box (9:16 only, own flex block matching webapp) */}
          {is916 && (
            <div
              style={{
                borderRadius: "32px",
                background: "#fdf5f8",
                border: "2.5px solid #f4d9e4",
                padding: "24px 26px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <span style={{ fontSize: "27px", fontWeight: 700, color: "#9f2d5e" }}>
                P.S. 오늘의 작은 행운 팁
              </span>
              <span
                style={{
                  fontSize: `${psTipFontSize}px`,
                  fontWeight: 700,
                  color: "#3d3452",
                  textAlign: "center",
                  whiteSpace: "nowrap",
                }}
              >
                {psTipText}
              </span>
            </div>
          )}

          {/* 5. Footer */}
          <div style={{ display: "flex", flexDirection: "column", gap: is916 ? "18px" : "14px" }}>
            <DashedLineSvg width={contentW} color="#e9d7e0" strokeWidth={2.5} />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span style={{ fontSize: `${is916 ? 26 : 24}px`, fontWeight: 700, color: "#6a5f7d" }}>
                FROM. 달토 아틀리에
              </span>
              <AiFooterMark color="#4e3a8f" fontSize={is916 ? 29 : 26} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function renderLuckyReceiptElement(
  p: ResolvedDaltoCardApiPayload,
  artworkUri: string
) {
  const is916 = p.ratio === "9:16";
  const paperW = p.width - 128;
  const innerW = paperW - 108;
  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: innerW - 20,
    baseFontSize: is916 ? 46 : 38,
    minFontSize: 32,
    maxLines: 2,
  });
  const descFit = is916
    ? fitBalancedServerLines(p.description, {
        maxWidthPx: innerW - 24,
        baseFontSize: 29,
        minFontSize: 22,
        maxLines: 2,
      })
    : { fontSize: 28, lines: [] };

  const rows: Array<{ label: string; value: string; withSparkle?: boolean }> = is916
    ? [
        {
          label: "오늘의 캐릭터",
          value: `${p.todayRank.rank}위 ${p.todayRank.titleKo}`,
          withSparkle: true,
        },
        { label: "행운 골든타임", value: p.shortLuckyTime },
        { label: "럭키 컬러", value: p.shortLuckyColor },
      ]
    : [
        {
          label: "오늘의 캐릭터",
          value: `${p.todayRank.rank}위 ${p.todayRank.titleKo}`,
          withSparkle: true,
        },
        { label: "행운 골든타임", value: p.shortLuckyTime },
      ];

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        padding: is916 ? "56px 64px" : "42px 64px",
        display: "flex",
        flexDirection: "column",
        background: "linear-gradient(135deg, #eee4fc 0%, #fcebf4 52%, #fff1e8 100%)",
        fontFamily: "DaltoSans, sans-serif",
      }}
    >
      {/* Top Sawtooth */}
      <ReceiptSawtoothSvg width={paperW} height={20} flip={false} />

      {/* Receipt Paper Body (7 direct flex children distributed evenly with justify-between) */}
      <div
        style={{
          flex: 1,
          background: "#fffdf9",
          padding: is916 ? "44px 54px 42px" : "30px 54px 30px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: "center",
          boxShadow: "0 18px 42px rgba(109, 66, 199, 0.14)",
        }}
      >
        {/* 1. Receipt Header */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              fontSize: `${is916 ? 34 : 30}px`,
              fontWeight: 700,
              color: "#6d42c7",
            }}
          >
            <SparkleSvg size={is916 ? 24 : 21} color="#6d42c7" />
            <span>DALTO LUCKY ATELIER</span>
            <SparkleSvg size={is916 ? 24 : 21} color="#6d42c7" />
          </div>
          <span
            style={{
              fontSize: `${is916 ? 24 : 21}px`,
              fontWeight: 700,
              color: "#6a5f7d",
            }}
          >
            {`${p.todayStory.todayDateShort} (${p.todayStory.todayGanZhiLabel}) · LUCKY RECEIPT`}
          </span>
        </div>

        {/* 2. Dashed Divider */}
        <DashedLineSvg width={innerW} color="#dfd3f2" strokeWidth={3} />

        {/* 3. Artwork + Tilted Rose Stamp */}
        <div
          style={{
            position: "relative",
            width: `${p.artworkSlot.w}px`,
            height: `${p.artworkSlot.h}px`,
            borderRadius: "28px",
            overflow: "hidden",
            border: "4px solid #efe5f8",
            display: "flex",
          }}
        >
          <img
            src={artworkUri}
            alt=""
            width={p.artworkSlot.w}
            height={p.artworkSlot.h}
            style={{ width: `${p.artworkSlot.w}px`, height: `${p.artworkSlot.h}px` }}
          />
          {/* Tilted Rose Stamp */}
          <div
            style={{
              position: "absolute",
              top: "24px",
              right: "24px",
              width: "168px",
              height: "112px",
              borderRadius: "22px",
              background: "rgba(255, 253, 249, 0.94)",
              border: "4.5px solid #b54872",
              transform: "rotate(4deg)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "4px",
            }}
          >
            <span style={{ fontSize: "22px", fontWeight: 700, color: "#b54872" }}>
              {`RANK ${String(p.todayRank.rank).padStart(2, "0")}`}
            </span>
            <span
              style={{
                fontFamily: "DaltoSerif, serif",
                fontSize: "40px",
                fontWeight: 700,
                color: "#b54872",
                lineHeight: 1,
              }}
            >
              {`${p.todayStory.score}점`}
            </span>
          </div>
        </div>

        {/* 4. Itemized Ledger */}
        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: is916 ? "16px" : "12px",
          }}
        >
          {rows.map((row, idx) => (
            <div key={row.label} style={{ display: "flex", flexDirection: "column", gap: is916 ? "14px" : "10px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ fontSize: `${is916 ? 29 : 26}px`, fontWeight: 700, color: "#6a5f7d" }}>
                  {row.label}
                </span>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    fontSize: `${is916 ? 29 : 26}px`,
                    fontWeight: 700,
                    color: "#261e3c",
                  }}
                >
                  {row.withSparkle && <SparkleSvg size={is916 ? 22 : 19} color="#261e3c" />}
                  <span>{row.value}</span>
                </div>
              </div>
              {idx < rows.length - 1 && (
                <DashedLineSvg width={innerW} color="#e7dcf6" strokeWidth={2} />
              )}
            </div>
          ))}
        </div>

        {/* 5. Solid Rose Bar */}
        <div
          style={{
            width: "100%",
            height: "4px",
            background: "#b54872",
            display: "flex",
          }}
        />

        {/* 6. Verdict Message */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <span
            style={{
              fontSize: `${is916 ? 24 : 21}px`,
              fontWeight: 700,
              color: "#b54872",
            }}
          >
            TODAY&apos;S FORTUNE MESSAGE
          </span>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              marginTop: is916 ? "14px" : "10px",
              fontFamily: "DaltoSerif, serif",
              fontSize: `${hlFit.fontSize}px`,
              fontWeight: 700,
              color: "#261e3c",
              lineHeight: 1.36,
            }}
          >
            {hlFit.lines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>

          {is916 && descFit.lines.length > 0 && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                marginTop: "16px",
                fontSize: `${descFit.fontSize}px`,
                fontWeight: 500,
                color: "#4c435e",
                lineHeight: 1.48,
              }}
            >
              {descFit.lines.map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </div>
          )}
        </div>

        {/* 7. Barcode & Footer */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: is916 ? "18px" : "16px",
          }}
        >
          <PastelBarcodeSvg width={380} height={is916 ? 54 : 44} />
          <AiFooterMark
            color="#4e3a8f"
            fontSize={is916 ? 25 : 23}
            text={RECEIPT_FOOTER_BRAND_TEXT}
          />
        </div>
      </div>

      {/* Bottom Sawtooth */}
      <ReceiptSawtoothSvg width={paperW} height={20} flip={true} />
    </div>
  );
}

function renderLuckyWishcoreElement(
  p: ResolvedDaltoCardApiPayload,
  archArtworkUri: string
) {
  const is916 = p.ratio === "9:16";
  const variantMeta = LUCKY_RANK_VARIANT_META[p.variant];
  const isHiddenArt = variantMeta?.tier === "hidden";
  const tierLabel = `${isHiddenArt ? "HIDDEN" : "WISHCORE"} · ${p.todayStory.scoreTier}`;
  const rankLabel = `${p.todayRank.rank}위 ${p.todayRank.titleKo} · ${p.todayRank.subtitleKo}`;
  const edText = `★ #${p.variant} ${variantMeta?.label ?? "스페셜"}`;
  const [pS, pE] = p.pillGradient;
  const hlLines = splitBalancedLines(`“${p.headline}”`, is916 ? 19 : 21, 2);
  const descLines = splitBalancedLines(p.description, is916 ? 27 : 29, 2);

  const inPad = 14;
  const archW = p.artworkSlot.w + inPad * 2;
  const archH = p.artworkSlot.h + inPad * 2;
  const outerArchPath = buildArchSvgPath(archW, archH, 60);
  const innerArchPath = buildArchSvgPath(p.artworkSlot.w, p.artworkSlot.h, 48);

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        padding: "22px",
        display: "flex",
        background:
          "linear-gradient(135deg, #fde6f3 0%, #ddd6fe 28%, #bae6fd 56%, #fef3c7 82%, #fbcfe8 100%)",
        fontFamily: "DaltoSans, sans-serif",
      }}
    >
      {/* Inner Pearl Card */}
      <div
        style={{
          flex: 1,
          borderRadius: "62px",
          background: "linear-gradient(135deg, #fcf8ff 0%, #fff4f9 52%, #f4f7ff 100%)",
          border: "4px solid #ffffff",
          padding: is916 ? "40px 46px 32px" : "28px 46px 26px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        {/* Top Bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: is916 ? "12px 28px" : "10px 24px",
              borderRadius: "999px",
              background: "linear-gradient(90deg, #4e3a8f 0%, #6d42c7 52%, #b54872 100%)",
              color: "#ffffff",
              fontSize: `${is916 ? 26 : 23}px`,
              fontWeight: 700,
            }}
          >
            <SparkleSvg size={is916 ? 20 : 18} color="#ffffff" />
            <span>{tierLabel}</span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "center",
              gap: "6px",
              padding: is916 ? "8px 24px" : "6px 20px",
              borderRadius: "24px",
              background: "rgba(255, 255, 255, 0.94)",
              border: "3.5px solid #e4d4fc",
            }}
          >
            <span
              style={{
                fontFamily: "DaltoSerif, serif",
                fontSize: `${is916 ? 44 : 38}px`,
                fontWeight: 700,
                color: "#4e3a8f",
                lineHeight: 1,
              }}
            >
              {String(p.todayStory.score)}
            </span>
            <span style={{ fontSize: "21px", fontWeight: 700, color: "#b54872" }}>PT</span>
          </div>
        </div>

        {/* Arched Pearl Mirror + Bow + Overlapping Rank Ribbon */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            paddingTop: is916 ? "34px" : "24px",
            paddingBottom: "30px",
          }}
        >
          {/* Arch Frame Container */}
          <div
            style={{
              position: "relative",
              width: `${archW}px`,
              height: `${archH}px`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {/* Outer Iridescent Arch SVG */}
            <svg
              width={archW}
              height={archH}
              viewBox={`0 0 ${archW} ${archH}`}
              style={{ position: "absolute", top: 0, left: 0 }}
            >
              <defs>
                <linearGradient id="archGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="36%" stopColor="#ddd6fe" />
                  <stop offset="70%" stopColor="#fbcfe8" />
                  <stop offset="100%" stopColor="#bae6fd" />
                </linearGradient>
              </defs>
              <path d={outerArchPath} fill="url(#archGrad)" />
            </svg>

            {/* Arch-masked 4:3 zero-clip Artwork */}
            <img
              src={archArtworkUri}
              alt=""
              width={p.artworkSlot.w}
              height={p.artworkSlot.h}
              style={{
                position: "relative",
                width: `${p.artworkSlot.w}px`,
                height: `${p.artworkSlot.h}px`,
              }}
            />

            {/* White Inner Arch Border */}
            <svg
              width={p.artworkSlot.w}
              height={p.artworkSlot.h}
              viewBox={`0 0 ${p.artworkSlot.w} ${p.artworkSlot.h}`}
              style={{ position: "absolute", top: `${inPad}px`, left: `${inPad}px` }}
            >
              <path d={innerArchPath} fill="none" stroke="#ffffff" strokeWidth="4" />
            </svg>

            {/* Edition Chip inside bottom-right of arch */}
            <div
              style={{
                position: "absolute",
                right: `${inPad + 22}px`,
                bottom: `${inPad + 36}px`,
                padding: "8px 20px",
                borderRadius: "999px",
                background: "rgba(38, 24, 74, 0.82)",
                border: "2px solid rgba(255, 255, 255, 0.55)",
                color: "#fef08a",
                fontSize: "23px",
                fontWeight: 700,
                display: "flex",
              }}
            >
              {edText}
            </div>
          </div>

          {/* Pearl Bow perched on top of arch */}
          <div
            style={{
              position: "absolute",
              top: "0px",
              left: "50%",
              marginLeft: is916 ? "-96px" : "-78px",
              display: "flex",
            }}
          >
            <PearlBowSvg width={is916 ? 192 : 156} height={is916 ? 84 : 68} />
          </div>

          {/* Overlapping Rank Ribbon Pill */}
          <div
            style={{
              position: "absolute",
              bottom: "0px",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: is916 ? "13px 36px" : "10px 30px",
              borderRadius: "999px",
              background: `linear-gradient(90deg, ${pS} 0%, ${pE} 100%)`,
              border: "5px solid #ffffff",
              color: "#ffffff",
              fontSize: `${is916 ? 29 : 25}px`,
              fontWeight: 700,
              boxShadow: "0 10px 24px rgba(78, 58, 143, 0.24)",
            }}
          >
            <SparkleSvg size={is916 ? 22 : 19} color="#ffffff" />
            <span>{rankLabel}</span>
          </div>
        </div>

        {/* White Quote Plate */}
        <div
          style={{
            borderRadius: "46px",
            background: "rgba(255, 255, 255, 0.90)",
            border: "4px solid #ffffff",
            padding: is916 ? "34px 36px" : "24px 34px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: is916 ? "18px" : "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontFamily: "DaltoSerif, serif",
              fontSize: `${is916 ? 45 : 38}px`,
              fontWeight: 700,
              color: "#261e3c",
              lineHeight: 1.34,
            }}
          >
            {hlLines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontSize: `${is916 ? 29 : 25}px`,
              fontWeight: 500,
              color: "#4c435e",
              lineHeight: 1.48,
            }}
          >
            {descLines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>

          {is916 && (
            <div style={{ display: "flex", gap: "14px", marginTop: "6px" }}>
              {[
                `♥ ${p.shortLuckyTime}`,
                `★ ${p.shortLuckyColor}`,
                `#${p.variant}/12`,
              ].map((chip) => (
                <div
                  key={chip}
                  style={{
                    display: "flex",
                    padding: "10px 22px",
                    borderRadius: "999px",
                    background: "#f8f0ff",
                    border: "2px solid #e9d8fc",
                    color: "#5b379c",
                    fontSize: "24px",
                    fontWeight: 700,
                  }}
                >
                  {chip}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: "10px",
          }}
        >
          <span style={{ fontSize: "22px", fontWeight: 700, color: "#6a5f7d" }}>
            WISHCORE PHOTOCARD
          </span>
          <AiFooterMark color="#4e3a8f" fontSize={24} />
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 4 SAJU FRAMES (personalColor | perfume | passport | opalHidden)
// =========================================================================

function renderSajuPersonalColorElement(
  p: ResolvedDaltoCardApiPayload,
  artworkUri: string
) {
  const is916 = p.ratio === "9:16";
  const tierShort = p.report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR";
  const pillars = p.report.pillars.slice(0, 4);
  const hlLines = splitBalancedLines(`“${p.headline}”`, is916 ? 19 : 21, 2);
  const descLines = is916 ? splitBalancedLines(p.description, 28, 3) : [];

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        padding: "34px",
        display: "flex",
        background: "linear-gradient(135deg, #fdf8f5 0%, #f7effc 52%, #fffaf4 100%)",
        fontFamily: "DaltoSans, sans-serif",
      }}
    >
      <div
        style={{
          flex: 1,
          borderRadius: "54px",
          background: "rgba(255, 255, 255, 0.90)",
          border: "4px solid #ffffff",
          padding: is916 ? "40px 46px 32px" : "28px 46px 24px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <span style={{ fontSize: `${is916 ? 23 : 20}px`, fontWeight: 700, color: "#9f2d5e" }}>
              PERSONAL OHAENG COLOR
            </span>
            <span
              style={{
                fontFamily: "DaltoSerif, serif",
                fontSize: `${is916 ? 40 : 34}px`,
                fontWeight: 700,
                color: "#261e3c",
              }}
            >
              {`${p.stemTheme.stemLabelKo}(${p.stemTheme.stemHanja}) · ${p.stemTheme.themeLabel}`}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              padding: is916 ? "10px 24px" : "8px 20px",
              borderRadius: "999px",
              background: p.elementStyle.softBgHex,
              border: `2.5px solid ${p.elementStyle.accentHex}`,
              color: p.elementStyle.inkHex,
              fontSize: `${is916 ? 26 : 23}px`,
              fontWeight: 700,
            }}
          >
            {tierShort}
          </div>
        </div>

        {/* 4:3 zero-clip Artwork */}
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div
            style={{
              width: `${p.artworkSlot.w}px`,
              height: `${p.artworkSlot.h}px`,
              borderRadius: "38px",
              overflow: "hidden",
              border: "6px solid #ffffff",
              boxShadow: "0 12px 28px rgba(38, 30, 60, 0.12)",
              display: "flex",
            }}
          >
            <img
              src={artworkUri}
              alt=""
              width={p.artworkSlot.w}
              height={p.artworkSlot.h}
              style={{ width: `${p.artworkSlot.w}px`, height: `${p.artworkSlot.h}px` }}
            />
          </div>
        </div>

        {/* 5 Personal Color Swatches */}
        <div
          style={{
            borderRadius: "32px",
            background: "#ffffff",
            border: "2.5px solid #ede4f5",
            padding: is916 ? "22px 16px" : "16px 14px",
            display: "flex",
            justifyContent: "space-around",
            alignItems: "center",
          }}
        >
          {p.swatches.map((sw) => (
            <div
              key={sw.key}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <div
                style={{
                  width: `${is916 ? 68 : 56}px`,
                  height: `${is916 ? 68 : 56}px`,
                  borderRadius: "999px",
                  background: sw.hex,
                  border: "5px solid #ffffff",
                  boxShadow: "0 4px 12px rgba(38, 30, 60, 0.16)",
                  display: "flex",
                }}
              />
              <span
                style={{
                  fontSize: `${is916 ? 24 : 21}px`,
                  fontWeight: 700,
                  color: sw.isMissing ? "#9f2d5e" : "#4c435e",
                }}
              >
                {sw.label}
              </span>
            </div>
          ))}
        </div>

        {/* 4 Pillars Chips */}
        <div style={{ display: "flex", gap: "18px" }}>
          {pillars.map((pil) => {
            const pStyle = ELEMENT_BADGE_STYLES[pil.stemElement];
            const isMe = pil.label === "일주";
            return (
              <div
                key={pil.label}
                style={{
                  flex: 1,
                  borderRadius: "26px",
                  background: pStyle.softBgHex,
                  border: `${isMe ? 4 : 2.5}px solid ${isMe ? pStyle.accentHex : "#e9dff2"}`,
                  padding: is916 ? "18px 8px" : "12px 8px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: is916 ? "8px" : "4px",
                }}
              >
                <span style={{ fontSize: `${is916 ? 22 : 19}px`, fontWeight: 700, color: "#4c435e" }}>
                  {`${pil.label}${isMe ? " ★" : ""}`}
                </span>
                <span
                  style={{
                    fontFamily: "DaltoSerif, serif",
                    fontSize: `${is916 ? 40 : 32}px`,
                    fontWeight: 700,
                    color: pStyle.inkHex,
                    lineHeight: 1.1,
                  }}
                >
                  {pil.hanja}
                </span>
                <span style={{ fontSize: `${is916 ? 23 : 20}px`, fontWeight: 700, color: "#6a5f7d" }}>
                  {pil.hangul}
                </span>
              </div>
            );
          })}
        </div>

        {/* Headline & Desc */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontFamily: "DaltoSerif, serif",
              fontSize: `${is916 ? 46 : 38}px`,
              fontWeight: 700,
              color: "#261e3c",
              lineHeight: 1.34,
            }}
          >
            {hlLines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>
          {is916 && descLines.length > 0 && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                fontSize: "29px",
                fontWeight: 500,
                color: "#4c435e",
                lineHeight: 1.5,
              }}
            >
              {descLines.map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            borderTop: "2.5px solid #efe5f7",
            paddingTop: "16px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: "23px", fontWeight: 700, color: "#9f2d5e" }}>
            {`개운 · ${formatShortLuckyColor(p.nature.missingColorShort)} · ${p.nature.missingNumbers}`}
          </span>
          <AiFooterMark color="#4e3a8f" fontSize={24} />
        </div>
      </div>
    </div>
  );
}

function renderSajuDreamCoverElement(
  p: ResolvedDaltoCardApiPayload,
  backdropUri: string,
  featheredHeroUri: string
) {
  const is916 = p.ratio === "9:16";
  const tierShort = p.report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR";
  const heroY = is916 ? 240 : 48;
  const botScrimH = Math.round(p.height * 0.54);
  const hlLines = splitBalancedLines(`“${p.headline}”`, is916 ? 20 : 22, 2);
  const descLines = splitBalancedLines(p.description, is916 ? 28 : 30, is916 ? 3 : 2);
  const chips = [
    p.nature.dominantSummary,
    `${p.nature.missingNameKo} ${p.nature.missingPct}% 보완`,
    `행운 ${p.nature.missingNumbers}`,
  ];

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        background: "#1e1538",
        fontFamily: "DaltoSans, sans-serif",
      }}
    >
      {/* Blurred full-bleed ambient artwork */}
      <img
        src={backdropUri}
        alt=""
        width={p.width}
        height={p.height}
        style={{ position: "absolute", top: 0, left: 0, width: `${p.width}px`, height: `${p.height}px` }}
      />

      {/* Top-to-bottom plum wash */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          background:
            "linear-gradient(180deg, rgba(30,20,56,0.48) 0%, rgba(30,20,56,0) 25%, rgba(30,20,56,0) 48%, #21153e 92%, #21153e 100%)",
        }}
      />

      {/* Feathered 4:3 zero-clip full-bleed hero artwork */}
      <img
        src={featheredHeroUri}
        alt=""
        width={p.artworkSlot.w}
        height={p.artworkSlot.h}
        style={{
          position: "absolute",
          top: `${heroY}px`,
          left: "0px",
          width: `${p.artworkSlot.w}px`,
          height: `${p.artworkSlot.h}px`,
        }}
      />

      {/* Rich bottom plum editorial scrim */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: `${botScrimH}px`,
          display: "flex",
          background:
            "linear-gradient(180deg, rgba(33,21,62,0) 0%, rgba(33,21,62,0.74) 34%, rgba(33,21,62,0.96) 86%, rgba(33,21,62,0.98) 100%)",
        }}
      />

      {/* Faint rose-pink Hanja watermark */}
      <div
        style={{
          position: "absolute",
          right: "44px",
          bottom: `${is916 ? 132 : 108}px`,
          display: "flex",
          fontFamily: "DaltoSerif, serif",
          fontSize: `${is916 ? 380 : 290}px`,
          fontWeight: 700,
          color: "rgba(249, 168, 212, 0.14)",
          lineHeight: 0.9,
        }}
      >
        {p.stemTheme.stemHanja}
      </div>

      {/* Top Masthead */}
      <div
        style={{
          position: "relative",
          padding: is916 ? "56px 62px 0" : "42px 62px 0",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span
          style={{
            fontFamily: "DaltoSerif, serif",
            fontSize: `${is916 ? 34 : 30}px`,
            fontWeight: 700,
            color: "rgba(255, 255, 255, 0.92)",
          }}
        >
          DALTO ATELIER
        </span>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: is916 ? "12px 28px" : "10px 24px",
            borderRadius: "999px",
            background: "rgba(255, 255, 255, 0.92)",
            color: "#261e3c",
            fontSize: `${is916 ? 29 : 26}px`,
            fontWeight: 700,
          }}
        >
          <SparkleSvg size={is916 ? 22 : 19} color="#6d42c7" />
          <span>{`${p.stemTheme.stemLabelKo}(${p.stemTheme.stemHanja})`}</span>
        </div>
      </div>

      {/* Bottom Editorial Copy */}
      <div
        style={{
          position: "absolute",
          left: "62px",
          right: "62px",
          bottom: `${is916 ? 50 : 40}px`,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <span
          style={{
            fontSize: `${is916 ? 26 : 22}px`,
            fontWeight: 700,
            color: "#f9a8d4",
            marginBottom: is916 ? "12px" : "8px",
          }}
        >
          {`${p.stemEditorial.editorialTitle}  ·  ${tierShort}`}
        </span>

        <span
          style={{
            fontFamily: "DaltoSerif, serif",
            fontSize: `${is916 ? 90 : 72}px`,
            fontWeight: 700,
            color: "#ffffff",
            lineHeight: 1.05,
            marginBottom: is916 ? "20px" : "14px",
          }}
        >
          {p.stemTheme.themeLabel}
        </span>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontFamily: "DaltoSerif, serif",
            fontSize: `${is916 ? 42 : 34}px`,
            fontWeight: 700,
            color: "#fde2d2",
            lineHeight: 1.36,
            marginBottom: is916 ? "18px" : "12px",
          }}
        >
          {hlLines.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: `${is916 ? 32 : 26}px`,
            fontWeight: 500,
            color: "rgba(246, 238, 255, 0.88)",
            lineHeight: is916 ? 1.5 : 1.44,
            marginBottom: is916 ? "30px" : "22px",
          }}
        >
          {descLines.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </div>

        {/* 3 Frosted Glass Chips */}
        <div
          style={{
            display: "flex",
            gap: "14px",
            marginBottom: is916 ? "28px" : "22px",
          }}
        >
          {chips.map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                alignItems: "center",
                padding: is916 ? "13px 26px" : "10px 20px",
                borderRadius: "999px",
                background: "rgba(255, 255, 255, 0.14)",
                border: "2px solid rgba(255, 255, 255, 0.28)",
                color: "#ffffff",
                fontSize: `${is916 ? 26 : 22}px`,
                fontWeight: 700,
              }}
            >
              {label}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <AiFooterMark color="#f5c6aa" fontSize={is916 ? 26 : 24} />
        </div>
      </div>
    </div>
  );
}

function renderSajuPassportElement(
  p: ResolvedDaltoCardApiPayload,
  artworkUri: string
) {
  const is916 = p.ratio === "9:16";
  const banH = is916 ? 156 : 126;
  const contentW = p.width - 108;
  const hlLines = splitBalancedLines(`“${p.headline}”`, is916 ? 19 : 21, 2);
  const tags = (p.report.hashtags || [])
    .slice(0, 3)
    .map((t) => sanitizeDaltoCardText(t.startsWith("#") ? t : `#${t}`, 16))
    .filter(Boolean);

  const specs = [
    { k: "타고난 물상", v: `${p.stemTheme.stemLabelKo} · ${p.stemTheme.themeLabel}`, color: "#261e3c" },
    { k: "핵심 매력", v: p.nature.dominantSummary, color: p.elementStyle.inkHex },
    { k: "채워줄 오행", v: `${p.nature.missingNameKo} ${p.nature.missingPct}% 보완`, color: p.missingElementStyle.inkHex },
    { k: "개운 컬러·숫자", v: `${formatShortLuckyColor(p.nature.missingColorShort)} · ${p.nature.missingNumbers}`, color: "#261e3c" },
  ];

  const stampSize = is916 ? 168 : 136;

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        display: "flex",
        flexDirection: "column",
        background: "linear-gradient(135deg, #fdf7f8 0%, #f6effd 55%, #fff9f2 100%)",
        fontFamily: "DaltoSans, sans-serif",
      }}
    >
      {/* Top Gradient Banner */}
      <div
        style={{
          height: `${banH}px`,
          padding: "0 54px",
          background: "linear-gradient(90deg, #4e3a8f 0%, #7c47c9 50%, #c1507e 100%)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: `${is916 ? 23 : 20}px`, fontWeight: 700, color: "rgba(255,255,255,0.88)" }}>
            DALTO DESTINY ID
          </span>
          <span
            style={{
              fontFamily: "DaltoSerif, serif",
              fontSize: `${is916 ? 39 : 33}px`,
              fontWeight: 700,
              color: "#ffffff",
            }}
          >
            나의 천명 신분증
          </span>
        </div>

        <div
          style={{
            display: "flex",
            padding: "11px 26px",
            borderRadius: "999px",
            background: "rgba(255, 255, 255, 0.20)",
            border: "2.5px solid rgba(255, 255, 255, 0.45)",
            color: "#ffffff",
            fontSize: "27px",
            fontWeight: 700,
          }}
        >
          {`${p.stemTheme.stemHanja}${p.stemEditorial.elementHanja} · ID`}
        </div>
      </div>

      {/* Main Content */}
      <div
        style={{
          flex: 1,
          padding: is916 ? "34px 54px 26px" : "22px 54px 20px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        {/* Portrait + Circular Dashed Stamp */}
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div
            style={{
              position: "relative",
              width: `${p.artworkSlot.w}px`,
              height: `${p.artworkSlot.h}px`,
              borderRadius: "42px",
              overflow: "hidden",
              border: "6px solid #ffffff",
              boxShadow: "0 12px 28px rgba(78, 58, 143, 0.14)",
              display: "flex",
            }}
          >
            <img
              src={artworkUri}
              alt=""
              width={p.artworkSlot.w}
              height={p.artworkSlot.h}
              style={{ width: `${p.artworkSlot.w}px`, height: `${p.artworkSlot.h}px` }}
            />

            {/* Circular Dashed Stamp */}
            <div
              style={{
                position: "absolute",
                top: "20px",
                right: "20px",
                width: `${stampSize}px`,
                height: `${stampSize}px`,
                transform: "rotate(10deg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width={stampSize}
                height={stampSize}
                viewBox={`0 0 ${stampSize} ${stampSize}`}
                style={{ position: "absolute", top: 0, left: 0 }}
              >
                <circle
                  cx={stampSize / 2}
                  cy={stampSize / 2}
                  r={stampSize / 2 - 4}
                  fill="rgba(255, 252, 250, 0.93)"
                  stroke={p.elementStyle.accentHex}
                  strokeWidth="4.5"
                  strokeDasharray="8 6"
                />
              </svg>
              <div
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "2px",
                }}
              >
                <span style={{ fontSize: `${is916 ? 18 : 15}px`, fontWeight: 700, color: p.elementStyle.inkHex }}>
                  DALTO
                </span>
                <span
                  style={{
                    fontFamily: "DaltoSerif, serif",
                    fontSize: `${is916 ? 38 : 32}px`,
                    fontWeight: 700,
                    color: p.elementStyle.inkHex,
                    lineHeight: 1.05,
                  }}
                >
                  {`${p.stemTheme.stemHanja}${p.stemEditorial.elementHanja}`}
                </span>
                <span style={{ fontSize: `${is916 ? 20 : 17}px`, fontWeight: 700, color: p.elementStyle.inkHex }}>
                  {p.stemTheme.themeLabel}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 2x2 Spec Grid */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          {[0, 2].map((rowStart) => (
            <div key={rowStart} style={{ display: "flex", gap: "18px" }}>
              {specs.slice(rowStart, rowStart + 2).map((sp) => (
                <div
                  key={sp.k}
                  style={{
                    flex: 1,
                    borderRadius: "30px",
                    background: "rgba(255, 255, 255, 0.92)",
                    border: "2.5px solid #ede2f4",
                    padding: is916 ? "20px 26px" : "14px 24px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <span style={{ fontSize: `${is916 ? 23 : 20}px`, fontWeight: 700, color: "#6a5f7d" }}>
                    {sp.k}
                  </span>
                  <span style={{ fontSize: `${is916 ? 30 : 25}px`, fontWeight: 700, color: sp.color }}>
                    {sp.v.length > 18 ? `${sp.v.slice(0, 17)}…` : sp.v}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Quote + Tags Box */}
        <div
          style={{
            borderRadius: "38px",
            background: "rgba(255, 255, 255, 0.88)",
            border: "2.5px solid #ede2f4",
            padding: is916 ? "30px 32px" : "20px 28px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: is916 ? "18px" : "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontFamily: "DaltoSerif, serif",
              fontSize: `${is916 ? 43 : 35}px`,
              fontWeight: 700,
              color: "#261e3c",
              lineHeight: 1.34,
            }}
          >
            {hlLines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>

          {tags.length > 0 && (
            <div style={{ display: "flex", gap: "14px" }}>
              {tags.map((tag) => (
                <div
                  key={tag}
                  style={{
                    display: "flex",
                    padding: "8px 20px",
                    borderRadius: "999px",
                    background: "#fdf2f7",
                    border: "2px solid #f5d0e3",
                    color: "#9f2d5e",
                    fontSize: `${is916 ? 24 : 21}px`,
                    fontWeight: 700,
                  }}
                >
                  {tag}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* MRZ Footer */}
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <DashedLineSvg width={contentW} color="#e2d1ea" strokeWidth={2.5} />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span style={{ fontSize: "21px", fontWeight: 700, color: "#6a5f7d" }}>
              {p.passportMrz}
            </span>
            <AiFooterMark color="#4e3a8f" fontSize={23} />
          </div>
        </div>
      </div>
    </div>
  );
}

function renderSajuOpalHiddenElement(
  p: ResolvedDaltoCardApiPayload,
  artworkUri: string
) {
  const is916 = p.ratio === "9:16";
  const pillars = p.report.pillars.slice(0, 4);
  const variantMeta = STEM_BG_VARIANT_META[p.variant as StemBgVariant];
  const edText = `★ #${p.variant} ${variantMeta?.label ?? "히든"}`;
  const hlLines = splitBalancedLines(`“${p.headline}”`, is916 ? 19 : 21, 2);
  const descLines = splitBalancedLines(p.description, is916 ? 27 : 29, is916 ? 3 : 2);

  return (
    <div
      style={{
        width: `${p.width}px`,
        height: `${p.height}px`,
        padding: "22px",
        display: "flex",
        background:
          "linear-gradient(135deg, #bae6fd 0%, #ddd6fe 28%, #fbcfe8 56%, #fef3c7 84%, #a7f3d0 100%)",
        fontFamily: "DaltoSans, sans-serif",
      }}
    >
      <div
        style={{
          flex: 1,
          borderRadius: "62px",
          background: "linear-gradient(135deg, #faf6ff 0%, #fff4fa 50%, #f1f7ff 100%)",
          border: "4px solid #ffffff",
          padding: is916 ? "38px 44px 30px" : "26px 44px 22px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: is916 ? "11px 26px" : "9px 22px",
              borderRadius: "999px",
              background: "linear-gradient(90deg, #1b1334 0%, #5b3cc4 100%)",
              border: "2.5px solid rgba(247, 215, 140, 0.85)",
              color: "#fde68a",
              fontSize: `${is916 ? 24 : 21}px`,
              fontWeight: 700,
            }}
          >
            <SparkleSvg size={is916 ? 19 : 17} color="#fde68a" />
            <span>HIDDEN OPAL EDITION</span>
          </div>
          <span style={{ fontSize: `${is916 ? 28 : 25}px`, fontWeight: 700, color: "#4e3a8f" }}>
            {`${p.stemTheme.stemLabelKo}(${p.stemTheme.stemHanja}) · #${p.variant}`}
          </span>
        </div>

        {/* Opal-Beveled 4:3 zero-clip Artwork */}
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div
            style={{
              padding: "8px",
              borderRadius: "46px",
              background:
                "linear-gradient(135deg, #a7f3d0 0%, #c4b5fd 35%, #f9a8d4 70%, #fde68a 100%)",
              display: "flex",
            }}
          >
            <div
              style={{
                position: "relative",
                width: `${p.artworkSlot.w}px`,
                height: `${p.artworkSlot.h}px`,
                borderRadius: "38px",
                overflow: "hidden",
                border: "4px solid #ffffff",
                display: "flex",
              }}
            >
              <img
                src={artworkUri}
                alt=""
                width={p.artworkSlot.w}
                height={p.artworkSlot.h}
                style={{ width: `${p.artworkSlot.w}px`, height: `${p.artworkSlot.h}px` }}
              />
              <div
                style={{
                  position: "absolute",
                  right: "20px",
                  bottom: "20px",
                  padding: "8px 20px",
                  borderRadius: "999px",
                  background: "rgba(27, 19, 52, 0.80)",
                  border: "2px solid rgba(247, 215, 140, 0.65)",
                  color: "#fef08a",
                  fontSize: "23px",
                  fontWeight: 700,
                  display: "flex",
                }}
              >
                {edText}
              </div>
            </div>
          </div>
        </div>

        {/* 4 Pearl Pillar Chips */}
        <div style={{ display: "flex", gap: "18px" }}>
          {pillars.map((pil) => {
            const isMe = pil.label === "일주";
            return (
              <div
                key={pil.label}
                style={{
                  flex: 1,
                  borderRadius: "28px",
                  background: isMe
                    ? "linear-gradient(180deg, #f3e8ff 0%, #fdf2f8 100%)"
                    : "rgba(255, 255, 255, 0.92)",
                  border: `${isMe ? 4 : 2.5}px solid ${isMe ? "#b54872" : "#e4d4fc"}`,
                  padding: is916 ? "18px 8px" : "13px 8px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: is916 ? "8px" : "4px",
                }}
              >
                <span style={{ fontSize: `${is916 ? 22 : 19}px`, fontWeight: 700, color: "#6a5f7d" }}>
                  {`${pil.label}${isMe ? " ★" : ""}`}
                </span>
                <span
                  style={{
                    fontFamily: "DaltoSerif, serif",
                    fontSize: `${is916 ? 40 : 32}px`,
                    fontWeight: 700,
                    color: "#261e3c",
                    lineHeight: 1.1,
                  }}
                >
                  {pil.hanja}
                </span>
                <span style={{ fontSize: `${is916 ? 23 : 20}px`, fontWeight: 700, color: "#6d42c7" }}>
                  {pil.hangul}
                </span>
              </div>
            );
          })}
        </div>

        {/* Headline + Desc */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontFamily: "DaltoSerif, serif",
              fontSize: `${is916 ? 46 : 38}px`,
              fontWeight: 700,
              color: "#261e3c",
              lineHeight: 1.34,
            }}
          >
            {hlLines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontSize: `${is916 ? 29 : 25}px`,
              fontWeight: 500,
              color: "#4c435e",
              lineHeight: 1.48,
            }}
          >
            {descLines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>
        </div>

        {/* Lucky Rx Bar (9:16) */}
        {is916 && (
          <div
            style={{
              borderRadius: "28px",
              background: "rgba(255, 255, 255, 0.90)",
              border: "2.5px solid #e4d4fc",
              padding: "16px 24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              color: "#4e3a8f",
              fontSize: "26px",
              fontWeight: 700,
            }}
          >
            <SparkleSvg size={20} color="#4e3a8f" />
            <span>{`개운 · ${p.nature.missingNameKo} · ${p.nature.missingColorShort} · ${p.nature.missingNumbers}`}</span>
          </div>
        )}

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
          }}
        >
          <AiFooterMark color="#4e3a8f" fontSize={25} />
        </div>
      </div>
    </div>
  );
}

function collectPayloadChars(p: ResolvedDaltoCardApiPayload): string {
  return [
    FOOTER_BRAND_TEXT,
    RECEIPT_FOOTER_BRAND_TEXT,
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
    p.passportMrz,
    ...(p.report.hashtags || []),
    ...p.swatches.map((s) => s.label),
    ...p.report.pillars.map((pil) => `${pil.label}${pil.hanja}${pil.hangul}`),
    LUCKY_RANK_VARIANT_META[p.variant]?.label || "",
    STEM_BG_VARIANT_META[p.variant as StemBgVariant]?.label || "",
    "위님에게오늘의작은행운팁포인트달토끼아틀리에캐릭터골든타임럭키컬러점길시방위개운나의천명신분증타고난물상핵심매력채워줄오행보완숫자첫인상본질스페셜히든",
  ].join("");
}

export async function renderDaltoCardJpeg(
  payload: ResolvedDaltoCardApiPayload,
  opts?: { requestUrl?: string; quality?: number }
): Promise<Buffer> {
  const allChars = collectPayloadChars(payload);
  const rawArtPromise = loadDaltoStaticAssetBytes(payload.artworkPath, opts?.requestUrl);

  const [serifBold, sansBold, sansMed, rawArt] = await Promise.all([
    loadGoogleFontSubset("Noto+Serif+KR", 700, allChars),
    loadGoogleFontSubset("Noto+Sans+KR", 700, allChars),
    loadGoogleFontSubset("Noto+Sans+KR", 500, allChars),
    rawArtPromise,
  ]);

  const fonts: Array<{
    name: string;
    data: ArrayBuffer;
    weight: 500 | 700;
    style: "normal";
  }> = [];
  if (serifBold) fonts.push({ name: "DaltoSerif", data: serifBold, weight: 700, style: "normal" });
  if (sansBold) fonts.push({ name: "DaltoSans", data: sansBold, weight: 700, style: "normal" });
  if (sansMed) fonts.push({ name: "DaltoSans", data: sansMed, weight: 500, style: "normal" });

  let element: ReactElement;
  if (payload.kind === "today_card") {
    if (payload.luckyFrame === "aurora") {
      const [backdropUri, featheredHeroUri] = await Promise.all([
        prepareBlurredBackdropDataUri(rawArt, payload.width, payload.height),
        prepareFeatheredHeroDataUri(rawArt, payload.artworkSlot.w, payload.artworkSlot.h),
      ]);
      element = renderLuckyAuroraElement(payload, backdropUri, featheredHeroUri);
    } else if (payload.luckyFrame === "wishcore") {
      const archUri = await prepareArchArtworkDataUri(
        rawArt,
        payload.artworkSlot.w,
        payload.artworkSlot.h
      );
      element = renderLuckyWishcoreElement(payload, archUri);
    } else if (payload.luckyFrame === "letter") {
      const artUri = await prepareStandardArtworkDataUri(
        rawArt,
        payload.artworkSlot.w,
        payload.artworkSlot.h
      );
      element = renderLuckyLetterElement(payload, artUri);
    } else {
      const artUri = await prepareStandardArtworkDataUri(
        rawArt,
        payload.artworkSlot.w,
        payload.artworkSlot.h
      );
      element = renderLuckyReceiptElement(payload, artUri);
    }
  } else if (payload.sajuFrame === "dreamCover") {
    const [backdropUri, featheredHeroUri] = await Promise.all([
      prepareBlurredBackdropDataUri(rawArt, payload.width, payload.height, {
        saturation: 1.25,
        brightness: 0.8,
      }),
      prepareFeatheredHeroDataUri(rawArt, payload.artworkSlot.w, payload.artworkSlot.h),
    ]);
    element = renderSajuDreamCoverElement(payload, backdropUri, featheredHeroUri);
  } else {
    const artUri = await prepareStandardArtworkDataUri(
      rawArt,
      payload.artworkSlot.w,
      payload.artworkSlot.h
    );
    if (payload.sajuFrame === "passport") {
      element = renderSajuPassportElement(payload, artUri);
    } else if (payload.sajuFrame === "opalHidden") {
      element = renderSajuOpalHiddenElement(payload, artUri);
    } else {
      element = renderSajuPersonalColorElement(payload, artUri);
    }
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
