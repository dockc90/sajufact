import { describe, expect, it } from "vitest";
import {
  CARROT_PACKAGES,
  buildGrobleCheckoutUrl,
} from "@/lib/carrot-packages";
import {
  buildGrobleAuditPayload,
  parseGrobleWebhookPayload,
  verifyGrobleWebhookSignature,
} from "@/lib/groble";
import { signGrobleBody } from "../helpers/http";

const SECRET = "test-groble-webhook-secret-2026-04-30";
const PREV_SECRET = "test-groble-webhook-secret-previous";

function makeOfficialCompletedPayload(overrides?: {
  sellerReference?: string;
  merchantUid?: string;
  pricing?: Record<string, unknown>;
  content?: Record<string, unknown>;
  buyer?: Record<string, unknown>;
}): Record<string, unknown> {
  return {
    id: "evt_371249a3a7ac4620a5265062",
    type: "payment.completed",
    version: "2026-04-30",
    occurredAt: "2026-12-08T07:17:44.568225766+09:00",
    data: {
      object: {
        merchantUid: overrides?.merchantUid ?? "2026120807172257282",
        sellerReference: overrides?.sellerReference ?? "chg_261208_5SBA4D",
        buyer: overrides?.buyer ?? {
          type: "MEMBER",
          displayName: "홍길동",
          email: "hong@example.com",
          phoneNumber: "010-9876-5432",
        },
        content: overrides?.content ?? {
          id: "cwhyev",
          type: "SERVICE",
          title: "달토사주 애착 달토 (당근 10+1개)",
          inputMode: "PAYMENT_WINDOW",
          paymentType: "ONE_TIME",
        },
        options: [
          {
            optionId: "YBHmqz",
            quantity: 1,
            subtotal: 9900,
            additionalOptions: [],
            unitOriginalPrice: 9900,
            unitDiscountedPrice: 9900,
          },
        ],
        payment: {
          purchasedAt: "2026-12-08T07:17:44.568225766+09:00",
        },
        pricing: overrides?.pricing ?? {
          currency: "KRW",
          originalAmount: 9900,
          finalAmount: 9900,
          couponDiscountAmount: 0,
          optionDiscountAmount: 0,
        },
        paymentMethod: {
          type: "CARD",
          cardName: "신한",
          maskedCardNumber: "54400448****4633",
        },
        questionAnswers: [{ question: "연락처", answer: "010-9876-5432" }],
      },
    },
  };
}

function makeOfficialRefundedPayload(overrides?: {
  merchantUid?: string;
  refund?: Record<string, unknown>;
  pricing?: Record<string, unknown>;
}): Record<string, unknown> {
  return {
    id: "evt_5ba6d1e9b0f44e7ab88b261b",
    type: "payment.refunded",
    version: "2026-04-30",
    occurredAt: "2026-12-08T07:31:37.831084769+09:00",
    data: {
      object: {
        merchantUid: overrides?.merchantUid ?? "2026120807172257282",
        // Groble official spec omits sellerReference on payment.refunded
        buyer: {
          type: "MEMBER",
          displayName: "홍길동",
          phoneNumber: "010-9876-5432",
        },
        refund: overrides?.refund ?? {
          amount: 9900,
          reason: "고객요청 (010-9876-5432)",
          currency: "KRW",
          refundedAt: "2026-12-08T07:31:37.831084769+09:00",
          cancelledBy: "SELLER",
          partialRefund: false,
        },
        content: {
          id: "cwhyev",
          type: "SERVICE",
          title: "달토사주 애착 달토 (당근 10+1개)",
          inputMode: "PAYMENT_WINDOW",
          paymentType: "ONE_TIME",
        },
        options: [
          {
            optionId: "YBHmqz",
            quantity: 1,
            subtotal: 9900,
            additionalOptions: [],
            unitOriginalPrice: 9900,
            unitDiscountedPrice: 9900,
          },
        ],
        payment: {
          purchasedAt: "2026-12-08T07:17:44.568226+09:00",
        },
        pricing: overrides?.pricing ?? {
          currency: "KRW",
          originalAmount: 9900,
          finalAmount: 9900,
          couponDiscountAmount: 0,
          optionDiscountAmount: 0,
        },
      },
    },
  };
}

