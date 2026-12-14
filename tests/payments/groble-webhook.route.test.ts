import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { CARROT_PACKAGES, type CarrotPackId } from "@/lib/carrot-packages";
import type { ChargeIntentDbRow, WalletDbRow } from "@/lib/wallet-db";
import { createSignedGrobleWebhookRequest, signGrobleBody } from "../helpers/http";

const walletDbMocks = vi.hoisted(() => ({
  creditWalletCoins: vi.fn(),
  deductWalletCoinsForRefund: vi.fn(),
  findChargeIntentByGrobleOrderId: vi.fn(),
  findChargeIntentByRef: vi.fn(),
  findWalletById: vi.fn(),
  hasProcessedGrobleEvent: vi.fn(),
  recordGrobleWebhookEvent: vi.fn(),
  updateChargeIntent: vi.fn(),
}));

vi.mock("@/lib/wallet-db", async () => {
  const actual = await vi.importActual<typeof import("@/lib/wallet-db")>("@/lib/wallet-db");
  return {
    ...actual,
    creditWalletCoins: walletDbMocks.creditWalletCoins,
    deductWalletCoinsForRefund: walletDbMocks.deductWalletCoinsForRefund,
    findChargeIntentByGrobleOrderId: walletDbMocks.findChargeIntentByGrobleOrderId,
    findChargeIntentByRef: walletDbMocks.findChargeIntentByRef,
    findWalletById: walletDbMocks.findWalletById,
    hasProcessedGrobleEvent: walletDbMocks.hasProcessedGrobleEvent,
    recordGrobleWebhookEvent: walletDbMocks.recordGrobleWebhookEvent,
    updateChargeIntent: walletDbMocks.updateChargeIntent,
  };
});

import { POST } from "@/app/api/webhooks/groble/route";

const SECRET = "test-groble-webhook-secret-prod-like";
const PREV_SECRET = "test-groble-webhook-secret-old-key";
const FORWARD_URL = "https://oneulbam-saju.com/api/payments/groble/webhook";

const GROBLE_SLUGS: Record<CarrotPackId, string> = {
  pack_1: "hrYVft",
  pack_3: "uzwedR",
  pack_5: "H98cMr",
  pack_10: "cwhyev",
  pack_30: "WdecvT",
};

function makeIntent(packId: CarrotPackId, overrides?: Partial<ChargeIntentDbRow>): ChargeIntentDbRow {
  const pkg = CARROT_PACKAGES.find((p) => p.id === packId)!;
  return {
    ref_code: `chg_261208_${packId.toUpperCase()}`,
    wallet_id: "wp_01012345678",
    phone_digits: "01012345678",
    pack_id: packId,
    expected_amount: pkg.price,
    expected_coins: pkg.totalCoins,
    status: "pending",
    groble_order_id: null,
    groble_event_id: null,
    groble_buyer_name: null,
    groble_buyer_phone: null,
    paid_amount: null,
    credited_coins: 0,
    refunded_amount: 0,
    refunded_coins: 0,
    raw_payload: {
      consent: {
        consented: true,
        policyVersion: "2026-12-07",
      },
    },
    created_at: "2026-12-08T01:00:00.000Z",
    completed_at: null,
    refunded_at: null,
    ...overrides,
  };
}

function makeWallet(coins: number): WalletDbRow {
  return {
    wallet_id: "wp_01012345678",
    user_name: "달토회원",
    birth_date: "1996-05-14",
    gender: "female",
    calendar_type: "solar",
    birth_hour: "unknown",
    coins,
    free_chat_tickets: 1,
    chat_follow_up_credits: 0,
    last_free_reset_key: "2026-12-08",
    unlocked_themes: [],
    phone_digits: "01012345678",
    keeper_phone: "010-1234-5678",
    pin_hash: null,
  };
}

