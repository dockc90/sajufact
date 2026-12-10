import fs from "node:fs/promises";
import path from "node:path";
import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { formatShortLuckyColor } from "./card-frames";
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

/**
 * Pre-composites the 100% full-bleed edge-to-edge card background:
 * - Soft color-matched ambient continuation fills the lower area behind the floating reading sheet.
 * - Razor-sharp hero artwork starts right at y = 0 (ZERO top blur band, ZERO picture-frame border),
 *   and feathers smoothly only in its bottom 16% strictly behind the floating overlay card.
 */
async function prepareFullBleedCardBackdropUri(
  rawBuf: Buffer,
  width: number,
  height: number,
  slotW: number,
  slotH: number,
  opts?: { brightness?: number }
): Promise<string> {
  const smallW = Math.round(width / 4);
  const smallH = Math.round(height / 4);

  const [blurredBg, heroPng] = await Promise.all([
    sharp(rawBuf)
      .resize(smallW, smallH, { fit: "cover", position: "centre" })
      .blur(16)
      .modulate({
        saturation: 1.22,
        brightness: opts?.brightness ?? 1.0,
      })
      .resize(width, height, { fit: "fill" })
      .png()
      .toBuffer(),
    extractAnchoredArtworkBuffer(rawBuf, slotW, slotH, 0.42),
  ]);

  const maskSvg = Buffer.from(
    `<svg width="${slotW}" height="${slotH}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="white" stop-opacity="1"/>
          <stop offset="84%" stop-color="white" stop-opacity="1"/>
          <stop offset="100%" stop-color="white" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
    </svg>`
  );
  const maskPng = await sharp(maskSvg).resize(slotW, slotH).ensureAlpha().png().toBuffer();
  const maskedHero = await sharp(heroPng)
    .composite([{ input: maskPng, blend: "dest-in" }])
    .png()
    .toBuffer();

  const mergedJpg = await sharp(blurredBg)
    .composite([{ input: maskedHero, left: 0, top: 0 }])
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();

  return `data:image/jpeg;base64,${mergedJpg.toString("base64")}`;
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
 * fit within maxLines without cutting off mid-sentence.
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

function DashedLineSvg({
  width,
  color = "#e2d1ea",
  strokeWidth = 2.5,
}: {
  width: number;
  color?: string;
  strokeWidth?: number;
}) {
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

function ReceiptSawtoothSvg({
  width,
  height = 18,
  flip = false,
  fill = "rgba(255,253,249,0.92)",
}: {
  width: number;
  height?: number;
  flip?: boolean;
  fill?: string;
}) {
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
      <polygon points={pts.join(" ")} fill={fill} />
    </svg>
  );
}

function PastelBarcodeSvg({ width = 320, height = 36 }: { width?: number; height?: number }) {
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
          opacity={i % 4 === 0 ? 0.72 : 0.46}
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

function PearlBowSvg({ width = 160, height = 70 }: { width?: number; height?: number }) {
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

function FullBleedShell({
  width,
  height,
  bgUri,
  bottomTint = "rgba(42, 24, 78, 0.28)",
  topScrimAlpha = 0.22,
  iridescent = false,
  darkEditorial = false,
  padding,
  children,
}: {
  width: number;
  height: number;
  bgUri: string;
  bottomTint?: string;
  topScrimAlpha?: number;
  iridescent?: boolean;
  darkEditorial?: boolean;
  padding: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        width: `${width}px`,
        height: `${height}px`,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        position: "relative",
        overflow: "hidden",
        background: "#1e1538",
        fontFamily: "DaltoSans, sans-serif",
        padding,
      }}
    >
      {/* Full-bleed edge-to-edge sharp hero + ambient lower continuation */}
      <img
        src={bgUri}
        width={width}
        height={height}
        alt=""
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: `${width}px`,
          height: `${height}px`,
          objectFit: "cover",
        }}
      />

      {/* Subtle top contrast whisper */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: `${width}px`,
          height: `${Math.round(height * 0.16)}px`,
          background: `linear-gradient(180deg, rgba(27,19,52,${topScrimAlpha}) 0%, rgba(27,19,52,0) 100%)`,
          display: "flex",
        }}
      />

      {/* Bottom mood wash / editorial scrim */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: `${width}px`,
          height: `${Math.round(height * (darkEditorial ? 0.52 : 0.48))}px`,
          background: darkEditorial
            ? "linear-gradient(180deg, rgba(33,21,62,0) 0%, rgba(33,21,62,0.74) 32%, rgba(33,21,62,0.95) 84%, rgba(33,21,62,0.98) 100%)"
            : `linear-gradient(180deg, rgba(0,0,0,0) 0%, ${bottomTint} 100%)`,
          display: "flex",
        }}
      />

      {/* Optional iridescent holographic shimmer & hairline border */}
      {iridescent && (
        <div
          style={{
            position: "absolute",
            top: "14px",
            left: "14px",
            width: `${width - 28}px`,
            height: `${height - 28}px`,
            borderRadius: "38px",
            border: "4px solid rgba(255,255,255,0.65)",
            background:
              "linear-gradient(125deg, rgba(255,255,255,0) 16%, rgba(255,255,255,0.20) 26%, rgba(216,180,254,0.10) 34%, rgba(255,255,255,0) 44%, rgba(251,207,232,0.10) 70%, rgba(255,255,255,0) 80%)",
            display: "flex",
          }}
        />
      )}

      {children}
    </div>
  );
}

// =========================================================================
// 4 LUCKY FRAMES (aurora | letter | receipt | wishcore)
// =========================================================================

function renderLuckyAuroraElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const pad = is916 ? 40 : 34;
  const innerW = p.width - pad * 2 - 96;
  const [gStart, gEnd] = p.pillGradient;

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: innerW,
    baseFontSize: is916 ? 46 : 38,
    minFontSize: is916 ? 36 : 31,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: innerW,
    baseFontSize: is916 ? 30 : 25,
    minFontSize: is916 ? 24 : 21,
    maxLines: 2,
  });
  const chips = [
    `길시 ${p.shortLuckyTime}`,
    `방위 ${p.liveToday.luckyDirection}`,
    p.shortLuckyColor,
  ];

  return (
    <FullBleedShell
      width={p.width}
      height={p.height}
      bgUri={bgUri}
      bottomTint="rgba(42, 24, 78, 0.30)"
      topScrimAlpha={0.24}
      padding={`${is916 ? 48 : 34}px ${pad}px ${pad}px ${pad}px`}
    >
      {/* Top translucent twilight pill */}
      <div style={{ display: "flex", justifyContent: "center", width: "100%", position: "relative" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            height: `${is916 ? 60 : 52}px`,
            padding: "0 34px",
            borderRadius: "999px",
            background: "rgba(32, 20, 62, 0.56)",
            border: "2.5px solid rgba(255, 255, 255, 0.52)",
            color: "#ffffff",
            fontSize: `${is916 ? 27 : 24}px`,
            fontWeight: 700,
          }}
        >
          <SparkleSvg size={is916 ? 22 : 19} color="#ffffff" />
          <span>{`${p.todayStory.todayDateShort} · ${p.todayStory.todayGanZhiLabel} · DALTO`}</span>
        </div>
      </div>

      {/* Bottom Liquid Frosted Glass Sheet */}
      <div
        style={{
          width: "100%",
          borderRadius: "56px",
          background: "rgba(255, 252, 250, 0.89)",
          border: "4px solid rgba(255, 255, 255, 0.96)",
          padding: is916 ? "40px 48px 32px 48px" : "28px 44px 24px 44px",
          display: "flex",
          flexDirection: "column",
          gap: is916 ? "20px" : "14px",
          position: "relative",
        }}
      >
        {/* Header: Score + Rank Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: is916 ? "18px" : "12px",
            borderBottom: "2.5px solid rgba(159, 45, 94, 0.14)",
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
            <span
              style={{
                fontFamily: "DaltoSerif, serif",
                fontSize: `${is916 ? 102 : 82}px`,
                fontWeight: 700,
                color: "#261e3c",
                lineHeight: 1,
              }}
            >
              {String(p.todayStory.score)}
            </span>
            <span style={{ fontSize: `${is916 ? 30 : 25}px`, fontWeight: 700, color: "#6a5f7d" }}>
              /100
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "8px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: is916 ? "11px 28px" : "9px 24px",
                borderRadius: "999px",
                background: `linear-gradient(90deg, ${gStart}, ${gEnd})`,
                color: "#ffffff",
                fontSize: `${is916 ? 29 : 25}px`,
                fontWeight: 700,
              }}
            >
              <SparkleSvg size={is916 ? 20 : 18} color="#ffffff" />
              <span>{`${p.todayRank.rank}위 ${p.todayRank.titleKo}`}</span>
            </div>
            <span style={{ fontSize: `${is916 ? 25 : 22}px`, fontWeight: 700, color: "#6a5f7d" }}>
              {`${p.todayRank.subtitleKo} · ${p.todayStory.scoreGradeLabel.split("·")[0].trim()}`}
            </span>
          </div>
        </div>

        {/* Headline + Desc */}
        <div style={{ display: "flex", flexDirection: "column", gap: is916 ? "14px" : "10px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {hlFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "DaltoSerif, serif",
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
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {descFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontSize: `${descFit.fontSize}px`,
                  fontWeight: 500,
                  color: "#4c435e",
                  lineHeight: 1.44,
                }}
              >
                {line}
              </span>
            ))}
          </div>
        </div>

        {/* 3 Blush Lucky Chips */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "nowrap" }}>
          {chips.map((c) => (
            <div
              key={c}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: `${is916 ? 50 : 42}px`,
                padding: "0 22px",
                borderRadius: "999px",
                background: "#fdf2f7",
                border: "2.5px solid #f5d0e3",
                color: "#83224e",
                fontSize: `${is916 ? 25 : 22}px`,
                fontWeight: 700,
              }}
            >
              {c}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "flex-end", width: "100%" }}>
          <AiFooterMark color="#4e3a8f" fontSize={is916 ? 26 : 23} />
        </div>
      </div>
    </FullBleedShell>
  );
}

function renderLuckyLetterElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const pad = is916 ? 40 : 34;
  const innerW = p.width - pad * 2 - 104;
  const sealD = is916 ? 136 : 112;

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: innerW,
    baseFontSize: is916 ? 45 : 37,
    minFontSize: 30,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: innerW - 16,
    baseFontSize: is916 ? 30 : 25,
    minFontSize: 21,
    maxLines: 2,
  });
  const tipText = `${p.shortLuckyTime} · ${p.shortLuckyColor} · ${p.liveToday.luckyDirection}`;

  return (
    <FullBleedShell
      width={p.width}
      height={p.height}
      bgUri={bgUri}
      bottomTint="rgba(148, 56, 98, 0.28)"
      topScrimAlpha={0.2}
      padding={`${is916 ? 48 : 34}px ${pad}px ${pad}px ${pad}px`}
    >
      {/* Top floating rose airmail greeting pills */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", position: "relative" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: `${is916 ? 58 : 50}px`,
            padding: "0 28px",
            borderRadius: "999px",
            background: "rgba(255, 250, 248, 0.90)",
            border: "2.5px solid rgba(240, 200, 218, 0.96)",
            fontFamily: "DaltoSerif, serif",
            fontSize: `${is916 ? 27 : 24}px`,
            fontWeight: 700,
            color: "#261e3c",
          }}
        >
          {`♥ TO. ${p.recipientName}님에게`}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: `${is916 ? 58 : 50}px`,
            padding: "0 26px",
            borderRadius: "999px",
            background: "rgba(159, 45, 94, 0.88)",
            border: "2.5px solid rgba(255, 232, 240, 0.65)",
            fontSize: `${is916 ? 24 : 21}px`,
            fontWeight: 700,
            color: "#fff7fa",
          }}
        >
          {p.todayStory.todayDateShort}
        </div>
      </div>

      {/* Bottom Floating Rose-Vellum Love-Letter Card with perched 3D Wax Seal */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          position: "relative",
          paddingTop: `${Math.round(sealD / 2)}px`,
        }}
      >
        {/* Rose-Vellum Sheet */}
        <div
          style={{
            width: "100%",
            borderRadius: "50px",
            background: "rgba(255, 251, 249, 0.90)",
            border: "4px solid rgba(242, 208, 222, 0.96)",
            padding: `${Math.round(sealD / 2) + (is916 ? 22 : 16)}px 52px ${is916 ? 28 : 20}px 52px`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: is916 ? "16px" : "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#9f2d5e", fontSize: `${is916 ? 28 : 24}px`, fontWeight: 700 }}>
            <SparkleSvg size={is916 ? 20 : 17} color="#9f2d5e" />
            <span>{`${p.todayRank.rank}위 ${p.todayRank.titleKo} · ${p.todayRank.subtitleKo}`}</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
            {hlFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "DaltoSerif, serif",
                  fontSize: `${hlFit.fontSize}px`,
                  fontWeight: 700,
                  color: "#261e3c",
                  lineHeight: 1.32,
                  textAlign: "center",
                }}
              >
                {line}
              </span>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
            {descFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontSize: `${descFit.fontSize}px`,
                  fontWeight: 500,
                  color: "#4c435e",
                  lineHeight: 1.44,
                  textAlign: "center",
                }}
              >
                {line}
              </span>
            ))}
          </div>

          {/* P.S. Lucky Tip Pill */}
          <div
            style={{
              width: "100%",
              borderRadius: "26px",
              background: "#fdf4f8",
              border: "2.5px solid #f3d6e3",
              padding: is916 ? "16px 24px" : "12px 20px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "4px",
            }}
          >
            {is916 && (
              <span style={{ fontSize: "23px", fontWeight: 700, color: "#9f2d5e" }}>
                P.S. 오늘의 작은 행운 팁
              </span>
            )}
            <span style={{ fontSize: `${is916 ? 27 : 22}px`, fontWeight: 700, color: is916 ? "#3d3452" : "#83224e" }}>
              {is916 ? tipText : `P.S. ${tipText}`}
            </span>
          </div>

          {/* Dashed Footer */}
          <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: "12px", marginTop: "4px" }}>
            <DashedLineSvg width={innerW} color="#e8d2de" />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
              <span style={{ fontSize: `${is916 ? 24 : 21}px`, fontWeight: 700, color: "#6a5f7d" }}>
                FROM. 달토 아틀리에
              </span>
              <AiFooterMark color="#4e3a8f" fontSize={is916 ? 26 : 23} />
            </div>
          </div>
        </div>

        {/* 3D Dusty-Rose Wax Seal (rendered last so Satori paints it cleanly on top of the card rim) */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: `${Math.round((p.width - pad * 2 - sealD) / 2)}px`,
            width: `${sealD}px`,
            height: `${sealD}px`,
            borderRadius: "999px",
            background: "radial-gradient(circle at 32% 28%, #d46992 0%, #9f2d5e 62%, #741a43 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 12px 28px rgba(116, 26, 67, 0.36)",
          }}
        >
          <div
            style={{
              width: `${sealD - 22}px`,
              height: `${sealD - 22}px`,
              borderRadius: "999px",
              border: "3px solid rgba(255, 232, 240, 0.62)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff7fa",
            }}
          >
            <span style={{ fontFamily: "DaltoSerif, serif", fontSize: `${is916 ? 42 : 34}px`, fontWeight: 700, lineHeight: 1 }}>
              {String(p.todayStory.score)}
            </span>
            <span style={{ fontSize: `${is916 ? 15 : 13}px`, fontWeight: 700, opacity: 0.9, marginTop: "3px" }}>
              LUCKY
            </span>
          </div>
        </div>
      </div>
    </FullBleedShell>
  );
}

function renderLuckyReceiptElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const pad = is916 ? 40 : 34;
  const stubX = is916 ? 48 : 40;
  const stubW = p.width - stubX * 2;
  const innerW = stubW - 96;

  const rows: Array<[string, string]> = is916
    ? [
        ["오늘의 캐릭터", `${p.todayRank.rank}위 ${p.todayRank.titleKo}`],
        ["행운 골든타임", p.shortLuckyTime],
        ["럭키 컬러 · 방위", `${p.shortLuckyColor} · ${p.liveToday.luckyDirection}`],
      ]
    : [
        ["오늘의 캐릭터", `${p.todayRank.rank}위 ${p.todayRank.titleKo}`],
        ["골든타임 · 컬러", `${p.shortLuckyTime} · ${p.shortLuckyColor}`],
      ];

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: innerW,
    baseFontSize: is916 ? 42 : 35,
    minFontSize: 28,
    maxLines: 2,
  });
  const descFit = is916
    ? fitBalancedServerLines(p.description, {
        maxWidthPx: innerW - 16,
        baseFontSize: 27,
        minFontSize: 22,
        maxLines: 2,
      })
    : null;

  return (
    <FullBleedShell
      width={p.width}
      height={p.height}
      bgUri={bgUri}
      bottomTint="rgba(92, 56, 152, 0.28)"
      topScrimAlpha={0.22}
      padding={`${is916 ? 48 : 34}px ${pad}px ${is916 ? 36 : 28}px ${pad}px`}
    >
      {/* Top floating lab pill + tilted score stamp */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", width: "100%", position: "relative" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            height: `${is916 ? 54 : 48}px`,
            padding: "0 26px",
            borderRadius: "999px",
            background: "rgba(255, 253, 249, 0.90)",
            border: "2.5px solid rgba(223, 211, 242, 0.95)",
            fontSize: `${is916 ? 24 : 21}px`,
            fontWeight: 700,
            color: "#4e3a8f",
          }}
        >
          <SparkleSvg size={18} color="#6d42c7" />
          <span>{`DALTO LUCKY LAB · ${p.todayStory.todayDateShort}`}</span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: "152px",
            height: "92px",
            borderRadius: "20px",
            background: "rgba(255, 253, 249, 0.92)",
            border: "4px solid #b54872",
            transform: "rotate(4deg)",
            color: "#b54872",
          }}
        >
          <span style={{ fontSize: "19px", fontWeight: 700 }}>{`RANK ${String(p.todayRank.rank).padStart(2, "0")}`}</span>
          <span style={{ fontFamily: "DaltoSerif, serif", fontSize: "34px", fontWeight: 700, lineHeight: 1.1 }}>
            {`${p.todayStory.score}점`}
          </span>
        </div>
      </div>

      {/* Floating Serrated-Edge Pastel Receipt Stub */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", position: "relative" }}>
        <ReceiptSawtoothSvg width={stubW} height={18} />
        <div
          style={{
            width: `${stubW}px`,
            background: "rgba(255, 253, 249, 0.92)",
            padding: is916 ? "28px 48px 24px 48px" : "20px 44px 16px 44px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: is916 ? "16px" : "12px",
          }}
        >
          {/* Itemized Ledger Rows */}
          <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: is916 ? "12px" : "8px" }}>
            {rows.map(([k, v], idx) => (
              <div
                key={k}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingBottom: idx < rows.length - 1 ? (is916 ? "12px" : "8px") : "0px",
                  borderBottom: idx < rows.length - 1 ? "2px dashed #e6daf5" : "none",
                  fontSize: `${is916 ? 26 : 22}px`,
                }}
              >
                <span style={{ color: "#6a5f7d", fontWeight: 700 }}>{k}</span>
                <span style={{ color: "#261e3c", fontWeight: 700 }}>{v}</span>
              </div>
            ))}
          </div>

          <div style={{ width: "100%", height: "3.5px", background: "#b54872", display: "flex" }} />

          <span style={{ fontSize: `${is916 ? 21 : 18}px`, fontWeight: 700, color: "#b54872" }}>
            TODAY&apos;S FORTUNE MESSAGE
          </span>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
            {hlFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "DaltoSerif, serif",
                  fontSize: `${hlFit.fontSize}px`,
                  fontWeight: 700,
                  color: "#261e3c",
                  lineHeight: 1.32,
                  textAlign: "center",
                }}
              >
                {line}
              </span>
            ))}
          </div>

          {descFit && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
              {descFit.lines.map((line, i) => (
                <span
                  key={i}
                  style={{
                    fontSize: `${descFit.fontSize}px`,
                    fontWeight: 500,
                    color: "#4c435e",
                    lineHeight: 1.44,
                    textAlign: "center",
                  }}
                >
                  {line}
                </span>
              ))}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", marginTop: "4px" }}>
            <PastelBarcodeSvg width={is916 ? 340 : 280} height={is916 ? 40 : 32} />
            <AiFooterMark color="#6d42c7" fontSize={is916 ? 22 : 19} text={RECEIPT_FOOTER_BRAND_TEXT} />
          </div>
        </div>
        <ReceiptSawtoothSvg width={stubW} height={18} flip />
      </div>
    </FullBleedShell>
  );
}

function renderLuckyWishcoreElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const pad = is916 ? 40 : 34;
  const innerW = p.width - pad * 2 - 84;
  const variantMeta = LUCKY_RANK_VARIANT_META[p.variant as keyof typeof LUCKY_RANK_VARIANT_META];
  const isHiddenArt = variantMeta?.tier === "hidden";
  const [pS, pE] = p.pillGradient;

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: innerW,
    baseFontSize: is916 ? 45 : 37,
    minFontSize: 30,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: innerW - 12,
    baseFontSize: is916 ? 29 : 24,
    minFontSize: 21,
    maxLines: 2,
  });
  const chips = [
    `길시 ${p.shortLuckyTime}`,
    `방위 ${p.liveToday.luckyDirection}`,
    p.shortLuckyColor,
  ];

  return (
    <FullBleedShell
      width={p.width}
      height={p.height}
      bgUri={bgUri}
      bottomTint="rgba(98, 56, 168, 0.30)"
      topScrimAlpha={0.22}
      iridescent
      padding={`${is916 ? 48 : 34}px ${pad}px ${pad}px ${pad}px`}
    >
      {/* Top Floating Holographic Tier + Score + Pearl Bow */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", gap: "10px", position: "relative" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              height: `${is916 ? 56 : 48}px`,
              padding: "0 28px",
              borderRadius: "999px",
              background: "linear-gradient(90deg, #4e3a8f 0%, #6d42c7 52%, #b54872 100%)",
              border: "2.5px solid rgba(255,255,255,0.72)",
              color: "#ffffff",
              fontSize: `${is916 ? 25 : 22}px`,
              fontWeight: 700,
            }}
          >
            <SparkleSvg size={18} color="#ffffff" />
            <span>{`${isHiddenArt ? "HIDDEN" : "WISHCORE"} · ${p.todayStory.scoreTier}`}</span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "center",
              gap: "4px",
              width: `${is916 ? 144 : 128}px`,
              height: `${is916 ? 58 : 50}px`,
              borderRadius: "22px",
              background: "rgba(255,255,255,0.92)",
              border: "3.5px solid #e4d4fc",
              paddingTop: "6px",
            }}
          >
            <span style={{ fontFamily: "DaltoSerif, serif", fontSize: `${is916 ? 42 : 36}px`, fontWeight: 700, color: "#4e3a8f", lineHeight: 1 }}>
              {String(p.todayStory.score)}
            </span>
            <span style={{ fontSize: "19px", fontWeight: 700, color: "#b54872" }}>PT</span>
          </div>
        </div>

        <PearlBowSvg width={is916 ? 164 : 136} height={is916 ? 70 : 58} />
      </div>

      {/* Bottom Floating Opalescent Collector Plate */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", position: "relative" }}>
        {/* Edition chip floating right above collector plate */}
        <div style={{ width: "100%", display: "flex", justifyContent: "flex-end", paddingRight: "14px", marginBottom: "14px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              height: `${is916 ? 42 : 36}px`,
              padding: "0 20px",
              borderRadius: "999px",
              background: "rgba(32, 20, 62, 0.78)",
              border: "2px solid rgba(247, 215, 140, 0.65)",
              color: "#fef08a",
              fontSize: `${is916 ? 22 : 19}px`,
              fontWeight: 700,
            }}
          >
            {`★ #${p.variant} ${variantMeta?.label ?? "스페셜"}`}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", position: "relative", paddingTop: `${is916 ? 30 : 25}px` }}>
          <div
            style={{
              width: "100%",
              borderRadius: "52px",
              background: "rgba(255, 252, 255, 0.89)",
              border: "4px solid rgba(235, 218, 255, 0.96)",
              padding: `${is916 ? 50 : 38}px 42px ${is916 ? 28 : 20}px 42px`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: is916 ? "16px" : "12px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
              {hlFit.lines.map((line, i) => (
                <span
                  key={i}
                  style={{
                    fontFamily: "DaltoSerif, serif",
                    fontSize: `${hlFit.fontSize}px`,
                    fontWeight: 700,
                    color: "#261e3c",
                    lineHeight: 1.32,
                    textAlign: "center",
                  }}
                >
                  {line}
                </span>
              ))}
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
              {descFit.lines.map((line, i) => (
                <span
                  key={i}
                  style={{
                    fontSize: `${descFit.fontSize}px`,
                    fontWeight: 500,
                    color: "#4c435e",
                    lineHeight: 1.44,
                    textAlign: "center",
                  }}
                >
                  {line}
                </span>
              ))}
            </div>

            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "12px" }}>
              {chips.map((c) => (
                <div
                  key={c}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    height: `${is916 ? 46 : 40}px`,
                    padding: "0 20px",
                    borderRadius: "999px",
                    background: "#f8f0ff",
                    border: "2px solid #e4d4fc",
                    color: "#4e3a8f",
                    fontSize: `${is916 ? 24 : 21}px`,
                    fontWeight: 700,
                  }}
                >
                  {c}
                </div>
              ))}
            </div>

            <AiFooterMark color="#4e3a8f" fontSize={is916 ? 26 : 23} />
          </div>

          {/* Overlapping Rank Ribbon (rendered last so Satori paints it cleanly on top of the card rim) */}
          <div
            style={{
              position: "absolute",
              top: 0,
              display: "flex",
              alignItems: "center",
              gap: "8px",
              height: `${is916 ? 60 : 50}px`,
              padding: "0 34px",
              borderRadius: "999px",
              background: `linear-gradient(90deg, ${pS}, ${pE})`,
              border: "4px solid #ffffff",
              color: "#ffffff",
              fontSize: `${is916 ? 29 : 25}px`,
              fontWeight: 700,
            }}
          >
            <SparkleSvg size={18} color="#ffffff" />
            <span>{`${p.todayRank.rank}위 ${p.todayRank.titleKo} · ${p.todayRank.subtitleKo}`}</span>
          </div>
        </div>
      </div>
    </FullBleedShell>
  );
}

