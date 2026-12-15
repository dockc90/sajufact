import { afterEach, describe, expect, it, vi } from "vitest";
import { calculateRefundEstimate } from "@/lib/refund-policy";
import {
  computeCoinRollbackPatch,
  computeCoinSpendWithPromoFirst,
  getRefundableWalletCoins,
  getWalletPromoCoins,
  updateWalletFields,
} from "@/lib/wallet-db";

describe("promo_coins separation and refund protection", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("spends promo_coins before paid coins while preserving refundable paid coins", () => {
    const wallet = { coins: 6, promo_coins: 3 };
    const spent = computeCoinSpendWithPromoFirst(wallet, 2);

    expect(spent).toEqual({
      nextCoins: 4,
      nextPromoCoins: 1,
      spentPromoCoins: 2,
      spentPaidCoins: 0,
    });
    expect(
      getRefundableWalletCoins({
        coins: spent.nextCoins,
        promo_coins: spent.nextPromoCoins,
      })
    ).toBe(3);
  });

  it("Prevents refund inflation when paid coins are exhausted and user redeems coupon/review carrots", () => {
    // User bought pack_3 (2,970원, 3 paid coins), spent all 3, then got 4 free promo coins (+3 coupon, +1 review)
    const walletAfterPromo = { coins: 4, promo_coins: 4 };
    const refundableCoins = getRefundableWalletCoins(walletAfterPromo);
    expect(refundableCoins).toBe(0);

    const nowIso = new Date().toISOString();
    const estimate = calculateRefundEstimate({
      packId: "pack_3",
      paidAmount: 2970,
      totalCoins: 3,
      walletCoins: refundableCoins,
      paidAtIso: nowIso,
    });

    expect(estimate.eligible).toBe(false);
    expect(estimate.finalRefundAmount).toBe(0);
    expect(estimate.refundablePaidCoins).toBe(0);
  });

  it("restores both coins and promo_coins on spend rollback while clamping invariants", () => {
    const afterSpend = { coins: 2, promo_coins: 0 };
    const rollback = computeCoinRollbackPatch(afterSpend, 2, 1);

    expect(rollback).toEqual({
      coins: 4,
      promo_coins: 1,
    });

    expect(getWalletPromoCoins({ coins: 2, promo_coins: 9 })).toBe(2);
    expect(getRefundableWalletCoins({ coins: 2, promo_coins: null })).toBe(2);
  });

  it("retries updateWalletFields without promo_coins when target DB has not run migration yet", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    const calls: Array<Record<string, unknown>> = [];
    globalThis.fetch = vi.fn(async (_input, init) => {
      const parsed = JSON.parse(String(init?.body || "{}")) as Record<
        string,
        unknown
      >;
      calls.push(parsed);
      if ("promo_coins" in parsed) {
        return new Response(
          JSON.stringify({
            code: "PGRST204",
            message: "Could not find the 'promo_coins' column of 'saju_wallets'",
          }),
          { status: 400 }
        );
      }
      return new Response(
        JSON.stringify([
          {
            wallet_id: "wp_01012345678",
            user_name: "테스트",
            birth_date: "1995-03-10",
            gender: "female",
            calendar_type: "solar",
            birth_hour: "10",
            coins: 3,
            free_chat_tickets: 1,
            chat_follow_up_credits: 0,
            last_free_reset_key: "2026-12-15",
            unlocked_themes: [],
          },
        ]),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const updated = await updateWalletFields("wp_01012345678", {
      coins: 3,
      promo_coins: 0,
    });

    expect(updated?.coins).toBe(3);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toHaveProperty("promo_coins", 0);
    expect(calls[1]).not.toHaveProperty("promo_coins");
  });
});