function makeGrobleCompleted20260430(params: {
  packId: CarrotPackId;
  refCode: string;
  merchantUid: string;
  eventId?: string;
  pricing?: Record<string, unknown>;
}): Record<string, unknown> {
  const pkg = CARROT_PACKAGES.find((p) => p.id === params.packId)!;
  return {
    id: params.eventId ?? `evt_comp_${params.packId}`,
    type: "payment.completed",
    version: "2026-04-30",
    occurredAt: "2026-12-08T07:17:44.568225766+09:00",
    data: {
      object: {
        merchantUid: params.merchantUid,
        sellerReference: params.refCode,
        buyer: {
          type: "MEMBER",
          displayName: "홍길동",
          email: "hong@example.com",
          phoneNumber: "010-9876-5432",
        },
        content: {
          id: GROBLE_SLUGS[params.packId],
          type: "SERVICE",
          title: `달토사주 ${pkg.name}`,
          inputMode: "PAYMENT_WINDOW",
          paymentType: "ONE_TIME",
        },
        options: [
          {
            optionId: "opt_1",
            quantity: 1,
            subtotal: pkg.price,
            additionalOptions: [],
            unitOriginalPrice: pkg.price,
            unitDiscountedPrice: pkg.price,
          },
        ],
        payment: {
          purchasedAt: "2026-12-08T07:17:44.568225766+09:00",
        },
        pricing: params.pricing ?? {
          currency: "KRW",
          originalAmount: pkg.price,
          finalAmount: pkg.price,
          couponDiscountAmount: 0,
          optionDiscountAmount: 0,
        },
        paymentMethod: {
          type: "CARD",
          cardName: "신한",
          maskedCardNumber: "54400448****4633",
        },
        questionAnswers: [],
      },
    },
  };
}

