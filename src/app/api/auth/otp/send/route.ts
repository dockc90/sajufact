import { NextRequest, NextResponse } from "next/server";
import {
  isValidPhoneDigits,
  maskPhoneNumber,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { prepareOtpIssue, rollbackOtpIssue } from "@/lib/otp-store";
import { getSolapiConfigStatus, sendOtpViaSolapi } from "@/lib/solapi";

export const maxDuration = 20;

export async function GET() {
  return NextResponse.json(
    { ok: false, error: "POST 요청으로만 인증번호를 발송할 수 있습니다." },
    { status: 405 }
  );
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "127.0.0.1";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { phone?: string };
    const phoneDigits = normalizePhoneDigits(body.phone);

    if (!isValidPhoneDigits(phoneDigits)) {
      return NextResponse.json(
        {
          ok: false,
          error: "휴대폰 번호(숫자 10~11자리)를 정확히 입력해 주세요.",
        },
        { status: 400 }
      );
    }

    const solapiStatus = getSolapiConfigStatus();
    const isTestMode =
      process.env.NODE_ENV !== "production" &&
      process.env.OTP_TEST_MODE === "true";

    if (!solapiStatus.ready && !isTestMode) {
      return NextResponse.json(
        {
          ok: false,
          notConfigured: true,
          error:
            "카카오 알림톡 인증 설정이 준비 중입니다. 설정 완료 후 바로 휴대폰 6자리 인증을 이용하실 수 있습니다.",
        },
        { status: 503 }
      );
    }

    const issued = await prepareOtpIssue(phoneDigits, getClientIp(req));
    if (!issued.ok) {
      return NextResponse.json(
        {
          ok: false,
          retryAfterSeconds: issued.retryAfterSeconds,
          error: issued.error,
        },
        {
          status: issued.status,
          headers: { "Retry-After": String(issued.retryAfterSeconds) },
        }
      );
    }

    const sendRes = await sendOtpViaSolapi(phoneDigits, issued.code);
    if (!sendRes.ok) {
      await rollbackOtpIssue(phoneDigits);
      return NextResponse.json(
        {
          ok: false,
          error: sendRes.error || "인증번호 발송에 실패했습니다.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      phoneMasked: maskPhoneNumber(phoneDigits),
      channel: sendRes.channel,
      expiresInSeconds: issued.expiresInSeconds,
      cooldownSeconds: issued.cooldownSeconds,
    });
  } catch (err) {
    console.error("[OTP Send POST] Unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "인증번호 발송 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
