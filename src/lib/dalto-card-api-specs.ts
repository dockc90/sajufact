import {
  LUCKY_FRAME_OPTIONS,
  SAJU_FRAME_OPTIONS,
  buildPassportMrz,
  buildPersonalColorSwatches,
  formatShortLuckyColor,
  formatShortLuckyTime,
  getStemEditorialMeta,
  type LuckyFrameId,
  type PersonalColorSwatch,
  type SajuFrameId,
  type StemEditorialMeta,
} from "./card-frames";
import { CANVAS_ARTWORK_SLOTS } from "./card-canvas-frames";
import {
  ELEMENT_BADGE_STYLES,
  STEM_BG_VARIANTS,
  STEM_BG_VARIANT_META,
  TEN_STEM_BG_THEMES,
  getStemBgImage,
  getStemBgTheme,
  type StemBgTheme,
  type StemBgVariant,
  type StemHanjaKey,
} from "./elementVisuals";
import {
  LUCKY_RANKS,
  LUCKY_RANK_VARIANTS,
  LUCKY_RANK_VARIANT_META,
  getLuckyRankByScore,
  getLuckyRankImage,
  type LuckyRankInfo,
  type LuckyRankVariant,
} from "./luckyRanks";
import {
  buildNatureStory,
  buildTodayCardStory,
  type NatureStoryProfile,
  type TodayCardStory,
} from "./nature-story";
import { generateSajuReport } from "./saju-engine";
import type { SajuReport, TodayFortuneReport } from "./saju-types";

export const DALTO_CARD_API_VERSION = "dalto-studio-v2";

export type DaltoCardApiKind = "today_card" | "saju_card";
export type DaltoCardApiRatio = "4:5" | "9:16";
export type DaltoCardFrameId = LuckyFrameId | SajuFrameId;

export const VALID_DALTO_LUCKY_FRAMES = new Set<string>(
  LUCKY_FRAME_OPTIONS.map((f) => f.id)
);
export const VALID_DALTO_SAJU_FRAMES = new Set<string>(
  SAJU_FRAME_OPTIONS.map((f) => f.id)
);

export function getDaltoCardApiRevision(): string {
  const raw =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    "local";
  const shortSha = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 8) || "local";
  return `${DALTO_CARD_API_VERSION}-${shortSha}`;
}

