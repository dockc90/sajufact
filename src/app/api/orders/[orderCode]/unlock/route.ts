import { NextRequest, NextResponse } from "next/server";
import { BUSINESS_INFO } from "@/lib/legal";
import {
  createOrderAccessToken,
  isValidPin,
  maskCustomerName,
  verifyPin,
} from "@/lib/order-security";
import {
  checkPinLock,
  orderAttemptScope,
  recordPinFailure,
  resetPinAttempts,
} from "@/lib/pin-attempts";
import {
  fetchOrderChatMessages,
  findOrderByCode,
  sanitizeOrderRow,
} from "@/lib/order-db";
import { safeDecodeURIComponent } from "@/lib/utils";

export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[orderCode]/unlock">
) {
  const { orderCode: rawCode } = await ctx.params;
  const orderCode = safeDecodeURIComponent(rawCode);
  if (!orderCode) {
    return NextResponse.json(
      { ok: false, error: "주문번호가 필요합니다." },
      { status: 400 }
    );
  }

  try {
    const body = (await req.json()) as { pin?: string };
    const pin = (body.pin || "").trim();

    const scope = orderAttemptScope(orderCode);
    const lockStatus = await checkPinLock(scope);
    if (lockStatus.locked) {
      return NextResponse.json(
        {
          ok: false,
          locked: true,
          retryAfterSeconds: lockStatus.retryAfterSeconds,
          lockedUntil: lockStatus.lockedUntil,
          error: `비밀번호를 5회 연속 잘못 입력하여 10분간 잠겼습니다. 잠시 후 다시 시도하거나 고객센터 이메일(${BUSINESS_INFO.email})로 PIN 재설정을 요청해 주세요.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(lockStatus.retryAfterSeconds) },
        }
      );
    }

    const { row, schemaError } = await findOrderByCode(orderCode);
    if (schemaError) {
      return NextResponse.json(
        { ok: false, error: schemaError },
        { status: 503 }
      );
    }

    if (!row) {
      const failStatus = await recordPinFailure(scope);
      if (failStatus.locked) {
        return NextResponse.json(
          {
            ok: false,
            locked: true,
            retryAfterSeconds: failStatus.retryAfterSeconds,
            lockedUntil: failStatus.lockedUntil,
            error: "5회 연속 실패하여 10분간 잠겼습니다.",
          },
          {
            status: 429,
            headers: { "Retry-After": String(failStatus.retryAfterSeconds) },
          }
        );
      }
      return NextResponse.json(
        { ok: false, error: "해당 주문을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    const resolvedCode = row.order_code || row.id;

    // 레거시 주문(pin_hash IS NULL)은 즉시 열람 토큰 발급
    if (!row.pin_hash) {
      const accessToken = createOrderAccessToken(resolvedCode, null);
      const messages = await fetchOrderChatMessages(resolvedCode);
      return NextResponse.json({
        ok: true,
        accessToken,
        order: sanitizeOrderRow(row),
        messages,
      });
    }

    // 휴대폰 OTP 전용 보호 주문은 4자리 PIN으로 열 수 없으므로 실패 횟수 누적 전 바로 안내
    if (row.pin_hash === "otp_protected") {
      return NextResponse.json(
        {
          ok: false,
          requiresPhoneAuth: true,
          orderCode: resolvedCode,
          customerNameMasked: maskCustomerName(row.user_name),
          error:
            "이 결과지는 휴대폰 6자리 문자 인증으로 보호되고 있습니다. 휴대폰 번호 인증으로 열어 주세요.",
        },
        { status: 401 }
      );
    }

    if (!isValidPin(pin)) {
      return NextResponse.json(
        {
          ok: false,
          requiresPin: true,
          orderCode: resolvedCode,
          customerNameMasked: maskCustomerName(row.user_name),
          error: "숫자 4자리 열람 비밀번호를 입력해 주세요.",
        },
        { status: 400 }
      );
    }

    if (!verifyPin(pin, row.pin_hash)) {
      const failStatus = await recordPinFailure(scope);
      if (failStatus.locked) {
        return NextResponse.json(
          {
            ok: false,
            locked: true,
            failedCount: failStatus.failedCount,
            remainingAttempts: 0,
            retryAfterSeconds: failStatus.retryAfterSeconds,
            lockedUntil: failStatus.lockedUntil,
            error: `비밀번호를 5회 연속 잘못 입력하여 10분간 잠겼습니다. 잠시 후 다시 시도하거나 고객센터 이메일(${BUSINESS_INFO.email})로 PIN 재설정을 요청해 주세요.`,
          },
          {
            status: 429,
            headers: { "Retry-After": String(failStatus.retryAfterSeconds) },
          }
        );
      }

      return NextResponse.json(
        {
          ok: false,
          requiresPin: true,
          orderCode: resolvedCode,
          customerNameMasked: maskCustomerName(row.user_name),
          remainingAttempts: failStatus.remainingAttempts,
          error: `비밀번호가 일치하지 않습니다. (남은 시도 ${failStatus.remainingAttempts}회)`,
        },
        { status: 401 }
      );
    }

    await resetPinAttempts(scope);
    const accessToken = createOrderAccessToken(resolvedCode, row.pin_hash);
    const messages = await fetchOrderChatMessages(resolvedCode);

    return NextResponse.json({
      ok: true,
      accessToken,
      order: sanitizeOrderRow(row),
      messages,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