describe("Groble webhook signature verification", () => {
  it("fails closed when GROBLE_WEBHOOK_SECRET is missing", () => {
    const res = verifyGrobleWebhookSignature(Buffer.from("{}"), {
      signature: "abc",
      signaturePrevious: null,
      timestamp: String(Math.floor(Date.now() / 1000)),
      idempotencyKey: null,
    });
    expect(res).toEqual({ valid: false, reason: "missing_secret" });
  });

  it("verifies valid HMAC-SHA256 signature and rejects 1-byte body tamper", () => {
    process.env.GROBLE_WEBHOOK_SECRET = SECRET;
    const nowMs = 1_796_700_000_000;
    const ts = String(Math.floor(nowMs / 1000));
    const raw = Buffer.from(JSON.stringify(makeOfficialCompletedPayload()), "utf8");
    const sig = signGrobleBody(raw, ts, SECRET);

    expect(
      verifyGrobleWebhookSignature(
        raw,
        { signature: sig, signaturePrevious: null, timestamp: ts, idempotencyKey: "k1" },
        nowMs
      )
    ).toEqual({ valid: true });

    const tampered = Buffer.from(raw);
    tampered[tampered.length - 2] = tampered[tampered.length - 2] ^ 1;
    expect(
      verifyGrobleWebhookSignature(
        tampered,
        { signature: sig, signaturePrevious: null, timestamp: ts, idempotencyKey: "k1" },
        nowMs
      )
    ).toEqual({ valid: false, reason: "invalid_signature" });
  });

  it("supports key rotation via GROBLE_WEBHOOK_SECRET_PREVIOUS and X-Groble-Signature-Previous", () => {
    process.env.GROBLE_WEBHOOK_SECRET = SECRET;
    process.env.GROBLE_WEBHOOK_SECRET_PREVIOUS = PREV_SECRET;
    const nowMs = 1_796_700_000_000;
    const ts = String(Math.floor(nowMs / 1000));
    const raw = Buffer.from('{"id":"evt_rot"}', "utf8");
    const sigPrev = signGrobleBody(raw, ts, PREV_SECRET);

    expect(
      verifyGrobleWebhookSignature(
        raw,
        {
          signature: "deadbeef".repeat(8),
          signaturePrevious: sigPrev,
          timestamp: ts,
          idempotencyKey: null,
        },
        nowMs
      )
    ).toEqual({ valid: true });
  });

  it("rejects timestamps outside ±300 seconds", () => {
    process.env.GROBLE_WEBHOOK_SECRET = SECRET;
    const nowMs = 1_796_700_000_000;
    const expiredTs = String(Math.floor(nowMs / 1000) - 301);
    const raw = Buffer.from("{}", "utf8");
    const sig = signGrobleBody(raw, expiredTs, SECRET);

    expect(
      verifyGrobleWebhookSignature(
        raw,
        { signature: sig, signaturePrevious: null, timestamp: expiredTs, idempotencyKey: null },
        nowMs
      )
    ).toEqual({ valid: false, reason: "expired_timestamp" });
  });
});

