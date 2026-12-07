import { after, NextRequest, NextResponse } from "next/server";
import { BUSINESS_INFO } from "@/lib/legal";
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
import { findWalletByPhoneDigits, sanitizeWalletRow } from "@/lib/wallet-db";
import { createWalletAccessToken } from "@/lib/wallet-security";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";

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

      const [candidates, walletRow] = await Promise.all([
        findOrdersByPhoneDigits(phoneDigits),
        findWalletByPhoneDigits(phoneDigits),
      ]);
      const matched = candidates.filter(
        (row) => Boolean(row.pin_hash) && verifyPin(pin, row.pin_hash)
      );
      const walletMatched = Boolean(
        walletRow && walletRow.pin_hash && verifyPin(pin, walletRow.pin_hash)
      );

      if (matched.length === 0 && !walletMatched) {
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
              error: `비밀번호를 5회 연속 잘못 입력하여 10분간 조회가 잠겼습니다. 잠시 후 다시 시도하거나 고객센터 이메일(${BUSINESS_INFO.email})로 PIN 재설정을 요청해 주세요.`,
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
            error: `일치하는 주문·당근 지갑이 없거나 비밀번호가 올바르지 않습니다. (남은 시도 ${failStatus.remainingAttempts}회)`,
          },
          { status: 401 }
        );
      }

      try {
        after(() => resetPinAttempts(scope));
      } catch {
        void resetPinAttempts(scope);
      }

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

      const walletPayload =
        walletMatched && walletRow && walletRow.pin_hash
          ? {
              wallet: sanitizeWalletRow(walletRow),
              walletToken: createWalletAccessToken(
                walletRow.wallet_id,
                walletRow.pin_hash
              ),
            }
          : { wallet: null, walletToken: null };

      return NextResponse.json({
        ok: true,
        mode: "phone",
        count: items.length,
        items,
        ...walletPayload,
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

    // 레거시 주문(pin_hash IS NULL) 또는 현재 180일 휴대폰 OTP 세션 소유 주문은 바로 열람 허용
    const phoneSession = getPhoneSessionFromRequest(req);
    const orderPhoneDigits = normalizePhoneDigits(
      row.phone_digits || row.keeper_phone
    );
    if (
      !row.pin_hash ||
      (phoneSession &&
        orderPhoneDigits &&
        phoneSession.phoneDigits === orderPhoneDigits)
    ) {
      const sanitized = sanitizeOrderRow(row);
      const accessToken = createOrderAccessToken(
        sanitized.orderCode,
        row.pin_hash ?? null
      );
      return NextResponse.json({
        ok: true,
        mode: "orderCode",
        count: 1,
        items: [{ ...sanitized, accessToken }],
      });
    }

    if (row.pin_hash === "otp_protected") {
      return NextResponse.json(
        {
          ok: false,
          requiresPhoneAuth: true,
          error:
            "이 주문은 휴대폰 6자리 문자 인증으로 보호됩니다. 상단 '휴대폰 문자 인증' 탭에서 본인 번호를 인증해 주세요.",
        },
        { status: 401 }
      );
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
            error: `비밀번호를 5회 연속 잘못 입력하여 10분간 조회가 잠겼습니다. 잠시 후 다시 시도하거나 고객센터 이메일(${BUSINESS_INFO.email})로 PIN 재설정을 요청해 주세요.`,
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

    try {
      after(() => resetPinAttempts(scope));
    } catch {
      void resetPinAttempts(scope);
    }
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