// =========================================================================
// 4 SAJU FRAMES (personalColor | dreamCover | passport | opalHidden)
// =========================================================================

function renderSajuPersonalColorElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const pad = is916 ? 40 : 34;
  const innerW = p.width - pad * 2 - 88;
  const elStyle = ELEMENT_BADGE_STYLES[p.stemTheme.element];
  const tierShort = p.report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR";

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: innerW,
    baseFontSize: is916 ? 42 : 35,
    minFontSize: 28,
    maxLines: 2,
  });
  const descFit = is916
    ? fitBalancedServerLines(p.description, {
        maxWidthPx: innerW - 16,
        baseFontSize: 27,
        minFontSize: 22,
        maxLines: 2,
      })
    : null;

  return (
    <FullBleedShell
      width={p.width}
      height={p.height}
      bgUri={bgUri}
      bottomTint="rgba(56, 36, 98, 0.28)"
      topScrimAlpha={0.22}
      padding={`${is916 ? 48 : 34}px ${pad}px ${pad}px ${pad}px`}
    >
      {/* Top floating Stem & Element Tier pills */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", position: "relative" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            height: `${is916 ? 58 : 50}px`,
            padding: "0 28px",
            borderRadius: "999px",
            background: "rgba(255, 252, 250, 0.90)",
            border: "2.5px solid #ffffff",
            fontFamily: "DaltoSerif, serif",
            fontSize: `${is916 ? 28 : 24}px`,
            fontWeight: 700,
            color: "#261e3c",
          }}
        >
          <SparkleSvg size={18} color="#9f2d5e" />
          <span>{`${p.stemTheme.stemLabelKo}(${p.stemTheme.stemHanja}) · ${p.stemTheme.themeLabel}`}</span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: `${is916 ? 58 : 50}px`,
            padding: "0 26px",
            borderRadius: "999px",
            background: elStyle.softBgHex,
            border: `2.5px solid ${elStyle.accentHex}`,
            fontSize: `${is916 ? 25 : 22}px`,
            fontWeight: 700,
            color: elStyle.inkHex,
          }}
        >
          {tierShort}
        </div>
      </div>

      {/* Bottom Floating Personal Color & 4-Pillars Sheet */}
      <div
        style={{
          width: "100%",
          borderRadius: "52px",
          background: "rgba(255, 252, 250, 0.90)",
          border: "4px solid rgba(255, 255, 255, 0.96)",
          padding: is916 ? "32px 44px 26px 44px" : "22px 40px 18px 40px",
          display: "flex",
          flexDirection: "column",
          gap: is916 ? "18px" : "12px",
          position: "relative",
        }}
      >
        {/* 5 Swatches */}
        <div
          style={{
            width: "100%",
            borderRadius: "26px",
            background: "rgba(255, 255, 255, 0.94)",
            border: "2px solid #ede4f5",
            padding: is916 ? "18px 20px" : "12px 16px",
            display: "flex",
            justifyContent: "space-around",
            alignItems: "center",
          }}
        >
          {p.swatches.map((sw) => (
            <div key={sw.label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
              <div
                style={{
                  width: `${is916 ? 54 : 44}px`,
                  height: `${is916 ? 54 : 44}px`,
                  borderRadius: "999px",
                  background: sw.hex,
                  border: "4px solid #ffffff",
                  boxShadow: "0 4px 10px rgba(38,30,60,0.14)",
                }}
              />
              <span
                style={{
                  fontSize: `${is916 ? 21 : 18}px`,
                  fontWeight: 700,
                  color: sw.isMissing ? "#9f2d5e" : "#4c435e",
                }}
              >
                {sw.label}
              </span>
            </div>
          ))}
        </div>

        {/* 4 Pillars */}
        <div style={{ width: "100%", display: "flex", gap: "14px" }}>
          {p.report.pillars.slice(0, 4).map((pil) => {
            const pStyle = ELEMENT_BADGE_STYLES[pil.stemElement];
            const isMe = pil.label === "일주";
            return (
              <div
                key={pil.label}
                style={{
                  flex: 1,
                  borderRadius: "22px",
                  background: pStyle.softBgHex,
                  border: `${isMe ? 3.5 : 2}px solid ${isMe ? pStyle.accentHex : "#e9dff2"}`,
                  padding: is916 ? "14px 8px" : "10px 6px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <span style={{ fontSize: `${is916 ? 19 : 17}px`, fontWeight: 700, color: "#4c435e" }}>
                  {`${pil.label}${isMe ? " ★" : ""}`}
                </span>
                <span style={{ fontFamily: "DaltoSerif, serif", fontSize: `${is916 ? 35 : 29}px`, fontWeight: 700, color: pStyle.inkHex, lineHeight: 1.1 }}>
                  {pil.hanja}
                </span>
                <span style={{ fontSize: `${is916 ? 20 : 17}px`, fontWeight: 700, color: "#6a5f7d" }}>
                  {pil.hangul}
                </span>
              </div>
            );
          })}
        </div>

        {/* Headline + Saju Reading */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: is916 ? "10px" : "4px" }}>
          {hlFit.lines.map((line, i) => (
            <span
              key={i}
              style={{
                fontFamily: "DaltoSerif, serif",
                fontSize: `${hlFit.fontSize}px`,
                fontWeight: 700,
                color: "#261e3c",
                lineHeight: 1.32,
                textAlign: "center",
              }}
            >
              {line}
            </span>
          ))}
          {descFit &&
            descFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontSize: `${descFit.fontSize}px`,
                  fontWeight: 500,
                  color: "#4c435e",
                  lineHeight: 1.44,
                  textAlign: "center",
                }}
              >
                {line}
              </span>
            ))}
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: is916 ? "14px" : "10px",
            borderTop: "2px solid #ede2f6",
          }}
        >
          <span style={{ fontSize: `${is916 ? 23 : 20}px`, fontWeight: 700, color: "#9f2d5e" }}>
            {`개운 · ${formatShortLuckyColor(p.nature.missingColorShort)} · ${p.nature.missingNumbers}`}
          </span>
          <AiFooterMark color="#4e3a8f" fontSize={is916 ? 25 : 22} />
        </div>
      </div>
    </FullBleedShell>
  );
}

function renderSajuDreamCoverElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const padX = 58;
  const contentW = p.width - padX * 2;
  const tierShort = p.report.tierBadge.replace(/^TIER:\s*/i, "").trim() || "SSR";

  const quoteFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 43 : 35,
    minFontSize: is916 ? 33 : 28,
    maxLines: 2,
  });
  const descFit = fitBalancedServerLines(p.description, {
    maxWidthPx: contentW,
    baseFontSize: is916 ? 32 : 26,
    minFontSize: is916 ? 25 : 21,
    maxLines: 2,
  });
  const chips = [
    p.nature.dominantSummary,
    `${p.nature.missingNameKo} ${p.nature.missingPct}% 보완`,
    `행운 ${p.nature.missingNumbers}`,
  ];

  return (
    <FullBleedShell
      width={p.width}
      height={p.height}
      bgUri={bgUri}
      topScrimAlpha={0.36}
      darkEditorial
      padding={`${is916 ? 52 : 38}px ${padX}px ${is916 ? 46 : 34}px ${padX}px`}
    >
      {/* Top Masthead */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", position: "relative" }}>
        <span style={{ fontFamily: "DaltoSerif, serif", fontSize: `${is916 ? 32 : 27}px`, fontWeight: 700, color: "#ffffff", letterSpacing: "0.08em" }}>
          DALTO ATELIER
        </span>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            height: `${is916 ? 56 : 48}px`,
            padding: "0 26px",
            borderRadius: "999px",
            background: "rgba(255, 255, 255, 0.92)",
            color: "#261e3c",
            fontSize: `${is916 ? 28 : 24}px`,
            fontWeight: 700,
          }}
        >
          <SparkleSvg size={18} color="#4e3a8f" />
          <span>{`${p.stemTheme.stemLabelKo}(${p.stemTheme.stemHanja})`}</span>
        </div>
      </div>

      {/* Bottom Magazine Editorial Copy */}
      <div style={{ display: "flex", flexDirection: "column", gap: is916 ? "16px" : "12px", width: "100%", position: "relative" }}>
        <span
          style={{
            position: "absolute",
            right: "-10px",
            bottom: "64px",
            fontFamily: "DaltoSerif, serif",
            fontSize: `${is916 ? 340 : 260}px`,
            fontWeight: 700,
            color: "rgba(249, 168, 212, 0.14)",
            lineHeight: 1,
          }}
        >
          {p.stemTheme.stemHanja}
        </span>

        <span style={{ fontSize: `${is916 ? 25 : 21}px`, fontWeight: 700, color: "#f9a8d4", letterSpacing: "0.08em" }}>
          {`${p.stemEditorial.editorialTitle}  ·  ${tierShort}`}
        </span>

        <span style={{ fontFamily: "DaltoSerif, serif", fontSize: `${is916 ? 86 : 68}px`, fontWeight: 700, color: "#ffffff", lineHeight: 1.05 }}>
          {p.stemTheme.themeLabel}
        </span>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {quoteFit.lines.map((line, i) => (
            <span
              key={i}
              style={{
                fontFamily: "DaltoSerif, serif",
                fontSize: `${quoteFit.fontSize}px`,
                fontWeight: 700,
                color: "#fde2d2",
                lineHeight: 1.34,
              }}
            >
              {line}
            </span>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {descFit.lines.map((line, i) => (
            <span
              key={i}
              style={{
                fontSize: `${descFit.fontSize}px`,
                fontWeight: 500,
                color: "rgba(246, 238, 255, 0.90)",
                lineHeight: 1.46,
              }}
            >
              {line}
            </span>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "6px" }}>
          {chips.map((c) => (
            <div
              key={c}
              style={{
                display: "flex",
                alignItems: "center",
                height: `${is916 ? 52 : 44}px`,
                padding: "0 22px",
                borderRadius: "999px",
                background: "rgba(255, 255, 255, 0.16)",
                border: "2px solid rgba(255, 255, 255, 0.34)",
                color: "#ffffff",
                fontSize: `${is916 ? 24 : 21}px`,
                fontWeight: 700,
              }}
            >
              {c}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", width: "100%", marginTop: "4px" }}>
          <AiFooterMark color="#f7d78c" fontSize={is916 ? 26 : 23} />
        </div>
      </div>
    </FullBleedShell>
  );
}

function renderSajuPassportElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const pad = is916 ? 40 : 34;
  const innerW = p.width - pad * 2 - 88;
  const elStyle = ELEMENT_BADGE_STYLES[p.stemTheme.element];
  const missStyle = ELEMENT_BADGE_STYLES[p.nature.missingKey];
  const stD = is916 ? 152 : 122;

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: innerW,
    baseFontSize: is916 ? 41 : 34,
    minFontSize: 27,
    maxLines: 2,
  });
  const tags = (p.report.hashtags || []).slice(0, 3).map((t) => (t.startsWith("#") ? t : `#${t}`));
  const specs = [
    { k: "타고난 물상", v: `${p.stemTheme.stemLabelKo} · ${p.stemTheme.themeLabel}`, color: "#261e3c" },
    { k: "핵심 매력", v: p.nature.dominantSummary, color: elStyle.inkHex },
    { k: "채워줄 오행", v: `${p.nature.missingNameKo} ${p.nature.missingPct}% 보완`, color: missStyle.inkHex },
    { k: "개운 컬러·숫자", v: `${formatShortLuckyColor(p.nature.missingColorShort)} · ${p.nature.missingNumbers}`, color: "#261e3c" },
  ];

  return (
    <FullBleedShell
      width={p.width}
      height={p.height}
      bgUri={bgUri}
      bottomTint="rgba(44, 28, 86, 0.30)"
      topScrimAlpha={0.24}
      padding={`${is916 ? 48 : 34}px ${pad}px ${pad}px ${pad}px`}
    >
      {/* Top Floating Passport Pill + Tilted Circular Immigration Stamp */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", width: "100%", position: "relative" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            height: `${is916 ? 58 : 50}px`,
            padding: "0 26px",
            borderRadius: "999px",
            background: "linear-gradient(90deg, rgba(41,28,77,0.88), rgba(109,66,199,0.86))",
            border: "2.5px solid rgba(247, 215, 140, 0.65)",
            color: "#fff9ec",
            fontSize: `${is916 ? 24 : 21}px`,
            fontWeight: 700,
          }}
        >
          <SparkleSvg size={18} color="#f7d78c" />
          <span>{`PASSPORT · 사주 여권 · NO.${p.stemEditorial.stemNo}`}</span>
        </div>

        <div
          style={{
            width: `${stD}px`,
            height: `${stD}px`,
            borderRadius: "999px",
            background: "rgba(255, 252, 250, 0.90)",
            border: `4px dashed ${elStyle.accentHex}`,
            transform: "rotate(10deg)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            color: elStyle.inkHex,
          }}
        >
          <span style={{ fontSize: `${is916 ? 16 : 13}px`, fontWeight: 700 }}>DALTO</span>
          <span style={{ fontFamily: "DaltoSerif, serif", fontSize: `${is916 ? 36 : 28}px`, fontWeight: 700, lineHeight: 1.1 }}>
            {`${p.stemTheme.stemHanja}${p.stemEditorial.elementHanja}`}
          </span>
          <span style={{ fontSize: `${is916 ? 18 : 15}px`, fontWeight: 700 }}>{p.stemTheme.themeLabel}</span>
        </div>
      </div>

      {/* Bottom Floating Pastel Passport Visa Card */}
      <div
        style={{
          width: "100%",
          borderRadius: "50px",
          background: "rgba(255, 252, 249, 0.90)",
          border: "4px solid rgba(235, 224, 246, 0.96)",
          padding: is916 ? "32px 44px 26px 44px" : "22px 40px 18px 40px",
          display: "flex",
          flexDirection: "column",
          gap: is916 ? "18px" : "12px",
          position: "relative",
        }}
      >
        {/* 2x2 Saju Spec Grid */}
        <div style={{ display: "flex", flexDirection: "column", gap: is916 ? "14px" : "10px", width: "100%" }}>
          {[0, 2].map((rowStart) => (
            <div key={rowStart} style={{ display: "flex", gap: is916 ? "14px" : "10px", width: "100%" }}>
              {specs.slice(rowStart, rowStart + 2).map((sp) => (
                <div
                  key={sp.k}
                  style={{
                    flex: 1,
                    borderRadius: "24px",
                    background: "rgba(255, 255, 255, 0.94)",
                    border: "2px solid #ede2f4",
                    padding: is916 ? "18px 22px" : "12px 18px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <span style={{ fontSize: `${is916 ? 20 : 18}px`, fontWeight: 700, color: "#6a5f7d" }}>
                    {sp.k}
                  </span>
                  <span style={{ fontSize: `${is916 ? 27 : 22}px`, fontWeight: 700, color: sp.color }}>
                    {sp.v}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Quote + Hashtags */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: is916 ? "12px" : "8px" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
            {hlFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "DaltoSerif, serif",
                  fontSize: `${hlFit.fontSize}px`,
                  fontWeight: 700,
                  color: "#261e3c",
                  lineHeight: 1.32,
                  textAlign: "center",
                }}
              >
                {line}
              </span>
            ))}
          </div>

          {tags.length > 0 && (
            <div style={{ display: "flex", justifyContent: "center", gap: "10px" }}>
              {tags.map((t) => (
                <div
                  key={t}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    height: `${is916 ? 44 : 38}px`,
                    padding: "0 20px",
                    borderRadius: "999px",
                    background: "#fdf2f7",
                    border: "2px solid #f5d0e3",
                    color: "#9f2d5e",
                    fontSize: `${is916 ? 23 : 20}px`,
                    fontWeight: 700,
                  }}
                >
                  {t}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* MRZ Footer */}
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: "12px" }}>
          <DashedLineSvg width={innerW} color="#e2d1ea" />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
            <span style={{ fontSize: `${is916 ? 21 : 18}px`, fontWeight: 700, color: "#6a5f7d" }}>
              {p.passportMrz}
            </span>
            <AiFooterMark color="#4e3a8f" fontSize={is916 ? 25 : 22} />
          </div>
        </div>
      </div>
    </FullBleedShell>
  );
}

function renderSajuOpalHiddenElement(p: ResolvedDaltoCardApiPayload, bgUri: string) {
  const is916 = p.ratio === "9:16";
  const pad = is916 ? 40 : 34;
  const innerW = p.width - pad * 2 - 88;
  const variantMeta = STEM_BG_VARIANT_META[p.variant as StemBgVariant];
  const elStyle = ELEMENT_BADGE_STYLES[p.stemTheme.element];

  const hlFit = fitBalancedServerLines(`“${p.headline}”`, {
    maxWidthPx: innerW,
    baseFontSize: is916 ? 42 : 34,
    minFontSize: 28,
    maxLines: 2,
  });
  const descFit = is916
    ? fitBalancedServerLines(p.description, {
        maxWidthPx: innerW - 16,
        baseFontSize: 27,
        minFontSize: 22,
        maxLines: 2,
      })
    : null;

  return (
    <FullBleedShell
      width={p.width}
      height={p.height}
      bgUri={bgUri}
      bottomTint="rgba(72, 46, 134, 0.30)"
      topScrimAlpha={0.22}
      iridescent
      padding={`${is916 ? 48 : 34}px ${pad}px ${pad}px ${pad}px`}
    >
      {/* Top Floating Hidden Opal Badge + Edition Chip + Pearl Bow */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", gap: "10px", position: "relative" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              height: `${is916 ? 54 : 46}px`,
              padding: "0 24px",
              borderRadius: "999px",
              background: "linear-gradient(90deg, #1b1334, #5b3cc4)",
              border: "2.5px solid rgba(247, 215, 140, 0.85)",
              color: "#fde68a",
              fontSize: `${is916 ? 23 : 20}px`,
              fontWeight: 700,
            }}
          >
            <SparkleSvg size={18} color="#fde68a" />
            <span>HIDDEN OPAL EDITION</span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              height: `${is916 ? 54 : 46}px`,
              padding: "0 22px",
              borderRadius: "999px",
              background: "rgba(255, 252, 255, 0.90)",
              border: "2.5px solid #d8b4fe",
              color: "#4e3a8f",
              fontSize: `${is916 ? 22 : 19}px`,
              fontWeight: 700,
            }}
          >
            {`★ #${p.variant} ${variantMeta?.label ?? "히든"}`}
          </div>
        </div>

        <PearlBowSvg width={is916 ? 164 : 136} height={is916 ? 70 : 58} />
      </div>

      {/* Bottom Floating Milky-Opal Collector Card */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", position: "relative", paddingTop: `${is916 ? 28 : 24}px` }}>
        <div
          style={{
            width: "100%",
            borderRadius: "52px",
            background: "rgba(255, 252, 255, 0.90)",
            border: "4px solid rgba(228, 212, 252, 0.96)",
            padding: `${is916 ? 48 : 36}px 44px ${is916 ? 26 : 18}px 44px`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: is916 ? "16px" : "12px",
          }}
        >
          {/* 4 Pearl Pillars */}
          <div style={{ width: "100%", display: "flex", gap: "14px" }}>
            {p.report.pillars.slice(0, 4).map((pil) => {
              const isMe = pil.label === "일주";
              return (
                <div
                  key={pil.label}
                  style={{
                    flex: 1,
                    borderRadius: "24px",
                    background: isMe
                      ? "linear-gradient(180deg, #f3e8ff, #fdf2f8)"
                      : "rgba(255, 255, 255, 0.94)",
                    border: `${isMe ? 3.5 : 2}px solid ${isMe ? "#b54872" : "#e4d4fc"}`,
                    padding: is916 ? "14px 8px" : "10px 6px",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "4px",
                  }}
                >
                  <span style={{ fontSize: `${is916 ? 19 : 17}px`, fontWeight: 700, color: "#6a5f7d" }}>
                    {`${pil.label}${isMe ? " ★" : ""}`}
                  </span>
                  <span style={{ fontFamily: "DaltoSerif, serif", fontSize: `${is916 ? 36 : 30}px`, fontWeight: 700, color: "#261e3c", lineHeight: 1.1 }}>
                    {pil.hanja}
                  </span>
                  <span style={{ fontSize: `${is916 ? 20 : 17}px`, fontWeight: 700, color: "#6d42c7" }}>
                    {pil.hangul}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Headline + Desc */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: is916 ? "10px" : "4px" }}>
            {hlFit.lines.map((line, i) => (
              <span
                key={i}
                style={{
                  fontFamily: "DaltoSerif, serif",
                  fontSize: `${hlFit.fontSize}px`,
                  fontWeight: 700,
                  color: "#261e3c",
                  lineHeight: 1.32,
                  textAlign: "center",
                }}
              >
                {line}
              </span>
            ))}
            {descFit &&
              descFit.lines.map((line, i) => (
                <span
                  key={i}
                  style={{
                    fontSize: `${descFit.fontSize}px`,
                    fontWeight: 500,
                    color: "#4c435e",
                    lineHeight: 1.44,
                    textAlign: "center",
                  }}
                >
                  {line}
                </span>
              ))}
          </div>

          {/* Lucky Rx Pill */}
          <div
            style={{
              width: "100%",
              height: `${is916 ? 54 : 42}px`,
              borderRadius: "999px",
              background: "#f8f0ff",
              border: "2px solid #e4d4fc",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              color: "#4e3a8f",
              fontSize: `${is916 ? 24 : 21}px`,
              fontWeight: 700,
            }}
          >
            <SparkleSvg size={18} color="#4e3a8f" />
            <span>{`개운 · ${p.nature.missingNameKo} · ${formatShortLuckyColor(p.nature.missingColorShort)} · ${p.nature.missingNumbers}`}</span>
          </div>

          <AiFooterMark color="#4e3a8f" fontSize={is916 ? 26 : 23} />
        </div>

        {/* Overlapping Stem Ribbon (rendered last so Satori paints it cleanly on top of the card rim) */}
        <div
          style={{
            position: "absolute",
            top: 0,
            display: "flex",
            alignItems: "center",
            gap: "8px",
            height: `${is916 ? 56 : 48}px`,
            padding: "0 32px",
            borderRadius: "999px",
            background: `linear-gradient(90deg, #4e3a8f, ${elStyle.accentHex}, #b54872)`,
            border: "4px solid #ffffff",
            color: "#ffffff",
            fontSize: `${is916 ? 28 : 24}px`,
            fontWeight: 700,
          }}
        >
          <SparkleSvg size={18} color="#ffffff" />
          <span>{`${p.stemTheme.stemLabelKo}(${p.stemTheme.stemHanja}) · ${p.stemTheme.themeLabel}`}</span>
        </div>
      </div>
    </FullBleedShell>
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
    "위님에게오늘의작은행운팁포인트달토끼아틀리에캐릭터골든타임럭키컬러점길시방위개운나의천명신분증타고난물상핵심매력채워줄오행보완숫자첫인상본질스페셜히든사주여권",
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

  const isDreamCover = payload.kind === "saju_card" && payload.sajuFrame === "dreamCover";
  const bgUri = await prepareFullBleedCardBackdropUri(
    rawArt,
    payload.width,
    payload.height,
    payload.artworkSlot.w,
    payload.artworkSlot.h,
    { brightness: isDreamCover ? 0.78 : 1.0 }
  );

  let element: ReactElement;
  if (payload.kind === "today_card") {
    if (payload.luckyFrame === "letter") {
      element = renderLuckyLetterElement(payload, bgUri);
    } else if (payload.luckyFrame === "receipt") {
      element = renderLuckyReceiptElement(payload, bgUri);
    } else if (payload.luckyFrame === "wishcore") {
      element = renderLuckyWishcoreElement(payload, bgUri);
    } else {
      element = renderLuckyAuroraElement(payload, bgUri);
    }
  } else if (payload.sajuFrame === "dreamCover") {
    element = renderSajuDreamCoverElement(payload, bgUri);
  } else if (payload.sajuFrame === "passport") {
    element = renderSajuPassportElement(payload, bgUri);
  } else if (payload.sajuFrame === "opalHidden") {
    element = renderSajuOpalHiddenElement(payload, bgUri);
  } else {
    element = renderSajuPersonalColorElement(payload, bgUri);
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
