import type { MenuCategory } from "@/lib/saju-types";

export type CatalogFilterCategory = "basic" | "love" | "timing";

export interface SajuCatalogItem {
  id: MenuCategory;
  category: CatalogFilterCategory;
  title: string;
  subtitle: string;
  coinCost: number;
  image: string;
  badge?: "BEST" | "NEW" | "인기";
}

/**
 * 정밀 사주 탭 상단에 항상 고정 배치되는 카드 순서:
 * 1) 990원 사주 (lifetime)
 * 2) 2027 정미년 신년운세 (newyear2027)
 */
export const PINNED_CATALOG_MENU_IDS = [
  "lifetime",
  "newyear2027",
] as const satisfies readonly MenuCategory[];

/** 고정 카드를 제외한 구매량 상위 카드 중 '인기' 배지를 부착할 개수 */
export const POPULAR_CATALOG_BADGE_COUNT = 2;

export const SAJU_CATALOG_ITEMS: readonly SajuCatalogItem[] = [
  {
    id: "lifetime",
    category: "basic",
    title: "990원 사주",
    subtitle: "타고난 자연 물상 · 기질 · 재물 · 개운 사물 총정리",
    coinCost: 1,
    badge: "BEST",
    image: "/mascot/dalto-basic-v3.webp",
  },
  {
    id: "newyear2027",
    category: "basic",
    title: "2027 정미년 신년운세",
    subtitle: "월별 상승·주의 흐름과 올해 황금 타이밍",
    coinCost: 1,
    badge: "NEW",
    image: "/mascot/dalto-newyear2027-v3.webp",
  },
  {
    id: "love",
    category: "love",
    title: "연애·도화살 운세",
    subtitle: "끌리는 인연 유형, 썸·결혼·재회 흐름",
    coinCost: 1,
    image: "/mascot/dalto-love-v3.webp",
  },
  {
    id: "compatibility",
    category: "love",
    title: "너와 나의 오행 궁합",
    subtitle: "상대방·관계별 궁합 점수, 오늘·내일 케미 & 추천 행동",
    coinCost: 1,
    image: "/mascot/dalto-compat-v3.webp",
  },
  {
    id: "daeun",
    category: "timing",
    title: "인생 10년 대운",
    subtitle: "10년 주기 인생 전성기와 전환점 스캔",
    coinCost: 2,
    image: "/mascot/dalto-daeun-v3.webp",
  },
  {
    id: "yeonun",
    category: "timing",
    title: "2026~2028 3년 흐름",
    subtitle: "3개년 커리어·재물 상승곡선 비교",
    coinCost: 1,
    image: "/mascot/dalto-yeonun-v3.webp",
  },
  {
    id: "taekil",
    category: "timing",
    title: "계약·이직·고백 길일",
    subtitle: "내 일주와 합이 맞는 대박 날짜 3선",
    coinCost: 1,
    image: "/mascot/dalto-taekil-v3.webp",
  },
  {
    id: "exam",
    category: "timing",
    title: "시험·합격운",
    subtitle: "수능·자격증·공무원·이직 면접 합격 타이밍 스캔",
    coinCost: 1,
    badge: "NEW",
    image: "/mascot/dalto-exam-v3.webp",
  },
];

const PINNED_SET = new Set<string>(PINNED_CATALOG_MENU_IDS);

export const SORTABLE_CATALOG_MENU_IDS: readonly MenuCategory[] =
  SAJU_CATALOG_ITEMS.filter((item) => !PINNED_SET.has(item.id)).map(
    (item) => item.id
  );

function sanitizeCount(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.trunc(raw);
}

/**
 * PostgREST `Content-Range` 헤더(예: "0-0/42", "* /0")에서 전체 건수를 안전하게 추출합니다.
 */
