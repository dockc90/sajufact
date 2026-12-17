import crypto from "crypto";
import { fetch as undiciFetch, ProxyAgent } from "undici";
import { normalizePhoneDigits } from "@/lib/order-security";

let cachedProxyUrl = "";
let cachedProxyAgent: ProxyAgent | null = null;

function getHttpProxyAgent(proxyUrl: string): ProxyAgent {
  if (!cachedProxyAgent || cachedProxyUrl !== proxyUrl) {
    cachedProxyUrl = proxyUrl;
    cachedProxyAgent = new ProxyAgent(proxyUrl);
  }
  return cachedProxyAgent;
}

export interface SolapiConfigStatus {
  apiKeyConfigured: boolean;
  smsConfigured: boolean;
  alimtalkConfigured: boolean;
  proxyConfigured: boolean;
  ready: boolean;
  mode: "alimtalk_and_sms" | "alimtalk_only" | "sms_only" | "unconfigured";
}

export function getSolapiConfigStatus(): SolapiConfigStatus {
  const apiKey = process.env.SOLAPI_API_KEY?.trim();
  const apiSecret = process.env.SOLAPI_API_SECRET?.trim();
  const sender = normalizePhoneDigits(process.env.SOLAPI_SENDER_PHONE);
  const pfId = process.env.SOLAPI_PFID?.trim();
  const templateId = process.env.SOLAPI_OTP_TEMPLATE_ID?.trim();
  const proxyUrl =
    process.env.FIXIE_URL?.trim() ||
    process.env.SOLAPI_HTTP_PROXY_URL?.trim() ||
    process.env.SOLAPI_PROXY_URL?.trim();

  const apiKeyConfigured = Boolean(apiKey && apiSecret);
  const smsConfigured = Boolean(apiKeyConfigured && sender.length >= 8);
  const alimtalkConfigured = Boolean(apiKeyConfigured && pfId && templateId);
  const proxyConfigured = Boolean(proxyUrl);
  const ready = alimtalkConfigured || smsConfigured;

  return {
    apiKeyConfigured,
    smsConfigured,
    alimtalkConfigured,
    proxyConfigured,
    ready,
    mode:
      alimtalkConfigured && smsConfigured
        ? "alimtalk_and_sms"
        : alimtalkConfigured
          ? "alimtalk_only"
          : smsConfigured
            ? "sms_only"
            : "unconfigured",
  };
}

function createSolapiAuthHeader(apiKey: string, apiSecret: string): string {
  const date = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString("hex");
  const signature = crypto
    .createHmac("sha256", apiSecret)
    .update(date + salt)
    .digest("hex");
  return `HMAC-SHA256 apiKey=${apiKey}, date=${date}, salt=${salt}, signature=${signature}`;
}

export interface SendOtpMessageResult {
  ok: boolean;
  channel: "alimtalk" | "sms" | "test_mock" | "none";
  error?: string;
}

/**
 * 솔라피(Solapi) REST API v4로 6자리 인증번호 발송:
 * - SOLAPI_PFID + SOLAPI_OTP_TEMPLATE_ID가 있으면 카카오 알림톡으로 발송
 *   - SOLAPI_SENDER_PHONE이 없으면(또는 SOLAPI_DISABLE_SMS="true") 알림톡 단독 발송(disableSms: true, from/text 생략 → 고정 IP 불필요)
 *   - SOLAPI_SENDER_PHONE이 함께 설정되어 있으면 SMS 자동 대체 발송(disableSms: false)
 * - 알림톡 미설정이고 SOLAPI_SENDER_PHONE만 있으면 SMS 단문 발송
 */
