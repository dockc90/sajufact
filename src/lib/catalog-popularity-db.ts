import { getSupabaseConfig } from "@/lib/order-db";
import {
  PINNED_CATALOG_MENU_IDS,
  SAJU_CATALOG_ITEMS,
  SORTABLE_CATALOG_MENU_IDS,
  getPopularCatalogMenuIds,
  parseContentRangeCount,
  sortCatalogItemsByPurchaseCounts,
} from "@/lib/saju-catalog";
import type { MenuCategory } from "@/lib/saju-types";

export interface CatalogOrderSnapshot {
  orderedMenuIds: MenuCategory[];
  pinnedMenuIds: MenuCategory[];
  popularMenuIds: MenuCategory[];
  updatedAt: string;
  fromDb: boolean;
}

const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedSnapshot: { expiresAt: number; data: CatalogOrderSnapshot } | null =
  null;

export function clearCatalogPopularityCache(): void {
  cachedSnapshot = null;
}

async function countMenuPurchases(
  supabaseUrl: string,
  supabaseKey: string,
  menuId: MenuCategory
): Promise<{ count: number; ok: boolean }> {
  const headers: Record<string, string> = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    Prefer: "count=exact",
  };

  // 실제 구매 건수 기준: 유료 플랜 기록 + 취소/환불 제외 + 광고 무료 계정(ad_free) 제외
  const primaryQuery =
    `select=id&menu=eq.${encodeURIComponent(menuId)}` +
    `&paid_plan=not.is.null` +
    `&and=(or(order_status.is.null,order_status.not.in.(cancelled,refunded)),or(pay_method.is.null,pay_method.neq.ad_free))`;

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_reports?${primaryQuery}`,
      {
        method: "HEAD",
        headers,
        cache: "no-store",
      }
    );

    if (res.ok) {
      return {
        count: parseContentRangeCount(res.headers.get("content-range")),
        ok: true,
      };
    }

    // 구버전 DB 스키마(order_status/pay_method 컬럼 미적용) 호환 폴백
    if (res.status === 400) {
      const fallbackQuery = `select=id&menu=eq.${encodeURIComponent(menuId)}&paid_plan=not.is.null`;
      const fallbackRes = await fetch(
        `${supabaseUrl}/rest/v1/saju_reports?${fallbackQuery}`,
        {
          method: "HEAD",
          headers,
          cache: "no-store",
        }
      );
      if (fallbackRes.ok) {
        return {
          count: parseContentRangeCount(
            fallbackRes.headers.get("content-range")
          ),
          ok: true,
        };
      }
    }

    return { count: 0, ok: false };
  } catch {
    return { count: 0, ok: false };
  }
}

export async function fetchCatalogMenuPurchaseCounts(): Promise<{
  counts: Partial<Record<MenuCategory, number>>;
  fromDb: boolean;
}> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { counts: {}, fromDb: false };
  }

  const results = await Promise.all(
    SORTABLE_CATALOG_MENU_IDS.map(async (menuId) => {
      const result = await countMenuPurchases(supabaseUrl, supabaseKey, menuId);
      return { menuId, ...result };
    })
  );

  const counts: Partial<Record<MenuCategory, number>> = {};
  let anyOk = false;
  for (const r of results) {
    if (r.ok) {
      anyOk = true;
      counts[r.menuId] = r.count;
    }
  }

  return { counts, fromDb: anyOk };
}

export async function getOrderedCatalogMenuIds(options?: {
  bypassCache?: boolean;
}): Promise<CatalogOrderSnapshot> {
  const now = Date.now();
  if (!options?.bypassCache && cachedSnapshot && cachedSnapshot.expiresAt > now) {
    return cachedSnapshot.data;
  }

  const { counts, fromDb } = await fetchCatalogMenuPurchaseCounts();
  const sortedItems = sortCatalogItemsByPurchaseCounts(
    SAJU_CATALOG_ITEMS,
    counts
  );

  const orderedMenuIds = sortedItems.map((item) => item.id);
  const snapshot: CatalogOrderSnapshot = {
    orderedMenuIds,
    pinnedMenuIds: [...PINNED_CATALOG_MENU_IDS],
    popularMenuIds: getPopularCatalogMenuIds(orderedMenuIds),
    updatedAt: new Date(now).toISOString(),
    fromDb,
  };

  if (fromDb) {
    cachedSnapshot = {
      expiresAt: now + CACHE_TTL_MS,
      data: snapshot,
    };
  }

  return snapshot;
}
