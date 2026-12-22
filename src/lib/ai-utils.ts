/**
 * 달토사주 공용 AI 호출·비용 계산·JSON 복구·외국어 누수 검증 유틸
 * - Gemini 키를 URL 쿼리가 아닌 x-goog-api-key 헤더로 전송
 * - Google AI Studio(generativelanguage.googleapis.com) 기본 사용 + Vertex AI Express(AQ.) 자동 폴백
 * - Gemini 4 / 3.x 공식 thinkingConfig(thinkingLevel) 제어로 지연·토큰 낭비·400 오류 방지
 * - 역할별 3-Tier 환경변수(GEMINI_MODEL_LITE / STANDARD / PREMIUM) 지원
 */

export type GeminiThinkingLevel = "MINIMAL" | "LOW" | "MEDIUM" | "HIGH";

export interface GeminiModelTierConfig {
  lite: string;
  standard: string;
  premium: string;
}

/**
 * 역할별 Gemini 모델 환경변수 표준 해석
 * - GEMINI_MODEL_STANDARD: 유료 리포트(990원 사주·궁합·프리미엄) 및 유료 상담 주력 (기본: GEMINI_MODEL 또는 gemini-helium)
 * - GEMINI_MODEL_LITE: 무료 기능(오늘의 일진·무료 수다권) 주력 및 주력 모델 지연/장애 시 경량 자동 폴백 (기본: gemini-3.5-flash-lite)
 * - GEMINI_MODEL_PREMIUM: 고단가 심층 추론용 (기본: gemini-4-neon)
 */
export function getGeminiModelConfig(): GeminiModelTierConfig {
  const lite =
    process.env.GEMINI_MODEL_LITE?.trim() || "gemini-3.5-flash-lite";
  const standard =
    process.env.GEMINI_MODEL_STANDARD?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    "gemini-helium";
  const premium =
    process.env.GEMINI_MODEL_PREMIUM?.trim() || "gemini-4-neon";
  return { lite, standard, premium };
}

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

/**
 * Gemini API 공식 단가 기준 비용 계산 (USD, 2026-12 기준, 1M 토큰당)
 * - thinking 토큰은 출력 단가로 합산, cached 토큰은 캐시 읽기 단가 적용
 */
export function calcGeminiCostUsd(
  model: string,
  promptTok: number,
  outTok: number,
  thinkTok: number,
  cachedTok = 0
): number {
  const m = model.toLowerCase();
  let inputRatePerM = 1.5;
  let outputRatePerM = 7.5;
  let cacheReadRatePerM = 0.075;

  if (m.includes("3.1-flash-lite")) {
    inputRatePerM = 0.25;
    outputRatePerM = 1.5;
    cacheReadRatePerM = 0.025;
  } else if (m.includes("flash-lite") || m.includes("lite")) {
    // gemini-3.5-flash-lite
    inputRatePerM = 0.3;
    outputRatePerM = 2.5;
    cacheReadRatePerM = 0.03;
  } else if (m.includes("carbon") || m.includes("argon")) {
    inputRatePerM = 4.0;
    outputRatePerM = 20.0;
    cacheReadRatePerM = 0.2;
  } else if (m.includes("neon")) {
    inputRatePerM = 3.0;
    outputRatePerM = 15.0;
    cacheReadRatePerM = 0.15;
  } else if (m.includes("helium") || m.includes("hydrogen")) {
    inputRatePerM = 1.5;
    outputRatePerM = 7.5;
    cacheReadRatePerM = 0.075;
  } else if (
    m.includes("3.8-flash") ||
    m.includes("3.7-flash") ||
    m.includes("3.6-flash")
  ) {
    // 2026-12-31까지 프로모션($0.75/$3.75), 2027-01-01부터 $1.50/$7.50
    const is2027OrLater = Date.now() >= Date.UTC(2027, 0, 1);
    inputRatePerM = is2027OrLater ? 1.5 : 0.75;
    outputRatePerM = is2027OrLater ? 7.5 : 3.75;
    cacheReadRatePerM = is2027OrLater ? 0.15 : 0.075;
  } else if (m.includes("3.1-pro")) {
    inputRatePerM = 2.0;
    outputRatePerM = 12.0;
    cacheReadRatePerM = 0.2;
  }

  const uncachedPromptTok = Math.max(0, promptTok - cachedTok);
  return (
    (uncachedPromptTok / 1_000_000) * inputRatePerM +
    (cachedTok / 1_000_000) * cacheReadRatePerM +
    ((outTok + thinkTok) / 1_000_000) * outputRatePerM
  );
}

