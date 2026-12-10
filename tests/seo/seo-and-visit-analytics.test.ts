import fs from "node:fs";
import path from "node:path";
import { Solar } from "lunar-javascript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import { POST as postVisit } from "@/app/api/analytics/visit/route";
import { ADMIN_COOKIE_NAME, createAdminCookieToken } from "@/lib/admin-auth";
import { TEN_STEM_BG_THEMES } from "@/lib/elementVisuals";
import { clearRateLimitStore } from "@/lib/rate-limit";
import {
  TEN_STEM_GUIDES,
  buildSeoPageJsonLd,
  getLuckyDays2027ByMonth,
} from "@/lib/seo-guides";
import { detectAutoReferralSource } from "@/lib/utm";
import { createJsonRequest } from "../helpers/http";

describe("SEO Hub, Sitemap, 2027 Lucky Days & Visit Analytics", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    clearRateLimitStore();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    process.env.ADMIN_PASSWORD = "test-admin-password-1234";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
  });

  it("publishes all 19 canonical SEO, stem, and legal URLs in sitemap.ts without duplicates", () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.length).toBe(19);
    expect(new Set(urls).size).toBe(19);
    expect(urls.some((u) => u.endsWith("/newyear-2027"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/today-rank"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/saju-types"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/saju-types/gapmok"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/saju-types/gyesu"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/compatibility"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/lucky-days-2027"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/guide"))).toBe(true);
  });

  it("covers all 10 Heavenly Stems with valid on-disk artwork and compliant copy", () => {
    expect(TEN_STEM_GUIDES.length).toBe(10);
    const hanjas = new Set(TEN_STEM_GUIDES.map((g) => g.hanja));
    expect(hanjas.size).toBe(10);

    for (const guide of TEN_STEM_GUIDES) {
      const theme = TEN_STEM_BG_THEMES[guide.hanja];
      expect(theme).toBeDefined();
      const absImg = path.join(process.cwd(), "public", theme.bgImage.replace(/^\/+/, ""));
      expect(fs.existsSync(absImg), `missing artwork ${theme.bgImage}`).toBe(true);

      const allText = JSON.stringify(guide);
      expect(allText).not.toMatch(/100%\s*적중|무조건\s*대박|모든\s*사주\s*990원/);
    }
  });

  it("computes 2027 손없는 날 accurately across all 12 months via lunar-javascript", () => {
    const months = getLuckyDays2027ByMonth();
    expect(months.length).toBe(12);

    let total = 0;
    for (const m of months) {
      expect(m.days.length).toBeGreaterThanOrEqual(4);
      expect(m.days.length).toBeLessThanOrEqual(7);
      for (const item of m.days) {
        total += 1;
        const lunarDay = Solar.fromYmdHms(2027, item.month, item.day, 12, 0, 0)
          .getLunar()
          .getDay();
        expect([9, 10, 19, 20, 29, 30]).toContain(lunarDay);
        expect(item.lunarDay).toBe(lunarDay);
      }
    }
    expect(total).toBeGreaterThanOrEqual(65);
    expect(total).toBeLessThanOrEqual(75);
  });

  it("builds valid BreadcrumbList + Article JSON-LD graph", () => {
    const ld = buildSeoPageJsonLd({
      path: "/newyear-2027",
      title: "2027 정미년 운세",
      description: "2027 정미년 신년운세 가이드",
      pageType: "Article",
      breadcrumbs: [
        { name: "홈", href: "/" },
        { name: "2027 정미년 운세", href: "/newyear-2027" },
      ],
    });
    expect(ld["@context"]).toBe("https://schema.org");
    expect(ld["@graph"].length).toBe(2);
    expect(ld["@graph"][0]["@type"]).toBe("Article");
    expect(ld["@graph"][1]["@type"]).toBe("BreadcrumbList");
  });

  it("detects search engine, AI search, and SNS referrals accurately", () => {
    const naverSearch = detectAutoReferralSource({
      referrer: "https://m.search.naver.com/search.naver?query=2027+%EC%8B%A0%EB%85%84%EC%9A%B4%EC%84%B8",
      currentHost: "daltosaju.com",
    });
    expect(naverSearch?.source).toBe("naver");
    expect(naverSearch?.isSearchEngine).toBe(true);

    const googleSearch = detectAutoReferralSource({
      referrer: "https://www.google.com/",
      currentHost: "daltosaju.com",
    });
    expect(googleSearch?.source).toBe("google");
    expect(googleSearch?.isSearchEngine).toBe(true);

    const chatgpt = detectAutoReferralSource({
      referrer: "https://chatgpt.com/",
      currentHost: "daltosaju.com",
    });
    expect(chatgpt?.source).toBe("chatgpt");
    expect(chatgpt?.isSearchEngine).toBe(true);

    const threads = detectAutoReferralSource({
      referrer: "https://www.threads.net/@dalto",
      currentHost: "daltosaju.com",
    });
    expect(threads?.source).toBe("threads");
    expect(threads?.isSearchEngine).toBeUndefined();
  });

  it("records real visits and filters out bots, /admin paths, and admin cookies", async () => {
    const inserted: Array<Record<string, unknown>> = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      inserted.push(JSON.parse(String(init?.body || "{}")) as Record<string, unknown>);
      return new Response("", { status: 201 });
    });

    // 1) Bot user-agent is skipped
    const botRes = await postVisit(
      createJsonRequest(
        "http://localhost/api/analytics/visit",
        { visitorId: "v_botvisitor1234", pathname: "/newyear-2027" },
        { headers: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" } }
      )
    );
    expect((await botRes.json()).skipped).toBe("bot");
    expect(inserted.length).toBe(0);

    // 2) Logged-in admin cookie is skipped
    const adminToken = createAdminCookieToken();
    const adminRes = await postVisit(
      createJsonRequest(
        "http://localhost/api/analytics/visit",
        { visitorId: "v_adminvisit1234", pathname: "/" },
        {
          headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" },
          cookies: { [ADMIN_COOKIE_NAME]: adminToken },
        }
      )
    );
    expect((await adminRes.json()).skipped).toBe("admin");
    expect(inserted.length).toBe(0);

    // 3) Real mobile visitor with UTM is stored
    const realRes = await postVisit(
      createJsonRequest(
        "http://localhost/api/analytics/visit",
        {
          visitorId: "v_realuser123456",
          sessionId: "s_session123456",
          pathname: "/newyear-2027",
          landingPath: "/newyear-2027",
          utm: {
            utm_source: "threads",
            utm_medium: "organic",
            utm_campaign: "mon_990_unboxing",
            utm_content: "20261210_post1",
          },
        },
        { headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile" } }
      )
    );
    expect(realRes.status).toBe(200);
    expect(await realRes.json()).toEqual({ ok: true });
    expect(inserted.length).toBe(1);
    expect(inserted[0]).toMatchObject({
      visitor_id: "v_realuser123456",
      pathname: "/newyear-2027",
      utm_source: "threads",
      utm_campaign: "mon_990_unboxing",
      utm_content: "20261210_post1",
      device_type: "mobile",
    });
  });

  it("fails gracefully when site_visits migration table is not yet created", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ code: "PGRST205" }), { status: 404 })
    );

    const res = await postVisit(
      createJsonRequest(
        "http://localhost/api/analytics/visit",
        { visitorId: "v_graceful12345", pathname: "/today-rank" },
        { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" } }
      )
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, skipped: "schema_pending" });
  });
});
