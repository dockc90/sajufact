import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as get990 } from "@/app/990/route";
import { POST as postVisit } from "@/app/api/analytics/visit/route";
import { GET as getIg } from "@/app/ig/route";
import { GET as getTh } from "@/app/th/route";
import { GET as getYt } from "@/app/yt/route";
import { recommendCarrotPackId } from "@/lib/carrot-packages";
import {
  FUNNEL_PATH_PREFIX,
  aggregateSiteVisitsAndFunnel,
  isFunnelEventPathname,
} from "@/lib/funnel-analytics";
import { clearRateLimitStore } from "@/lib/rate-limit";
import {
  resolveShortBioRedirect,
  resolveStartDeepLink,
} from "@/lib/start-deeplink";
import { createJsonRequest } from "../helpers/http";

describe("First-Payment Conversion Improvements (Pack Selection, Deep Links & Funnel)", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    clearRateLimitStore();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
  });

  describe("recommendCarrotPackId", () => {
    it("selects pack_1 (990원) for 0-coin visitor unlocking a 1-carrot report or chat", () => {
      expect(
        recommendCarrotPackId({ currentCoins: 0, requiredCoins: 1 })
      ).toBe("pack_1");
    });

    it("selects pack_3 (2,970원) when 0-coin visitor unlocks a 2-carrot daeun report", () => {
      expect(
        recommendCarrotPackId({ currentCoins: 0, requiredCoins: 2 })
      ).toBe("pack_3");
    });

    it("selects pack_1 (990원) when user already has 1 coin and needs 2 coins (deficit = 1)", () => {
      expect(
        recommendCarrotPackId({ currentCoins: 1, requiredCoins: 2 })
      ).toBe("pack_1");
    });

    it("scales cleanly to pack_5, pack_10, and pack_30 for larger coin deficits", () => {
      expect(
        recommendCarrotPackId({ currentCoins: 0, requiredCoins: 4 })
      ).toBe("pack_5");
      expect(
        recommendCarrotPackId({ currentCoins: 0, requiredCoins: 8 })
      ).toBe("pack_10");
      expect(
        recommendCarrotPackId({ currentCoins: 0, requiredCoins: 15 })
      ).toBe("pack_30");
    });

    it("defaults generic modal open to pack_1 for new 0-coin visitors and pack_10 for repeat buyers", () => {
      expect(
        recommendCarrotPackId({ currentCoins: 0, hasPurchaseHistory: false })
      ).toBe("pack_1");
      expect(
        recommendCarrotPackId({ currentCoins: 0, hasPurchaseHistory: true })
      ).toBe("pack_10");
    });
  });

  describe("resolveStartDeepLink & resolveShortBioRedirect", () => {
    it("routes paid menu aliases to reports tab so closing profile modal keeps paid catalog visible", () => {
      expect(resolveStartDeepLink("lifetime")).toEqual({
        kind: "menu",
        menu: "lifetime",
        homeTab: "reports",
      });
      expect(resolveStartDeepLink("990")).toEqual({
        kind: "menu",
        menu: "lifetime",
        homeTab: "reports",
      });
      expect(resolveStartDeepLink("newyear2027")).toEqual({
        kind: "menu",
        menu: "newyear2027",
        homeTab: "reports",
      });
      expect(resolveStartDeepLink("compat")).toEqual({
        kind: "menu",
        menu: "compatibility",
        homeTab: "reports",
      });
      expect(resolveStartDeepLink("wealth")).toEqual({
        kind: "menu",
        menu: "wealth",
        homeTab: "reports",
      });
      expect(resolveStartDeepLink("health")).toEqual({
        kind: "menu",
        menu: "health",
        homeTab: "reports",
      });
    });

    it("supports direct ?start=reports / ?start=catalog tab landing and keeps ?start=today on today tab", () => {
      expect(resolveStartDeepLink("reports")).toEqual({
        kind: "tab",
        homeTab: "reports",
      });
      expect(resolveStartDeepLink("catalog")).toEqual({
        kind: "tab",
        homeTab: "reports",
      });
      expect(resolveStartDeepLink("today")).toEqual({
        kind: "menu",
        menu: "today",
        homeTab: "today",
      });
    });

    it("maps short SNS profile slugs (/th, /ig, /yt, /990) to clean UTM + lifetime preview URLs", () => {
      expect(resolveShortBioRedirect("th")).toBe(
        "/?start=lifetime&utm_source=threads&utm_medium=bio&utm_campaign=profile_990"
      );
      expect(resolveShortBioRedirect("ig")).toBe(
        "/?start=lifetime&utm_source=ig&utm_medium=bio&utm_campaign=profile_990"
      );
      expect(resolveShortBioRedirect("yt")).toBe(
        "/?start=lifetime&utm_source=youtube&utm_medium=bio&utm_campaign=profile_990"
      );
      expect(resolveShortBioRedirect("990")).toBe("/?start=lifetime");
      expect(resolveShortBioRedirect("unknown")).toBeNull();

      const thRes = getTh(new NextRequest("https://daltosaju.com/th"));
      expect(thRes.status).toBe(307);
      expect(thRes.headers.get("location")).toBe(
        "https://daltosaju.com/?start=lifetime&utm_source=threads&utm_medium=bio&utm_campaign=profile_990"
      );

      const igRes = getIg(new NextRequest("https://daltosaju.com/ig"));
      expect(igRes.headers.get("location")).toBe(
        "https://daltosaju.com/?start=lifetime&utm_source=ig&utm_medium=bio&utm_campaign=profile_990"
      );

      const ytRes = getYt(new NextRequest("https://daltosaju.com/yt"));
      expect(ytRes.headers.get("location")).toBe(
        "https://daltosaju.com/?start=lifetime&utm_source=youtube&utm_medium=bio&utm_campaign=profile_990"
      );

      const r990 = get990(new NextRequest("https://daltosaju.com/990"));
      expect(r990.headers.get("location")).toBe(
        "https://daltosaju.com/?start=lifetime"
      );
    });
  });

  describe("Funnel Event Ingestion & Admin Funnel Aggregation", () => {
    it("stores allowlisted funnel events in site_visits under /__funnel/<event> without DB schema changes", async () => {
      const inserted: Array<Record<string, unknown>> = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
        inserted.push(
          JSON.parse(String(init?.body || "{}")) as Record<string, unknown>
        );
        return new Response("", { status: 201 });
      });

      const res = await postVisit(
        createJsonRequest(
          "http://localhost/api/analytics/visit",
          {
            visitorId: "v_funneluser1234",
            sessionId: "s_funnelsess1234",
            pathname: "/",
            event: "charge_modal_open",
            eventDetail: "pack_1",
            utm: {
              utm_source: "threads",
              utm_medium: "bio",
              utm_campaign: "profile_990",
            },
          },
          {
            headers: {
              "user-agent":
                "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile",
            },
          }
        )
      );

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      expect(inserted.length).toBe(1);
      expect(inserted[0]).toMatchObject({
        visitor_id: "v_funneluser1234",
        pathname: `${FUNNEL_PATH_PREFIX}charge_modal_open`,
        start_param: "pack_1",
        utm_source: "threads",
      });
      expect(isFunnelEventPathname(String(inserted[0].pathname))).toBe(true);

      // Invalid event name must be rejected cleanly without inserting garbage
      const badRes = await postVisit(
        createJsonRequest(
          "http://localhost/api/analytics/visit",
          {
            visitorId: "v_funneluser1234",
            pathname: "/",
            event: "arbitrary_injected_event",
          },
          {
            headers: {
              "user-agent":
                "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile",
            },
          }
        )
      );
      expect((await badRes.json()).skipped).toBe("invalid_event");
      expect(inserted.length).toBe(1);
    });

    it("excludes /__funnel/* events from pageview counts while computing full 6-stage conversion funnel", () => {
      const visits = [
        {
          visitor_id: "v_user_1",
          pathname: "/",
          start_param: "lifetime",
          device_type: "mobile",
          created_at: "2026-12-14T01:00:00Z",
        },
        {
          visitor_id: "v_user_1",
          pathname: "/__funnel/preview_view",
          start_param: "lifetime",
          device_type: "mobile",
          created_at: "2026-12-14T01:00:20Z",
        },
        {
          visitor_id: "v_user_1",
          pathname: "/__funnel/charge_modal_open",
          start_param: "pack_1",
          device_type: "mobile",
          created_at: "2026-12-14T01:00:40Z",
        },
        {
          visitor_id: "v_user_1",
          pathname: "/__funnel/charge_consent_check",
          start_param: "pack_1",
          device_type: "mobile",
          created_at: "2026-12-14T01:00:50Z",
        },
        {
          visitor_id: "v_user_2",
          pathname: "/",
          start_param: null,
          device_type: "mobile",
          created_at: "2026-12-14T02:00:00Z",
        },
        {
          visitor_id: "v_user_2",
          pathname: "/__funnel/preview_view",
          start_param: "newyear2027",
          device_type: "mobile",
          created_at: "2026-12-14T02:01:00Z",
        },
      ];

      const result = aggregateSiteVisitsAndFunnel({
        visits,
        chargeIntentCount: 1,
        paidOrderCount: 1,
      });

      expect(result.totalPageviews).toBe(2);
      expect(result.uniqueVisitors).toBe(2);
      expect(result.funnel).toMatchObject({
        visitors: 2,
        previewVisitors: 2,
        previewEvents: 2,
        chargeModalVisitors: 1,
        chargeModalEvents: 1,
        consentVisitors: 1,
        consentEvents: 1,
        chargeIntents: 1,
        paidOrders: 1,
      });
    });
  });

  describe("WalletChargeModal Starter-First Layout", () => {
    it("places 990원 starter packages above bonus packages in WalletChargeModal", () => {
      const modalSrc = fs.readFileSync(
        path.join(process.cwd(), "src/components/WalletChargeModal.tsx"),
        "utf8"
      );
      const starterIdx = modalSrc.indexOf("STARTER_PACKAGES.map");
      const bonusIdx = modalSrc.indexOf("BONUS_PACKAGES.map");
      expect(starterIdx).toBeGreaterThan(0);
      expect(bonusIdx).toBeGreaterThan(0);
      expect(starterIdx).toBeLessThan(bonusIdx);
    });
  });
});
