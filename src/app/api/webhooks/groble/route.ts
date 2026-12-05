import { NextRequest, NextResponse } from "next/server";
import {
  parseGrobleWebhookPayload,
  verifyGrobleWebhookSignature,
} from "@/lib/groble";
import { getSupabaseConfig } from "@/lib/order-db";
import {
  creditWalletCoins,
  deductWalletCoinsForRefund,
  findChargeIntentByGrobleOrderId,
  findChargeIntentByRef,
  hasProcessedGrobleEvent,
  recordGrobleWebhookEvent,
  updateChargeIntent,
} from "@/lib/wallet-db";

async function recordPaymentToAnalyticsTable(params: {
  refCode: string;
  grobleOrderId: string;
  packId: string;
  amount: number;
  status: "paid" | "refunded";
}) {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return;

  const merchantUid = params.grobleOrderId || `groble-${params.refCode}`;

  if (params.status === "refunded") {
    await fetch(
      `${supabaseUrl}/rest/v1/saju_payments?merchant_uid=eq.${encodeURIComponent(merchantUid)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ status: "refunded" }),
        cache: "no-store",
      }
    ).catch(() => {});
    return;
  }

  await fetch(`${supabaseUrl}/rest/v1/saju_payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      report_id: params.refCode,
      merchant_uid: merchantUid,
      plan: params.packId,
      amount: params.amount,
      pay_method: "groble",
      status: "paid",
    }),
    cache: "no-store",
  }).catch(() => {});
}

export async function GET() {
  return NextResponse.json(
    { ok: false, error: "Method Not Allowed" },
    { status: 405 }
  );
}

/**
 * 그로블(Groble) Pro 웹훅 수신 엔드포인트:
 * - X-Groble-Signature / X-Groble-Signature-Previous + X-Groble-Timestamp(±5분) HMAC-SHA256 검증
 * - X-Groble-Idempotency-Key / event.id 멱등성 처리 (중복 당근 지급 원천 차단)
 * - payment.completed -> 서버 원장에서 당근 자동 지급
 * - payment.refunded -> 환불 상태 반영 및 당근 자동 차감
 */
