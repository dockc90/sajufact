import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatPromoReviewCaption,
  isValidCouponCode,
  maskReviewAuthorName,
  normalizeCouponCode,
  redeemCouponForWallet,
  sanitizeFeaturedReview,
  submitReviewWithReward,
  type ReviewDbRow,
} from "@/lib/reviews-coupons-db";
import type { WalletDbRow } from "@/lib/wallet-db";

describe("reviews-coupons-db helpers and transactional workflows", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("normalizes coupon codes case-insensitively and validates code format", () => {
    expect(normalizeCouponCode(" dalto2027 ")).toBe("DALTO2027");
    expect(normalizeCouponCode("friend-vip_1")).toBe("FRIEND-VIP_1");
    expect(isValidCouponCode("DALTO2027")).toBe(true);
    expect(isValidCouponCode("AB")).toBe(false);
    expect(isValidCouponCode("BAD CODE!")).toBe(false);
  });

  it("masks author names safely and strips all PII from featured reviews", () => {
    expect(maskReviewAuthorName("김민지")).toBe("김**");
    expect(maskReviewAuthorName("이도")).toBe("이*");
    expect(maskReviewAuthorName("J")).toBe("J**");
    expect(maskReviewAuthorName("")).toBe("달**");

    const row: ReviewDbRow = {
      id: "rev_1",
      wallet_id: "wp_01012345678",
      phone_digits: "01012345678",
      author_name: "김민지",
      public_author: "김**",
      rating: 5,
      service_tag: "연애·궁합",
      content: "소름 돋게 잘 맞아서 친구한테도 추천했어요!",
      public_excerpt: "소름 돋게 잘 맞아서 추천했어요!",
      marketing_agreed: true,
      reward_coins: 1,
      is_featured: true,
      featured_order: 0,
      admin_memo: "지인 1호 후기",
      created_at: "2026-12-15T06:00:00.000Z",
      updated_at: "2026-12-15T06:00:00.000Z",
    };

    const sanitized = sanitizeFeaturedReview(row);
    expect(sanitized).toEqual({
      id: "rev_1",
      publicAuthor: "김**",
      rating: 5,
      serviceTag: "연애·궁합",
      excerpt: "소름 돋게 잘 맞아서 추천했어요!",
      createdDate: "2026.12.15",
    });
    expect(JSON.stringify(sanitized)).not.toContain("01012345678");
    expect(JSON.stringify(sanitized)).not.toContain("김민지");
    expect(JSON.stringify(sanitized)).not.toContain("지인 1호 후기");

    const caption = formatPromoReviewCaption({
      rating: 5,
      serviceTag: "연애·궁합",
      publicAuthor: "김**",
      publicExcerpt: "소름 돋게 잘 맞아서 추천했어요!",
      content: row.content,
    });
    expect(caption).toContain("★★★★★");
    expect(caption).toContain("김**");
    expect(caption).not.toContain("~~");
    expect(caption).not.toContain("~");
  });

  it("grants +1 promo carrot only on first review and 0 on subsequent reviews", async () => {
    const wallets = new Map<string, WalletDbRow>();
    const reviews: ReviewDbRow[] = [];

    const baseWallet: WalletDbRow = {
      wallet_id: "wp_01099998888",
      phone_digits: "01099998888",
      user_name: "박서연",
      birth_date: "1994-07-12",
      gender: "female",
      calendar_type: "solar",
      birth_hour: "10",
      coins: 3,
      promo_coins: 3,
      review_reward_claimed: false,
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: "2026-12-15",
      unlocked_themes: [],
    };
    wallets.set(baseWallet.wallet_id, { ...baseWallet });

    // Simulate PostgREST fallback when RPC is unavailable (404)
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";

      if (url.includes("/rpc/submit_saju_review_with_reward")) {
        return new Response(JSON.stringify({ code: "PGRST202" }), { status: 404 });
      }

      if (url.includes("/rest/v1/saju_reviews") && method === "GET") {
        const rewardedOnly = url.includes("reward_coins=gt.0");
        const matched = reviews.filter(
          (r) =>
            r.wallet_id === "wp_01099998888" &&
            (!rewardedOnly || r.reward_coins > 0)
        );
        return new Response(JSON.stringify(matched), { status: 200 });
      }

      if (url.includes("/rest/v1/saju_reviews") && method === "POST") {
        const body = JSON.parse(String(init?.body || "{}"));
        if (
          body.reward_coins > 0 &&
          reviews.some(
            (r) => r.wallet_id === body.wallet_id && r.reward_coins > 0
          )
        ) {
          return new Response(JSON.stringify({ code: "23505" }), { status: 409 });
        }
        const inserted: ReviewDbRow = {
          id: `rev_${reviews.length + 1}`,
          ...body,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        reviews.push(inserted);
        return new Response(JSON.stringify([inserted]), { status: 201 });
      }

      if (url.includes("/rest/v1/saju_wallets") && method === "GET") {
        const w = wallets.get("wp_01099998888");
        return new Response(JSON.stringify(w ? [w] : []), { status: 200 });
      }

      if (url.includes("/rest/v1/saju_wallets") && method === "PATCH") {
        const body = JSON.parse(String(init?.body || "{}"));
        const cur = wallets.get("wp_01099998888")!;
        const next = { ...cur, ...body };
        wallets.set("wp_01099998888", next);
        return new Response(JSON.stringify([next]), { status: 200 });
      }

      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    const first = await submitReviewWithReward({
      wallet: wallets.get("wp_01099998888")!,
      authorName: "박서연",
      rating: 5,
      serviceTag: "2027 신년운세",
      content: "내년 흐름이 너무 구체적으로 나와서 큰 도움이 됐어요!",
      marketingAgreed: true,
    });

    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.rewardedCoins).toBe(1);
      expect(first.wallet.coins).toBe(4);
      expect(first.wallet.promoCoins).toBe(4);
      expect(first.wallet.reviewRewardClaimed).toBe(true);
    }

    const second = await submitReviewWithReward({
      wallet: wallets.get("wp_01099998888")!,
      authorName: "박서연",
      rating: 5,
      serviceTag: "연애·궁합",
      content: "궁합도 추가로 봤는데 성향 설명이 정말 정확해요!",
      marketingAgreed: true,
    });

    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.rewardedCoins).toBe(0);
      expect(second.wallet.coins).toBe(4);
    }
  });

  it("enforces coupon DALTO2027 active state, max_uses cap, and 1-per-user limit", async () => {
    let coupon = {
      code: "DALTO2027",
      label: "지인 초대 후기 이벤트 쿠폰",
      reward_coins: 3,
      max_uses: 1 as number | null,
      used_count: 0,
      is_active: true,
      expires_at: null as string | null,
      created_at: "2026-12-15T00:00:00.000Z",
      updated_at: "2026-12-15T00:00:00.000Z",
    };
    const redemptions: Array<{
      coupon_code: string;
      wallet_id: string;
      phone_digits: string;
    }> = [];
    const wallets = new Map<string, WalletDbRow>();

    const makeWallet = (phone: string, name: string): WalletDbRow => ({
      wallet_id: `wp_${phone}`,
      phone_digits: phone,
      user_name: name,
      birth_date: "1995-01-01",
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
    });

    const w1 = makeWallet("01011112222", "지인1");
    const w2 = makeWallet("01033334444", "지인2");
    wallets.set(w1.wallet_id, w1);
    wallets.set(w2.wallet_id, w2);

    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";

      if (url.includes("/rpc/redeem_saju_coupon")) {
        return new Response(JSON.stringify({ code: "PGRST202" }), { status: 404 });
      }

      if (url.includes("/rest/v1/saju_coupons") && method === "GET") {
        const match = url.includes("DALTO2027") ? [coupon] : [];
        return new Response(JSON.stringify(match), { status: 200 });
      }

      if (url.includes("/rest/v1/saju_coupons") && method === "PATCH") {
        const body = JSON.parse(String(init?.body || "{}"));
        coupon = { ...coupon, ...body };
        return new Response(JSON.stringify([coupon]), { status: 200 });
      }

      if (url.includes("/rest/v1/saju_coupon_redemptions") && method === "GET") {
        const matched = redemptions.filter((r) => url.includes(r.wallet_id) || url.includes(r.phone_digits));
        return new Response(JSON.stringify(matched), { status: 200 });
      }

      if (url.includes("/rest/v1/saju_coupon_redemptions") && method === "POST") {
        const body = JSON.parse(String(init?.body || "{}"));
        if (
          redemptions.some(
            (r) =>
              r.coupon_code === body.coupon_code &&
              (r.wallet_id === body.wallet_id || r.phone_digits === body.phone_digits)
          )
        ) {
          return new Response(JSON.stringify({ code: "23505" }), { status: 409 });
        }
        redemptions.push(body);
        return new Response(JSON.stringify([body]), { status: 201 });
      }

      if (url.includes("/rest/v1/saju_wallets") && method === "GET") {
        const found = Array.from(wallets.values()).filter((w) =>
          url.includes(w.wallet_id)
        );
        return new Response(JSON.stringify(found), { status: 200 });
      }

      if (url.includes("/rest/v1/saju_wallets") && method === "PATCH") {
        const body = JSON.parse(String(init?.body || "{}"));
        const target = Array.from(wallets.values()).find((w) =>
          url.includes(w.wallet_id)
        )!;
        const next = { ...target, ...body };
        wallets.set(next.wallet_id, next);
        return new Response(JSON.stringify([next]), { status: 200 });
      }

      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    // 1) Lowercase " dalto2027 " succeeds for friend 1 (+3 carrots)
    const r1 = await redeemCouponForWallet({
      wallet: wallets.get(w1.wallet_id)!,
      phoneDigits: "01011112222",
      rawCode: " dalto2027 ",
    });
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.creditedCoins).toBe(3);
      expect(r1.wallet.coins).toBe(3);
      expect(r1.wallet.promoCoins).toBe(3);
    }

    // 2) Same friend trying again -> already_redeemed
    const dup = await redeemCouponForWallet({
      wallet: wallets.get(w1.wallet_id)!,
      phoneDigits: "01011112222",
      rawCode: "DALTO2027",
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.reason).toBe("already_redeemed");
    }

    // 3) Friend 2 trying while max_uses === 1 -> exhausted
    const exhausted = await redeemCouponForWallet({
      wallet: wallets.get(w2.wallet_id)!,
      phoneDigits: "01033334444",
      rawCode: "dalto2027",
    });
    expect(exhausted.ok).toBe(false);
    if (!exhausted.ok) {
      expect(exhausted.reason).toBe("exhausted");
    }

    // 4) Admin increases max_uses to 5, then toggles OFF -> inactive
    coupon.max_uses = 5;
    coupon.is_active = false;
    const inactive = await redeemCouponForWallet({
      wallet: wallets.get(w2.wallet_id)!,
      phoneDigits: "01033334444",
      rawCode: "dalto2027",
    });
    expect(inactive.ok).toBe(false);
    if (!inactive.ok) {
      expect(inactive.reason).toBe("inactive");
    }

    // 5) Admin toggles ON -> friend 2 succeeds (+3 carrots)
    coupon.is_active = true;
    const r2 = await redeemCouponForWallet({
      wallet: wallets.get(w2.wallet_id)!,
      phoneDigits: "01033334444",
      rawCode: "dalto2027",
    });
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.creditedCoins).toBe(3);
      expect(r2.wallet.coins).toBe(3);
    }
  });
});