export async function sendOtpViaSolapi(
  phoneDigits: string,
  code: string
): Promise<SendOtpMessageResult> {
  // 로컬/자동화 E2E 테스트 전용 모의 발송 (프로덕션에서는 절대 비활성화)
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.OTP_TEST_MODE === "true"
  ) {
    return { ok: true, channel: "test_mock" };
  }

  const apiKey = process.env.SOLAPI_API_KEY?.trim() || "";
  const apiSecret = process.env.SOLAPI_API_SECRET?.trim() || "";
  const sender = normalizePhoneDigits(process.env.SOLAPI_SENDER_PHONE);
  const pfId = process.env.SOLAPI_PFID?.trim() || "";
  const templateId = process.env.SOLAPI_OTP_TEMPLATE_ID?.trim() || "";

  const useAlimtalk = Boolean(pfId && templateId);
  const hasSender = sender.length >= 8;

  if (!apiKey || !apiSecret || (!useAlimtalk && !hasSender)) {
    return {
      ok: false,
      channel: "none",
      error:
        "휴대폰 문자 인증 설정이 아직 완료되지 않았습니다. 잠시 후 다시 시도해 주세요.",
    };
  }

  // 링크·대괄호 없이 깔끔한 SMS 단문(EUC-KR 90바이트 이내) 유지 — 갤럭시 알림창 복사 및 iOS/Android one-time-code 자동완성 최적화
  const smsText = `[달토사주] 인증번호 ${code} 입니다. (3분 유효)`;

  const messagePayload: Record<string, unknown> = {
    to: normalizePhoneDigits(phoneDigits),
  };

  if (useAlimtalk) {
    const disableSms = !hasSender || process.env.SOLAPI_DISABLE_SMS === "true";
    if (!disableSms && hasSender) {
      messagePayload.from = sender;
    }
    messagePayload.kakaoOptions = {
      pfId,
      templateId,
      variables: {
        "#{인증번호}": code,
        "#{code}": code,
      },
      disableSms,
    };
  } else {
    messagePayload.from = sender;
    messagePayload.text = smsText;
  }

  const httpProxyUrl =
    process.env.FIXIE_URL?.trim() || process.env.SOLAPI_HTTP_PROXY_URL?.trim() || "";
  const reverseProxyBase = process.env.SOLAPI_PROXY_URL?.trim().replace(/\/+$/, "") || "";
  const proxySecret = process.env.SOLAPI_PROXY_SECRET?.trim() || "";
  const apiBase = httpProxyUrl
    ? "https://api.solapi.com"
    : reverseProxyBase || "https://api.solapi.com";
  const headers: Record<string, string> = {
    Authorization: createSolapiAuthHeader(apiKey, apiSecret),
    "Content-Type": "application/json; charset=utf-8",
  };
  if (!httpProxyUrl && reverseProxyBase && proxySecret) {
    headers["X-Proxy-Secret"] = proxySecret;
  }

  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), 10000);
  try {
    const endpoint = `${apiBase}/messages/v4/send-many/detail`;
    const body = JSON.stringify({ messages: [messagePayload] });
    const res = httpProxyUrl
      ? await undiciFetch(endpoint, {
          method: "POST",
          headers,
          body,
          signal: controller.signal,
          dispatcher: getHttpProxyAgent(httpProxyUrl),
        })
      : await fetch(endpoint, {
          method: "POST",
          headers,
          body,
          signal: controller.signal,
          cache: "no-store",
        });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("[Solapi] Send failed:", res.status, errBody.slice(0, 300));
      return {
        ok: false,
        channel: useAlimtalk ? "alimtalk" : "sms",
        error: useAlimtalk
          ? "인증번호 알림톡 발송에 실패했습니다. 잠시 후 다시 시도해 주세요."
          : "인증번호 문자 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.",
      };
    }

    // Solapi v4 send-many/detail은 부분 실패 시에도 HTTP 200 + failedMessageList를 반환할 수 있음
    const parsedBody = (await res.json().catch(() => null)) as {
      failedMessageList?: Array<{ statusMessage?: string; statusCode?: string }>;
    } | null;
    if (
      Array.isArray(parsedBody?.failedMessageList) &&
      parsedBody.failedMessageList.length > 0
    ) {
      console.error(
        "[Solapi] Partial send failure (HTTP 200):",
        JSON.stringify(parsedBody.failedMessageList).slice(0, 300)
      );
      return {
        ok: false,
        channel: useAlimtalk ? "alimtalk" : "sms",
        error: useAlimtalk
          ? "인증번호 알림톡 발송이 거부되었습니다. 휴대폰 번호를 확인해 주세요."
          : "인증번호 문자 발송이 거부되었습니다. 휴대폰 번호를 확인해 주세요.",
      };
    }

    return {
      ok: true,
      channel: useAlimtalk ? "alimtalk" : "sms",
    };
  } catch (err) {
    console.error("[Solapi] Network error:", err);
    return {
      ok: false,
      channel: useAlimtalk ? "alimtalk" : "sms",
      error: "인증번호 발송 서버 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.",
    };
  } finally {
    clearTimeout(tid);
  }
}