function resolveGeminiThinkingConfig(
  model: string,
  explicitLevel?: GeminiThinkingLevel
): { thinkingLevel: string } | undefined {
  const lowerModel = model.toLowerCase();

  // Gemini Helium: minimal/low/medium/high/xhigh 지원 (기본값 low)
  if (lowerModel.includes("helium")) {
    const level = explicitLevel ? explicitLevel.toLowerCase() : "low";
    return { thinkingLevel: level };
  }

  // Gemini 4 계열 (hydrogen, neon, carbon, argon): low/medium/high/xhigh만 지원 (MINIMAL·thinkingBudget 불가)
  if (
    lowerModel.includes("gemini-4") ||
    lowerModel.includes("hydrogen") ||
    lowerModel.includes("neon") ||
    lowerModel.includes("carbon") ||
    lowerModel.includes("argon")
  ) {
    const level =
      explicitLevel && explicitLevel !== "MINIMAL"
        ? explicitLevel.toLowerCase()
        : "low";
    return { thinkingLevel: level };
  }

  // Gemini 3.x / Flash 계열 (3.5-flash-lite, 3.1-flash-lite 등): MINIMAL/LOW/MEDIUM/HIGH (thinkingBudget 사용 시 400 오류)
  if (lowerModel.includes("gemini-3") || lowerModel.includes("flash")) {
    return { thinkingLevel: explicitLevel ?? "LOW" };
  }

  return undefined;
}

type GeminiEndpointMode = "aistudio" | "vertex";

// 동일 프로세스 내 API 키별 정상 동작 엔드포인트 캐시 (불필요한 403 재시도 방지)
const RESOLVED_ENDPOINT_CACHE = new Map<string, GeminiEndpointMode>();

function getPreferredGeminiEndpointMode(): GeminiEndpointMode {
  return process.env.GEMINI_USE_VERTEX_EXPRESS?.trim().toLowerCase() === "true"
    ? "vertex"
    : "aistudio";
}

