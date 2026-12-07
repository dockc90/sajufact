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

const DEFAULT_FORWARD_WEBHOOK_URL =
  "https://oneulbam-saju.com/api/payments/groble/webhook";

function getForwardWebhookUrl(): string | null {
  const configured = process.env.GROBLE_FORWARD_WEBHOOK_URL?.trim();
  if (configured && /^(off|none|false|disabled)$/i.test(configured)) {
    return null;
  }
  const target = configured || DEFAULT_FORWARD_WEBHOOK_URL;
  if (!/^https?:\/\//i.test(target)) return null;
  if (/daltosaju\.com/i.test(target)) return null;
  return target;
}

/**
 * 달토사주 주문(chg_...)이 아닌 그로블 이벤트(예: 오늘밤 사주 결제/환불)는
 * 원본 Raw Body 바이트와 모든 X-Groble-* 서명 헤더를 1바이트도 변경하지 않고 그대로 전달합니다.
 */
async function forwardToSecondaryWebhook(
  req: NextRequest,
  rawBuffer: Buffer,
  forwardUrl: string
): Promise<{ ok: boolean; status: number }> {
  const forwardHeaders: Record<string, string> = {
    "content-type": req.headers.get("content-type") || "application/json",
    "x-dalto-forwarded": "1",
  };

  for (const h of [
    "x-groble-signature",
    "x-groble-signature-previous",
    "x-groble-timestamp",
    "x-groble-idempotency-key",
    "x-groble-event",
  ]) {
    const val = req.headers.get(h);
    if (val) forwardHeaders[h] = val;
  }

  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 4200);
  try {
    const res = await fetch(forwardUrl, {
      method: "POST",
      headers: forwardHeaders,
      body: new Uint8Array(rawBuffer),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(tid);
    return { ok: res.ok, status: res.status };
  } catch (err) {
    clearTimeout(tid);
    console.error("[Groble Webhook] Forward error:", forwardUrl, err);
    return { ok: false, status: 502 };
  }
}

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

/**
 * 기존 carrot_charge_intents.raw_payload에 기록된 법적 동의 증빙(consent)을
 * 그로블 웹훅 수신 시 절대 덮어쓰지 않고 병합 보존한다. (전자상거래법 제17조 제6항 입증 책임)
 */
function mergeIntentRawPayload(
  existingRaw: Record<string, unknown> | null | undefined,
  webhookKey: "grobleCompleted" | "grobleFailed" | "grobleRefunded",
  webhookJson: Record<string, unknown>
): Record<string, unknown> {
  const base: Record<string, unknown> =
    existingRaw && typeof existingRaw === "object" ? { ...existingRaw } : {};
  return {
    ...base,
    ...(base.consent ? { consent: base.consent } : {}),
    ...(base.utm ? { utm: base.utm } : {}),
    [webhookKey]: webhookJson,
    lastWebhookAt: new Date().toISOString(),
  };
}

export async function GET() {
  return NextResponse.json(
    { ok: false, error: "Method Not Allowed" },
    { status: 405 }
  );
}

/**
 * 그로블(Groble) Pro 웹훅 수신 + 멀티 서비스 자동 분기 엔드포인트:
 * 1) X-Groble-Signature / X-Groble-Signature-Previous + X-Groble-Timestamp(±5분) HMAC-SHA256 검증
 * 2) 달토사주 주문(sellerReference = chg_... 또는 carrot_charge_intents 매칭) -> 달토사주 당근 원장 처리
 * 3) 그 외 이벤트(오늘밤 사주 주문 등) -> 원본 Raw Body + X-Groble-* 헤더 그대로 oneulbam-saju.com으로 자동 포워딩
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

    const forwardUrl =
      req.headers.get("x-dalto-forwarded") === "1"
        ? null
        : getForwardWebhookUrl();

    const isDaltoRef = evt.sellerReference.startsWith("chg_");

    // 1) 달토사주 주문인지 판별 (chg_ 접두사 또는 기존 저장된 groble_order_id 매칭)
    const matchedIntent = isDaltoRef
      ? await findChargeIntentByRef(evt.sellerReference)
      : evt.orderId
        ? await findChargeIntentByGrobleOrderId(evt.orderId)
        : null;

    // 2) 달토사주 주문이 아니면 오늘밤 사주 웹훅으로 원본 그대로 자동 전달
    if (!isDaltoRef && !matchedIntent) {
      if (forwardUrl) {
        const fwd = await forwardToSecondaryWebhook(req, rawBuffer, forwardUrl);
        if (!fwd.ok) {
          console.warn(
            "[Groble Webhook] Secondary forward returned HTTP",
            fwd.status,
            "for event:",
            evt.eventType,
            evt.orderId
          );
          return NextResponse.json(
            {
              ok: false,
              forwarded: true,
              downstreamStatus: fwd.status,
            },
            { status: 502 }
          );
        }
        return NextResponse.json({
          ok: true,
          forwarded: true,
          downstreamStatus: fwd.status,
        });
      }

      return NextResponse.json({
        ok: true,
        matched: false,
        reason: "intent_not_found",
      });
    }

    // 3) 달토사주 주문 이벤트 멱등성 체크 (중복 당근 지급 원천 차단)
    if (await hasProcessedGrobleEvent(idempotencyKey)) {
      return NextResponse.json({ ok: true, duplicate: true });
    }

    if (evt.eventType === "payment.completed") {
      if (!matchedIntent) {
        await recordGrobleWebhookEvent({
          idempotencyKey,
          eventId: evt.eventId,
          eventType: evt.eventType,
          refCode: evt.sellerReference || undefined,
          grobleOrderId: evt.orderId || undefined,
          payload: rawJson,
        });
        console.warn(
          "[Groble Webhook] Dalto chg_ ref not found:",
          evt.sellerReference
        );
        return NextResponse.json({
          ok: true,
          matched: false,
          reason: "intent_not_found",
        });
      }

      if (matchedIntent.status === "completed") {
        await recordGrobleWebhookEvent({
          idempotencyKey,
          eventId: evt.eventId,
          eventType: evt.eventType,
          refCode: matchedIntent.ref_code,
          grobleOrderId: evt.orderId || matchedIntent.groble_order_id || undefined,
          payload: rawJson,
        });
        return NextResponse.json({ ok: true, alreadyCompleted: true });
      }

      // 결제 금액 위변조 방어: 실제 결제 금액이 패키지 기대 금액보다 적으면 지급 보류
      if (evt.amount !== null && evt.amount < matchedIntent.expected_amount) {
        console.error(
          "[Groble Webhook] Amount mismatch:",
          evt.amount,
          "< expected",
          matchedIntent.expected_amount,
          "ref:",
          matchedIntent.ref_code
        );
        await updateChargeIntent(matchedIntent.ref_code, {
          status: "failed",
          groble_order_id: evt.orderId || null,
          groble_event_id: evt.eventId || null,
          groble_buyer_name: evt.buyerName || null,
          groble_buyer_phone: evt.buyerPhone || null,
          paid_amount: evt.amount,
          raw_payload: mergeIntentRawPayload(
            matchedIntent.raw_payload,
            "grobleFailed",
            rawJson
          ),
        });
        await recordGrobleWebhookEvent({
          idempotencyKey,
          eventId: evt.eventId,
          eventType: evt.eventType,
          refCode: matchedIntent.ref_code,
          grobleOrderId: evt.orderId || undefined,
          payload: rawJson,
        });
        return NextResponse.json(
          { ok: false, error: "Amount mismatch" },
          { status: 422 }
        );
      }

      const updatedWallet = await creditWalletCoins(
        matchedIntent.wallet_id,
        matchedIntent.expected_coins
      );

      await updateChargeIntent(matchedIntent.ref_code, {
        status: "completed",
        groble_order_id: evt.orderId || null,
        groble_event_id: evt.eventId || null,
        groble_buyer_name: evt.buyerName || null,
        groble_buyer_phone: evt.buyerPhone || null,
        paid_amount: evt.amount ?? matchedIntent.expected_amount,
        credited_coins: matchedIntent.expected_coins,
        raw_payload: mergeIntentRawPayload(
          matchedIntent.raw_payload,
          "grobleCompleted",
          rawJson
        ),
        completed_at: new Date().toISOString(),
      });

      await recordGrobleWebhookEvent({
        idempotencyKey,
        eventId: evt.eventId,
        eventType: evt.eventType,
        refCode: matchedIntent.ref_code,
        grobleOrderId: evt.orderId || undefined,
        payload: rawJson,
      });

      await recordPaymentToAnalyticsTable({
        refCode: matchedIntent.ref_code,
        grobleOrderId: evt.orderId,
        packId: matchedIntent.pack_id,
        amount: evt.amount ?? matchedIntent.expected_amount,
        status: "paid",
      });

      return NextResponse.json({
        ok: true,
        matched: true,
        refCode: matchedIntent.ref_code,
        creditedCoins: matchedIntent.expected_coins,
        walletCoins: updatedWallet?.coins ?? null,
      });
    }

    if (evt.eventType === "payment.refunded") {
      if (matchedIntent && matchedIntent.status === "completed") {
        await deductWalletCoinsForRefund(
          matchedIntent.wallet_id,
          matchedIntent.credited_coins || matchedIntent.expected_coins
        );
        await updateChargeIntent(matchedIntent.ref_code, {
          status: "refunded",
          refunded_at: new Date().toISOString(),
          raw_payload: mergeIntentRawPayload(
            matchedIntent.raw_payload,
            "grobleRefunded",
            rawJson
          ),
        });
        await recordPaymentToAnalyticsTable({
          refCode: matchedIntent.ref_code,
          grobleOrderId: evt.orderId || matchedIntent.groble_order_id || "",
          packId: matchedIntent.pack_id,
          amount: matchedIntent.paid_amount ?? matchedIntent.expected_amount,
          status: "refunded",
        });
      }

      await recordGrobleWebhookEvent({
        idempotencyKey,
        eventId: evt.eventId,
        eventType: evt.eventType,
        refCode: matchedIntent?.ref_code || evt.sellerReference || undefined,
        grobleOrderId: evt.orderId || undefined,
        payload: rawJson,
      });

      return NextResponse.json({
        ok: true,
        refunded: Boolean(matchedIntent),
      });
    }

    // 달토사주 주문의 payment.cancel_requested 등 기타 이벤트 기록
    await recordGrobleWebhookEvent({
      idempotencyKey,
      eventId: evt.eventId,
      eventType: evt.eventType || "unknown",
      refCode: matchedIntent?.ref_code || evt.sellerReference || undefined,
      grobleOrderId: evt.orderId || undefined,
      payload: rawJson,
    });

    return NextResponse.json({
      ok: true,
      ignored: true,
      eventType: evt.eventType,
    });
  } catch (err) {
    console.error("[Groble Webhook] Unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "Webhook processing error" },
      { status: 500 }
    );
  }
}