describe("Groble 2026-04-30 payload parser", () => {
  it("reads data.object.pricing.finalAmount as the authoritative paid amount and pricing.currency", () => {
    const parsed = parseGrobleWebhookPayload(makeOfficialCompletedPayload());
    expect(parsed.eventType).toBe("payment.completed");
    expect(parsed.merchantUid).toBe("2026120807172257282");
    expect(parsed.orderId).toBe("2026120807172257282");
    expect(parsed.sellerReference).toBe("chg_261208_5SBA4D");
    expect(parsed.amount).toBe(9900);
    expect(parsed.currency).toBe("KRW");
    expect(parsed.buyerName).toBe("홍길동");
    expect(parsed.buyerPhone).toBe("010-9876-5432");
  });

  it("prioritizes pricing.finalAmount over pricing.originalAmount and root amount on coupon discount", () => {
    const payload = makeOfficialCompletedPayload({
      pricing: {
        currency: "KRW",
        originalAmount: 9900,
        couponDiscountAmount: 9900,
        optionDiscountAmount: 0,
        finalAmount: 0,
      },
    });
    // Even if a conflicting root amount exists, pricing.finalAmount MUST win
    (payload.data as { object: Record<string, unknown> }).object.amount = 9900;

    const parsed = parseGrobleWebhookPayload(payload);
    expect(parsed.amount).toBe(0);
    expect(parsed.currency).toBe("KRW");
  });

  it("supports legacy comma-formatted amounts when pricing block is absent and never rounds up floats", () => {
    const legacy = parseGrobleWebhookPayload({
      id: "evt_legacy_1",
      type: "payment.completed",
      data: {
        object: {
          merchantUid: "m_legacy_1",
          sellerReference: "chg_261208_LEGACY",
          amount: "9,900",
        },
      },
    });
    expect(legacy.amount).toBe(9900);
    expect(legacy.currency).toBe("KRW");

    const fractional = parseGrobleWebhookPayload(
      makeOfficialCompletedPayload({
        pricing: { currency: "KRW", originalAmount: 9900, finalAmount: 9899.9 },
      })
    );
    expect(fractional.amount).toBe(9899);
  });

  it("never mistakes pricing.originalAmount for finalAmount when finalAmount is missing", () => {
    const parsed = parseGrobleWebhookPayload(
      makeOfficialCompletedPayload({
        pricing: {
          currency: "KRW",
          originalAmount: 9900,
        },
      })
    );
    expect(parsed.amount).toBeNull();
  });

  it("preserves negative amounts and non-KRW currencies for fail-closed validation", () => {
    const negativeNum = parseGrobleWebhookPayload(
      makeOfficialCompletedPayload({
        pricing: { currency: "KRW", originalAmount: 9900, finalAmount: -990 },
      })
    );
    expect(negativeNum.amount).toBe(-990);

    const negativeStr = parseGrobleWebhookPayload(
      makeOfficialCompletedPayload({
        pricing: { currency: "KRW", originalAmount: 9900, finalAmount: "-990" },
      })
    );
    expect(negativeStr.amount).toBe(-990);

    const usd = parseGrobleWebhookPayload(
      makeOfficialCompletedPayload({
        pricing: { currency: "USD", originalAmount: 9900, finalAmount: 9900 },
      })
    );
    expect(usd.currency).toBe("USD");

    const emptyCurrency = parseGrobleWebhookPayload(
      makeOfficialCompletedPayload({
        pricing: { currency: "", originalAmount: 9900, finalAmount: 9900 },
      })
    );
    expect(emptyCurrency.currency).toBe("");
  });

  it("parses payment.refunded without sellerReference using merchantUid and refund fields", () => {
    const parsed = parseGrobleWebhookPayload(makeOfficialRefundedPayload());
    expect(parsed.eventType).toBe("payment.refunded");
    expect(parsed.sellerReference).toBe("");
    expect(parsed.merchantUid).toBe("2026120807172257282");
    expect(parsed.orderId).toBe("2026120807172257282");
    expect(parsed.refundAmount).toBe(9900);
    expect(parsed.isPartialRefund).toBe(false);
    expect(parsed.currency).toBe("KRW");
  });

  it("builds a PII-free audit payload containing pricing, content, payment, and refund summaries", () => {
    const completedRaw = makeOfficialCompletedPayload();
    const completedEvt = parseGrobleWebhookPayload(completedRaw);
    const completedAudit = buildGrobleAuditPayload(completedRaw, completedEvt, {
      outcome: "credited",
      expectedAmount: 9900,
    });

    const completedJson = JSON.stringify(completedAudit);
    expect(completedAudit.pricing).toMatchObject({
      currency: "KRW",
      originalAmount: 9900,
      finalAmount: 9900,
      couponDiscountAmount: 0,
      optionDiscountAmount: 0,
    });
    expect(completedAudit.content).toMatchObject({
      id: "cwhyev",
      type: "SERVICE",
      title: "달토사주 애착 달토 (당근 10+1개)",
      inputMode: "PAYMENT_WINDOW",
      paymentType: "ONE_TIME",
    });
    expect(completedAudit.payment).toMatchObject({
      purchasedAt: "2026-12-08T07:17:44.568225766+09:00",
      methodType: "CARD",
      cardName: "신한",
    });
    expect(completedJson).not.toContain("홍길동");
    expect(completedJson).not.toContain("010-9876-5432");
    expect(completedJson).not.toContain("hong@example.com");
    expect(completedJson).not.toContain("54400448****4633");

    const refundedRaw = makeOfficialRefundedPayload();
    const refundedEvt = parseGrobleWebhookPayload(refundedRaw);
    const refundedAudit = buildGrobleAuditPayload(refundedRaw, refundedEvt, {
      outcome: "refunded",
    });
    const refundedJson = JSON.stringify(refundedAudit);
    expect(refundedAudit.refund).toMatchObject({
      amount: 9900,
      currency: "KRW",
      partialRefund: false,
      cancelledBy: "SELLER",
      hasReason: true,
    });
    expect(refundedJson).not.toContain("홍길동");
    expect(refundedJson).not.toContain("010-9876-5432");
  });
});

describe("All 5 DaltoSaju carrot packages checkout URLs", () => {
  it("appends ?ref=chg_... cleanly to all 5 package Groble URLs", () => {
    const slugs: Record<string, string> = {
      GROBLE_PAY_URL_PACK_1: "https://www.groble.im/payment/hrYVft",
      GROBLE_PAY_URL_PACK_3: "https://www.groble.im/payment/uzwedR",
      GROBLE_PAY_URL_PACK_5: "https://www.groble.im/payment/H98cMr",
      GROBLE_PAY_URL_PACK_10: "https://www.groble.im/payment/cwhyev",
      GROBLE_PAY_URL_PACK_30: "https://www.groble.im/payment/WdecvT",
    };
    for (const [k, v] of Object.entries(slugs)) {
      process.env[k] = v;
    }

    expect(CARROT_PACKAGES).toHaveLength(5);
    for (const pkg of CARROT_PACKAGES) {
      expect(pkg.baseCoins + pkg.bonusCoins).toBe(pkg.totalCoins);
      const refCode = `chg_261208_${pkg.id.toUpperCase()}`;
      const checkoutUrl = buildGrobleCheckoutUrl(pkg.id, refCode);
      expect(checkoutUrl).toBe(`${slugs[pkg.envKey]}?ref=${refCode}`);
    }
  });
});
