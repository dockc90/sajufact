import crypto from "node:crypto";
import { NextRequest } from "next/server";

export interface CreateJsonRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
}

export interface CreateSignedGrobleWebhookRequestOptions {
  secret: string;
  timestamp?: number;
  idempotencyKey?: string;
  previousSignature?: string;
  signatureOverride?: string;
  headers?: Record<string, string>;
}

function serializeCookies(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join("; ");
}

/**
 * Create a NextRequest with an optional JSON body, custom headers, and Cookie header
 * so route handlers reading `req.cookies.get(...)` behave identically to Next.js runtime.
 */
export function createJsonRequest(
  url: string,
  body: unknown,
  opts: CreateJsonRequestOptions = {}
): NextRequest {
  const method = (opts.method ?? "POST").toUpperCase();
  const headers = new Headers(opts.headers);

  if (opts.cookies && Object.keys(opts.cookies).length > 0 && !headers.has("cookie")) {
    headers.set("cookie", serializeCookies(opts.cookies));
  }

  const hasBody = method !== "GET" && method !== "HEAD" && body !== undefined;
  if (hasBody && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  return new NextRequest(url, {
    method,
    headers,
    ...(hasBody ? { body: JSON.stringify(body) } : {}),
  });
}

/**
 * Compute Groble HMAC-SHA256 hex digest over `{timestamp}.{rawBody}` matching src/lib/groble.ts.
 */
export function signGrobleBody(
  rawBody: string | Buffer,
  timestamp: string,
  secret: string
): string {
  const rawBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, "utf8");
  const prefix = Buffer.from(`${timestamp}.`, "utf8");
  return crypto
    .createHmac("sha256", secret)
    .update(Buffer.concat([prefix, rawBuf]))
    .digest("hex");
}

/**
 * Create a signed Groble webhook NextRequest targeting `/api/webhooks/groble`.
 */
export function createSignedGrobleWebhookRequest(
  payload: Record<string, unknown>,
  opts: CreateSignedGrobleWebhookRequestOptions
): NextRequest {
  const rawBody = JSON.stringify(payload);
  const timestamp = String(opts.timestamp ?? Math.floor(Date.now() / 1000));
  const signature = opts.signatureOverride ?? signGrobleBody(rawBody, timestamp, opts.secret);

  const headers = new Headers(opts.headers);
  headers.set("content-type", "application/json");
  headers.set("x-groble-timestamp", timestamp);
  headers.set("x-groble-signature", signature);

  if (opts.previousSignature !== undefined) {
    headers.set("x-groble-signature-previous", opts.previousSignature);
  }
  if (opts.idempotencyKey !== undefined) {
    headers.set("x-groble-idempotency-key", opts.idempotencyKey);
  }

  return new NextRequest("http://localhost/api/webhooks/groble", {
    method: "POST",
    headers,
    body: rawBody,
  });
}
