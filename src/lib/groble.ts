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
  eventId: string;
  eventType: string;
  occurredAt: string;
  orderId: string;
  sellerReference: string;
  amount: number | null;
  currency: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
}

export function parseGrobleWebhookPayload(
  raw: Record<string, unknown>
): ParsedGrobleEvent {
  const data =
    raw.data && typeof raw.data === "object"
      ? (raw.data as Record<string, unknown>)
      : {};
  const obj =
    data.object && typeof data.object === "object"
      ? (data.object as Record<string, unknown>)
      : data;
  const buyer =
    obj.buyer && typeof obj.buyer === "object"
      ? (obj.buyer as Record<string, unknown>)
      : obj.customer && typeof obj.customer === "object"
        ? (obj.customer as Record<string, unknown>)
        : {};

  const pickStr = (...vals: unknown[]): string => {
    for (const v of vals) {
      if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
  };

  const rawAmount =
    obj.amount ??
    obj.paidAmount ??
    obj.totalAmount ??
    obj.finalPrice ??
    obj.totalPrice ??
    obj.price;
  const cleanedAmountStr =
    typeof rawAmount === "string"
      ? rawAmount.replace(/,/g, "").trim()
      : "";
  const parsedAmount =
    typeof rawAmount === "number" && Number.isFinite(rawAmount)
      ? Math.round(rawAmount)
      : cleanedAmountStr && /^\d+(\.\d+)?$/.test(cleanedAmountStr)
        ? Math.round(Number(cleanedAmountStr))
        : null;

  return {
    eventId: pickStr(raw.id, raw.eventId),
    eventType: pickStr(raw.type, raw.eventType),
    occurredAt: pickStr(raw.occurredAt, raw.createdAt, new Date().toISOString()),
    orderId: pickStr(obj.orderId, obj.id, obj.merchantUid),
    sellerReference: pickStr(
      obj.sellerReference,
      obj.ref,
      obj.reference,
      data.sellerReference
    ),
    amount: parsedAmount,
    currency: pickStr(obj.currency) || "KRW",
    buyerName: pickStr(buyer.name, obj.buyerName),
    buyerEmail: pickStr(buyer.email, obj.buyerEmail),
    buyerPhone: pickStr(buyer.phone, buyer.phoneNumber, obj.buyerPhone),
  };
}