function makeGrobleRefunded20260430(params: {
  packId: CarrotPackId;
  merchantUid: string;
  refundAmount: number;
  partialRefund: boolean;
  eventId?: string;
  currency?: string;
}): Record<string, unknown> {
  const pkg = CARROT_PACKAGES.find((p) => p.id === params.packId)!;
  return {
    id: params.eventId ?? `evt_ref_${params.packId}`,
    type: "payment.refunded",
    version: "2026-04-30",
    occurredAt: "2026-12-08T07:31:37.831084769+09:00",
    data: {
      object: {
        merchantUid: params.merchantUid,
        buyer: {
          type: "MEMBER",
          displayName: "홍길동",
          phoneNumber: "010-9876-5432",
        },
        refund: {
          amount: params.refundAmount,
          reason: "고객 변심 환불 요청",
          currency: params.currency ?? "KRW",
          refundedAt: "2026-12-08T07:31:37.831084769+09:00",
          cancelledBy: "SELLER",
          partialRefund: params.partialRefund,
        },
        content: {
          id: GROBLE_SLUGS[params.packId],
          type: "SERVICE",
          title: `달토사주 ${pkg.name}`,
          inputMode: "PAYMENT_WINDOW",
          paymentType: "ONE_TIME",
        },
        options: [
          {
            optionId: "opt_1",
            quantity: 1,
            subtotal: pkg.price,
            additionalOptions: [],
            unitOriginalPrice: pkg.price,
            unitDiscountedPrice: pkg.price,
          },
        ],
        payment: {
          purchasedAt: "2026-12-08T07:17:44.568226+09:00",
        },
        pricing: {
          currency: params.currency ?? "KRW",
          originalAmount: pkg.price,
          finalAmount: pkg.price,
          couponDiscountAmount: 0,
          optionDiscountAmount: 0,
        },
      },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.GROBLE_WEBHOOK_SECRET = SECRET;
  process.env.GROBLE_FORWARD_WEBHOOK_URL = "off";
  walletDbMocks.hasProcessedGrobleEvent.mockResolvedValue(false);
  walletDbMocks.findChargeIntentByRef.mockResolvedValue(null);
  walletDbMocks.findChargeIntentByGrobleOrderId.mockResolvedValue(null);
  walletDbMocks.recordGrobleWebhookEvent.mockResolvedValue(true);
  walletDbMocks.updateChargeIntent.mockResolvedValue(null);
  walletDbMocks.findWalletById.mockResolvedValue(makeWallet(0));
  walletDbMocks.creditWalletCoins.mockImplementation(async (_wid: string, delta: number) =>
    makeWallet(delta)
  );
  walletDbMocks.deductWalletCoinsForRefund.mockImplementation(
    async (_wid: string, coins: number) => ({
      wallet: makeWallet(0),
      actualDeducted: coins,
    })
  );
});

describe("POST /api/webhooks/groble — 2026-04-30 payment.completed across all 5 packages", () => {
  it.each(CARROT_PACKAGES)(
    "approves $id ($price KRW -> $totalCoins coins), saves merchantUid, and writes PII-free audit payload",
    async (pkg) => {
      const intent = makeIntent(pkg.id);
      const merchantUid = `202612080717_${pkg.id}`;
      walletDbMocks.findChargeIntentByRef.mockResolvedValue(intent);

      const payload = makeGrobleCompleted20260430({
        packId: pkg.id,
        refCode: intent.ref_code,
        merchantUid,
      });

      const req = createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: `idem_${pkg.id}`,
      });

      const res = await POST(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json).toMatchObject({
        ok: true,
        matched: true,
        refCode: intent.ref_code,
        creditedCoins: pkg.totalCoins,
        walletCoins: pkg.totalCoins,
      });

      expect(walletDbMocks.creditWalletCoins).toHaveBeenCalledTimes(1);
      expect(walletDbMocks.creditWalletCoins).toHaveBeenCalledWith(
        intent.wallet_id,
        pkg.totalCoins
      );

      expect(walletDbMocks.updateChargeIntent).toHaveBeenCalledWith(
        intent.ref_code,
        expect.objectContaining({
          status: "completed",
          groble_order_id: merchantUid,
          groble_buyer_name: "홍길동",
          groble_buyer_phone: "010-9876-5432",
          paid_amount: pkg.price,
          credited_coins: pkg.totalCoins,
        })
      );

      // Verify PII-free audit payload in groble_webhook_events & intent raw_payload
      const recordedEvent = walletDbMocks.recordGrobleWebhookEvent.mock.calls[0]?.[0];
      expect(recordedEvent).toBeDefined();
      const recordedStr = JSON.stringify(recordedEvent.payload);
      expect(recordedEvent.payload).toMatchObject({
        pricing: { currency: "KRW", originalAmount: pkg.price, finalAmount: pkg.price },
        content: { id: GROBLE_SLUGS[pkg.id], paymentType: "ONE_TIME" },
        payment: { methodType: "CARD", cardName: "신한" },
      });
      expect(recordedStr).not.toContain("홍길동");
      expect(recordedStr).not.toContain("010-9876-5432");
      expect(recordedStr).not.toContain("hong@example.com");
      expect(recordedStr).not.toContain("54400448****4633");

      const updatedRawPayload =
        walletDbMocks.updateChargeIntent.mock.calls[0]?.[1]?.raw_payload;
      const updatedRawStr = JSON.stringify(updatedRawPayload);
      expect(updatedRawPayload.consent).toEqual(intent.raw_payload?.consent);
      expect(updatedRawStr).not.toContain("홍길동");
      expect(updatedRawStr).not.toContain("010-9876-5432");
      expect(updatedRawStr).not.toContain("54400448****4633");
    }
  );
});

