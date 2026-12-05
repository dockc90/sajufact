import crypto from "crypto";
import { normalizePhoneDigits } from "@/lib/order-security";

export interface SolapiConfigStatus {
  smsConfigured: boolean;
  alimtalkConfigured: boolean;
  mode: "alimtalk_and_sms" | "sms_only" | "unconfigured";
}

export function getSolapiConfigStatus(): SolapiConfigStatus {
  const apiKey = process.env.SOLAPI_API_KEY?.trim();
  const apiSecret = process.env.SOLAPI_API_SECRET?.trim();
  const sender = normalizePhoneDigits(process.env.SOLAPI_SENDER_PHONE);
  const pfId = process.env.SOLAPI_PFID?.trim();
  const templateId = process.env.SOLAPI_OTP_TEMPLATE_ID?.trim();

  const smsConfigured = Boolean(apiKey && apiSecret && sender.length >= 8);
  const alimtalkConfigured = Boolean(smsConfigured && pfId && templateId);

  return {
    smsConfigured,
    alimtalkConfigured,
    mode: alimtalkConfigured
      ? "alimtalk_and_sms"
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
 * - SOLAPI_PFID + SOLAPI_OTP_TEMPLATE_ID가 있으면 카카오 알림톡 우선 발송 + SMS 자동 대체 발송(disableSms: false)
 * - 그렇지 않으면 등록된 발신번호로 SMS 단문 발송
 * - 문자 메시지는 iOS/Android 자동완성(one-time-code) 인식률을 높이기 위해 6자리 숫자를 명확히 포함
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

  if (!apiKey || !apiSecret || sender.length < 8) {
    return {
      ok: false,
      channel: "none",
      error:
        "문자 인증(솔라피) 설정이 아직 완료되지 않았습니다. 잠시 후 다시 시도해 주세요.",
    };
  }

  const smsText = `[달토사주] 본인확인 인증번호 [${code}]를 입력해 주세요. (3분 이내 유효)`;

  const messagePayload: Record<string, unknown> = {
    to: normalizePhoneDigits(phoneDigits),
    from: sender,
    text: smsText,
  };

  const useAlimtalk = Boolean(pfId && templateId);
  if (useAlimtalk) {
    messagePayload.kakaoOptions = {
      pfId,
      templateId,
      variables: {
        "#{code}": code,
        "#{인증번호}": code,
      },
      disableSms: false,
    };
  }

  try {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(
      "https://api.solapi.com/messages/v4/send-many/detail",
      {
        method: "POST",
        headers: {
          Authorization: createSolapiAuthHeader(apiKey, apiSecret),
          "Content-Type": "application/json; charset=utf-8",
        },
        body: JSON.stringify({ messages: [messagePayload] }),
        signal: controller.signal,
        cache: "no-store",
      }
    );
    clearTimeout(tid);

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error("[Solapi] Send failed:", res.status, errBody.slice(0, 300));
      return {
        ok: false,
        channel: useAlimtalk ? "alimtalk" : "sms",
        error: "인증번호 문자 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.",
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
      error: "문자 발송 서버 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.",
    };
  }
}
