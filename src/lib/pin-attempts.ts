export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCK_DURATION_MS = 10 * 60 * 1000; // 10분

export interface PinAttemptStatus {
  locked: boolean;
  failedCount: number;
  remainingAttempts: number;
  retryAfterSeconds: number;
  lockedUntil: string | null;
}

interface PinAttemptRow {
  scope_key: string;
  failed_count: number;
  locked_until: string | null;
  last_failed_at: string | null;
  updated_at: string;
}

// Supabase 미설정 로컬 개발/장애 대비 메모리 폴백
const MEMORY_ATTEMPTS = new Map<string, PinAttemptRow>();

function getSupabaseConfig() {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return { supabaseUrl, supabaseKey };
}

export function phoneAttemptScope(phoneDigits: string): string {
  return `phone:${phoneDigits}`;
}

export function orderAttemptScope(orderCode: string): string {
  return `order:${orderCode.trim()}`;
}

function rowToStatus(row: PinAttemptRow | null, nowMs: number): PinAttemptStatus {
  if (!row) {
    return {
      locked: false,
      failedCount: 0,
      remainingAttempts: MAX_PIN_ATTEMPTS,
      retryAfterSeconds: 0,
      lockedUntil: null,
    };
  }

  if (row.locked_until) {
    const lockMs = new Date(row.locked_until).getTime();
    if (!Number.isNaN(lockMs) && lockMs > nowMs) {
      return {
        locked: true,
        failedCount: row.failed_count,
        remainingAttempts: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((lockMs - nowMs) / 1000)),
        lockedUntil: row.locked_until,
      };
    }
    // 이전 잠금이 이미 만료됨 -> 새로운 시도로 초기화 상태 반환
    return {
      locked: false,
      failedCount: 0,
      remainingAttempts: MAX_PIN_ATTEMPTS,
      retryAfterSeconds: 0,
      lockedUntil: null,
    };
  }

  const count = Math.max(0, Number(row.failed_count) || 0);
  return {
    locked: false,
    failedCount: count,
    remainingAttempts: Math.max(0, MAX_PIN_ATTEMPTS - count),
    retryAfterSeconds: 0,
    lockedUntil: null,
  };
}

async function fetchAttemptRow(scopeKey: string): Promise<PinAttemptRow | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return MEMORY_ATTEMPTS.get(scopeKey) ?? null;
  }

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/pin_attempts?scope_key=eq.${encodeURIComponent(scopeKey)}&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    );
    if (!res.ok) {
      return MEMORY_ATTEMPTS.get(scopeKey) ?? null;
    }
    const rows = (await res.json()) as PinAttemptRow[];
    return rows[0] ?? null;
  } catch {
    return MEMORY_ATTEMPTS.get(scopeKey) ?? null;
  }
}

async function upsertAttemptRow(row: PinAttemptRow): Promise<void> {
  MEMORY_ATTEMPTS.set(row.scope_key, row);
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return;

  try {
    await fetch(`${supabaseUrl}/rest/v1/pin_attempts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(row),
      cache: "no-store",
    });
  } catch {
    // ignore network error; memory fallback updated
  }
}

export async function checkPinLock(scopeKey: string): Promise<PinAttemptStatus> {
  const nowMs = Date.now();
  const row = await fetchAttemptRow(scopeKey);
  return rowToStatus(row, nowMs);
}

export async function recordPinFailure(scopeKey: string): Promise<PinAttemptStatus> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const existing = await fetchAttemptRow(scopeKey);

  // 기존 잠금이 아직 유효하면 그대로 유지
  if (existing?.locked_until) {
    const lockMs = new Date(existing.locked_until).getTime();
    if (!Number.isNaN(lockMs) && lockMs > nowMs) {
      return rowToStatus(existing, nowMs);
    }
  }

  // 만료된 잠금이면 카운터를 0부터 다시 시작
  const prevCount =
    existing && !existing.locked_until
      ? Math.max(0, Number(existing.failed_count) || 0)
      : 0;
  const nextCount = prevCount + 1;
  const shouldLock = nextCount >= MAX_PIN_ATTEMPTS;
  const lockedUntil = shouldLock
    ? new Date(nowMs + PIN_LOCK_DURATION_MS).toISOString()
    : null;

  const nextRow: PinAttemptRow = {
    scope_key: scopeKey,
    failed_count: nextCount,
    locked_until: lockedUntil,
    last_failed_at: nowIso,
    updated_at: nowIso,
  };

  await upsertAttemptRow(nextRow);
  return rowToStatus(nextRow, nowMs);
}

export async function resetPinAttempts(scopeKey: string): Promise<void> {
  MEMORY_ATTEMPTS.delete(scopeKey);
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return;

  try {
    await fetch(
      `${supabaseUrl}/rest/v1/pin_attempts?scope_key=eq.${encodeURIComponent(scopeKey)}`,
      {
        method: "DELETE",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: "return=minimal",
        },
        cache: "no-store",
      }
    );
  } catch {
    // ignore
  }
}

export async function fetchAllActivePinLocks(): Promise<
  Record<string, PinAttemptStatus>
> {
  const nowMs = Date.now();
  const result: Record<string, PinAttemptStatus> = {};

  for (const [k, row] of MEMORY_ATTEMPTS.entries()) {
    const status = rowToStatus(row, nowMs);
    if (status.failedCount > 0 || status.locked) {
      result[k] = status;
    }
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return result;

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/pin_attempts?select=scope_key,failed_count,locked_until,last_failed_at,updated_at&limit=500`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    );
    if (!res.ok) return result;
    const rows = (await res.json()) as PinAttemptRow[];
    for (const row of rows) {
      const status = rowToStatus(row, nowMs);
      if (status.failedCount > 0 || status.locked) {
        result[row.scope_key] = status;
      }
    }
  } catch {
    // ignore
  }
  return result;
}