describe("POST /api/webhooks/groble — fail-closed amount & currency security guards", () => {
  it("blocks when pricing.finalAmount is missing even if pricing.originalAmount matches (amount_missing)", async () => {
    const intent = makeIntent("pack_10");
    walletDbMocks.findChargeIntentByRef.mockResolvedValue(intent);

    const payload = makeGrobleCompleted20260430({
      packId: "pack_10",
      refCode: intent.ref_code,
      merchantUid: "20261208_MISSING_FINAL",
      pricing: {
        currency: "KRW",
        originalAmount: 9900,
      },
    });

    const req = createSignedGrobleWebhookRequest(payload, {
      secret: SECRET,
      idempotencyKey: "idem_missing_final",
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json).toMatchObject({ ok: false, reason: "amount_missing" });
    expect(walletDbMocks.creditWalletCoins).not.toHaveBeenCalled();
    expect(walletDbMocks.updateChargeIntent).toHaveBeenCalledWith(
      intent.ref_code,
      expect.objectContaining({ status: "failed", paid_amount: null })
    );
  });

  it("blocks 0 KRW coupon payment (pricing.finalAmount: 0, originalAmount: 9900)", async () => {
    const intent = makeIntent("pack_10");
    walletDbMocks.findChargeIntentByRef.mockResolvedValue(intent);

    const payload = makeGrobleCompleted20260430({
      packId: "pack_10",
      refCode: intent.ref_code,
      merchantUid: "20261208_ZERO_COUPON",
      pricing: {
        currency: "KRW",
        originalAmount: 9900,
        couponDiscountAmount: 9900,
        optionDiscountAmount: 0,
        finalAmount: 0,
      },
    });

    const req = createSignedGrobleWebhookRequest(payload, {
      secret: SECRET,
      idempotencyKey: "idem_zero_coupon",
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json).toMatchObject({ ok: false, reason: "non_positive_amount" });
    expect(walletDbMocks.creditWalletCoins).not.toHaveBeenCalled();
  });

  it("blocks underpayment (e.g. pack_1 900 < 990 or pack_10 coupon 8900 < 9900)", async () => {
    const intent1 = makeIntent("pack_1");
    walletDbMocks.findChargeIntentByRef.mockResolvedValue(intent1);

    const payload1 = makeGrobleCompleted20260430({
      packId: "pack_1",
      refCode: intent1.ref_code,
      merchantUid: "20261208_UNDERPAY_PACK1",
      pricing: {
        currency: "KRW",
        originalAmount: 900,
        finalAmount: 900,
        couponDiscountAmount: 0,
        optionDiscountAmount: 0,
      },
    });

    const res1 = await POST(
      createSignedGrobleWebhookRequest(payload1, {
        secret: SECRET,
        idempotencyKey: "idem_underpay_pack1",
      })
    );
    expect(res1.status).toBe(422);
    expect(await res1.json()).toMatchObject({ ok: false, reason: "amount_mismatch" });
    expect(walletDbMocks.creditWalletCoins).not.toHaveBeenCalled();
  });

  it("blocks negative finalAmount", async () => {
    const intent = makeIntent("pack_3");
    walletDbMocks.findChargeIntentByRef.mockResolvedValue(intent);

    const payload = makeGrobleCompleted20260430({
      packId: "pack_3",
      refCode: intent.ref_code,
      merchantUid: "20261208_NEGATIVE",
      pricing: {
        currency: "KRW",
        originalAmount: 2970,
        finalAmount: -2970,
      },
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_negative",
      })
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ ok: false, reason: "non_positive_amount" });
    expect(walletDbMocks.creditWalletCoins).not.toHaveBeenCalled();
  });

  it("blocks non-KRW currency (currency !== 'KRW')", async () => {
    const intent = makeIntent("pack_10");
    walletDbMocks.findChargeIntentByRef.mockResolvedValue(intent);

    const payload = makeGrobleCompleted20260430({
      packId: "pack_10",
      refCode: intent.ref_code,
      merchantUid: "20261208_USD",
      pricing: {
        currency: "USD",
        originalAmount: 9900,
        finalAmount: 9900,
      },
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_usd",
      })
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ ok: false, reason: "invalid_currency" });
    expect(walletDbMocks.creditWalletCoins).not.toHaveBeenCalled();
  });

  it("returns 500 without marking completed if creditWalletCoins fails", async () => {
    const intent = makeIntent("pack_5");
    walletDbMocks.findChargeIntentByRef.mockResolvedValue(intent);
    walletDbMocks.creditWalletCoins.mockResolvedValue(null);

    const payload = makeGrobleCompleted20260430({
      packId: "pack_5",
      refCode: intent.ref_code,
      merchantUid: "20261208_CREDIT_FAIL",
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_credit_fail",
      })
    );
    expect(res.status).toBe(500);
    expect(walletDbMocks.updateChargeIntent).not.toHaveBeenCalled();
    expect(walletDbMocks.recordGrobleWebhookEvent).not.toHaveBeenCalled();
  });

  it("blocks duplicate replay via X-Groble-Idempotency-Key", async () => {
    const intent = makeIntent("pack_10");
    walletDbMocks.findChargeIntentByRef.mockResolvedValue(intent);
    walletDbMocks.hasProcessedGrobleEvent.mockResolvedValue(true);

    const payload = makeGrobleCompleted20260430({
      packId: "pack_10",
      refCode: intent.ref_code,
      merchantUid: "20261208_DUP",
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_dup_1",
      })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, duplicate: true });
    expect(walletDbMocks.creditWalletCoins).not.toHaveBeenCalled();
  });
});

