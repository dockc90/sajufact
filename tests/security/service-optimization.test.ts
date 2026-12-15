import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";
import { clearRateLimitStore } from "@/lib/rate-limit";

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    connection: async () => {},
  };
});

describe("Service Optimization & Hardening Verification", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearRateLimitStore();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearRateLimitStore();
    vi.restoreAllMocks();
  });

  it("configures security headers and static artwork Cache-Control in next.config.ts", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const rules = await nextConfig.headers!();
    const globalRule = rules.find((r) => r.source === "/:path*");
    expect(globalRule).toBeDefined();
    const headerMap = Object.fromEntries(
      (globalRule?.headers ?? []).map((h) => [h.key, h.value])
    );
    expect(headerMap["X-Content-Type-Options"]).toBe("nosniff");
    expect(headerMap["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headerMap["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headerMap["Permissions-Policy"]).toContain("camera=()");
    expect(headerMap["X-DNS-Prefetch-Control"]).toBe("on");

    const assetRule = rules.find((r) => r.source.includes("(images|mascot|logo|groble|og)"));
    expect(assetRule).toBeDefined();
    const assetHeaders = Object.fromEntries(
      (assetRule?.headers ?? []).map((h) => [h.key, h.value])
    );
    expect(assetHeaders["Cache-Control"]).toContain("max-age=2592000");
  });

  it("serves public Edge Cache-Control on /api/reviews?scope=featured and bypasses cache when refresh parameter r is present", async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const { GET: getReviews } = await import("@/app/api/reviews/route");

    const cachedRes = await getReviews(
      new NextRequest("http://localhost:3000/api/reviews?scope=featured&limit=24")
    );
    expect(cachedRes.status).toBe(200);
    expect(cachedRes.headers.get("Cache-Control")).toBe(
      "public, max-age=60, s-maxage=120, stale-while-revalidate=600"
    );

    const freshRes = await getReviews(
      new NextRequest("http://localhost:3000/api/reviews?scope=featured&limit=24&r=1")
    );
    expect(freshRes.status).toBe(200);
    expect(freshRes.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("enforces per-IP rate limiting on /api/cards/render against cache-busting floods", async () => {
    const { GET: getCardRender } = await import("@/app/api/cards/render/route");

    for (let i = 0; i < 90; i += 1) {
      const res = await getCardRender(
        new NextRequest("http://localhost:3000/api/cards/render?kind=invalid", {
          headers: { "x-forwarded-for": "203.0.113.77" },
        })
      );
      expect(res.status).toBe(400);
    }

    const blockedRes = await getCardRender(
      new NextRequest("http://localhost:3000/api/cards/render?kind=invalid", {
        headers: { "x-forwarded-for": "203.0.113.77" },
      })
    );
    expect(blockedRes.status).toBe(429);
    expect(Number(blockedRes.headers.get("Retry-After"))).toBeGreaterThan(0);

    // Other client IPs remain unaffected
    const otherIpRes = await getCardRender(
      new NextRequest("http://localhost:3000/api/cards/render?kind=invalid", {
        headers: { "x-forwarded-for": "198.51.100.12" },
      })
    );
    expect(otherIpRes.status).toBe(400);
  });

  it("code-splits ShareCardStudio dynamically inside ResultView so non-card paid reports load lighter initial JS", () => {
    const resultViewSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/ResultView.tsx"),
      "utf8"
    );
    expect(resultViewSrc).not.toMatch(/import\s*\{\s*ShareCardStudio\s*\}\s*from/);
    expect(resultViewSrc).toMatch(/const\s+ShareCardStudio\s*=\s*dynamic\(/);
  });
});
