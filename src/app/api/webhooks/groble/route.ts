import { NextRequest, NextResponse } from "next/server";
import { getCarrotPackageById } from "@/lib/carrot-packages";
import {
  parseGrobleWebhookPayload,
  verifyGrobleWebhookSignature,
} from "@/lib/groble";
import { BUSINESS_INFO } from "@/lib/legal";
import { getSupabaseConfig } from "@/lib/order-db";
import { formatPhoneNumber } from "@/lib/order-security";
import {
  calculateRefundEstimate,
  estimateCoinsToDeductForGroblePartialRefund,
  type RefundLedgerEntry,
  type RefundLedgerSnapshot,
} from "@/lib/refund-policy";
import {
  extractAdminPreReclaimFromRawPayload,
  type RefundPreReclaimRecord,
} from "@/lib/refund-steps";
import {
  creditWalletCoins,
  deductWalletCoinsForRefund,
  findChargeIntentByGrobleOrderId,
  findChargeIntentByRef,
  findWalletById,
  getEffectiveIntentRefundState,
  hasProcessedGrobleEvent,
  recordGrobleWebhookEvent,
  updateChargeIntent,
  type ChargeIntentDbRow,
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
  status: "paid" | "partial_refunded" | "refunded";
  refundedAmount?: number;
}) {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return;

  const merchantUid = params.grobleOrderId || `groble-${params.refCode}`;
  const headers = {
    "Content-Type": "application/json",
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    Prefer: "return=minimal",
  };

  if (params.status === "refunded" || params.status === "partial_refunded") {
    const refundedAmt =
      params.status === "refunded"
        ? params.amount
        : Math.max(0, Math.min(params.amount, Math.round(params.refundedAmount ?? 0)));

    const patchBody: Record<string, unknown> = {
      status: params.status,
      refunded_amount: refundedAmt,
    };

    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_payments?merchant_uid=eq.${encodeURIComponent(merchantUid)}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify(patchBody),
        cache: "no-store",
      }
    ).catch(() => null);

    // 마이그레이션 미적용 DB 호환 폴백 (전액 환불만 status='refunded' 반영, 부분 환불은 analytics가 charge_intent.raw_payload.refundLedger를 합산 참조)
    if (res && !res.ok && res.status === 400 && params.status === "refunded") {
      await fetch(
        `${supabaseUrl}/rest/v1/saju_payments?merchant_uid=eq.${encodeURIComponent(merchantUid)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ status: "refunded" }),
          cache: "no-store",
        }
      ).catch(() => {});
    }
    return;
  }

  await fetch(`${supabaseUrl}/rest/v1/saju_payments`, {
    method: "POST",
    headers: {
      ...headers,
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
 * 기존 carrot_charge_intents.raw_payload에 기록된 법적 동의 증빙(consent)과 UTM, 환불 원장을
 * 그로블 웹훅 수신 시 절대 덮어쓰지 않고 병합 보존한다. (전자상거래법 제17조 제6항 입증 책임)
 */
function mergeIntentRawPayload(
  existingRaw: Record<string, unknown> | null | undefined,
  webhookKey:
    | "grobleCompleted"
    | "grobleFailed"
    | "grobleRefunded"
    | "grobleCancelRequested",
  webhookJson: Record<string, unknown>,
  extra?: {
    refundLedger?: RefundLedgerSnapshot;
    adminPreReclaim?: RefundPreReclaimRecord;
  }
): Record<string, unknown> {
  const base: Record<string, unknown> =
    existingRaw && typeof existingRaw === "object" ? { ...existingRaw } : {};
  return {
    ...base,
    ...(base.consent ? { consent: base.consent } : {}),
    ...(base.utm ? { utm: base.utm } : {}),
    ...(base.adminPreReclaim ? { adminPreReclaim: base.adminPreReclaim } : {}),
    ...(extra?.adminPreReclaim
      ? { adminPreReclaim: extra.adminPreReclaim }
      : {}),
    ...(extra?.refundLedger ? { refundLedger: extra.refundLedger } : {}),
    [webhookKey]: webhookJson,
    lastWebhookAt: new Date().toISOString(),
  };
}

/**
 * 구매자가 그로블 주문조회 화면에서 직접 취소를 요청(payment.cancel_requested)한 경우,
 * 달토사주 /admin 환불 관리 탭에서도 즉시 검토·계산할 수 있도록 중복 없이 환불 문의를 자동 등록합니다.
 */
async function ensureRefundInquiryForCancelRequest(params: {
  intent: ChargeIntentDbRow;
  grobleOrderId: string;
  cancelReason: string;
}) {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return;

  try {
    // 같은 ref_code로 이미 접수된 환불 문의가 있으면 중복 생성 방지
    const existingRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?type=eq.refund&content=ilike.${encodeURIComponent(`*${params.intent.ref_code}*`)}&select=id&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    );
    if (existingRes.ok) {
      const existingRows = (await existingRes.json()) as Array<{ id: string }>;
      if (existingRows.length > 0) return;
    }

    const wallet = await findWalletById(params.intent.wallet_id);
    const refundState = getEffectiveIntentRefundState(params.intent);
    const pkg = getCarrotPackageById(params.intent.pack_id);
    const estimate = calculateRefundEstimate({
      packId: params.intent.pack_id,
      paidAmount: refundState.paidAmount,
      totalCoins: refundState.creditedCoins,
      walletCoins: wallet?.coins ?? 0,
      paidAtIso: params.intent.completed_at || params.intent.created_at,
      alreadyRefundedAmount: refundState.refundedAmount,
      alreadyRefundedCoins: refundState.refundedCoins,
    });

    const statusLabel = estimate.eligible
      ? estimate.refundKind === "full"
        ? "전액 환불 요건 충족"
        : "부분 환불 요건 충족"
      : "청약철회 제한/기한경과 가능";

    const draftReply = estimate.eligible
      ? `안녕하세요, 달토사주입니다. 그로블에서 요청하신 취소 건 확인되었습니다. ${estimate.customerSummary} 영업일 기준 2~3일 내 기존 결제 수단으로 환불 처리될 예정입니다.`
      : `안녕하세요, 달토사주입니다. 확인 결과 ${estimate.customerSummary} 추가 확인이 필요하신 경우 고객센터 이메일(${BUSINESS_INFO.email})로 회신 부탁드립니다.`;

    const metaBlock =
      `\n\n[약관 자동 검토: ${statusLabel}]\n` +
      `[충전 참조] ${params.intent.ref_code}` +
      (params.grobleOrderId ? ` | [그로블 주문] ${params.grobleOrderId}` : "") +
      ` | [지갑 ID] ${params.intent.wallet_id}` +
      `\n${estimate.summaryLines.join("\n")}` +
      `\n\n[답변 초안]\n${draftReply}`;

    const creditedCoins = refundState.creditedCoins || pkg?.totalCoins || 0;
    const packTitle = pkg ? `${pkg.name} (+${creditedCoins}당근)` : params.intent.pack_id;
    const userContent =
      `[그로블 직접 취소 요청 접수]\n` +
      `[선택한 결제건] ${new Date(params.intent.completed_at || params.intent.created_at).toLocaleString("ko-KR")} · ${packTitle} (${refundState.paidAmount.toLocaleString("ko-KR")}원) · 참조번호 ${params.intent.ref_code}\n\n` +
      (params.cancelReason || "구매자가 그로블 주문조회 화면에서 취소를 요청했습니다.");

    const formattedPhone = params.intent.phone_digits
      ? formatPhoneNumber(params.intent.phone_digits)
      : params.intent.groble_buyer_phone || "";

    await fetch(`${supabaseUrl}/rest/v1/saju_inquiries`, {
      method: "POST",
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        user_id: null,
        user_email: params.intent.groble_buyer_name
          ? `${params.intent.groble_buyer_name} (그로블 취소요청)`
          : "그로블 구매자",
        type: "refund",
        title: `[그로블 취소요청] ${packTitle} · ${refundState.paidAmount.toLocaleString("ko-KR")}원`,
        content: `${userContent}${metaBlock}`.slice(0, 5000),
        status: "접수 완료",
        contact: formattedPhone
          ? `${formattedPhone} (${params.intent.ref_code})`
          : params.intent.ref_code,
      }),
      cache: "no-store",
    }).catch(() => {});
  } catch (err) {
    console.warn("[Groble Webhook] ensureRefundInquiryForCancelRequest error:", err);
  }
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

    // 1) 달토사주 주문인지 판별 (chg_ 접두사 또는 기존 저장된 groble_order_id / merchantUid 매칭)
    let matchedIntent: ChargeIntentDbRow | null = null;
    if (isDaltoRef) {
      matchedIntent = await findChargeIntentByRef(evt.sellerReference);
    }
    if (!matchedIntent && evt.orderId) {
      matchedIntent = await findChargeIntentByGrobleOrderId(evt.orderId);
    }
    if (!matchedIntent && evt.merchantUid && evt.merchantUid !== evt.orderId) {
      matchedIntent = await findChargeIntentByGrobleOrderId(evt.merchantUid);
    }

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
      let refundSummary: {
        partialRefund: boolean;
        refundAmount: number;
        totalRefundedAmount: number;
        deductedCoins: number;
        totalRefundedCoins: number;
        nextStatus: "partial_refunded" | "refunded";
      } | null = null;

      if (matchedIntent) {
        const refundState = getEffectiveIntentRefundState(matchedIntent);
        const canRefund =
          refundState.effectiveStatus === "completed" ||
          refundState.effectiveStatus === "partial_refunded";

        if (canRefund) {
          const paidAmount = refundState.paidAmount;
          const remainingAmount = refundState.remainingAmount;
          const creditedCoins = refundState.creditedCoins;
          const remainingCoinsCap = Math.max(
            0,
            creditedCoins - refundState.refundedCoins
          );

          // 이번 웹훅 이벤트의 환불 금액 산출 (partialRefund=true 여부와 금액 모두 교차 검증)
          const rawEventRefundAmt = evt.refundAmount;
          const isExplicitPartial = evt.isPartialRefund === true;
          const isExplicitFull = evt.isPartialRefund === false;

          let thisRefundAmount: number;
          if (rawEventRefundAmt !== null && rawEventRefundAmt > 0) {
            thisRefundAmount = Math.min(remainingAmount || paidAmount, rawEventRefundAmt);
          } else {
            thisRefundAmount = remainingAmount || paidAmount;
          }

          const isPartialEvent =
            isExplicitPartial ||
            (!isExplicitFull &&
              paidAmount > 0 &&
              thisRefundAmount > 0 &&
              thisRefundAmount < remainingAmount);

          const nextTotalRefundedAmount = Math.min(
            paidAmount,
            refundState.refundedAmount + thisRefundAmount
          );
          const isNowFullyRefunded =
            !isPartialEvent ||
            (paidAmount > 0 && nextTotalRefundedAmount >= paidAmount);

          const currentWallet = await findWalletById(matchedIntent.wallet_id);
          const currentWalletCoins = Math.max(0, Number(currentWallet?.coins ?? 0));

          let targetDeductCoins = 0;
          if (isNowFullyRefunded && !isPartialEvent) {
            // 전액 환불: 이 주문에서 미회수된 전체 당근 차감
            targetDeductCoins = remainingCoinsCap;
          } else if (isNowFullyRefunded && isPartialEvent) {
            // 마지막 부분 환불로 전액이 모두 환불된 경우: 남은 주문 당근 정리
            targetDeductCoins = Math.min(currentWalletCoins, remainingCoinsCap);
          } else {
            // 부분 환불: 약관 산식(0% / 10% 공제) 및 단가 역산으로 정확한 당근 수량만 차감
            const est = estimateCoinsToDeductForGroblePartialRefund({
              packId: matchedIntent.pack_id,
              paidAmount,
              creditedCoins,
              alreadyRefundedCoins: refundState.refundedCoins,
              refundAmount: thisRefundAmount,
              currentWalletCoins,
            });
            targetDeductCoins = est.deductedCoins;
          }

          // Step 2에서 관리자가 이미 당근을 선회수(adminPreReclaim)한 경우 이중 차감 원천 차단
          const preReclaim = extractAdminPreReclaimFromRawPayload(
            matchedIntent.raw_payload
          );
          const alreadyPreReclaimedCoins =
            preReclaim &&
            !preReclaim.grobleWebhookMatched &&
            preReclaim.actualDeductedCoins > 0
              ? preReclaim.actualDeductedCoins
              : 0;
          const additionalCoinsToDeduct = Math.max(
            0,
            targetDeductCoins - alreadyPreReclaimedCoins
          );

          const { actualDeducted: webhookDeducted } =
            await deductWalletCoinsForRefund(
              matchedIntent.wallet_id,
              additionalCoinsToDeduct
            );
          const totalEventReclaimedCoins =
            alreadyPreReclaimedCoins + webhookDeducted;

          const nextTotalRefundedCoins = Math.min(
            creditedCoins,
            refundState.refundedCoins + totalEventReclaimedCoins
          );
          const nextStatus: "partial_refunded" | "refunded" = isNowFullyRefunded
            ? "refunded"
            : "partial_refunded";

          const newEntry: RefundLedgerEntry = {
            eventId: evt.eventId || null,
            idempotencyKey,
            occurredAt: evt.occurredAt || new Date().toISOString(),
            partialRefund: isPartialEvent,
            refundAmount: thisRefundAmount,
            deductedCoins: totalEventReclaimedCoins,
            reason: evt.refundReason || null,
            source: "groble_webhook",
          };
          const nextLedger: RefundLedgerSnapshot = {
            totalRefundedAmount: nextTotalRefundedAmount,
            totalRefundedCoins: nextTotalRefundedCoins,
            events: [...refundState.ledger.events, newEntry],
          };

          await updateChargeIntent(matchedIntent.ref_code, {
            status: nextStatus,
            refunded_amount: nextTotalRefundedAmount,
            refunded_coins: nextTotalRefundedCoins,
            refunded_at: new Date().toISOString(),
            raw_payload: mergeIntentRawPayload(
              matchedIntent.raw_payload,
              "grobleRefunded",
              rawJson,
              {
                refundLedger: nextLedger,
                ...(preReclaim
                  ? {
                      adminPreReclaim: {
                        ...preReclaim,
                        grobleWebhookMatched: true,
                      },
                    }
                  : {}),
              }
            ),
          });

          await recordPaymentToAnalyticsTable({
            refCode: matchedIntent.ref_code,
            grobleOrderId:
              matchedIntent.groble_order_id || evt.orderId || evt.merchantUid || "",
            packId: matchedIntent.pack_id,
            amount: paidAmount,
            status: nextStatus,
            refundedAmount: nextTotalRefundedAmount,
          });

          refundSummary = {
            partialRefund: isPartialEvent,
            refundAmount: thisRefundAmount,
            totalRefundedAmount: nextTotalRefundedAmount,
            deductedCoins: totalEventReclaimedCoins,
            totalRefundedCoins: nextTotalRefundedCoins,
            nextStatus,
          };
        }
      }

      await recordGrobleWebhookEvent({
        idempotencyKey,
        eventId: evt.eventId,
        eventType: evt.eventType,
        refCode: matchedIntent?.ref_code || evt.sellerReference || undefined,
        grobleOrderId: evt.orderId || evt.merchantUid || undefined,
        payload: rawJson,
      });

      return NextResponse.json({
        ok: true,
        refunded: Boolean(refundSummary),
        ...(refundSummary ?? {}),
      });
    }

    if (evt.eventType === "payment.cancel_requested") {
      if (matchedIntent) {
        await updateChargeIntent(matchedIntent.ref_code, {
          raw_payload: mergeIntentRawPayload(
            matchedIntent.raw_payload,
            "grobleCancelRequested",
            rawJson
          ),
        });
        await ensureRefundInquiryForCancelRequest({
          intent: matchedIntent,
          grobleOrderId:
            matchedIntent.groble_order_id || evt.orderId || evt.merchantUid || "",
          cancelReason: evt.refundReason,
        });
      }

      await recordGrobleWebhookEvent({
        idempotencyKey,
        eventId: evt.eventId,
        eventType: evt.eventType,
        refCode: matchedIntent?.ref_code || evt.sellerReference || undefined,
        grobleOrderId: evt.orderId || evt.merchantUid || undefined,
        payload: rawJson,
      });

      return NextResponse.json({
        ok: true,
        cancelRequested: Boolean(matchedIntent),
        refCode: matchedIntent?.ref_code || null,
      });
    }

    // 달토사주 주문의 기타 이벤트 기록
    await recordGrobleWebhookEvent({
      idempotencyKey,
      eventId: evt.eventId,
      eventType: evt.eventType || "unknown",
      refCode: matchedIntent?.ref_code || evt.sellerReference || undefined,
      grobleOrderId: evt.orderId || evt.merchantUid || undefined,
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
