/**
 * 달토사주 공용 AI 호출·비용 계산·JSON 복구·외국어 누수 검증 유틸
 * - Gemini 키를 URL 쿼리가 아닌 x-goog-api-key 헤더로 전송
 * - Vertex AI Express 키(AQ. 접두어) 자동 분기
 * - Flash 모델 thinkingBudget: 0 제어로 지연·토큰 낭비 방지
 */

export interface AiTokenUsage {
  promptTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cachedTokens: number;
  totalTokens: number;
}

export interface AiCallResult {
  ok: boolean;
  status: number;
  rawText?: string;
  usage: AiTokenUsage;
  costUsd: number;
  latencyMs: number;
  errorMessage?: string;
}

const ZERO_USAGE: AiTokenUsage = {
  promptTokens: 0,
  outputTokens: 0,
  thinkingTokens: 0,
  cachedTokens: 0,
  totalTokens: 0,
};

export function usdToKrw(usd: number, rate = 1400): number {
  return Math.round(usd * rate * 100) / 100;
}

export function calcDeepSeekCostUsd(
  model: string,
  cacheHit: number,
  cacheMiss: number,
  output: number
): number {
  const nowUtc = new Date();
  const dayUtc = nowUtc.getUTCDay(); // 1..5 Mon-Fri
  const hourUtc = nowUtc.getUTCHours();
  const isPeak =
    dayUtc >= 1 &&
    dayUtc <= 5 &&
    ((hourUtc >= 1 && hourUtc < 4) || (hourUtc >= 6 && hourUtc < 10));
  const isPro = model.includes("pro");
  const hitRate = isPro ? (isPeak ? 0.044 : 0.022) : isPeak ? 0.006 : 0.003;
  const missRate = isPro ? (isPeak ? 1.32 : 0.66) : isPeak ? 0.3 : 0.15;
  const outRate = isPro ? (isPeak ? 3.96 : 1.98) : isPeak ? 1.2 : 0.6;
  return (
    (cacheHit / 1_000_000) * hitRate +
    (cacheMiss / 1_000_000) * missRate +
    (output / 1_000_000) * outRate
  );
}

export function calcGeminiCostUsd(
  model: string,
  promptTok: number,
  outTok: number,
  thinkTok: number
): number {
  const isLite = model.includes("lite");
  const isHydrogen = model.includes("hydrogen");
  const inputRatePerM = isLite ? 0.075 : isHydrogen ? 0.5 : 0.15;
  const outputRatePerM = isLite ? 0.3 : isHydrogen ? 2.0 : 0.6;
  return (
    (promptTok / 1_000_000) * inputRatePerM +
    ((outTok + thinkTok) / 1_000_000) * outputRatePerM
  );
}

