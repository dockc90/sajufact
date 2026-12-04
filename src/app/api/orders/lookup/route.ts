import { NextRequest, NextResponse } from "next/server";
import {
  createOrderAccessToken,
  isValidPhoneDigits,
  isValidPin,
  normalizePhoneDigits,
  verifyPin,
} from "@/lib/order-security";
import {
  checkPinLock,
  orderAttemptScope,
  phoneAttemptScope,
  recordPinFailure,
  resetPinAttempts,
} from "@/lib/pin-attempts";
import {
  findOrderByCode,
  findOrdersByPhoneDigits,
  sanitizeOrderRow,
} from "@/lib/order-db";

interface LookupBody {
  mode?: "phone" | "orderCode";
  phone?: string;
  orderCode?: string;
  pin?: string;
}

/**
 * 보안 규칙: PIN이 URL 쿼리/서버 로그에 남지 않도록 GET 조회를 전면 차단합니다.
 */
export async function GET() {
  return NextResponse.json(
    {
      ok: false,
      error: "보안을 위해 주문 조회는 POST /api/orders/lookup (JSON)으로만 가능합니다.",
    },
    { status: 405 }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as LookupBody;
    const mode =
      body.mode === "orderCode" || (!body.mode && body.orderCode && !body.phone)
        ? "orderCode"
        : "phone";

    if (mode === "phone") {
      const phoneDigits = normalizePhoneDigits(body.phone);
      const pin = (body.pin || "").trim();

      if (!isValidPhoneDigits(phoneDigits)) {
        return NextResponse.json(
          {
            ok: false,
            error: "휴대폰 번호(숫자 10~11자리)를 정확히 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      if (!isValidPin(pin)) {
        return NextResponse.json(
          {
            ok: false,
            error: "열람 비밀번호(숫자 4자리 PIN)를 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      const scope = phoneAttemptScope(phoneDigits);
      const lockStatus = await checkPinLock(scope);
      if (lockStatus.locked) {
        return NextResponse.json(
          {
            ok: false,
            locked: true,
            retryAfterSeconds: lockStatus.retryAfterSeconds,
            lockedUntil: lockStatus.lockedUntil,
            error:
              "비밀번호를 5회 연속 잘못 입력하여 10분간 조회가 잠겼습니다. 잠시 후 다시 시도해 주세요.",
          },
          {
            status: 429,
            headers: { "Retry-After": String(lockStatus.retryAfterSeconds) },
          }
        );
      }

      const candidates = await findOrdersByPhoneDigits(phoneDigits);
      const matched = candidates.filter(
        (row) => Boolean(row.pin_hash) && verifyPin(pin, row.pin_hash)
      );

      if (matched.length === 0) {
        // 가입/주문 존재 여부 추측 방지를 위해 없는 번호도 동일하게 실패 횟수 집계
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
              error:
                "비밀번호를 5회 연속 잘못 입력하여 10분간 조회가 잠겼습니다. 잠시 후 다시 시도하거나 고객센터에 PIN 재설정을 요청해 주세요.",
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
            remainingAttempts: failStatus.remainingAttempts,
            error: `일치하는 주문이 없거나 비밀번호가 올바르지 않습니다. (남은 시도 ${failStatus.remainingAttempts}회)`,
          },
          { status: 401 }
        );
      }

      await resetPinAttempts(scope);

      const items = matched.map((row) => {
        const sanitized = sanitizeOrderRow(row);
        const accessToken = createOrderAccessToken(
          sanitized.orderCode,
          row.pin_hash
        );
        return {
          ...sanitized,
          accessToken,
        };
      });

      return NextResponse.json({
        ok: true,
        mode: "phone",
        count: items.length,
        items,
      });
    }

    // Mode 2: 주문번호로 찾기 (PIN 도입 전 레거시 주문은 주문번호만으로 하위 호환 열람 허용)
    const orderCode = (body.orderCode || "").trim();
    const pin = (body.pin || "").trim();

    if (!orderCode) {
      return NextResponse.json(
        { ok: false, error: "주문번호를 입력해 주세요." },
        { status: 400 }
      );
    }

    const scope = orderAttemptScope(orderCode);
    const lockStatus = await checkPinLock(scope);
    if (lockStatus.locked) {
      return NextResponse.json(
        {
          ok: false,
          locked: true,
          retryAfterSeconds: lockStatus.retryAfterSeconds,
          lockedUntil: lockStatus.lockedUntil,
          error:
            "비밀번호를 5회 연속 잘못 입력하여 10분간 조회가 잠겼습니다. 잠시 후 다시 시도해 주세요.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(lockStatus.retryAfterSeconds) },
        }
      );
    }

    const { row } = await findOrderByCode(orderCode);
    if (!row) {
      const failStatus = await recordPinFailure(scope);
      if (failStatus.locked) {
        return NextResponse.json(
          {
            ok: false,
            locked: true,
            retryAfterSeconds: failStatus.retryAfterSeconds,
            lockedUntil: failStatus.lockedUntil,
            error:
              "조회에 5회 연속 실패하여 10분간 잠겼습니다. 잠시 후 다시 시도해 주세요.",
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
          remainingAttempts: failStatus.remainingAttempts,
          error: `일치하는 주문을 찾을 수 없거나 비밀번호가 올바르지 않습니다. (남은 시도 ${failStatus.remainingAttempts}회)`,
        },
        { status: 401 }
      );
    }

    // 레거시 주문(pin_hash IS NULL): PIN 없이 주문번호만으로 열람 허용
    if (!row.pin_hash) {
      const sanitized = sanitizeOrderRow(row);
      const accessToken = createOrderAccessToken(sanitized.orderCode, null);
      return NextResponse.json({
        ok: true,
        mode: "orderCode",
        count: 1,
        items: [{ ...sanitized, accessToken }],
      });
    }

    // PIN 보호 주문
    if (!isValidPin(pin)) {
      return NextResponse.json(
        {
          ok: false,
          requiresPin: true,
          error: "이 주문은 4자리 숫자 비밀번호가 필요합니다.",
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
            error:
              "비밀번호를 5회 연속 잘못 입력하여 10분간 조회가 잠겼습니다. 잠시 후 다시 시도하거나 고객센터에 PIN 재설정을 요청해 주세요.",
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
          remainingAttempts: failStatus.remainingAttempts,
          error: `비밀번호가 올바르지 않습니다. (남은 시도 ${failStatus.remainingAttempts}회)`,
        },
        { status: 401 }
      );
    }

    await resetPinAttempts(scope);
    const sanitized = sanitizeOrderRow(row);
    const accessToken = createOrderAccessToken(
      sanitized.orderCode,
      row.pin_hash
    );

    return NextResponse.json({
      ok: true,
      mode: "orderCode",
      count: 1,
      items: [{ ...sanitized, accessToken }],
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "주문 조회 요청 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }
}
