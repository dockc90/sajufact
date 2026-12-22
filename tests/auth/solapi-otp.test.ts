import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractSixDigitOtp } from "@/lib/in-app-browser";
import {
  buildOtpSmsText,
  getSolapiConfigStatus,
  sendOtpViaSolapi,
} from "@/lib/solapi";

function estimateEucKrBytes(text: string): number {
  let bytes = 0;
  for (const ch of text) {
    bytes += ch.charCodeAt(0) > 0x7f ? 2 : 1;
  }
  return bytes;
}

describe("Solapi SMS-only OTP delivery (Alimtalk disabled)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.SOLAPI_API_KEY = "test-key";
    process.env.SOLAPI_API_SECRET = "test-secret";
    process.env.SOLAPI_SENDER_PHONE = "01059694365";
    process.env.SOLAPI_PFID = "KA01PF_TEST";
    process.env.SOLAPI_OTP_TEMPLATE_ID = "KA01TP_TEST";
    process.env.SOLAPI_PREFER_ALIMTALK = "true";
    delete process.env.FIXIE_URL;
    delete process.env.SOLAPI_HTTP_PROXY_URL;
    delete process.env.SOLAPI_PROXY_URL;
    delete process.env.OTP_TEST_MODE;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("formats clean SMS OTP without WebOTP @domain suffix within 90 EUC-KR bytes", () => {
    const text = buildOtpSmsText("408625");
    expect(text).toBe("[달토사주] 인증번호 408625 입니다. (3분 유효)");
    expect(text).not.toContain("@daltosaju.com");
    expect(estimateEucKrBytes(text)).toBeLessThanOrEqual(90);
    expect(extractSixDigitOtp(text)).toBe("408625");
  });

  it("always sends SMS and never uses Alimtalk even when PFID/template env vars exist", async () => {
    const status = getSolapiConfigStatus();
    expect(status.alimtalkConfigured).toBe(false);
    expect(status.smsConfigured).toBe(true);
    expect(status.ready).toBe(true);
    expect(status.mode).toBe("sms_only");

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ failedMessageList: [] }), { status: 200 })
    );

    const res = await sendOtpViaSolapi("01033973500", "408625");

    expect(res).toEqual({ ok: true, channel: "sms" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      messages: Array<Record<string, unknown>>;
    };
    expect(body.messages[0]?.from).toBe("01059694365");
    expect(body.messages[0]?.kakaoOptions).toBeUndefined();
    expect(String(body.messages[0]?.text)).toBe(
      "[달토사주] 인증번호 408625 입니다. (3분 유효)"
    );
  });

  it("reports unconfigured when sender phone is missing even if Alimtalk env vars exist", async () => {
    delete process.env.SOLAPI_SENDER_PHONE;
    const status = getSolapiConfigStatus();
    expect(status.ready).toBe(false);
    expect(status.mode).toBe("unconfigured");

    const res = await sendOtpViaSolapi("01033973500", "408625");
    expect(res.ok).toBe(false);
    expect(res.channel).toBe("none");
  });
});