export function buildGeminiEndpoint(apiKey: string, modelName: string): string {
  const cleanModel = modelName.replace(/^models\//, "").trim();
  if (apiKey.trim().startsWith("AQ.")) {
    return `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(cleanModel)}:generateContent`;
  }
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
}

export async function callGeminiApi(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseSchema?: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<AiCallResult> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), params.timeoutMs ?? 15000);

  try {
    const endpoint = buildGeminiEndpoint(params.apiKey, params.model);
    const lowerModel = params.model.toLowerCase();
    const thinkingConfig = lowerModel.includes("hydrogen")
      ? { thinkingLevel: "low" }
      : lowerModel.includes("flash")
        ? { thinkingBudget: 0 }
        : undefined;

    const generationConfig: Record<string, unknown> = {
      temperature: params.temperature ?? 0.8,
      maxOutputTokens: params.maxOutputTokens ?? 2048,
      responseMimeType: "application/json",
      ...(params.responseSchema ? { responseSchema: params.responseSchema } : {}),
      ...(thinkingConfig ? { thinkingConfig } : {}),
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": params.apiKey.trim(),
      },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: params.systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
        generationConfig,
      }),
    });
    clearTimeout(tid);
    const latencyMs = Date.now() - startedAt;

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      return {
        ok: false,
        status: res.status,
        usage: ZERO_USAGE,
        costUsd: 0,
        latencyMs,
        errorMessage: `HTTP ${res.status}: ${errBody.slice(0, 220)}`,
      };
    }

    const data = await res.json();
    const parts = (data?.candidates?.[0]?.content?.parts ?? []) as Array<{
      text?: string;
      thought?: boolean;
    }>;
    const rawText =
      parts.find((p) => !p.thought && typeof p.text === "string")?.text ??
      parts[parts.length - 1]?.text;

    const meta = (data?.usageMetadata ?? {}) as {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      thoughtsTokenCount?: number;
      cachedContentTokenCount?: number;
      totalTokenCount?: number;
    };
    const promptTokens = meta.promptTokenCount ?? 0;
    const outputTokens = meta.candidatesTokenCount ?? 0;
    const thinkingTokens = meta.thoughtsTokenCount ?? 0;
    const cachedTokens = meta.cachedContentTokenCount ?? 0;
    const totalTokens =
      meta.totalTokenCount ?? promptTokens + outputTokens + thinkingTokens;
    const costUsd = calcGeminiCostUsd(
      params.model,
      promptTokens,
      outputTokens,
      thinkingTokens
    );

    return {
      ok: Boolean(rawText),
      status: res.status,
      rawText,
      usage: {
        promptTokens,
        outputTokens,
        thinkingTokens,
        cachedTokens,
        totalTokens,
      },
      costUsd,
      latencyMs,
      ...(rawText ? {} : { errorMessage: "Empty Gemini candidate text" }),
    };
  } catch (err) {
    clearTimeout(tid);
    return {
      ok: false,
      status: 0,
      usage: ZERO_USAGE,
      costUsd: 0,
      latencyMs: Date.now() - startedAt,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function callDeepSeekApi(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<AiCallResult> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), params.timeoutMs ?? 15000);

  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.apiKey.trim()}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: params.model,
        messages: [
          { role: "system", content: params.systemInstruction },
          { role: "user", content: params.userPrompt },
        ],
        temperature: params.temperature ?? 0.8,
        max_tokens: params.maxTokens ?? 2048,
        response_format: { type: "json_object" },
        thinking: { type: "disabled" },
      }),
    });
    clearTimeout(tid);
    const latencyMs = Date.now() - startedAt;

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      return {
        ok: false,
        status: res.status,
        usage: ZERO_USAGE,
        costUsd: 0,
        latencyMs,
        errorMessage: `HTTP ${res.status}: ${errBody.slice(0, 220)}`,
      };
    }

    const data = await res.json();
    const rawText = data?.choices?.[0]?.message?.content as string | undefined;
    const u = (data?.usage ?? {}) as {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
      prompt_cache_hit_tokens?: number;
      prompt_cache_miss_tokens?: number;
      prompt_tokens_details?: { cached_tokens?: number };
    };
    const promptTokens = u.prompt_tokens ?? 0;
    const outputTokens = u.completion_tokens ?? 0;
    const cachedTokens =
      u.prompt_cache_hit_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0;
    const cacheMissTokens =
      u.prompt_cache_miss_tokens ?? Math.max(0, promptTokens - cachedTokens);
    const totalTokens = u.total_tokens ?? promptTokens + outputTokens;
    const costUsd = calcDeepSeekCostUsd(
      params.model,
      cachedTokens,
      cacheMissTokens,
      outputTokens
    );

    return {
      ok: Boolean(rawText),
      status: res.status,
      rawText,
      usage: {
        promptTokens,
        outputTokens,
        thinkingTokens: 0,
        cachedTokens,
        totalTokens,
      },
      costUsd,
      latencyMs,
      ...(rawText ? {} : { errorMessage: "Empty DeepSeek completion content" }),
    };
  } catch (err) {
    clearTimeout(tid);
    return {
      ok: false,
      status: 0,
      usage: ZERO_USAGE,
      costUsd: 0,
      latencyMs: Date.now() - startedAt,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * 코드펜스·앞뒤 설명 문장·트레일링 콤마가 섞인 LLM 출력에서 JSON 객체를 안전하게 복구 파싱
 */
export function extractJsonObject<T = Record<string, unknown>>(
  rawText: string
): T | null {
  const cleaned = (rawText || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!cleaned) return null;

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // 첫 '{' ~ 마지막 '}' 슬라이싱 + 트레일링 콤마 제거 재시도
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      const sliced = cleaned
        .slice(start, end + 1)
        .replace(/,\s*([}\]])/g, "$1");
      try {
        return JSON.parse(sliced) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * 1:1 상담 JSON 파싱 실패 시에도 "reply"와 "suggestions" 필드를 부분 복구
 */
export function parseChatReplyPayload(
  rawText: string
): { reply: string; suggestions: string[] } | null {
  const parsed = extractJsonObject<{
    reply?: unknown;
    suggestions?: unknown;
  }>(rawText);

  if (parsed && typeof parsed.reply === "string" && parsed.reply.trim()) {
    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.filter((s): s is string => typeof s === "string")
      : [];
    return { reply: parsed.reply.trim(), suggestions };
  }

  // JSON이 중간에 끊겼을 때 "reply": "..." 복구
  const replyMatch = rawText.match(
    /"reply"\s*:\s*"((?:\\.|[^"\\])+)"/
  );
  if (!replyMatch) return null;
  try {
    const decodedReply = JSON.parse(`"${replyMatch[1]}"`) as string;
    const suggestions: string[] = [];
    const sugBlock = rawText.match(/"suggestions"\s*:\s*\[([\s\S]*?)\]/);
    if (sugBlock) {
      const itemRegex = /"((?:\\.|[^"\\])+)"/g;
      let m: RegExpExecArray | null;
      while ((m = itemRegex.exec(sugBlock[1])) !== null) {
        try {
          suggestions.push(JSON.parse(`"${m[1]}"`) as string);
        } catch {
          // ignore malformed item
        }
      }
    }
    return decodedReply.trim()
      ? { reply: decodedReply.trim(), suggestions }
      : null;
  } catch {
    return null;
  }
}

/**
 * 일본어 가나, 키릴 문자, 6자 이상 연속 한자(중국어 문장 혼입), 7단어 이상 연속 영문 문장 누수 감지
 */
export function hasForeignLeakage(text: string): boolean {
  const clean = (text || "").trim();
  if (!clean) return false;
  if (/[\u3040-\u30ff]/.test(clean)) return true; // 히라가나·가타카나
  if (/[\u0400-\u04ff]/.test(clean)) return true; // 키릴 문자
  if (/[\u4e00-\u9fff]{6,}/.test(clean)) return true; // 6자 이상 연속 한자
  if (/(?:[A-Za-z]{2,}\s+){6,}[A-Za-z]{2,}/.test(clean)) return true; // 7단어 이상 연속 영어 문장
  return false;
}
