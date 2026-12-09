import { NextRequest, NextResponse } from "next/server";
import {
  createOrderAccessToken,
  isValidPhoneDigits,
  maskPhoneNumber,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { findOrdersByPhoneDigits, sanitizeOrderRow } from "@/lib/order-db";
import { verifyAndConsumeOtp } from "@/lib/otp-store";
import { setPhoneSessionCookie } from "@/lib/phone-session";
import {
  buildSafeWalletProfilePatch,
  createPhoneWallet,
  findWalletByPhoneDigits,
  isPlaceholderWalletProfile,
  sanitizeWalletRow,
  updateWalletFields,
} from "@/lib/wallet-db";
import { createWalletAccessToken } from "@/lib/wallet-security";
import { extractUtmFromRequest, type UtmAttribution } from "@/lib/utm";

export async function GET() {
  return NextResponse.json(
    { ok: false, error: "POST 요청으로만 인증번호를 확인할 수 있습니다." },
    { status: 405 }
  );
}

/**
 * 휴대폰 6자리 OTP 검증 -> 180일 HttpOnly 세션 쿠키 발급 + 당근 지갑 & 사주 결과지 일괄 복구
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      phone?: string;
      code?: string;
      utm?: Partial<UtmAttribution> | null;
      profile?: {
        name?: string;
        birthDate?: string;
        gender?: "female" | "male";
        calendarType?: "solar" | "lunar";
        birthHour?: string;
      };
    };

    const phoneDigits = normalizePhoneDigits(body.phone);
    const code = (body.code || "").replace(/\D/g, "").trim();

    if (!isValidPhoneDigits(phoneDigits)) {
      return NextResponse.json(
        {
          ok: false,
          error: "휴대폰 번호(숫자 10~11자리)를 정확히 입력해 주세요.",
        },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { ok: false, error: "수신한 숫자 6자리 인증번호를 입력해 주세요." },
        { status: 400 }
      );
    }

    const check = await verifyAndConsumeOtp(phoneDigits, code);
    if (!check.ok) {
      return NextResponse.json(
        {
          ok: false,
          remainingAttempts: check.remainingAttempts,
          error: check.error,
        },
        { status: check.status }
      );
    }

    // 기존 휴대폰 지갑 조회 또는 신규 생성 (초기 당근 0, PIN 없음)
    const utm = extractUtmFromRequest(req, body.utm);
    let walletRow = await findWalletByPhoneDigits(phoneDigits);
    if (!walletRow) {
      const created = await createPhoneWallet({
        phoneDigits,
        pinHash: null,
        profile: body.profile,
        initialCoins: 0,
        utm,
      });
      if (!created.row) {
        return NextResponse.json(
          {
            ok: false,
            error:
              created.error ||
              "휴대폰 지갑을 생성하지 못했습니다. DB 마이그레이션 상태를 확인해 주세요.",
          },
          { status: 500 }
        );
      }
      walletRow = created.row;
    } else if (isPlaceholderWalletProfile(walletRow)) {
      const profilePatch = buildSafeWalletProfilePatch(body.profile);
      if (profilePatch) {
        const synced = await updateWalletFields(walletRow.wallet_id, profilePatch).catch(
          () => null
        );
        if (synced) walletRow = synced;
      }
    }

    // 해당 휴대폰 번호의 모든 사주 주문 함께 복구
    const orderRows = await findOrdersByPhoneDigits(phoneDigits);
    const orders = orderRows.map((row) => {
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

    const walletToken = walletRow.pin_hash
      ? createWalletAccessToken(walletRow.wallet_id, walletRow.pin_hash)
      : null;

    const res = NextResponse.json({
      ok: true,
      authenticated: true,
      phoneMasked: maskPhoneNumber(phoneDigits),
      wallet: sanitizeWalletRow(walletRow),
      walletToken,
      orders,
    });

    // 180일 장기 HttpOnly 쿠키 발급 (iOS 7일 localStorage 삭제 회피 + XSS 안전)
    setPhoneSessionCookie(res, req, phoneDigits);

    return res;
  } catch (err) {
    console.error("[OTP Verify POST] Unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "인증번호 확인 처리 중 오류가 발생했습니다." },
      { status: 400 }
    );
  }
}
