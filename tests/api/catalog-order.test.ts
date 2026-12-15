import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PINNED_CATALOG_MENU_IDS,
  SAJU_CATALOG_ITEMS,
  applyCatalogMenuOrder,
  parseContentRangeCount,
  sortCatalogItemsByPurchaseCounts,
} from "@/lib/saju-catalog";
import { clearCatalogPopularityCache } from "@/lib/catalog-popularity-db";
import { GET as getCatalogOrder } from "@/app/api/catalog/order/route";

const ROOT = path.resolve(__dirname, "../..");

describe("Precision Saju catalog ordering (pinned top 2 + remaining by purchase count)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCatalogPopularityCache();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  });

  afterEach(() => {
    clearCatalogPopularityCache();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("keeps 990원 사주 (lifetime) and 2027 정미년 신년운세 (newyear2027) fixed first and sorts remaining cards by purchase count descending", () => {
    const sorted = sortCatalogItemsByPurchaseCounts(SAJU_CATALOG_ITEMS, {
      lifetime: 0,
      newyear2027: 1,
      love: 12,
      compatibility: 45,
      daeun: 8,
      yeonun: 20,
      taekil: 3,
      exam: 30,
    });

    expect(sorted.map((item) => item.id)).toEqual([
      "lifetime",
      "newyear2027",
      "compatibility",
      "exam",
      "yeonun",
      "love",
      "daeun",
      "taekil",
    ]);

    // Pinned 2 keep their original badges; top 2 non-pinned get '인기'; rest do not have '인기'
    expect(sorted.map((item) => ({ id: item.id, badge: item.badge }))).toEqual([
      { id: "lifetime", badge: "BEST" },
      { id: "newyear2027", badge: "NEW" },
      { id: "compatibility", badge: "인기" },
      { id: "exam", badge: "인기" },
      { id: "yeonun", badge: undefined },
      { id: "love", badge: undefined },
      { id: "daeun", badge: undefined },
      { id: "taekil", badge: undefined },
    ]);
  });

  it("preserves default order as deterministic tie-breaker and sanitizes invalid counts", () => {
    const sorted = sortCatalogItemsByPurchaseCounts(SAJU_CATALOG_ITEMS, {
      love: 5,
      compatibility: 5,
      daeun: Number.NaN,
      yeonun: -10,
      taekil: 10,
      exam: 10,
    });

    expect(sorted.map((item) => item.id)).toEqual([
      "lifetime",
      "newyear2027",
      "taekil",
      "exam",
      "love",
      "compatibility",
      "daeun",
      "yeonun",
    ]);
  });

  it("enforces pinned items first in applyCatalogMenuOrder even with reordered, partial, duplicate, or unknown IDs", () => {
    const applied = applyCatalogMenuOrder(SAJU_CATALOG_ITEMS, [
      "exam",
      "unknown_menu",
      "newyear2027",
      "taekil",
      "exam",
      "lifetime",
    ]);

    expect(applied.map((item) => item.id)).toEqual([
      "lifetime",
      "newyear2027",
      "exam",
      "taekil",
      "love",
      "compatibility",
      "daeun",
      "yeonun",
    ]);
    expect(applied.map((item) => ({ id: item.id, badge: item.badge }))).toEqual(
      [
        { id: "lifetime", badge: "BEST" },
        { id: "newyear2027", badge: "NEW" },
        { id: "exam", badge: "인기" },
        { id: "taekil", badge: "인기" },
        { id: "love", badge: undefined },
        { id: "compatibility", badge: undefined },
        { id: "daeun", badge: undefined },
        { id: "yeonun", badge: undefined },
      ]
    );

    // When exam is outside top 2, it retains its NEW badge and only top 2 non-pinned get '인기'
    const nonExamTop = applyCatalogMenuOrder(SAJU_CATALOG_ITEMS, [
      "lifetime",
      "newyear2027",
      "compatibility",
      "yeonun",
      "taekil",
      "love",
      "daeun",
      "exam",
    ]);
    expect(nonExamTop.find((i) => i.id === "compatibility")?.badge).toBe("인기");
    expect(nonExamTop.find((i) => i.id === "yeonun")?.badge).toBe("인기");
    expect(nonExamTop.find((i) => i.id === "exam")?.badge).toBe("NEW");
    expect(
      nonExamTop.filter((i) => i.badge === "인기").map((i) => i.id)
    ).toEqual(["compatibility", "yeonun"]);

    // markPopular: false suppresses dynamic '인기' badges while loading
    const loadingState = applyCatalogMenuOrder(SAJU_CATALOG_ITEMS, null, {
      markPopular: false,
    });
    expect(loadingState.map((i) => i.id)).toEqual(
      SAJU_CATALOG_ITEMS.map((i) => i.id)
    );
    expect(loadingState.filter((i) => i.badge === "인기")).toHaveLength(0);
    expect(loadingState.find((i) => i.id === "lifetime")?.badge).toBe("BEST");
    expect(loadingState.find((i) => i.id === "newyear2027")?.badge).toBe("NEW");
  });

  it("parses PostgREST Content-Range headers accurately", () => {
    expect(parseContentRangeCount("0-0/42")).toBe(42);
    expect(parseContentRangeCount("*/0")).toBe(0);
    expect(parseContentRangeCount("0-9/1250")).toBe(1250);
    expect(parseContentRangeCount("*/")).toBe(0);
    expect(parseContentRangeCount("*/*")).toBe(0);
    expect(parseContentRangeCount(null)).toBe(0);
  });

  it("serves GET /api/catalog/order using exact paid purchase counts, excludes ad_free/cancelled/refunded, caches results, and hides raw counts", async () => {
    const countByMenu: Record<string, number> = {
      love: 14,
      compatibility: 52,
      daeun: 31,
      yeonun: 9,
      taekil: 18,
      exam: 27,
    };
    const seenUrls: string[] = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      seenUrls.push(url);
      expect(init?.method).toBe("HEAD");
      const parsed = new URL(url);
      const menuEq = parsed.searchParams.get("menu") || "";
      const menuId = menuEq.replace(/^eq\./, "");
      const count = countByMenu[menuId] ?? 0;

      // Validate filter excludes unpaid previews, cancelled/refunded orders, and ad_free accounts
      expect(parsed.searchParams.get("paid_plan")).toBe("not.is.null");
      expect(parsed.searchParams.get("and")).toContain("order_status.not.in.(cancelled,refunded)");
      expect(parsed.searchParams.get("and")).toContain("pay_method.neq.ad_free");

      return new Response(null, {
        status: 200,
        headers: {
          "content-range": count > 0 ? `0-0/${count}` : "*/0",
        },
      });
    }) as typeof fetch;

    const res = await getCatalogOrder(
      new NextRequest("http://localhost:3000/api/catalog/order")
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("s-maxage=300");

    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.pinnedMenuIds).toEqual([...PINNED_CATALOG_MENU_IDS]);
    expect(body.popularMenuIds).toEqual(["compatibility", "daeun"]);
    expect(body.orderedMenuIds).toEqual([
      "lifetime",
      "newyear2027",
      "compatibility",
      "daeun",
      "exam",
      "taekil",
      "love",
      "yeonun",
    ]);
    // Do not leak raw sales numbers in public API response
    expect(body).not.toHaveProperty("counts");
    expect(body).not.toHaveProperty("purchaseCounts");
    expect(seenUrls.length).toBe(6);

    // Second request uses server in-memory cache without re-querying Supabase
    const cachedRes = await getCatalogOrder(
      new NextRequest("http://localhost:3000/api/catalog/order")
    );
    expect(cachedRes.status).toBe(200);
    expect(seenUrls.length).toBe(6);
  });

  it("falls back cleanly to legacy schema query on HTTP 400 and default order on network error", async () => {
    const legacyCounts: Record<string, number> = {
      love: 2,
      compatibility: 10,
      daeun: 25,
      yeonun: 5,
      taekil: 0,
      exam: 15,
    };

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      const parsed = new URL(url);
      if (parsed.searchParams.has("and")) {
        return new Response(null, { status: 400 });
      }
      const menuId = (parsed.searchParams.get("menu") || "").replace(/^eq\./, "");
      const count = legacyCounts[menuId] ?? 0;
      return new Response(null, {
        status: 200,
        headers: { "content-range": count > 0 ? `0-0/${count}` : "*/0" },
      });
    }) as typeof fetch;

    const fallbackRes = await getCatalogOrder(
      new NextRequest("http://localhost:3000/api/catalog/order?r=1")
    );
    const fallbackBody = (await fallbackRes.json()) as {
      ok: boolean;
      orderedMenuIds: string[];
    };
    expect(fallbackBody.ok).toBe(true);
    expect(fallbackBody.orderedMenuIds).toEqual([
      "lifetime",
      "newyear2027",
      "daeun",
      "exam",
      "compatibility",
      "yeonun",
      "love",
      "taekil",
    ]);

    // Network failure fallback -> default order
    clearCatalogPopularityCache();
    globalThis.fetch = vi.fn(async () => {
      throw new Error("network down");
    }) as typeof fetch;

    const errRes = await getCatalogOrder(
      new NextRequest("http://localhost:3000/api/catalog/order")
    );
    const errBody = (await errRes.json()) as {
      ok: boolean;
      orderedMenuIds: string[];
    };
    expect(errBody.ok).toBe(true);
    expect(errBody.orderedMenuIds).toEqual(SAJU_CATALOG_ITEMS.map((i) => i.id));
  });

  it("wires /api/catalog/order and applyCatalogMenuOrder into src/app/page.tsx", () => {
    const pageSrc = fs.readFileSync(
      path.join(ROOT, "src/app/page.tsx"),
      "utf8"
    );
    expect(pageSrc).toContain('from "@/lib/saju-catalog"');
    expect(pageSrc).toContain('fetch("/api/catalog/order")');
    expect(pageSrc).toContain("applyCatalogMenuOrder(SAJU_CATALOG_ITEMS");
    expect(pageSrc).toContain("orderedCatalogItems.filter");
  });
});
