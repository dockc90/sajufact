import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_COOKIE_NAME, createAdminCookieToken } from "@/lib/admin-auth";
import {
  createPhoneSessionCookieToken,
  PHONE_SESSION_COOKIE_NAME,
} from "@/lib/phone-session";
import { GET as getReviews, POST as postReview } from "@/app/api/reviews/route";
import { POST as postRedeemCoupon } from "@/app/api/coupons/redeem/route";
import {
  GET as getAdminCoupons,
  POST as postAdminCoupon,
} from "@/app/api/admin/coupons/route";
import { PATCH as patchAdminCoupon } from "@/app/api/admin/coupons/[code]/route";
import {
  GET as getAdminReviews,
  POST as postAdminReview,
} from "@/app/api/admin/reviews/route";
import { PATCH as patchAdminReview } from "@/app/api/admin/reviews/[id]/route";

describe("Reviews & Coupons API route security and workflows", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    process.env.ORDER_TOKEN_SECRET = "test-order-secret-32-chars-minimum!!";
    process.env.ADMIN_TOKEN_SECRET = "test-admin-secret-32-chars-minimum!!";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("rejects unauthenticated access to private reviews, review submission, and coupon redemption with 401", async () => {
    const mineRes = await getReviews(
      new NextRequest("http://localhost:3000/api/reviews?scope=mine")
    );
    expect(mineRes.status).toBe(401);

    const postRevRes = await postReview(
      new NextRequest("http://localhost:3000/api/reviews", {
        method: "POST",
        body: JSON.stringify({ rating: 5, content: "정말 잘 맞는 사주였어요!" }),
      })
    );
    expect(postRevRes.status).toBe(401);

    const redeemRes = await postRedeemCoupon(
      new NextRequest("http://localhost:3000/api/coupons/redeem", {
        method: "POST",
        body: JSON.stringify({ code: "dalto2027" }),
      })
    );
    expect(redeemRes.status).toBe(401);
  });

  it("blocks non-admin requests to /api/admin/coupons and /api/admin/reviews with 403", async () => {
    const cRes = await getAdminCoupons(
      new NextRequest("http://localhost:3000/api/admin/coupons")
    );
    expect(cRes.status).toBe(403);

    const rRes = await getAdminReviews(
      new NextRequest("http://localhost:3000/api/admin/reviews")
    );
    expect(rRes.status).toBe(403);
  });

  it("isolates private reviews per authenticated user, strips PII on featured feed, and manages coupons end-to-end", async () => {
    const wallets = new Map<string, Record<string, unknown>>([
      [
        "wp_01011112222",
        {
          wallet_id: "wp_01011112222",
          phone_digits: "01011112222",
          user_name: "김지인",
          birth_date: "1995-05-05",
          gender: "female",
          calendar_type: "solar",
          birth_hour: "10",
          coins: 0,
          promo_coins: 0,
          review_reward_claimed: false,
          free_chat_tickets: 1,
          chat_follow_up_credits: 0,
          last_free_reset_key: "2026-12-15",
          unlocked_themes: [],
        },
      ],
      [
        "wp_01055556666",
        {
          wallet_id: "wp_01055556666",
          phone_digits: "01055556666",
          user_name: "타인유저",
          birth_date: "1992-02-02",
          gender: "male",
          calendar_type: "solar",
          birth_hour: "10",
          coins: 0,
          promo_coins: 0,
          review_reward_claimed: false,
          free_chat_tickets: 1,
          chat_follow_up_credits: 0,
          last_free_reset_key: "2026-12-15",
          unlocked_themes: [],
        },
      ],
    ]);

    const coupons = new Map<string, Record<string, unknown>>([
      [
        "DALTO2027",
        {
          code: "DALTO2027",
          label: "지인 초대 후기 이벤트 쿠폰",
          reward_coins: 3,
          max_uses: 30,
          used_count: 0,
          is_active: true,
          expires_at: null,
          created_at: "2026-12-15T00:00:00.000Z",
          updated_at: "2026-12-15T00:00:00.000Z",
        },
      ],
    ]);
    const redemptions: Array<Record<string, unknown>> = [];
    const reviews: Array<Record<string, unknown>> = [];

    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";

      if (url.includes("/rpc/")) {
        return new Response(JSON.stringify({ code: "PGRST202" }), { status: 404 });
      }
      if (url.includes("/rest/v1/admin_audit_logs")) {
        return new Response("[]", { status: 201 });
      }

      if (url.includes("/rest/v1/saju_wallets")) {
        if (method === "GET") {
          const found = Array.from(wallets.values()).filter(
            (w) =>
              url.includes(String(w.wallet_id)) ||
              url.includes(String(w.phone_digits))
          );
          return new Response(JSON.stringify(found), { status: 200 });
        }
        if (method === "PATCH") {
          const body = JSON.parse(String(init?.body || "{}"));
          const target = Array.from(wallets.values()).find((w) =>
            url.includes(String(w.wallet_id))
          )!;
          const next = { ...target, ...body };
          wallets.set(String(next.wallet_id), next);
          return new Response(JSON.stringify([next]), { status: 200 });
        }
      }

      if (url.includes("/rest/v1/saju_coupons")) {
        if (method === "GET") {
          const all = Array.from(coupons.values());
          const codeMatch = url.match(/code=eq\.([A-Z0-9_-]+)/);
          const filtered = codeMatch
            ? all.filter((c) => c.code === decodeURIComponent(codeMatch[1]))
            : all;
          return new Response(JSON.stringify(filtered), { status: 200 });
        }
        if (method === "POST") {
          const body = JSON.parse(String(init?.body || "{}"));
          if (coupons.has(body.code)) {
            return new Response(JSON.stringify({ code: "23505" }), { status: 409 });
          }
          const created = {
            ...body,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          coupons.set(body.code, created);
          return new Response(JSON.stringify([created]), { status: 201 });
        }
        if (method === "PATCH") {
          const body = JSON.parse(String(init?.body || "{}"));
          const codeMatch = url.match(/code=eq\.([A-Z0-9_-]+)/);
          const code = codeMatch ? decodeURIComponent(codeMatch[1]) : "";
          const cur = coupons.get(code);
          if (!cur) return new Response("[]", { status: 200 });
          const next = { ...cur, ...body };
          coupons.set(code, next);
          return new Response(JSON.stringify([next]), { status: 200 });
        }
      }

      if (url.includes("/rest/v1/saju_coupon_redemptions")) {
        if (method === "GET") {
          if (url.includes("coupon_code=eq.")) {
            const codeMatch = url.match(/coupon_code=eq\.([A-Z0-9_-]+)/);
            const code = codeMatch ? decodeURIComponent(codeMatch[1]) : "";
            const matched = redemptions.filter(
              (r) =>
                r.coupon_code === code &&
                (url.includes(String(r.wallet_id)) ||
                  url.includes(String(r.phone_digits)))
            );
            return new Response(JSON.stringify(matched), { status: 200 });
          }
          return new Response(JSON.stringify(redemptions), { status: 200 });
        }
        if (method === "POST") {
          const body = JSON.parse(String(init?.body || "{}"));
          const created = {
            id: `red_${redemptions.length + 1}`,
            ...body,
            redeemed_at: new Date().toISOString(),
          };
          redemptions.push(created);
          return new Response(JSON.stringify([created]), { status: 201 });
        }
      }

      if (url.includes("/rest/v1/saju_reviews")) {
        if (method === "GET") {
          let filtered = [...reviews];
          if (url.includes("is_featured=eq.true")) {
            filtered = filtered.filter((r) => r.is_featured === true);
          }
          const walletMatch = url.match(/wallet_id=eq\.([A-Za-z0-9_]+)/);
          if (walletMatch) {
            filtered = filtered.filter(
              (r) => r.wallet_id === decodeURIComponent(walletMatch[1])
            );
          }
          if (url.includes("reward_coins=gt.0")) {
            filtered = filtered.filter((r) => Number(r.reward_coins ?? 0) > 0);
          }
          return new Response(JSON.stringify(filtered), { status: 200 });
        }
        if (method === "POST") {
          const body = JSON.parse(String(init?.body || "{}"));
          const created = {
            id: `rev_${reviews.length + 1}`,
            featured_order: 0,
            public_excerpt: null,
            admin_memo: null,
            ...body,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          reviews.push(created);
          return new Response(JSON.stringify([created]), { status: 201 });
        }
        if (method === "PATCH") {
          const body = JSON.parse(String(init?.body || "{}"));
          const idMatch = url.match(/id=eq\.([A-Za-z0-9_-]+)/);
          const id = idMatch ? decodeURIComponent(idMatch[1]) : "";
          const idx = reviews.findIndex((r) => r.id === id);
          if (idx === -1) return new Response("[]", { status: 200 });
          reviews[idx] = { ...reviews[idx], ...body };
          return new Response(JSON.stringify([reviews[idx]]), { status: 200 });
        }
      }

      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    const friendCookie = `${PHONE_SESSION_COOKIE_NAME}=${createPhoneSessionCookieToken("01011112222")}`;
    const otherCookie = `${PHONE_SESSION_COOKIE_NAME}=${createPhoneSessionCookieToken("01055556666")}`;
    const adminCookie = `${ADMIN_COOKIE_NAME}=${createAdminCookieToken()}`;

    // 1) Friend redeems lowercase "dalto2027" -> +3 carrots
    const redeemRes = await postRedeemCoupon(
      new NextRequest("http://localhost:3000/api/coupons/redeem", {
        method: "POST",
        headers: { cookie: friendCookie, "content-type": "application/json" },
        body: JSON.stringify({ code: "dalto2027" }),
      })
    );
    expect(redeemRes.status).toBe(200);
    const redeemJson = await redeemRes.json();
    expect(redeemJson.creditedCoins).toBe(3);
    expect(redeemJson.wallet.coins).toBe(3);

    // 2) Friend submits first private review -> +1 carrot (total 4)
    const revRes = await postReview(
      new NextRequest("http://localhost:3000/api/reviews", {
        method: "POST",
        headers: { cookie: friendCookie, "content-type": "application/json" },
        body: JSON.stringify({
          authorName: "김지인",
          rating: 5,
          serviceTag: "2027 신년운세",
          content: "친구 쿠폰으로 봤는데 너무 정확해서 깜짝 놀랐어요!",
          marketingAgreed: true,
        }),
      })
    );
    expect(revRes.status).toBe(200);
    const revJson = await revRes.json();
    expect(revJson.rewardedCoins).toBe(1);
    expect(revJson.wallet.coins).toBe(4);

    // 3) Other user queries scope=mine -> sees 0 reviews (cannot see friend's private review!)
    const otherMineRes = await getReviews(
      new NextRequest("http://localhost:3000/api/reviews?scope=mine", {
        headers: { cookie: otherCookie },
      })
    );
    const otherMineJson = await otherMineRes.json();
    expect(otherMineJson.reviews).toHaveLength(0);

    // 4) Public featured feed has 0 items before admin toggles isFeatured ON
    const featuredBefore = await (
      await getReviews(
        new NextRequest("http://localhost:3000/api/reviews?scope=featured")
      )
    ).json();
    expect(featuredBefore.reviews).toHaveLength(0);

    // 5) Admin toggles review featured ON and adds polished excerpt
    const patchRevRes = await patchAdminReview(
      new NextRequest("http://localhost:3000/api/admin/reviews/rev_1", {
        method: "PATCH",
        headers: { cookie: adminCookie, "content-type": "application/json" },
        body: JSON.stringify({
          isFeatured: true,
          publicAuthor: "김**",
          publicExcerpt: "너무 정확해서 깜짝 놀랐어요!",
        }),
      }),
      { params: Promise.resolve({ id: "rev_1" }) }
    );
    expect(patchRevRes.status).toBe(200);

    // 6) Public featured feed now includes sanitized review with zero PII
    const featuredAfter = await (
      await getReviews(
        new NextRequest("http://localhost:3000/api/reviews?scope=featured")
      )
    ).json();
    expect(featuredAfter.reviews).toHaveLength(1);
    expect(featuredAfter.reviews[0].publicAuthor).toBe("김**");
    expect(JSON.stringify(featuredAfter)).not.toContain("01011112222");
    expect(JSON.stringify(featuredAfter)).not.toContain("김지인");

    // 7) Admin creates a new coupon VIP5, toggles DALTO2027 quantity & OFF, and sees who redeemed DALTO2027
    const addCouponRes = await postAdminCoupon(
      new NextRequest("http://localhost:3000/api/admin/coupons", {
        method: "POST",
        headers: { cookie: adminCookie, "content-type": "application/json" },
        body: JSON.stringify({
          code: "vip5",
          label: "단골 감사 쿠폰",
          rewardCoins: 5,
          maxUses: 10,
        }),
      })
    );
    expect(addCouponRes.status).toBe(201);

    const patchCouponRes = await patchAdminCoupon(
      new NextRequest("http://localhost:3000/api/admin/coupons/DALTO2027", {
        method: "PATCH",
        headers: { cookie: adminCookie, "content-type": "application/json" },
        body: JSON.stringify({ maxUses: 50, isActive: false }),
      }),
      { params: Promise.resolve({ code: "DALTO2027" }) }
    );
    expect(patchCouponRes.status).toBe(200);

    const listCouponsJson = await (
      await getAdminCoupons(
        new NextRequest("http://localhost:3000/api/admin/coupons", {
          headers: { cookie: adminCookie },
        })
      )
    ).json();
    const daltoCoupon = listCouponsJson.coupons.find(
      (c: { code: string }) => c.code === "DALTO2027"
    );
    expect(daltoCoupon.maxUses).toBe(50);
    expect(daltoCoupon.isActive).toBe(false);
    expect(daltoCoupon.redemptions).toHaveLength(1);
    expect(daltoCoupon.redemptions[0].userName).toBe("김지인");
    expect(daltoCoupon.redemptions[0].phoneFormatted).toBe("010-1111-2222");

    // Also admin manual review creation works
    const manualRevRes = await postAdminReview(
      new NextRequest("http://localhost:3000/api/admin/reviews", {
        method: "POST",
        headers: { cookie: adminCookie, "content-type": "application/json" },
        body: JSON.stringify({
          authorName: "카톡지인",
          publicAuthor: "박**",
          rating: 5,
          serviceTag: "연애·궁합",
          content: "카톡으로 보내준 정성스러운 후기입니다!",
          isFeatured: true,
        }),
      })
    );
    expect(manualRevRes.status).toBe(201);
  });
});