describe("POST /api/webhooks/groble — payment.refunded & cancel_requested without sellerReference", () => {
  it("matches completed intent via merchantUid on payment.refunded (no sellerReference) and revokes full coins", async () => {
    const merchantUid = "2026120807172257282";
    const completedIntent = makeIntent("pack_10", {
      status: "completed",
      groble_order_id: merchantUid,
      paid_amount: 9900,
      credited_coins: 11,
      completed_at: "2026-12-08T01:05:00.000Z",
    });
    walletDbMocks.findChargeIntentByGrobleOrderId.mockResolvedValue(completedIntent);
    walletDbMocks.findWalletById.mockResolvedValue(makeWallet(11));

    const payload = makeGrobleRefunded20260430({
      packId: "pack_10",
      merchantUid,
      refundAmount: 9900,
      partialRefund: false,
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_refund_full",
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toMatchObject({
      ok: true,
      refunded: true,
      partialRefund: false,
      refundAmount: 9900,
      deductedCoins: 11,
      nextStatus: "refunded",
    });
    expect(walletDbMocks.findChargeIntentByGrobleOrderId).toHaveBeenCalledWith(merchantUid);
    expect(walletDbMocks.deductWalletCoinsForRefund).toHaveBeenCalledWith(
      completedIntent.wallet_id,
      11
    );

    const recorded = walletDbMocks.recordGrobleWebhookEvent.mock.calls[0]?.[0];
    expect(recorded.payload).toMatchObject({
      refund: { amount: 9900, currency: "KRW", partialRefund: false, cancelledBy: "SELLER" },
    });
    expect(JSON.stringify(recorded.payload)).not.toContain("홍길동");
    expect(JSON.stringify(recorded.payload)).not.toContain("010-9876-5432");
  });

  it("matches partial payment.refunded without sellerReference via merchantUid and deducts only partial coins", async () => {
    const merchantUid = "20261208_PARTIAL_REF";
    const completedIntent = makeIntent("pack_10", {
      status: "completed",
      groble_order_id: merchantUid,
      paid_amount: 9900,
      credited_coins: 11,
      completed_at: "2026-12-08T01:05:00.000Z",
    });
    walletDbMocks.findChargeIntentByGrobleOrderId.mockResolvedValue(completedIntent);
    walletDbMocks.findWalletById.mockResolvedValue(makeWallet(4));

    const payload = makeGrobleRefunded20260430({
      packId: "pack_10",
      merchantUid,
      refundAmount: 2673,
      partialRefund: true,
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_refund_partial",
      })
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    // pack_10 (10 paid + 1 bonus), wallet has 4 remaining (3 paid + 1 bonus) -> 2,673 KRW refund reclaims 3 paid + 1 bonus = 4 coins
    expect(json).toMatchObject({
      ok: true,
      refunded: true,
      partialRefund: true,
      refundAmount: 2673,
      deductedCoins: 4,
      nextStatus: "partial_refunded",
    });
    expect(walletDbMocks.deductWalletCoinsForRefund).toHaveBeenCalledWith(
      completedIntent.wallet_id,
      4
    );
  });

  it("blocks invalid refund currency or negative refund amount fail-closed", async () => {
    const merchantUid = "20261208_BAD_REFUND";
    const completedIntent = makeIntent("pack_10", {
      status: "completed",
      groble_order_id: merchantUid,
      paid_amount: 9900,
      credited_coins: 11,
    });
    walletDbMocks.findChargeIntentByGrobleOrderId.mockResolvedValue(completedIntent);

    const negRes = await POST(
      createSignedGrobleWebhookRequest(
        makeGrobleRefunded20260430({
          packId: "pack_10",
          merchantUid,
          refundAmount: -500,
          partialRefund: false,
        }),
        { secret: SECRET, idempotencyKey: "idem_neg_refund" }
      )
    );
    expect(negRes.status).toBe(422);
    expect(await negRes.json()).toMatchObject({ ok: false, reason: "non_positive_amount" });
    expect(walletDbMocks.deductWalletCoinsForRefund).not.toHaveBeenCalled();

    const usdRes = await POST(
      createSignedGrobleWebhookRequest(
        makeGrobleRefunded20260430({
          packId: "pack_10",
          merchantUid,
          refundAmount: 9900,
          partialRefund: false,
          currency: "USD",
        }),
        { secret: SECRET, idempotencyKey: "idem_usd_refund" }
      )
    );
    expect(usdRes.status).toBe(422);
    expect(await usdRes.json()).toMatchObject({ ok: false, reason: "invalid_currency" });
    expect(walletDbMocks.deductWalletCoinsForRefund).not.toHaveBeenCalled();
  });

  it("prevents double-deduction when adminPreReclaim already reclaimed coins", async () => {
    const merchantUid = "20261208_PRERECLAIM";
    const completedIntent = makeIntent("pack_10", {
      status: "completed",
      groble_order_id: merchantUid,
      paid_amount: 9900,
      credited_coins: 11,
      raw_payload: {
        consent: { consented: true },
        adminPreReclaim: {
          reclaimedAt: "2026-12-08T02:00:00.000Z",
          requestedCoins: 11,
          actualDeductedCoins: 11,
          walletCoinsBefore: 11,
          walletCoinsAfter: 0,
          confirmedRefundAmount: 9900,
          refundKind: "full",
          feeApplied: false,
          feeAmount: 0,
          reclaimedPaidCoins: 10,
          reclaimedBonusCoins: 1,
          grobleWebhookMatched: false,
        },
      },
    });
    walletDbMocks.findChargeIntentByGrobleOrderId.mockResolvedValue(completedIntent);
    walletDbMocks.findWalletById.mockResolvedValue(makeWallet(0));

    const payload = makeGrobleRefunded20260430({
      packId: "pack_10",
      merchantUid,
      refundAmount: 9900,
      partialRefund: false,
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_prereclaim",
      })
    );
    expect(res.status).toBe(200);
    expect(walletDbMocks.deductWalletCoinsForRefund).toHaveBeenCalledWith(
      completedIntent.wallet_id,
      0
    );
  });

  it("matches payment.cancel_requested without sellerReference via merchantUid", async () => {
    const merchantUid = "20261208_CANCEL_REQ";
    const completedIntent = makeIntent("pack_5", {
      status: "completed",
      groble_order_id: merchantUid,
      paid_amount: 4950,
      credited_coins: 5,
    });
    walletDbMocks.findChargeIntentByGrobleOrderId.mockResolvedValue(completedIntent);

    const payload = {
      id: "evt_cancel_req_1",
      type: "payment.cancel_requested",
      version: "2026-04-30",
      occurredAt: "2026-12-08T08:00:00+09:00",
      data: {
        object: {
          merchantUid,
          buyer: { displayName: "홍길동", phoneNumber: "010-9876-5432" },
          cancel: { reason: "단순 변심" },
          pricing: { currency: "KRW", originalAmount: 4950, finalAmount: 4950 },
        },
      },
    };

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_cancel_req_1",
      })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      cancelRequested: true,
      refCode: completedIntent.ref_code,
    });
  });
});

