import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_COOKIE_NAME, createAdminCookieToken } from "@/lib/admin-auth";
import { createPhoneSessionCookieToken, PHONE_SESSION_COOKIE_NAME } from "@/lib/phone-session";
import { deductWalletCoinsForRefund, type WalletDbRow } from "@/lib/wallet-db";
import {
  listFeaturedReviews,
  redeemCouponForWallet,
  updateAdminReview,
} from "@/lib/reviews-coupons-db";
import { POST as postReclaimCarrots } from "@/app/api/admin/refunds/[id]/reclaim-carrots/route";
import { PATCH as patchAdminWallet } from "@/app/api/admin/wallets/route";
import { POST as postWalletSpend } from "@/app/api/wallet/spend/route";

describe("Code review regression fixes (Critical & Important findings)", () => {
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

  it("Critical #1: blocks Step 2 admin reclaim-carrots from treating free promo_coins as refundable paid carrots", async () => {
    const adminCookie = `${ADMIN_COOKIE_NAME}=${createAdminCookieToken()}`;
    const walletRow: WalletDbRow = {
      wallet_id: "wp_01077778888",
      phone_digits: "01077778888",
      user_name: "테스트유저",
      birth_date: "1995-03-03",
      gender: "female",
      calendar_type: "solar",
      birth_hour: "10",
      coins: 3,
      promo_coins: 3, // all 3 paid coins were spent; remaining 3 are free promo carrots!
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: "2026-12-15",
      unlocked_themes: ["ord_1", "ord_2", "ord_3"],
    };

    let walletPatched = false;
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";
      if (url.includes("/rest/v1/saju_inquiries") && method === "GET") {
        return new Response(
          JSON.stringify([
            {
              id: "inq_refund_1",
              type: "refund",
              title: "환불 요청",
              content: "[충전 참조] chg_test_pack3 | [지갑 ID] wp_01077778888",
              status: "접수 완료",
              selected_report_labels: [],
              created_at: new Date().toISOString(),
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes("/rest/v1/carrot_charge_intents") && method === "GET") {
        return new Response(
          JSON.stringify([
            {
              ref_code: "chg_test_pack3",
              wallet_id: "wp_01077778888",
              phone_digits: "01077778888",
              pack_id: "pack_3",
              expected_amount: 2970,
              expected_coins: 3,
              paid_amount: 2970,
              credited_coins: 3,
              refunded_amount: 0,
              refunded_coins: 0,
              status: "completed",
              created_at: new Date().toISOString(),
              completed_at: new Date().toISOString(),
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes("/rest/v1/saju_wallets")) {
        if (method === "PATCH") walletPatched = true;
        return new Response(JSON.stringify([walletRow]), { status: 200 });
      }
      if (url.includes("/rest/v1/admin_audit_logs")) {
        return new Response("[]", { status: 201 });
      }
      return new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;

    const res = await postReclaimCarrots(
      new NextRequest(
        "http://localhost:3000/api/admin/refunds/inq_refund_1/reclaim-carrots",
        {
          method: "POST",
          headers: { cookie: adminCookie, "content-type": "application/json" },
          body: JSON.stringify({ coinsToReclaim: 3, refCode: "chg_test_pack3" }),
        }
      ),
      { params: Promise.resolve({ id: "inq_refund_1" }) }
    );

    expect(res.status).toBe(400);
    expect(walletPatched).toBe(false);
  });

  it("Critical #2: shields promo_coins inside deductWalletCoinsForRefund so paid order refunds never wipe out free carrots", async () => {
    let storedWallet: WalletDbRow = {
      wallet_id: "wp_01012341234",
      phone_digits: "01012341234",
      user_name: "쿠폰보유자",
      birth_date: "1996-01-01",
      gender: "female",
      calendar_type: "solar",
      birth_hour: "10",
      coins: 4, // 1 paid + 3 promo
      promo_coins: 3,
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: "2026-12-15",
      unlocked_themes: [],
    };

    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";
      if (url.includes("/rest/v1/saju_wallets") && method === "GET") {
        return new Response(JSON.stringify([storedWallet]), { status: 200 });
      }
      if (url.includes("/rest/v1/saju_wallets") && method === "PATCH") {
        const body = JSON.parse(String(init?.body || "{}"));
        storedWallet = { ...storedWallet, ...body };
        return new Response(JSON.stringify([storedWallet]), { status: 200 });
      }
      return new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;

    const { wallet, actualDeducted } = await deductWalletCoinsForRefund(
      "wp_01012341234",
      3
    );

    expect(actualDeducted).toBe(1);
    expect(wallet?.coins).toBe(3);
    expect(wallet?.promo_coins).toBe(3);
  });

  it("Important #3: clamps promo_coins <= coins when admin adjusts wallet balance in PATCH /api/admin/wallets", async () => {
    const adminCookie = `${ADMIN_COOKIE_NAME}=${createAdminCookieToken()}`;
    let stored = {
      wallet_id: "wp_01022223333",
      phone_digits: "01022223333",
      user_name: "조정대상",
      gender: "female",
      birth_date: "1994-04-04",
      calendar_type: "solar",
      birth_hour: "10",
      coins: 3,
      promo_coins: 3,
      free_chat_tickets: 1,
      unlocked_themes: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";
      if (url.includes("/rest/v1/saju_wallets") && method === "GET") {
        return new Response(JSON.stringify([stored]), { status: 200 });
      }
      if (url.includes("/rest/v1/saju_wallets") && method === "PATCH") {
        const body = JSON.parse(String(init?.body || "{}"));
        stored = { ...stored, ...body };
        return new Response(JSON.stringify([stored]), { status: 200 });
      }
      if (url.includes("/rest/v1/admin_audit_logs")) {
        return new Response("[]", { status: 201 });
      }
      return new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;

    const res = await patchAdminWallet(
      new NextRequest("http://localhost:3000/api/admin/wallets", {
        method: "PATCH",
        headers: { cookie: adminCookie, "content-type": "application/json" },
        body: JSON.stringify({ walletId: "wp_01022223333", coinDelta: -2 }),
      })
    );
    expect(res.status).toBe(200);
    expect(stored.coins).toBe(1);
    expect(stored.promo_coins).toBe(1);
  });

  it("Important #4: prevents featuring reviews where marketing_agreed is false", async () => {
    const unconsentedRow = {
      id: "rev_no_consent",
      wallet_id: "wp_01088889999",
      author_name: "비동의자",
      public_author: "비**",
      rating: 5,
      service_tag: "종합 사주",
      content: "개인 기록용으로만 남긴 후기입니다.",
      marketing_agreed: false,
      reward_coins: 1,
      is_featured: true,
      featured_order: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";
      if (url.includes("/rest/v1/saju_reviews") && method === "GET") {
        if (url.includes("marketing_agreed=eq.true")) {
          return new Response("[]", { status: 200 });
        }
        return new Response(JSON.stringify([unconsentedRow]), { status: 200 });
      }
      if (url.includes("/rest/v1/saju_reviews") && method === "PATCH") {
        return new Response(JSON.stringify([unconsentedRow]), { status: 200 });
      }
      return new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;

    const featured = await listFeaturedReviews();
    expect(featured.items).toHaveLength(0);

    const toggleRes = await updateAdminReview("rev_no_consent", {
      isFeatured: true,
    });
    expect(toggleRes.ok).toBe(false);
  });

  it("Important #5: does not fall through when coupon RPC returns 500 and aborts fallback if CAS count update loses race", async () => {
    const wallet: WalletDbRow = {
      wallet_id: "wp_01044445555",
      phone_digits: "01044445555",
      user_name: "레이스유저",
      birth_date: "1995-01-01",
      gender: "female",
      calendar_type: "solar",
      birth_hour: "10",
      coins: 0,
      promo_coins: 0,
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: "2026-12-15",
      unlocked_themes: [],
    };

    // Case A: RPC returns 500 -> must NOT fall back to PostgREST
    let restCalled = false;
    globalThis.fetch = vi.fn(async (input) => {
      const url = String(input);
      if (url.includes("/rpc/redeem_saju_coupon")) {
        return new Response(JSON.stringify({ message: "db error" }), {
          status: 500,
        });
      }
      restCalled = true;
      return new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;

    const rpcFail = await redeemCouponForWallet({
      wallet,
      phoneDigits: "01044445555",
      rawCode: "DALTO2027",
    });
    expect(rpcFail.ok).toBe(false);
    expect(restCalled).toBe(false);

    // Case B: RPC 404 fallback, but CAS PATCH on saju_coupons returns [] (lost concurrent max_uses race)
    let walletCredited = false;
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";
      if (url.includes("/rpc/redeem_saju_coupon")) {
        return new Response(JSON.stringify({ code: "PGRST202" }), {
          status: 404,
        });
      }
      if (url.includes("/rest/v1/saju_coupons") && method === "GET") {
        return new Response(
          JSON.stringify([
            {
              code: "DALTO2027",
              label: "지인 쿠폰",
              reward_coins: 3,
              max_uses: 1,
              used_count: 0,
              is_active: true,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes("/rest/v1/saju_coupon_redemptions") && method === "GET") {
        return new Response("[]", { status: 200 });
      }
      if (url.includes("/rest/v1/saju_coupons") && method === "PATCH") {
        // Simulate 0 rows updated because concurrent user took the last slot
        return new Response("[]", { status: 200 });
      }
      if (url.includes("/rest/v1/saju_wallets") && method === "PATCH") {
        walletCredited = true;
        return new Response(JSON.stringify([wallet]), { status: 200 });
      }
      return new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;

    const casFail = await redeemCouponForWallet({
      wallet,
      phoneDigits: "01044445555",
      rawCode: "DALTO2027",
    });
    expect(casFail.ok).toBe(false);
    expect(walletCredited).toBe(false);
  });

  it("Important #6: rolls back deducted coins and promo_coins inside /api/wallet/spend catch block on unexpected exception", async () => {
    const cookie = `${PHONE_SESSION_COOKIE_NAME}=${createPhoneSessionCookieToken("01066667777")}`;
    let storedWallet: WalletDbRow = {
      wallet_id: "wp_01066667777",
      phone_digits: "01066667777",
      user_name: "예외롤백",
      birth_date: "1993-08-08",
      gender: "female",
      calendar_type: "solar",
      birth_hour: "10",
      coins: 3,
      promo_coins: 2,
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: "2026-12-15",
      unlocked_themes: [],
    };

    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";
      if (url.includes("/rest/v1/saju_wallets") && method === "GET") {
        return new Response(JSON.stringify([storedWallet]), { status: 200 });
      }
      if (url.includes("/rest/v1/saju_wallets") && method === "PATCH") {
        const body = JSON.parse(String(init?.body || "{}"));
        storedWallet = { ...storedWallet, ...body };
        return new Response(JSON.stringify([storedWallet]), { status: 200 });
      }
      if (url.includes("/rest/v1/saju_reports") && method === "POST") {
        // Return malformed JSON so response.json() throws an unexpected exception inside try!
        return new Response("<<<NOT_JSON>>>", { status: 201 });
      }
      return new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;

    const res = await postWalletSpend(
      new NextRequest("http://localhost:3000/api/wallet/spend", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          action: "unlock_report",
          unlockKey: "unlock_test_1",
          input: {
            name: "예외롤백",
            gender: "female",
            birthDate: "1993-08-08",
            calendarType: "solar",
            birthHour: "10",
            menu: "newyear",
          },
        }),
      })
    );

    expect(res.status).toBe(500);
    expect(storedWallet.coins).toBe(3);
    expect(storedWallet.promo_coins).toBe(2);
  });
});