export function buildGeminiEndpoint(
  apiKey: string,
  modelName: string,
  mode?: GeminiEndpointMode
): string {
  const cleanModel = modelName.replace(/^models\//, "").trim();
  const resolvedMode =
    mode ??
    RESOLVED_ENDPOINT_CACHE.get(apiKey.trim().slice(0, 16)) ??
    getPreferredGeminiEndpointMode();

  if (resolvedMode === "vertex") {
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
  thinkingLevel?: GeminiThinkingLevel;
  timeoutMs?: number;
}): Promise<AiCallResult> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), params.timeoutMs ?? 15000);

  try {
    const trimmedKey = params.apiKey.trim();
    const keyFingerprint = trimmedKey.slice(0, 16);
    const thinkingConfig = resolveGeminiThinkingConfig(
      params.model,
      params.thinkingLevel
    );

    const generationConfig: Record<string, unknown> = {
      temperature: params.temperature ?? 0.8,
      maxOutputTokens: params.maxOutputTokens ?? 2048,
      responseMimeType: "application/json",
      ...(params.responseSchema ? { responseSchema: params.responseSchema } : {}),
      ...(thinkingConfig ? { thinkingConfig } : {}),
    };

    const payloadBody = JSON.stringify({
      systemInstruction: { parts: [{ text: params.systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
      generationConfig,
    });

    const primaryMode: GeminiEndpointMode =
      RESOLVED_ENDPOINT_CACHE.get(keyFingerprint) ??
      getPreferredGeminiEndpointMode();
    const modesToTry: GeminiEndpointMode[] =
      trimmedKey.startsWith("AQ.")
        ? [primaryMode, primaryMode === "aistudio" ? "vertex" : "aistudio"]
        : [primaryMode];

    let res: Response | null = null;
    let lastErrBody = "";

    for (let i = 0; i < modesToTry.length; i++) {
      const mode = modesToTry[i];
      const endpoint = buildGeminiEndpoint(trimmedKey, params.model, mode);
      res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": trimmedKey,
        },
        signal: controller.signal,
        body: payloadBody,
      });

      if (res.ok) {
        RESOLVED_ENDPOINT_CACHE.set(keyFingerprint, mode);
        break;
      }

      lastErrBody = await res.text().catch(() => "");
      // AQ. 키가 다른 엔드포인트(Vertex ↔ AI Studio) 전용인 경우 403 시 즉시 반대편으로 재시도
      if (res.status === 403 && i + 1 < modesToTry.length) {
        continue;
      }
      break;
    }

    clearTimeout(tid);
    const latencyMs = Date.now() - startedAt;

    if (!res || !res.ok) {
      return {
        ok: false,
        status: res?.status ?? 0,
        usage: ZERO_USAGE,
        costUsd: 0,
        latencyMs,
        errorMessage: `HTTP ${res?.status ?? 0}: ${lastErrBody.slice(0, 220)}`,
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
      thinkingTokens,
      cachedTokens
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

export const AI_PSEUDONYM_LABEL = "내담자";

/**
 * 국외 AI API 전송 전 민감 개인식별정보(휴대폰번호·이메일·주민번호·선택적 실명) 마스킹/가명화.
 * - 모든 해외 AI 호출 시 연락처·이메일·주민번호 패턴을 자동 제거한다.
 * - replaceName=true(예: DeepSeek 비상 폴백) 시 실명·상대방 이름도 '내담자'로 치환한다.
 */
export function sanitizeTextForOverseasAi(
  text: string,
  options?: { namesToMask?: Array<string | undefined | null>; replaceNames?: boolean }
): string {
  if (!text) return "";
  let out = text
    // 한국 주민등록번호 패턴
    .replace(/\b\d{6}\s*[-–]\s*[1-4]\d{6}\b/g, "[비식별번호]")
    // 한국 휴대폰/유선전화 번호 패턴
    .replace(/\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/g, "[연락처비식별]")
    .replace(/\b0(?:2|[3-6]\d|70)[-\s.]?\d{3,4}[-\s.]?\d{4}\b/g, "[연락처비식별]")
    // 이메일 주소 패턴
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[이메일비식별]");

  if (options?.replaceNames && Array.isArray(options.namesToMask)) {
    const names = Array.from(
      new Set(
        options.namesToMask
          .map((n) => (n || "").trim())
          .filter((n) => n.length >= 2 && n !== AI_PSEUDONYM_LABEL && n !== "고객" && n !== "회원" && n !== "익명")
      )
    ).sort((a, b) => b.length - a.length);

    for (const name of names) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(escaped, "g"), AI_PSEUDONYM_LABEL);
    }
  }

  return out;
}

/**
 * 가명화('내담자')된 AI 응답을 화면 표시용 사용자 호칭으로 복원
 */
export function restorePseudonymName(
  text: string | undefined,
  displayName: string
): string | undefined {
  if (!text) return text;
  const cleanName = displayName.trim();
  if (!cleanName || cleanName === AI_PSEUDONYM_LABEL) return text;
  return text.replace(/내담자(?=님)/g, cleanName);
}