export async function POST(req: NextRequest) {
  try {
    const rawArrayBuf = await req.arrayBuffer();
    const rawBuffer = Buffer.from(rawArrayBuf);

    const headers = {
      signature: req.headers.get("x-groble-signature"),
      signaturePrevious: req.headers.get("x-groble-signature-previous"),
      timestamp: req.headers.get("x-groble-timestamp"),
      idempotencyKey: req.headers.get("x-groble-idempotency-key"),
    };

    const verified = verifyGrobleWebhookSignature(rawBuffer, headers);
    if (!verified.valid) {
      const status =
        verified.reason === "missing_secret"
          ? 503
          : verified.reason === "expired_timestamp" ||
              verified.reason === "missing_headers"
            ? 400
            : 401;
      console.warn("[Groble Webhook] Rejected:", verified.reason);
      return NextResponse.json(
        { ok: false, error: `Webhook verification failed (${verified.reason})` },
        { status }
      );
    }

    let rawJson: Record<string, unknown>;
    try {
      rawJson = JSON.parse(rawBuffer.toString("utf8")) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    const evt = parseGrobleWebhookPayload(rawJson);
    const idempotencyKey =
      headers.idempotencyKey?.trim() ||
      evt.eventId ||
      `${evt.eventType}:${evt.orderId || evt.sellerReference}:${headers.timestamp}`;

    if (await hasProcessedGrobleEvent(idempotencyKey)) {
      return NextResponse.json({ ok: true, duplicate: true });
    }

    if (evt.eventType === "payment.completed") {
      const intent = evt.sellerReference
        ? await findChargeIntentByRef(evt.sellerReference)
        : evt.orderId
          ? await findChargeIntentByGrobleOrderId(evt.orderId)
          : null;

      if (!intent) {
        await recordGrobleWebhookEvent({
          idempotencyKey,
          eventId: evt.eventId,
          eventType: evt.eventType,
          refCode: evt.sellerReference || undefined,
          grobleOrderId: evt.orderId || undefined,
          payload: rawJson,
        });
        console.warn(
          "[Groble Webhook] No matching charge intent for ref:",
          evt.sellerReference,
          "orderId:",
          evt.orderId
        );
        return NextResponse.json({
          ok: true,
          matched: false,
          reason: "intent_not_found",
        });
      }

      if (intent.status === "completed") {
        await recordGrobleWebhookEvent({
          idempotencyKey,
          eventId: evt.eventId,
          eventType: evt.eventType,
          refCode: intent.ref_code,
          grobleOrderId: evt.orderId || intent.groble_order_id || undefined,
          payload: rawJson,
        });
        return NextResponse.json({ ok: true, alreadyCompleted: true });
      }

      // 결제 금액 위변조 방어: 실제 결제 금액이 패키지 기대 금액보다 적으면 지급 보류
      if (evt.amount !== null && evt.amount < intent.expected_amount) {
        console.error(
          "[Groble Webhook] Amount mismatch:",
          evt.amount,
          "< expected",
          intent.expected_amount,
          "ref:",
          intent.ref_code
        );
        await updateChargeIntent(intent.ref_code, {
          status: "failed",
          groble_order_id: evt.orderId || null,
          groble_event_id: evt.eventId || null,
          groble_buyer_name: evt.buyerName || null,
          groble_buyer_phone: evt.buyerPhone || null,
          paid_amount: evt.amount,
          raw_payload: rawJson,
        });
        await recordGrobleWebhookEvent({
          idempotencyKey,
          eventId: evt.eventId,
          eventType: evt.eventType,
          refCode: intent.ref_code,
          grobleOrderId: evt.orderId || undefined,
          payload: rawJson,
        });
        return NextResponse.json(
          {
            ok: true,
            matched: true,
            amountMismatch: true,
            refCode: intent.ref_code,
            expectedAmount: intent.expected_amount,
            paidAmount: evt.amount,
          },
          { status: 200 }
        );
      }

      const updatedWallet = await creditWalletCoins(
        intent.wallet_id,
        intent.expected_coins
      );

      await updateChargeIntent(intent.ref_code, {
        status: "completed",
        groble_order_id: evt.orderId || null,
        groble_event_id: evt.eventId || null,
        groble_buyer_name: evt.buyerName || null,
        groble_buyer_phone: evt.buyerPhone || null,
        paid_amount: evt.amount ?? intent.expected_amount,
        credited_coins: intent.expected_coins,
        raw_payload: rawJson,
        completed_at: new Date().toISOString(),
      });

      await recordGrobleWebhookEvent({
        idempotencyKey,
        eventId: evt.eventId,
        eventType: evt.eventType,
        refCode: intent.ref_code,
        grobleOrderId: evt.orderId || undefined,
        payload: rawJson,
      });

      await recordPaymentToAnalyticsTable({
        refCode: intent.ref_code,
        grobleOrderId: evt.orderId,
        packId: intent.pack_id,
        amount: evt.amount ?? intent.expected_amount,
        status: "paid",
      });

      return NextResponse.json({
        ok: true,
        matched: true,
        refCode: intent.ref_code,
        creditedCoins: intent.expected_coins,
        walletCoins: updatedWallet?.coins ?? null,
      });
    }

    if (evt.eventType === "payment.refunded") {
      const intent =
        (evt.sellerReference
          ? await findChargeIntentByRef(evt.sellerReference)
          : null) ||
        (evt.orderId ? await findChargeIntentByGrobleOrderId(evt.orderId) : null);

      if (intent && intent.status === "completed") {
        await deductWalletCoinsForRefund(
          intent.wallet_id,
          intent.credited_coins || intent.expected_coins
        );
        await updateChargeIntent(intent.ref_code, {
          status: "refunded",
          refunded_at: new Date().toISOString(),
          raw_payload: rawJson,
        });
        await recordPaymentToAnalyticsTable({
          refCode: intent.ref_code,
          grobleOrderId: evt.orderId || intent.groble_order_id || "",
          packId: intent.pack_id,
          amount: intent.paid_amount ?? intent.expected_amount,
          status: "refunded",
        });
      }

      await recordGrobleWebhookEvent({
        idempotencyKey,
        eventId: evt.eventId,
        eventType: evt.eventType,
        refCode: intent?.ref_code || evt.sellerReference || undefined,
        grobleOrderId: evt.orderId || undefined,
        payload: rawJson,
      });

      return NextResponse.json({
        ok: true,
        refunded: Boolean(intent),
      });
    }

    // payment.cancel_requested 등 기타 이벤트는 안전하게 기록 후 200 반환
    await recordGrobleWebhookEvent({
      idempotencyKey,
      eventId: evt.eventId,
      eventType: evt.eventType || "unknown",
      refCode: evt.sellerReference || undefined,
      grobleOrderId: evt.orderId || undefined,
      payload: rawJson,
    });

    return NextResponse.json({ ok: true, ignored: true, eventType: evt.eventType });
  } catch (err) {
    console.error("[Groble Webhook] Unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "Webhook processing error" },
      { status: 500 }
    );
  }
}
