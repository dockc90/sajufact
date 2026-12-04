export interface BalancedWrapOptions {
  /** Minimum character count (excluding punctuation/quotes) for a standalone last word */
  minOrphanChars?: number;
  /** Prefer balanced line widths with natural Korean phrase boundaries */
  preferKoreanPhrasing?: boolean;
}

const STRIP_PUNCT_RE = /[\s“”"'‘’()[\]{}.,!?·…~—\-:;/]/gu;

function getCoreLength(token: string): number {
  return Array.from(token.replace(STRIP_PUNCT_RE, "")).length;
}

/**
 * Prevents ugly single-character or ultra-short orphan words on the last line
 * in HTML/CSS layouts (even on browsers without `text-wrap: balance`, such as
 * older iOS Safari or in-app WebViews).
 *
 * Example:
 *  "실속과 이득을 쏠쏠히 챙기는 기분 좋은 날"
 *  -> "실속과 이득을 쏠쏠히 챙기는 기분 좋은\u00A0날"
 */
export function preventKoreanWidow(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return normalized;

  const words = normalized.split(" ");
  if (words.length < 3) return normalized;

  const last = words[words.length - 1];
  const prev = words[words.length - 2];
  const lastCore = getCoreLength(last);
  const prevCore = getCoreLength(prev);

  // Glue the last token to the preceding token if it's a short Korean orphan
  // (e.g., "날", "산", "데이", "하루", "안정감", "돼요.", "(56점)", or a trailing emoji)
  const shouldGlue =
    lastCore <= 2 ||
    (lastCore <= 3 && prevCore <= 5) ||
    (lastCore === 0 && last.length <= 4); // standalone emoji/symbol

  if (!shouldGlue) return normalized;

  return `${words.slice(0, -2).join(" ")} ${prev}\u00A0${last}`;
}

/**
 * Subtle Korean phrase-boundary score for ending a non-final line at `word`.
 * Negative = better break point (clause/sentence end, topic/object particles);
 * Positive = slightly awkward break point (possessive/modifier right before noun).
 */
function koreanBreakAdjustment(word: string, avgWidth: number): number {
  const trimmed = word.trim();
  const unit = avgWidth * avgWidth;

  // Gentle preference to break right after sentence punctuation
  // (only wins when line widths remain well-balanced)
  if (/[.!?…]$/.test(trimmed)) {
    return -0.09 * unit;
  }
  if (/[,·—]$/.test(trimmed)) {
    return -0.05 * unit;
  }

  const core = trimmed.replace(STRIP_PUNCT_RE, "");
  if (!core) return 0;

  // Slightly discourage breaking right after possessive/coordinating particles
  // when an almost-equally-balanced cleaner break exists nearby.
  if (/(의|과|와)$/.test(core) && core.length >= 2) {
    return 0.08 * unit;
  }
  // Slightly prefer breaking after natural Korean clause/adverbial endings
  if (/(에서|으로|로|며|면서|고|도|지만|면|은|는|이|가|을|를)$/.test(core) && core.length >= 2) {
    return -0.04 * unit;
  }

  return 0;
}

function splitOversizedToken(
  measure: (text: string) => number,
  token: string,
  maxWidth: number
): string[] {
  if (measure(token) <= maxWidth) return [token];
  const chars = Array.from(token);
  const chunks: string[] = [];
  let cur = "";
  for (const ch of chars) {
    if (cur && measure(cur + ch) > maxWidth) {
      chunks.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

function greedyWrapWords(
  measure: (text: string) => number,
  words: string[],
  maxWidth: number
): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || measure(candidate) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function truncateToWidth(
  measure: (text: string) => number,
  text: string,
  maxWidth: number
): string {
  if (measure(text) <= maxWidth) return text;
  let chars = Array.from(text);
  while (chars.length > 1 && measure(`${chars.join("")}…`) > maxWidth) {
    chars = chars.slice(0, -1);
  }
  return `${chars.join("")}…`;
}

/**
 * Knuth-Plass style balanced word-wrapper for Canvas / custom renderers.
 *
 * Guarantees:
 * 1. Never splits inside a Korean word (unless a single token exceeds maxWidth).
 * 2. Uses the minimum number of lines needed to fit within `maxWidth`.
 * 3. Balances line widths evenly across all lines (like `text-wrap: balance`).
 * 4. Strictly penalizes single-character / short orphan words on any line
 *    (especially the last line, e.g. `날”`, `산”`, `데이”`, `하루”`, `돼요.`).
 * 5. Gently favors natural Korean clause/sentence boundaries when widths are similar.
 */
export function wrapBalancedLinesWithMeasurer(
  measure: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number,
  options: BalancedWrapOptions = {}
): { lines: string[]; overflowed: boolean } {
  const { minOrphanChars = 2, preferKoreanPhrasing = true } = options;
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean || maxLines <= 0) return { lines: [], overflowed: false };

  // Fits cleanly on a single line
  if (measure(clean) <= maxWidth) {
    return { lines: [clean], overflowed: false };
  }

  if (maxLines === 1) {
    return {
      lines: [truncateToWidth(measure, clean, maxWidth)],
      overflowed: true,
    };
  }

  // Split into words, only breaking an individual word if it alone exceeds maxWidth
  const rawWords = clean.split(" ");
  const words: string[] = [];
  for (const w of rawWords) {
    words.push(...splitOversizedToken(measure, w, maxWidth));
  }

  const n = words.length;
  const greedyLines = greedyWrapWords(measure, words, maxWidth);
  const minRequiredLines = greedyLines.length;

  // If even minimum required lines exceeds maxLines, keep the first (maxLines - 1)
  // greedily-or-balanced lines and truncate the tail safely.
  if (minRequiredLines > maxLines) {
    const head = greedyLines.slice(0, maxLines - 1);
    const tail = greedyLines.slice(maxLines - 1).join(" ");
    head.push(truncateToWidth(measure, tail, maxWidth));
    return { lines: head, overflowed: true };
  }

  const targetLineCount = Math.min(maxLines, Math.max(2, minRequiredLines));

  // Precompute substring widths for word range [i, j)
  const rangeText: string[][] = Array.from({ length: n }, () =>
    new Array<string>(n + 1).fill("")
  );
  const rangeWidth: number[][] = Array.from({ length: n }, () =>
    new Array<number>(n + 1).fill(Infinity)
  );

  for (let i = 0; i < n; i += 1) {
    let joined = "";
    for (let j = i + 1; j <= n; j += 1) {
      joined = j === i + 1 ? words[i] : `${joined} ${words[j - 1]}`;
      const w = measure(joined);
      rangeText[i][j] = joined;
      rangeWidth[i][j] = w;
      if (w > maxWidth && j > i + 1) {
        // Subsequent longer ranges will also exceed maxWidth
        break;
      }
    }
  }

  const totalSingleLineWidth = measure(clean);
  const idealAvgWidth = Math.min(maxWidth, totalSingleLineWidth / targetLineCount);
  const unit = Math.max(1, idealAvgWidth * idealAvgWidth);

  // DP: dp[k][j] = min cost to place first j words on k lines
  const dp: number[][] = Array.from({ length: targetLineCount + 1 }, () =>
    new Array<number>(n + 1).fill(Infinity)
  );
  const prevIdx: number[][] = Array.from({ length: targetLineCount + 1 }, () =>
    new Array<number>(n + 1).fill(-1)
  );
  dp[0][0] = 0;

  for (let k = 1; k <= targetLineCount; k += 1) {
    const isLastLine = k === targetLineCount;
    const minJ = k;
    const maxJ = isLastLine ? n : n - (targetLineCount - k);

    for (let j = minJ; j <= maxJ; j += 1) {
      const startMin = isLastLine ? k - 1 : k - 1;
      for (let i = startMin; i < j; i += 1) {
        if (!Number.isFinite(dp[k - 1][i])) continue;
        const w = rangeWidth[i][j];
        if (w > maxWidth) continue;

        const wordCount = j - i;
        const lineText = rangeText[i][j];
        const coreLen = getCoreLength(lineText);

        // 1) Quadratic balance cost around ideal average line width
        const diff = w - idealAvgWidth;
        let cost = diff * diff;

        // 2) Strict orphan / widow prevention
        if (wordCount === 1 && coreLen <= minOrphanChars) {
          // Completely avoid 1-2 char solo orphans (e.g. "날”", "산”", "데이”")
          cost += 1e6 * unit;
        } else if (wordCount === 1 && isLastLine && w < idealAvgWidth * 0.52) {
          // Strongly avoid a short single-word last line (e.g. "안정감”", "불러요.")
          cost += 1e4 * unit;
        } else if (wordCount === 1 && w < idealAvgWidth * 0.42) {
          cost += 5e3 * unit;
        }

        // 3) Penalize severely short lines (especially last line) compared to average
        if (isLastLine && w < idealAvgWidth * 0.58) {
          const deficit = idealAvgWidth * 0.58 - w;
          cost += 8 * deficit * deficit;
        } else if (!isLastLine && w < idealAvgWidth * 0.62) {
          const deficit = idealAvgWidth * 0.62 - w;
          cost += 4 * deficit * deficit;
        }

        // 4) Gentle top-balance preference for 2-line centered typography:
        // slightly prefer top line >= 85% of bottom line so layout looks grounded
        if (targetLineCount === 2 && k === 2) {
          const topW = rangeWidth[0][i];
          if (w > topW * 1.18) {
            const excess = w - topW * 1.18;
            cost += 0.35 * excess * excess;
          }
        }

        // 5) Subtle Korean phrase-boundary bonus/penalty on non-final line breaks
        if (!isLastLine && preferKoreanPhrasing) {
          cost += koreanBreakAdjustment(words[j - 1], idealAvgWidth);
        }

        const total = dp[k - 1][i] + cost;
        if (total < dp[k][j]) {
          dp[k][j] = total;
          prevIdx[k][j] = i;
        }
      }
    }
  }

  // Reconstruct optimal lines
  if (!Number.isFinite(dp[targetLineCount][n])) {
    return { lines: greedyLines.slice(0, maxLines), overflowed: false };
  }

  const result: string[] = new Array(targetLineCount);
  let curJ = n;
  for (let k = targetLineCount; k >= 1; k -= 1) {
    const startI = prevIdx[k][curJ];
    result[k - 1] = rangeText[startI][curJ];
    curJ = startI;
  }

  return { lines: result, overflowed: false };
}

export function wrapBalancedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
  options?: BalancedWrapOptions
): string[] {
  return wrapBalancedLinesWithMeasurer(
    (s) => ctx.measureText(s).width,
    text,
    maxWidth,
    maxLines,
    options
  ).lines;
}

export interface FitBalancedTextOptions extends BalancedWrapOptions {
  fontWeight: number;
  fontFamily: string;
  baseFontSize: number;
  minFontSize: number;
  lineHeightRatio: number;
  maxWidth: number;
  maxLines: number;
  stepPx?: number;
}

export interface FittedBalancedTextResult {
  fontSize: number;
  lineHeight: number;
  lines: string[];
  totalHeight: number;
}

/**
 * Fits centered card headlines/descriptions into `maxLines` without ellipsis
 * truncation or ugly orphan words, stepping down font size only if needed.
 */
export function fitBalancedCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  opts: FitBalancedTextOptions
): FittedBalancedTextResult {
  const {
    fontWeight,
    fontFamily,
    baseFontSize,
    minFontSize,
    lineHeightRatio,
    maxWidth,
    maxLines,
    stepPx = 2,
    ...wrapOpts
  } = opts;

  let chosenSize = baseFontSize;
  let chosenLines: string[] = [];

  for (let size = baseFontSize; size >= minFontSize; size -= stepPx) {
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    const { lines, overflowed } = wrapBalancedLinesWithMeasurer(
      (s) => ctx.measureText(s).width,
      text,
      maxWidth,
      maxLines,
      wrapOpts
    );
    chosenSize = size;
    chosenLines = lines;

    // Accept if it didn't overflow AND has no 1-2 char solo orphan on the last line
    const lastLine = lines[lines.length - 1] ?? "";
    const lastWords = lastLine.split(" ").filter(Boolean);
    const hasTinyOrphan =
      lines.length > 1 &&
      lastWords.length === 1 &&
      getCoreLength(lastLine) <= (wrapOpts.minOrphanChars ?? 2);

    if (!overflowed && !hasTinyOrphan) {
      break;
    }
  }

  const lineHeight = Math.round(chosenSize * lineHeightRatio);
  return {
    fontSize: chosenSize,
    lineHeight,
    lines: chosenLines,
    totalHeight: Math.max(1, chosenLines.length) * lineHeight,
  };
}
