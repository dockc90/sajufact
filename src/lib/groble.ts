import crypto from "crypto";

const GROBLE_TIMESTAMP_TOLERANCE_SECONDS = 300; // ±5분

export interface GrobleWebhookHeaders {
  signature: string | null;
  signaturePrevious: string | null;
  timestamp: string | null;
  idempotencyKey: string | null;
}

export interface GrobleSignatureVerifyResult {
  valid: boolean;
  reason?: "missing_secret" | "missing_headers" | "expired_timestamp" | "invalid_signature";
}

function timingSafeHexEqual(provided: string, expected: string): boolean {
  const cleanProvided = provided.trim().toLowerCase().replace(/^sha256=/, "");
  const cleanExpected = expected.trim().toLowerCase();
  if (!cleanProvided || cleanProvided.length !== cleanExpected.length) return false;
  try {
    const a = Buffer.from(cleanProvided, "utf8");
    const b = Buffer.from(cleanExpected, "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function computeGrobleHmacHex(
  secret: string,
  timestamp: string,
  rawBody: Buffer
): string {
  const prefix = Buffer.from(`${timestamp}.`, "utf8");
  const payload = Buffer.concat([prefix, rawBody]);
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * 그로블(Groble) 공식 웹훅 서명 검증:
 * signature = HEX(HMAC-SHA256(secret, "{timestamp}.{raw_body}"))
 * - X-Groble-Timestamp ±5분(300초) 유효성 검사 (Replay 공격 방어)
 * - 시크릿 키 교체 24시간 동안 X-Groble-Signature-Previous 동시 지원
 * - crypto.timingSafeEqual 상수 시간 비교
 */
export function verifyGrobleWebhookSignature(
  rawBody: Buffer,
  headers: GrobleWebhookHeaders,
  nowMs: number = Date.now()
): GrobleSignatureVerifyResult {
  const secret = process.env.GROBLE_WEBHOOK_SECRET?.trim() || "";
  const prevSecret = process.env.GROBLE_WEBHOOK_SECRET_PREVIOUS?.trim() || "";

  if (!secret) {
    return { valid: false, reason: "missing_secret" };
  }

  const tsStr = headers.timestamp?.trim() || "";
  const sig = headers.signature?.trim() || "";
  const sigPrev = headers.signaturePrevious?.trim() || "";

  if (!tsStr || !sig) {
    return { valid: false, reason: "missing_headers" };
  }

  const tsNum = Number(tsStr);
  if (!Number.isFinite(tsNum)) {
    return { valid: false, reason: "expired_timestamp" };
  }

  // 초 단위 / 밀리초 단위 모두 안전하게 정규화
  const tsSeconds = tsNum > 1_000_000_000_000 ? Math.floor(tsNum / 1000) : Math.floor(tsNum);
  const nowSeconds = Math.floor(nowMs / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > GROBLE_TIMESTAMP_TOLERANCE_SECONDS) {
    return { valid: false, reason: "expired_timestamp" };
  }

  const expectedCurrent = computeGrobleHmacHex(secret, tsStr, rawBody);
  if (timingSafeHexEqual(sig, expectedCurrent)) {
    return { valid: true };
  }

  // 시크릿 키 교체 기간 (24시간) 이전 시크릿 / 이전 서명 헤더 호환 검증
  if (sigPrev && timingSafeHexEqual(sigPrev, expectedCurrent)) {
    return { valid: true };
  }

  if (prevSecret) {
    const expectedPrev = computeGrobleHmacHex(prevSecret, tsStr, rawBody);
    if (
      timingSafeHexEqual(sig, expectedPrev) ||
      (sigPrev && timingSafeHexEqual(sigPrev, expectedPrev))
    ) {
      return { valid: true };
    }
  }

  return { valid: false, reason: "invalid_signature" };
}

export interface ParsedGrobleEvent {
  schemaVersion: string;
  eventId: string;
  eventType: string;
  occurredAt: string;
  orderId: string;
  merchantUid: string;
  sellerReference: string;
  amount: number | null;
  refundAmount: number | null;
  isPartialRefund: boolean | null;
  refundReason: string;
  currency: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
}

export interface GrobleAuditVerification {
  outcome: string;
  reason?: string;
  expectedAmount?: number;
  paidAmount?: number | null;
  currency?: string;
}

export interface GrobleAuditPayload {
  schemaVersion: string | null;
  eventId: string | null;
  eventType: string;
  occurredAt: string | null;
  merchantUid: string | null;
  orderId: string | null;
  sellerReference: string | null;
  pricing: {
    currency: string | null;
    originalAmount: number | null;
    finalAmount: number | null;
    couponDiscountAmount: number | null;
    optionDiscountAmount: number | null;
    hasCoupon: boolean;
  } | null;
  content: {
    id: string | null;
    type: string | null;
    title: string | null;
    inputMode: string | null;
    paymentType: string | null;
    optionIds: string[];
    optionCount: number;
  } | null;
  payment: {
    purchasedAt: string | null;
    methodType: string | null;
    cardName: string | null;
  } | null;
  refund: {
    amount: number | null;
    currency: string | null;
    partialRefund: boolean | null;
    cancelledBy: string | null;
    refundedAt: string | null;
    hasReason: boolean;
  } | null;
  verification?: GrobleAuditVerification;
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function pickStr(...vals: unknown[]): string {
  for (const v of vals) {
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function parseMoneyValue(...vals: unknown[]): number | null {
  for (const rawAmount of vals) {
    if (typeof rawAmount === "number" && Number.isFinite(rawAmount)) {
      return Math.floor(rawAmount);
    }
    if (typeof rawAmount === "string") {
      const cleaned = rawAmount.replace(/,/g, "").trim();
      if (cleaned && /^-?\d+(\.\d+)?$/.test(cleaned)) {
        return Math.floor(Number(cleaned));
      }
    }
  }
  return null;
}

function pickBoolValue(...vals: unknown[]): boolean | null {
  for (const v of vals) {
    if (typeof v === "boolean") return v;
    if (typeof v === "string") {
      const lower = v.trim().toLowerCase();
      if (lower === "true") return true;
      if (lower === "false") return false;
    }
  }
  return null;
}

function parseCurrencyFromObjects(
  objects: Record<string, unknown>[]
): string {
  for (const container of objects) {
    if (!("currency" in container)) continue;
    const rawVal = container.currency;
    if (rawVal === undefined) continue;
    if (rawVal === null) return "";
    if (typeof rawVal === "string") return rawVal.trim().toUpperCase();
    return "INVALID";
  }
  return "KRW";
}

function extractGrobleBlocks(raw: Record<string, unknown>) {
  const data = asRecord(raw.data);
  const obj =
    Object.keys(asRecord(data.object)).length > 0 ? asRecord(data.object) : data;
  const paymentObj =
    Object.keys(asRecord(obj.payment)).length > 0
      ? asRecord(obj.payment)
      : asRecord(data.payment);
  const paymentMethodObj =
    Object.keys(asRecord(obj.paymentMethod)).length > 0
      ? asRecord(obj.paymentMethod)
      : Object.keys(asRecord(paymentObj.paymentMethod)).length > 0
        ? asRecord(paymentObj.paymentMethod)
        : asRecord(data.paymentMethod);
  const orderObj =
    Object.keys(asRecord(obj.order)).length > 0
      ? asRecord(obj.order)
      : asRecord(data.order);
  const pricingObj =
    Object.keys(asRecord(obj.pricing)).length > 0
      ? asRecord(obj.pricing)
      : Object.keys(asRecord(data.pricing)).length > 0
        ? asRecord(data.pricing)
        : Object.keys(asRecord(orderObj.pricing)).length > 0
          ? asRecord(orderObj.pricing)
          : asRecord(paymentObj.pricing);
  const contentObj =
    Object.keys(asRecord(obj.content)).length > 0
      ? asRecord(obj.content)
      : asRecord(data.content);
  const refundObj =
    Object.keys(asRecord(obj.refund)).length > 0
      ? asRecord(obj.refund)
      : asRecord(data.refund);
  const cancelObj =
    Object.keys(asRecord(obj.cancel)).length > 0
      ? asRecord(obj.cancel)
      : asRecord(data.cancel);
  const optionsArr = Array.isArray(obj.options)
    ? obj.options
    : Array.isArray(data.options)
      ? data.options
      : [];

  return {
    data,
    obj,
    paymentObj,
    paymentMethodObj,
    orderObj,
    pricingObj,
    contentObj,
    refundObj,
    cancelObj,
    optionsArr,
  };
}

export function parseGrobleWebhookPayload(
  raw: Record<string, unknown>
): ParsedGrobleEvent {
  const {
    data,
    obj,
    paymentObj,
    orderObj,
    pricingObj,
    refundObj,
    cancelObj,
  } = extractGrobleBlocks(raw);

  const buyer =
    Object.keys(asRecord(obj.buyer)).length > 0
      ? asRecord(obj.buyer)
      : Object.keys(asRecord(obj.customer)).length > 0
        ? asRecord(obj.customer)
        : Object.keys(asRecord(orderObj.buyer)).length > 0
          ? asRecord(orderObj.buyer)
          : asRecord(paymentObj.buyer);

  const eventType = pickStr(raw.type, raw.eventType);
  const hasPricingObject = Object.keys(pricingObj).length > 0;

  // 그로블 공식 스키마(2026-04-30): pricing.finalAmount가 유일한 실결제 금액.
  // pricing 객체가 존재할 때는 절대 pricing.originalAmount나 루트/옵션 금액으로 폴백하지 않는다.
  const parsedAmount = hasPricingObject
    ? parseMoneyValue(pricingObj.finalAmount)
    : parseMoneyValue(
        obj.finalAmount,
        obj.amount,
        obj.paidAmount,
        obj.totalAmount,
        obj.finalPrice,
        obj.totalPrice,
        obj.price,
        paymentObj.finalAmount,
        paymentObj.amount,
        paymentObj.paidAmount,
        paymentObj.totalAmount,
        orderObj.totalAmount,
        orderObj.amount
      );

  const explicitRefundAmount = parseMoneyValue(
    refundObj.amount,
    refundObj.refundAmount,
    refundObj.cancelAmount,
    obj.refundAmount,
    obj.cancelAmount,
    data.refundAmount,
    data.cancelAmount
  );

  const refundAmount =
    explicitRefundAmount ??
    (eventType === "payment.refunded" ? parsedAmount : null);

  const isPartialRefund = pickBoolValue(
    refundObj.partialRefund,
    refundObj.isPartialRefund,
    refundObj.isPartial,
    obj.partialRefund,
    obj.isPartialRefund,
    obj.isPartial,
    data.partialRefund,
    data.isPartialRefund
  );

  const merchantUid = pickStr(
    obj.merchantUid,
    paymentObj.merchantUid,
    orderObj.merchantUid,
    data.merchantUid
  );

  // 그로블 공식 웹훅 규격: payment.completed와 payment.refunded/cancel_requested 간 공통 매칭 키는 merchantUid
  const orderId = pickStr(
    merchantUid,
    obj.orderId,
    paymentObj.orderId,
    orderObj.orderId,
    obj.id
  );

  const currency =
    eventType === "payment.refunded"
      ? parseCurrencyFromObjects([refundObj, pricingObj, obj, paymentObj])
      : parseCurrencyFromObjects([pricingObj, obj, paymentObj, refundObj]);

  return {
    schemaVersion: pickStr(raw.version),
    eventId: pickStr(raw.id, raw.eventId),
    eventType,
    occurredAt: pickStr(raw.occurredAt, raw.createdAt, new Date().toISOString()),
    orderId,
    merchantUid,
    sellerReference: pickStr(
      obj.sellerReference,
      paymentObj.sellerReference,
      orderObj.sellerReference,
      obj.ref,
      obj.reference,
      data.sellerReference
    ),
    amount: parsedAmount,
    refundAmount,
    isPartialRefund,
    refundReason: pickStr(
      refundObj.reason,
      refundObj.cancelReason,
      cancelObj.reason,
      cancelObj.cancelReason,
      obj.cancelReason,
      obj.refundReason,
      data.cancelReason,
      data.reason
    ),
    currency,
    buyerName: pickStr(
      buyer.displayName,
      buyer.name,
      obj.buyerName,
      orderObj.buyerName
    ),
    buyerEmail: pickStr(buyer.email, obj.buyerEmail, orderObj.buyerEmail),
    buyerPhone: pickStr(
      buyer.phone,
      buyer.phoneNumber,
      obj.buyerPhone,
      orderObj.buyerPhone
    ),
  };
}

/**
 * 개인정보(PII: 구매자 이름/연락처/이메일, 카드번호, 자유 입력 답변·취소 사유)를 원천 배제한
 * 감사 로그 전용 요약 페이로드를 생성합니다. (pricing / content / payment / refund 포함)
 */
export function buildGrobleAuditPayload(
  raw: Record<string, unknown>,
  evt: ParsedGrobleEvent,
  verification?: GrobleAuditVerification
): GrobleAuditPayload {
  const {
    pricingObj,
    contentObj,
    paymentObj,
    paymentMethodObj,
    refundObj,
    cancelObj,
    optionsArr,
  } = extractGrobleBlocks(raw);

  const hasPricing =
    Object.keys(pricingObj).length > 0 || evt.amount !== null;
  const pricing = hasPricing
    ? {
        currency:
          "currency" in pricingObj
            ? parseCurrencyFromObjects([pricingObj]) || null
            : evt.currency || null,
        originalAmount: parseMoneyValue(pricingObj.originalAmount),
        finalAmount:
          Object.keys(pricingObj).length > 0
            ? parseMoneyValue(pricingObj.finalAmount)
            : evt.amount,
        couponDiscountAmount: parseMoneyValue(pricingObj.couponDiscountAmount),
        optionDiscountAmount: parseMoneyValue(pricingObj.optionDiscountAmount),
        hasCoupon: Boolean(
          pricingObj.coupon &&
            typeof pricingObj.coupon === "object" &&
            Object.keys(asRecord(pricingObj.coupon)).length > 0
        ),
      }
    : null;

  const optionIds = optionsArr
    .map((item) => {
      const rec = asRecord(item);
      const id = rec.optionId ?? rec.id;
      return typeof id === "string" || typeof id === "number" ? String(id) : "";
    })
    .filter(Boolean);

  const hasContent =
    Object.keys(contentObj).length > 0 || optionsArr.length > 0;
  const content = hasContent
    ? {
        id:
          typeof contentObj.id === "string" || typeof contentObj.id === "number"
            ? String(contentObj.id)
            : null,
        type: pickStr(contentObj.type) || null,
        title: pickStr(contentObj.title) || null,
        inputMode: pickStr(contentObj.inputMode) || null,
        paymentType: pickStr(contentObj.paymentType) || null,
        optionIds,
        optionCount: optionsArr.length,
      }
    : null;

  const purchasedAt = pickStr(paymentObj.purchasedAt, paymentObj.paidAt) || null;
  const methodType =
    pickStr(paymentMethodObj.type, paymentObj.method, paymentObj.payMethod) ||
    null;
  const cardName = pickStr(paymentMethodObj.cardName) || null;
  const payment =
    purchasedAt || methodType || cardName
      ? {
          purchasedAt,
          methodType,
          cardName,
        }
      : null;

  const hasRefund =
    Object.keys(refundObj).length > 0 ||
    Object.keys(cancelObj).length > 0 ||
    evt.eventType === "payment.refunded" ||
    evt.eventType === "payment.cancel_requested";
  const refund = hasRefund
    ? {
        amount: evt.refundAmount,
        currency:
          "currency" in refundObj
            ? parseCurrencyFromObjects([refundObj]) || null
            : evt.currency || null,
        partialRefund: evt.isPartialRefund,
        cancelledBy:
          pickStr(refundObj.cancelledBy, cancelObj.cancelledBy) || null,
        refundedAt:
          pickStr(
            refundObj.refundedAt,
            refundObj.cancelledAt,
            cancelObj.requestedAt
          ) || null,
        hasReason: Boolean(evt.refundReason),
      }
    : null;

  return {
    schemaVersion: evt.schemaVersion || null,
    eventId: evt.eventId || null,
    eventType: evt.eventType || "unknown",
    occurredAt: evt.occurredAt || null,
    merchantUid: evt.merchantUid || null,
    orderId: evt.orderId || null,
    sellerReference: evt.sellerReference || null,
    pricing,
    content,
    payment,
    refund,
    ...(verification ? { verification } : {}),
  };
}
