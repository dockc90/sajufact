import { NextRequest, NextResponse } from "next/server";
import {
  createOrderAccessToken,
  isValidPhoneDigits,
  isValidPin,
  normalizePhoneDigits,
  verifyPin,
} from "@/lib/order-security";
import { findOrdersByPhoneDigits, sanitizeOrderRow } from "@/lib/order-db";
import {
  checkPinLock,
  phoneAttemptScope,
  recordPinFailure,
  resetPinAttempts,
} from "@/lib/pin-attempts";
import { findWalletByPhoneDigits, sanitizeWalletRow } from "@/lib/wallet-db";
import { createWalletAccessToken } from "@/lib/wallet-security";

export async function GET() {
  return NextResponse.json(
    { ok: false, error: "지갑 복구는 POST /api/wallet/auth (JSON)으로만 가능합니다." },
    { status: 405 }
  );
}

/**
 * 휴대폰 번호 + 4자리 PIN으로 당근 지갑 + 결제한 사주 결과지 일괄 복구
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { phone?: string; pin?: string };
    const phoneDigits = normalizePhoneDigits(body.phone);

    if (!isValidPhoneDigits(phoneDigits)) {
      return NextResponse.json(
        { ok: false, error: "휴대폰 번호(숫자 10~11자리)를 정확히 입력해 주세요." },
        { status: 400 }
      );
    }

    if (!isValidPin(body.pin)) {
      return NextResponse.json(
        { ok: false, error: "열람 비밀번호(숫자 4자리 PIN)를 입력해 주세요." },
        { status: 400 }
      );
    }

    const phoneScope = phoneAttemptScope(phoneDigits);
    const lock = await checkPinLock(phoneScope);
    if (lock.locked) {
      return NextResponse.json(
        {
          ok: false,
          locked: true,
          retryAfterSeconds: lock.retryAfterSeconds,
          error: `비밀번호를 5회 연속 잘못 입력하여 잠시 잠겼습니다. ${Math.ceil(
            lock.retryAfterSeconds / 60
          )}분 후 다시 시도해 주세요.`,
        },
        { status: 429 }
      );
    }

    const [walletRow, orderRows] = await Promise.all([
      findWalletByPhoneDigits(phoneDigits),
      findOrdersByPhoneDigits(phoneDigits),
    ]);

    const walletMatched = Boolean(
      walletRow && walletRow.pin_hash && verifyPin(body.pin, walletRow.pin_hash)
    );
    const matchedOrders = orderRows.filter(
      (o) => Boolean(o.pin_hash) && verifyPin(body.pin, o.pin_hash)
    );

    if (!walletMatched && matchedOrders.length === 0) {
      const fail = await recordPinFailure(phoneScope);
      if (fail.locked) {
        return NextResponse.json(
          {
            ok: false,
            locked: true,
            retryAfterSeconds: fail.retryAfterSeconds,
            error:
              "비밀번호를 5회 연속 잘못 입력하여 10분간 조회가 제한되었습니다.",
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          ok: false,
          remainingAttempts: fail.remainingAttempts,
          error: `입력하신 휴대폰 번호 또는 4자리 PIN이 일치하는 내역이 없습니다. (남은 시도 ${fail.remainingAttempts}회)`,
        },
        { status: 401 }
      );
    }

    await resetPinAttempts(phoneScope);

    const walletToken =
      walletMatched && walletRow && walletRow.pin_hash
        ? createWalletAccessToken(walletRow.wallet_id, walletRow.pin_hash)
        : null;

    const orders = matchedOrders.map((row) => {
      const sanitized = sanitizeOrderRow(row);
      return {
        orderCode: sanitized.orderCode,
        accessToken: createOrderAccessToken(sanitized.orderCode, row.pin_hash),
        order: sanitized,
      };
    });

    return NextResponse.json({
      ok: true,
      wallet: walletMatched && walletRow ? sanitizeWalletRow(walletRow) : null,
      walletToken,
      orders,
    });
  } catch (err) {
    console.error("[Wallet Auth POST] Unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "지갑 인증 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
