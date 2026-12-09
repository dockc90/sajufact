import type { NextRequest } from "next/server";

const MAX_BUCKETS = 10_000;
const RATE_LIMIT_BUCKETS = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function getClientIpFromRequest(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

function evictOldestIfNeeded() {
  if (RATE_LIMIT_BUCKETS.size < MAX_BUCKETS) return;
  const firstKey = RATE_LIMIT_BUCKETS.keys().next().value;
  if (firstKey !== undefined) {
    RATE_LIMIT_BUCKETS.delete(firstKey);
  }
}

export function checkRateLimit(
  key: string,
  options: { max: number; windowMs: number; nowMs?: number }
): RateLimitResult {
  const now = options.nowMs ?? Date.now();
  const windowStart = now - options.windowMs;
  const existing = (RATE_LIMIT_BUCKETS.get(key) ?? []).filter(
    (ts) => ts > windowStart
  );

  if (existing.length >= options.max) {
    const oldest = existing[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + options.windowMs - now) / 1000)
    );
    RATE_LIMIT_BUCKETS.set(key, existing);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  evictOldestIfNeeded();
  existing.push(now);
  RATE_LIMIT_BUCKETS.set(key, existing);
  return {
    allowed: true,
    remaining: Math.max(0, options.max - existing.length),
    retryAfterSeconds: 0,
  };
}

export function clearRateLimitStore(): void {
  RATE_LIMIT_BUCKETS.clear();
}
