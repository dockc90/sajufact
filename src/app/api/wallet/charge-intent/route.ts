import { NextRequest, NextResponse } from "next/server";
import {
  buildGrobleCheckoutUrl,
  getCarrotPackageById,
} from "@/lib/carrot-packages";
import { normalizePhoneDigits } from "@/lib/order-security";
import {
  getPhoneSessionFromRequest,
  setPhoneSessionCookie,
  shouldRefreshPhoneSession,
} from "@/lib/phone-session";
import {
  createChargeIntent,
  createPhoneWallet,
  findWalletById,
  findWalletByPhoneDigits,
  sanitizeWalletRow,
  type WalletDbRow,
} from "@/lib/wallet-db";
import {
  generateChargeRefCode,
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

interface ChargeIntentRequestBody {
  packId?: string;
  profile?: {
    name?: string;
    birthDate?: string;
    gender?: "female" | "male";
    calendarType?: "solar" | "lunar";
    birthHour?: string;
  };
}

export async function GET() {
  return NextResponse.json(
    { ok: false, error: "POST 요청으로만 당근 충전 세션을 생성할 수 있습니다." },
    { status: 405 }
  );
}

/**
 * 그로블(Groble) Pro 당근 충전 세션 생성:
 * - 180일 HttpOnly 휴대폰 OTP 세션 쿠키(주 인증) 또는 기존 X-Wallet-Token 인증 필요
 * - 미인증 상태면 401 { requiresPhoneAuth: true } 반환 -> 모달 내 인라인 6자리 문자 인증 진행
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ChargeIntentRequestBody;
    const pkg = getCarrotPackageById(body.packId);
    if (!pkg) {
      return NextResponse.json(
        { ok: false, error: "올바른 당근 패키지를 선택해 주세요." },
        { status: 400 }
      );
    }

    let walletRow: WalletDbRow | null = null;
    let phoneDigits = "";

    // 1) 180일 HttpOnly 휴대폰 OTP 세션 쿠키 확인 (기본 인증)
    const phoneSession = getPhoneSessionFromRequest(req);
    if (phoneSession) {
      phoneDigits = phoneSession.phoneDigits;
      walletRow = await findWalletByPhoneDigits(phoneDigits);
      if (!walletRow) {
        const created = await createPhoneWallet({
          phoneDigits,
          pinHash: null,
          profile: body.profile,
          initialCoins: 0,
        });
        walletRow = created.row;
      }
    }

    // 2) 하위 호환: 기존 기기 X-Wallet-Token 헤더 확인
    if (!walletRow) {
      const headerToken = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
      if (headerToken) {
        const subjectWalletId = parseWalletTokenSubject(headerToken);
        if (subjectWalletId) {
          const existing = await findWalletById(subjectWalletId);
          if (
            existing &&
            existing.pin_hash &&
            verifyWalletAccessToken(headerToken, existing.wallet_id, existing.pin_hash)
          ) {
            walletRow = existing;
            phoneDigits = normalizePhoneDigits(
              existing.phone_digits || existing.keeper_phone
            );
          }
        }
      }
    }

    if (!walletRow || !phoneDigits) {
      return NextResponse.json(
        {
          ok: false,
          requiresPhoneAuth: true,
          error:
            "당근을 안전하게 보관하려면 먼저 휴대폰 6자리 문자 인증을 완료해 주세요.",
        },
        { status: 401 }
      );
    }

    const refCode = generateChargeRefCode();
    const createdIntent = await createChargeIntent({
      refCode,
      walletId: walletRow.wallet_id,
      phoneDigits,
      packId: pkg.id,
      expectedAmount: pkg.price,
      expectedCoins: pkg.totalCoins,
    });

    if (!createdIntent.row) {
      return NextResponse.json(
        {
          ok: false,
          error: createdIntent.error || "결제 대기 주문 생성에 실패했습니다.",
        },
        { status: 500 }
      );
    }

    const checkoutUrl = buildGrobleCheckoutUrl(pkg.id, refCode);

    const res = NextResponse.json(
      {
        ok: true,
        refCode,
        packId: pkg.id,
        packName: pkg.name,
        expectedAmount: pkg.price,
        expectedCoins: pkg.totalCoins,
        checkoutUrl,
        grobleConfigured: Boolean(checkoutUrl),
        missingEnvKey: checkoutUrl ? null : pkg.envKey,
        wallet: sanitizeWalletRow(walletRow),
      },
      { status: 201 }
    );

    if (phoneSession && shouldRefreshPhoneSession(phoneSession)) {
      setPhoneSessionCookie(res, req, phoneSession.phoneDigits);
    }

    return res;
  } catch (err) {
    console.error("[Wallet ChargeIntent POST] Unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "당근 충전 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