describe("POST /api/webhooks/groble — secondary service forwarding (oneulbam-saju.com)", () => {
  it("forwards obs_ payment.completed immediately with ZERO Dalto DB lookups, exact raw bytes, and all X-Groble-* headers", async () => {
    process.env.GROBLE_FORWARD_WEBHOOK_URL = FORWARD_URL;
    process.env.GROBLE_WEBHOOK_SECRET_PREVIOUS = PREV_SECRET;

    // Non-canonical whitespace raw JSON to prove byte-for-byte forwarding (no re-serialization!)
    const rawBodyString =
      '{  "id": "evt_obs_1",  "type": "payment.completed",  "version": "2026-04-30",  "data": { "object": { "merchantUid": "obs_m_1", "sellerReference": "obs_261208_ABC123", "pricing": { "currency": "KRW", "originalAmount": 19900, "finalAmount": 19900 } } }  }';
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = signGrobleBody(rawBodyString, ts, SECRET);
    const sigPrev = signGrobleBody(rawBodyString, ts, PREV_SECRET);
    const idemKey = "idem_obs_forward_1";

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost/api/webhooks/groble", {
      method: "POST",
      headers: {
        "content-type": "application/json; charset=utf-8",
        "x-groble-signature": sig,
        "x-groble-signature-previous": sigPrev,
        "x-groble-timestamp": ts,
        "x-groble-idempotency-key": idemKey,
        "x-groble-event": "payment.completed",
      },
      body: rawBodyString,
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ ok: true, forwarded: true, downstreamStatus: 200 });

    // Must NOT hit DaltoSaju DB when sellerReference is explicitly foreign (obs_)
    expect(walletDbMocks.findChargeIntentByRef).not.toHaveBeenCalled();
    expect(walletDbMocks.findChargeIntentByGrobleOrderId).not.toHaveBeenCalled();
    expect(walletDbMocks.recordGrobleWebhookEvent).not.toHaveBeenCalled();

    // Verify exact forwarding call
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [targetUrl, init] = fetchMock.mock.calls[0];
    expect(targetUrl).toBe(FORWARD_URL);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "content-type": "application/json; charset=utf-8",
      "x-dalto-forwarded": "1",
      "x-groble-signature": sig,
      "x-groble-signature-previous": sigPrev,
      "x-groble-timestamp": ts,
      "x-groble-idempotency-key": idemKey,
      "x-groble-event": "payment.completed",
    });

    // Exact raw bytes match (100% identical including non-canonical spaces!)
    const forwardedBytes = Buffer.from(init.body as Uint8Array);
    expect(forwardedBytes.equals(Buffer.from(rawBodyString, "utf8"))).toBe(true);
  });

  it("forwards foreign payment.refunded (no sellerReference, not in Dalto DB) and propagates downstream 502 on error", async () => {
    process.env.GROBLE_FORWARD_WEBHOOK_URL = FORWARD_URL;
    walletDbMocks.findChargeIntentByGrobleOrderId.mockResolvedValue(null);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response("upstream error", { status: 500 })
    );
    vi.stubGlobal("fetch", fetchMock);

    const payload = makeGrobleRefunded20260430({
      packId: "pack_10",
      merchantUid: "obs_foreign_merchant_999",
      refundAmount: 19900,
      partialRefund: false,
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_obs_refund_fail",
      })
    );

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      ok: false,
      forwarded: true,
      downstreamStatus: 500,
    });
    expect(walletDbMocks.findChargeIntentByGrobleOrderId).toHaveBeenCalledWith(
      "obs_foreign_merchant_999"
    );
    expect(walletDbMocks.recordGrobleWebhookEvent).not.toHaveBeenCalled();
  });

  it("returns 502 cleanly when secondary forward aborts due to timeout", async () => {
    process.env.GROBLE_FORWARD_WEBHOOK_URL = FORWARD_URL;
    const abortErr = Object.assign(new Error("The operation was aborted"), {
      name: "AbortError",
    });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortErr));

    const payload = makeGrobleCompleted20260430({
      packId: "pack_10",
      refCode: "obs_timeout_order",
      merchantUid: "obs_timeout_m1",
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        idempotencyKey: "idem_obs_timeout",
      })
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      ok: false,
      forwarded: true,
      downstreamStatus: 502,
    });
    expect(walletDbMocks.recordGrobleWebhookEvent).not.toHaveBeenCalled();
  });

  it("never emits buyer PII to console audit logs on payment completion or block", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const intent = makeIntent("pack_10");
    walletDbMocks.findChargeIntentByRef.mockResolvedValue(intent);

    const okPayload = makeGrobleCompleted20260430({
      packId: "pack_10",
      refCode: intent.ref_code,
      merchantUid: "20261208_LOG_OK",
    });
    await POST(
      createSignedGrobleWebhookRequest(okPayload, {
        secret: SECRET,
        idempotencyKey: "idem_log_ok",
      })
    );

    const badPayload = makeGrobleCompleted20260430({
      packId: "pack_10",
      refCode: intent.ref_code,
      merchantUid: "20261208_LOG_BAD",
      pricing: { currency: "KRW", originalAmount: 9900, finalAmount: 0 },
    });
    await POST(
      createSignedGrobleWebhookRequest(badPayload, {
        secret: SECRET,
        idempotencyKey: "idem_log_bad",
      })
    );

    const allLogs = [
      ...infoSpy.mock.calls.flat(),
      ...errSpy.mock.calls.flat(),
    ].join(" ");
    expect(allLogs).toContain('"pricing"');
    expect(allLogs).toContain('"content"');
    expect(allLogs).toContain('"payment"');
    expect(allLogs).not.toContain("홍길동");
    expect(allLogs).not.toContain("010-9876-5432");
    expect(allLogs).not.toContain("hong@example.com");
    expect(allLogs).not.toContain("54400448****4633");
  });

  it("does not re-forward when x-dalto-forwarded: 1 header is already set", async () => {
    process.env.GROBLE_FORWARD_WEBHOOK_URL = FORWARD_URL;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const payload = makeGrobleCompleted20260430({
      packId: "pack_10",
      refCode: "obs_loop_guard",
      merchantUid: "obs_loop_m1",
    });

    const res = await POST(
      createSignedGrobleWebhookRequest(payload, {
        secret: SECRET,
        headers: { "x-dalto-forwarded": "1" },
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      matched: false,
      reason: "intent_not_found",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("routes simyarx.kr payment.completed (ord_...) and payment.refunded (contentId qf5XSP) directly to simyarx.kr without hitting Dalto DB", async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    // 1) payment.completed with ord_ sellerReference
    const compPayload = makeGrobleCompleted20260430({
      packId: "pack_3",
      refCode: "ord_mlxyz_12345abcde",
      merchantUid: "simya_m_001",
    });
    const res1 = await POST(
      createSignedGrobleWebhookRequest(compPayload, {
        secret: SECRET,
        idempotencyKey: "idem_simya_comp_1",
      })
    );
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({ ok: true, forwarded: true, downstreamStatus: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://simyarx.kr/api/webhooks/groble");

    // 2) payment.refunded with no sellerReference, identified by Groble content.id (qf5XSP)
    const refundPayload = makeGrobleRefunded20260430({
      packId: "pack_3",
      merchantUid: "simya_m_001",
      refundAmount: 2900,
      partialRefund: false,
    });
    ((refundPayload.data as Record<string, unknown>).object as Record<string, unknown>).content = {
      id: "qf5XSP",
      type: "SERVICE",
      title: "[심야고민약국] 5알 집중 처방팩 (5회·41%할인)",
      inputMode: "PAYMENT_WINDOW",
      paymentType: "ONE_TIME",
    };

    const res2 = await POST(
      createSignedGrobleWebhookRequest(refundPayload, {
        secret: SECRET,
        idempotencyKey: "idem_simya_refund_1",
      })
    );
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({ ok: true, forwarded: true, downstreamStatus: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe("https://simyarx.kr/api/webhooks/groble");
    expect(walletDbMocks.findChargeIntentByRef).not.toHaveBeenCalled();
    expect(walletDbMocks.findChargeIntentByGrobleOrderId).not.toHaveBeenCalled();
  });
});