export function parseContentRangeCount(headerValue: string | null): number {
  if (!headerValue) return 0;
  const slashIdx = headerValue.lastIndexOf("/");
  if (slashIdx === -1) return 0;
  const totalPart = headerValue.slice(slashIdx + 1).trim();
  if (!totalPart || totalPart === "*") return 0;
  const parsed = Number.parseInt(totalPart, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function withPopularBadges<
  T extends { id: MenuCategory; badge?: "BEST" | "NEW" | "인기" },
>(remaining: T[], markPopular: boolean): T[] {
  return remaining.map((item, idx) => {
    if (markPopular && idx < POPULAR_CATALOG_BADGE_COUNT) {
      return { ...item, badge: "인기" as const };
    }
    if (item.badge === "인기") {
      const next = { ...item };
      delete next.badge;
      return next;
    }
    return item;
  });
}

export function getPopularCatalogMenuIds(
  orderedMenuIds: readonly MenuCategory[]
): MenuCategory[] {
  return orderedMenuIds
    .filter((id) => !PINNED_SET.has(id))
    .slice(0, POPULAR_CATALOG_BADGE_COUNT);
}

/**
 * 고정 카드(990원 사주, 2027 정미년 신년운세)는 현재 순서를 유지하고,
 * 나머지 카드는 누적 구매량 내림차순(동률 시 기본 정의 순서 유지)으로 정렬합니다.
 * 고정 카드를 제외한 구매량 상위 2개 카드에는 '인기' 배지를 부여합니다.
 */
export function sortCatalogItemsByPurchaseCounts<
  T extends { id: MenuCategory; badge?: "BEST" | "NEW" | "인기" },
>(
  items: readonly T[],
  purchaseCounts: Partial<Record<MenuCategory, number>>,
  options?: { markPopular?: boolean }
): T[] {
  const byId = new Map<MenuCategory, T>();
  const defaultIndex = new Map<MenuCategory, number>();
  items.forEach((item, idx) => {
    byId.set(item.id, item);
    defaultIndex.set(item.id, idx);
  });

  const pinned: T[] = [];
  for (const pinnedId of PINNED_CATALOG_MENU_IDS) {
    const found = byId.get(pinnedId);
    if (found) pinned.push(found);
  }

  const remaining = items.filter((item) => !PINNED_SET.has(item.id));
  remaining.sort((a, b) => {
    const countDiff =
      sanitizeCount(purchaseCounts[b.id]) - sanitizeCount(purchaseCounts[a.id]);
    if (countDiff !== 0) return countDiff;
    return (defaultIndex.get(a.id) ?? 0) - (defaultIndex.get(b.id) ?? 0);
  });

  const badgedRemaining = withPopularBadges(
    remaining,
    options?.markPopular !== false
  );

  return [...pinned, ...badgedRemaining];
}

/**
 * 서버에서 받은 정렬된 메뉴 ID 배열을 카탈로그 아이템에 안전하게 적용합니다.
 * - 고정 카드(990원 사주, 2027 정미년 신년운세)는 항상 맨 앞 고정 순서를 보장합니다.
 * - 고정 카드를 제외한 상위 2개 카드에는 '인기' 배지를 부여합니다.
 * - 응답에 누락된 카드는 기본 순서대로 뒤에 이어 붙입니다.
 */
export function applyCatalogMenuOrder<
  T extends { id: MenuCategory; badge?: "BEST" | "NEW" | "인기" },
>(
  items: readonly T[],
  orderedMenuIds?: readonly string[] | null,
  options?: { markPopular?: boolean }
): T[] {
  const markPopular = options?.markPopular !== false;

  if (!Array.isArray(orderedMenuIds) || orderedMenuIds.length === 0) {
    const pinned = items.filter((item) => PINNED_SET.has(item.id));
    const remaining = items.filter((item) => !PINNED_SET.has(item.id));
    return [...pinned, ...withPopularBadges(remaining, markPopular)];
  }

  const byId = new Map<MenuCategory, T>();
  const defaultIndex = new Map<MenuCategory, number>();
  items.forEach((item, idx) => {
    byId.set(item.id, item);
    defaultIndex.set(item.id, idx);
  });

  const pinned: T[] = [];
  for (const pinnedId of PINNED_CATALOG_MENU_IDS) {
    const found = byId.get(pinnedId);
    if (found) pinned.push(found);
  }

  const rankById = new Map<string, number>();
  orderedMenuIds.forEach((id, idx) => {
    if (!PINNED_SET.has(id) && !rankById.has(id)) {
      rankById.set(id, idx);
    }
  });

  const remaining = items.filter((item) => !PINNED_SET.has(item.id));
  remaining.sort((a, b) => {
    const rankA = rankById.get(a.id);
    const rankB = rankById.get(b.id);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return (defaultIndex.get(a.id) ?? 0) - (defaultIndex.get(b.id) ?? 0);
  });

  return [...pinned, ...withPopularBadges(remaining, markPopular)];
}