export function getCurrentKstDateStr(now: Date = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(kst.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseKstDate(dateKst?: string | null): Date {
  if (dateKst && /^\d{4}-\d{2}-\d{2}$/.test(dateKst.trim())) {
    // 12:00 KST = 03:00 UTC -> immune to day-boundary shifts
    const parsed = new Date(`${dateKst.trim()}T03:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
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
  "indigo-700": "#4338ca",
  "orange-500": "#f97316",
  "emerald-500": "#10b981",
  "emerald-600": "#059669",
  "teal-500": "#14b8a6",
  "sky-500": "#0ea5e9",
  "sky-600": "#0284c7",
  "sky-700": "#0369a1",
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

export function resolveTailwindGradientHex(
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

// 10천간 각각을 정확히 일간(dayMasterHanja)으로 산출하는 기준 생년월일 캐시
let stemSampleBirthDateMap: Record<StemHanjaKey, string> | null = null;

function getCanonicalBirthDateForStem(stemHanja: StemHanjaKey): string {
  if (!stemSampleBirthDateMap) {
    const built: Partial<Record<StemHanjaKey, string>> = {};
    for (let day = 10; day <= 25; day++) {
      const birthDate = `1996-05-${String(day).padStart(2, "0")}`;
      const sample = generateSajuReport(
        {
          name: "달토",
          gender: "female",
          birthDate,
          calendarType: "solar",
          birthHour: "10",
          birthRegion: "서울",
          worry: "wealth",
          menu: "lifetime",
        },
        new Date("2026-05-15T03:00:00.000Z")
      );
      const key = sample.dayMasterHanja as StemHanjaKey;
      if (key in TEN_STEM_BG_THEMES && !built[key]) {
        built[key] = birthDate;
      }
    }
    stemSampleBirthDateMap = {
      甲: built["甲"] || "1996-05-11",
      乙: built["乙"] || "1996-05-12",
      丙: built["丙"] || "1996-05-13",
      丁: built["丁"] || "1996-05-14",
      戊: built["戊"] || "1996-05-15",
      己: built["己"] || "1996-05-16",
      庚: built["庚"] || "1996-05-17",
      辛: built["辛"] || "1996-05-18",
      壬: built["壬"] || "1996-05-19",
      癸: built["癸"] || "1996-05-20",
    };
  }
  return stemSampleBirthDateMap[stemHanja] || "1996-05-14";
}

function clampVariant(raw?: number | string | null): LuckyRankVariant {
  const n = typeof raw === "number" ? raw : Number.parseInt(String(raw ?? ""), 10);
  if (Number.isFinite(n) && n >= 1 && n <= 12) {
    return Math.round(n) as LuckyRankVariant;
  }
  return 1;
}

function inferFromAssetPath(assetPath?: string | null): {
  kind?: DaltoCardApiKind;
  rankKey?: string;
  stemThemeKey?: string;
  variant?: LuckyRankVariant;
} {
  if (!assetPath) return {};
  const cleaned = assetPath.split("?")[0].trim();

  const rankMatch = cleaned.match(/\/images\/ranks\/(rank-\d{2}-[a-z0-9-]+?)(?:-(\d{1,2}))?\.webp$/i);
  if (rankMatch) {
    return {
      kind: "today_card",
      rankKey: rankMatch[1].toLowerCase(),
      variant: rankMatch[2] ? clampVariant(rankMatch[2]) : 1,
    };
  }

  const bgMatch = cleaned.match(/\/images\/bg\/([a-z]+-[a-z-]+?)(?:-(\d{1,2}))?\.webp$/i);
  if (bgMatch) {
    return {
      kind: "saju_card",
      stemThemeKey: bgMatch[1].toLowerCase(),
      variant: bgMatch[2] ? clampVariant(bgMatch[2]) : 1,
    };
  }

  return {};
}

function resolveStemThemeFromInput(raw?: string | null): StemBgTheme {
  if (!raw || !raw.trim()) {
    return TEN_STEM_BG_THEMES["辛"];
  }
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();

  for (const theme of Object.values(TEN_STEM_BG_THEMES)) {
    if (
      theme.themeKey === lower ||
      theme.stemHanja === trimmed ||
      theme.stemHangul === trimmed ||
      theme.stemLabelKo === trimmed ||
      theme.themeLabel === trimmed ||
      trimmed.includes(theme.stemLabelKo) ||
      trimmed.includes(theme.themeLabel)
    ) {
      return theme;
    }
  }
  return getStemBgTheme(trimmed);
}

function resolveLuckyRankFromInput(params: {
  rankKey?: string | null;
  rankNum?: string | number | null;
  score?: number | null;
}): LuckyRankInfo {
  if (params.rankKey) {
    const keyLower = params.rankKey.trim().toLowerCase();
    const byId = LUCKY_RANKS.find(
      (r) => r.id.toLowerCase() === keyLower || r.titleKo === params.rankKey?.trim()
    );
    if (byId) return byId;
  }
  if (params.rankNum !== undefined && params.rankNum !== null && params.rankNum !== "") {
    const parsed = Number.parseInt(String(params.rankNum), 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= LUCKY_RANKS.length) {
      const byRank = LUCKY_RANKS.find((r) => r.rank === parsed);
      if (byRank) return byRank;
    }
  }
  if (typeof params.score === "number" && Number.isFinite(params.score)) {
    return getLuckyRankByScore(params.score);
  }
  return LUCKY_RANKS[0];
}

function pickDefaultLuckyFrame(rank: LuckyRankInfo, variant: LuckyRankVariant): LuckyFrameId {
  if (variant >= 9) return "wishcore";
  const nonHidden: LuckyFrameId[] = ["aurora", "letter", "receipt"];
  return nonHidden[(rank.rank + variant - 2) % nonHidden.length] ?? "aurora";
}

function pickDefaultSajuFrame(stemMeta: StemEditorialMeta, variant: StemBgVariant): SajuFrameId {
  if (variant >= 9) return "opalHidden";
  const nonHidden: SajuFrameId[] = ["personalColor", "dreamCover", "passport"];
  const stemIndex = Math.max(0, Number.parseInt(stemMeta.stemNo, 10) - 1);
  return nonHidden[(stemIndex + variant - 1) % nonHidden.length] ?? "personalColor";
}

export interface DaltoCardQueryInput {
  kind?: string | null;
  frame?: string | null;
  ratio?: string | null;
  rankKey?: string | null;
  rank?: string | number | null;
  score?: string | number | null;
  stemKey?: string | null;
  variant?: string | number | null;
  dateKst?: string | null;
  assetPath?: string | null;
  headline?: string | null;
  description?: string | null;
  recipientName?: string | null;
}

export interface ResolvedDaltoCardApiPayload {
  version: string;
  revision: string;
  kind: DaltoCardApiKind;
  ratio: DaltoCardApiRatio;
  width: number;
  height: number;
  luckyFrame: LuckyFrameId;
  sajuFrame: SajuFrameId;
  frame: DaltoCardFrameId;
  dateKst: string;
  variant: LuckyRankVariant;
  artworkPath: string;
  artworkSlot: { w: number; h: number };
  report: SajuReport;
  liveToday: TodayFortuneReport;
  todayStory: TodayCardStory;
  todayRank: LuckyRankInfo;
  nature: NatureStoryProfile;
  stemTheme: StemBgTheme;
  stemEditorial: StemEditorialMeta;
  swatches: PersonalColorSwatch[];
  passportMrz: string;
  headline: string;
  description: string;
  recipientName: string;
  shortLuckyTime: string;
  shortLuckyColor: string;
  pillGradient: [string, string];
  elementStyle: (typeof ELEMENT_BADGE_STYLES)[keyof typeof ELEMENT_BADGE_STYLES];
  missingElementStyle: (typeof ELEMENT_BADGE_STYLES)[keyof typeof ELEMENT_BADGE_STYLES];
}

export function sanitizeDaltoCardText(raw: string, maxLen: number): string {
  return raw
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\uFE0E\uFE0F\u200D]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

const PII_PATTERNS = [
  /01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/,
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  /\b(?:SF|OB|DT)-[A-Z0-9]{4,}\b/i,
  /\b\d{6}[-\s]?\d{7}\b/,
];

export function hasPotentialDaltoCardPii(texts: Array<string | null | undefined>): boolean {
  for (const text of texts) {
    if (!text) continue;
    for (const pattern of PII_PATTERNS) {
      if (pattern.test(text)) return true;
    }
  }
  return false;
}

export function resolveDaltoCardApiPayload(
  input: DaltoCardQueryInput
): ResolvedDaltoCardApiPayload {
  const inferred = inferFromAssetPath(input.assetPath);
  const rawKind = (input.kind || "").trim().toLowerCase();
  const kind: DaltoCardApiKind =
    rawKind === "saju_card" || rawKind === "saju"
      ? "saju_card"
      : rawKind === "today_card" || rawKind === "lucky" || rawKind === "today"
        ? "today_card"
        : inferred.kind || (input.stemKey && !input.rankKey ? "saju_card" : "today_card");

  const ratio: DaltoCardApiRatio = input.ratio === "9:16" ? "9:16" : "4:5";
  const width = 1080;
  const height = ratio === "9:16" ? 1920 : 1350;

  const variant: LuckyRankVariant =
    input.variant !== undefined && input.variant !== null && input.variant !== ""
      ? clampVariant(input.variant)
      : inferred.variant ?? 1;

  const parsedScore =
    input.score !== undefined && input.score !== null && input.score !== ""
      ? Number(input.score)
      : null;
  const validScore =
    parsedScore !== null && Number.isFinite(parsedScore)
      ? Math.max(0, Math.min(100, Math.round(parsedScore)))
      : null;

  const todayRank = resolveLuckyRankFromInput({
    rankKey: input.rankKey || inferred.rankKey,
    rankNum: input.rank,
    score: validScore,
  });

  const resolvedScore =
    validScore !== null
      ? validScore
      : Math.round((todayRank.minScore + todayRank.maxScore) / 2);

  const stemTheme = resolveStemThemeFromInput(
    input.stemKey || inferred.stemThemeKey || (kind === "saju_card" ? "metal-gem" : "wood-flower")
  );
  const stemEditorial = getStemEditorialMeta(stemTheme.stemHanja);

  const targetDate = parseKstDate(input.dateKst);
  const dateKst =
    input.dateKst && /^\d{4}-\d{2}-\d{2}$/.test(input.dateKst.trim())
      ? input.dateKst.trim()
      : getCurrentKstDateStr(targetDate);

  const sampleBirthDate = getCanonicalBirthDateForStem(stemTheme.stemHanja);
  const recipientName =
    sanitizeDaltoCardText(input.recipientName || "", 12) || "오늘의 나";

  const baseReport = generateSajuReport(
    {
      name: recipientName,
      gender: todayRank.defaultGender,
      birthDate: sampleBirthDate,
      calendarType: "solar",
      birthHour: "10",
      birthRegion: "서울",
      worry: "wealth",
      menu: kind === "today_card" ? "today" : "lifetime",
    },
    targetDate
  );

  const baseToday: TodayFortuneReport = baseReport.todayReport ?? {
    dateLabel: `${dateKst.slice(0, 4)}년 ${Number(dateKst.slice(5, 7))}월 ${Number(dateKst.slice(8, 10))}일`,
    todayGanZhiHangul: "갑자",
    todayGanZhiHanja: "甲子",
    relationBadge: "귀인 상승",
    score: resolvedScore,
    headline: todayRank.moodHeadline,
    timeFlow: {
      morning: "맑고 상쾌한 출발",
      afternoon: "핵심 성과가 모이는 시간",
      evening: "편안한 마무리",
    },
    signals: {
      wealth: { label: "재물", tone: "good", summary: "실속이 쌓이는 흐름" },
      love: { label: "연애", tone: "good", summary: "부드러운 호감 상승" },
      work: { label: "일·학업", tone: "good", summary: "집중력 최고조" },
      condition: { label: "컨디션", tone: "good", summary: "안정적 리듬" },
    },
    luckyTime: "오후 1시 ~ 3시 (미시)",
    luckyDirection: "동남쪽",
    avoidAction: "충동적인 야식 결제하기",
  };

  const liveToday: TodayFortuneReport = {
    ...baseToday,
    score: resolvedScore,
  };

  const todayStory = buildTodayCardStory(baseReport, liveToday);
  const nature = buildNatureStory(baseReport);

  const rawFrame = (input.frame || "").trim();
  const luckyFrame: LuckyFrameId = VALID_DALTO_LUCKY_FRAMES.has(rawFrame)
    ? (rawFrame as LuckyFrameId)
    : pickDefaultLuckyFrame(todayRank, variant);
  const sajuFrame: SajuFrameId = VALID_DALTO_SAJU_FRAMES.has(rawFrame)
    ? (rawFrame as SajuFrameId)
    : pickDefaultSajuFrame(stemEditorial, variant as StemBgVariant);
  const frame: DaltoCardFrameId = kind === "today_card" ? luckyFrame : sajuFrame;

  const artworkPath =
    kind === "today_card"
      ? getLuckyRankImage(todayRank, variant)
      : getStemBgImage(stemTheme.themeKey, undefined, variant as StemBgVariant);

  const artworkSlot =
    kind === "today_card"
      ? CANVAS_ARTWORK_SLOTS.lucky[luckyFrame][ratio]
      : CANVAS_ARTWORK_SLOTS.saju[sajuFrame][ratio];

  const defaultHeadline =
    kind === "today_card" ? todayRank.moodHeadline : nature.cardHeadline;
  const defaultDesc =
    kind === "today_card" ? todayRank.moodDesc : nature.metaphorDesc;

  const headline =
    sanitizeDaltoCardText(input.headline || "", 48) ||
    sanitizeDaltoCardText(defaultHeadline, 48);
  const description =
    sanitizeDaltoCardText(input.description || "", 120) ||
    sanitizeDaltoCardText(defaultDesc, 120);

  return {
    version: DALTO_CARD_API_VERSION,
    revision: getDaltoCardApiRevision(),
    kind,
    ratio,
    width,
    height,
    luckyFrame,
    sajuFrame,
    frame,
    dateKst,
    variant,
    artworkPath,
    artworkSlot,
    report: baseReport,
    liveToday,
    todayStory,
    todayRank,
    nature,
    stemTheme,
    stemEditorial,
    swatches: buildPersonalColorSwatches(baseReport),
    passportMrz: buildPassportMrz(baseReport),
    headline,
    description,
    recipientName,
    shortLuckyTime: formatShortLuckyTime(liveToday.luckyTime),
    shortLuckyColor: formatShortLuckyColor(baseReport.talisman.luckyColor),
    pillGradient: resolveTailwindGradientHex(todayRank.pillBg, "#9f2d5e", "#b54872"),
    elementStyle: ELEMENT_BADGE_STYLES[stemTheme.element],
    missingElementStyle: ELEMENT_BADGE_STYLES[nature.missingKey],
  };
}

export function getDaltoCardCatalog(dateKst?: string | null) {
  const targetDate = parseKstDate(dateKst);
  const resolvedDateKst =
    dateKst && /^\d{4}-\d{2}-\d{2}$/.test(dateKst.trim())
      ? dateKst.trim()
      : getCurrentKstDateStr(targetDate);

  const samplePayload = resolveDaltoCardApiPayload({
    kind: "today_card",
    frame: "aurora",
    ratio: "4:5",
    rankKey: "rank-01-king",
    variant: 12,
    dateKst: resolvedDateKst,
  });

  return {
    version: DALTO_CARD_API_VERSION,
    revision: getDaltoCardApiRevision(),
    brand: "달토사주",
    domain: "daltosaju.com",
    renderEndpoint: "/api/cards/render",
    ratios: {
      "4:5": { width: 1080, height: 1350 },
      "9:16": { width: 1080, height: 1920 },
    },
    artworkSlots: CANVAS_ARTWORK_SLOTS,
    todayIljin: {
      dateKst: resolvedDateKst,
      todayDateShort: samplePayload.todayStory.todayDateShort,
      todayGanZhiLabel: samplePayload.todayStory.todayGanZhiLabel,
      todayGanZhiHangul: samplePayload.liveToday.todayGanZhiHangul,
      todayGanZhiHanja: samplePayload.liveToday.todayGanZhiHanja,
    },
    frames: {
      today_card: LUCKY_FRAME_OPTIONS.map((f) => ({
        ...f,
        sampleRenderUrl: `/api/cards/render?kind=today_card&frame=${f.id}&ratio=4:5&rankKey=rank-01-king&variant=${f.isHiddenBonus ? 12 : 3}`,
      })),
      saju_card: SAJU_FRAME_OPTIONS.map((f) => ({
        ...f,
        sampleRenderUrl: `/api/cards/render?kind=saju_card&frame=${f.id}&ratio=4:5&stemKey=metal-gem&variant=${f.isHiddenBonus ? 12 : 3}`,
      })),
    },
    variants: {
      today_card: LUCKY_RANK_VARIANTS.map((v) => LUCKY_RANK_VARIANT_META[v]),
      saju_card: STEM_BG_VARIANTS.map((v) => STEM_BG_VARIANT_META[v]),
    },
    ranks: LUCKY_RANKS.map((r) => ({
      id: r.id,
      rank: r.rank,
      titleKo: r.titleKo,
      subtitleKo: r.subtitleKo,
      minScore: r.minScore,
      maxScore: r.maxScore,
      moodHeadline: r.moodHeadline,
      moodDesc: r.moodDesc,
      defaultImage: r.image,
    })),
    stems: Object.values(TEN_STEM_BG_THEMES).map((s) => ({
      themeKey: s.themeKey,
      stemHanja: s.stemHanja,
      stemHangul: s.stemHangul,
      stemLabelKo: s.stemLabelKo,
      themeLabel: s.themeLabel,
      element: s.element,
      defaultImage: s.bgImage,
      editorial: getStemEditorialMeta(s.stemHanja),
    })),
  };
}
