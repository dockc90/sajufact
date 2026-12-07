import { after } from "next/server";
import { getSupabaseConfig } from "@/lib/order-db";
import { usdToKrw } from "@/lib/ai-utils";

export type AiUsageOperation = "analyze" | "chat" | "regenerate";
export type AiUsageStatus = "success" | "validation_failed" | "error";

export interface AiUsageLogInput {
  operation: AiUsageOperation;
  provider: "gemini" | "deepseek" | "fallback";
  model: string;
  menu?: string | null;
  orderCode?: string | null;
  userName?: string | null;
  attempt?: number;
  status: AiUsageStatus;
  promptTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
  cachedTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number;
  latencyMs?: number;
  errorMessage?: string | null;
}

export interface AiUsageLogRow {
  id: string;
  operation: AiUsageOperation;
  provider: string;
  model: string;
  menu: string | null;
  order_code: string | null;
  user_name: string | null;
  attempt: number;
  status: AiUsageStatus;
  prompt_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  cached_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  estimated_cost_krw: number;
  latency_ms: number | null;
  error_message: string | null;
  created_at: string;
}

// 마이그레이션 미적용 환경에서 반복 404 노이즈 방지 (5분 백오프)
let missingTableUntilMs = 0;

/**
 * AI 호출 원가·토큰·상태를 전용 원장 테이블(saju_ai_usage_logs)에 비동기 기록
 * - 마이그레이션이 아직 적용되지 않은 환경에서도 에러를 던지지 않고 무중단 동작
 */
export async function logAiUsage(entry: AiUsageLogInput): Promise<boolean> {
  if (Date.now() < missingTableUntilMs) return false;
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return false;

  const costUsd = Number((entry.estimatedCostUsd ?? 0).toFixed(6));
  const costKrw = usdToKrw(costUsd);
  const promptTokens = Math.max(0, Math.round(entry.promptTokens ?? 0));
  const outputTokens = Math.max(0, Math.round(entry.outputTokens ?? 0));
  const thinkingTokens = Math.max(0, Math.round(entry.thinkingTokens ?? 0));
  const cachedTokens = Math.max(0, Math.round(entry.cachedTokens ?? 0));
  const totalTokens = Math.max(
    0,
    Math.round(
      entry.totalTokens ?? promptTokens + outputTokens + thinkingTokens
    )
  );

  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/saju_ai_usage_logs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        operation: entry.operation,
        provider: entry.provider,
        model: entry.model,
        menu: entry.menu ?? null,
        order_code: entry.orderCode ?? null,
        user_name: entry.userName ? entry.userName.slice(0, 20) : null,
        attempt: Math.max(1, entry.attempt ?? 1),
        status: entry.status,
        prompt_tokens: promptTokens,
        output_tokens: outputTokens,
        thinking_tokens: thinkingTokens,
        cached_tokens: cachedTokens,
        total_tokens: totalTokens,
        estimated_cost_usd: costUsd,
        estimated_cost_krw: costKrw,
        latency_ms:
          typeof entry.latencyMs === "number"
            ? Math.max(0, Math.round(entry.latencyMs))
            : null,
        error_message: entry.errorMessage
          ? entry.errorMessage.slice(0, 300)
          : null,
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    if (res.status === 404) {
      missingTableUntilMs = Date.now() + 5 * 60_000;
      return false;
    }
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(tid);
  }
}

/**
 * Next.js after() (Vercel waitUntil)로 응답 반환 직후 백그라운드 기록을 보장
 * - 사용자 응답 지연 0ms 유지 + 서버리스 컨텍스트 동결로 인한 로그 유실 방지
 */
export function scheduleAiUsageLog(entry: AiUsageLogInput): void {
  try {
    after(async () => {
      await logAiUsage(entry);
    });
  } catch {
    void logAiUsage(entry);
  }
}

/**
 * 관리자 분석용 전용 AI 로그 조회
 * - 테이블이 아직 생성되지 않은 경우 null을 반환하여 기존 report_json->aiUsage 집계로 자연스럽게 폴백
 */
export async function fetchAiUsageLogs(
  limit = 2000
): Promise<AiUsageLogRow[] | null> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) return null;

  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_ai_usage_logs?select=id,operation,provider,model,menu,order_code,user_name,attempt,status,prompt_tokens,output_tokens,thinking_tokens,cached_tokens,total_tokens,estimated_cost_usd,estimated_cost_krw,latency_ms,error_message,created_at&order=created_at.desc&limit=${limit}`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        signal: controller.signal,
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as AiUsageLogRow[];
  } catch {
    return null;
  } finally {
    clearTimeout(tid);
  }
}
