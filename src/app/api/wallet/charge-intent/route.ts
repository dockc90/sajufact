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
  buildSafeWalletProfilePatch,
  cleanupExpiredPendingChargeIntents,
  createChargeIntent,
  createPhoneWallet,
  findWalletById,
  findWalletByPhoneDigits,
  isPlaceholderWalletProfile,
  sanitizeWalletRow,
  updateWalletFields,
  type WalletDbRow,
} from "@/lib/wallet-db";
import { POLICY_VERSION } from "@/lib/legal";
import { extractUtmFromRequest, type UtmAttribution } from "@/lib/utm";
import {
  generateChargeRefCode,
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

interface ChargeIntentRequestBody {
  packId?: string;
  consented?: boolean;
  consentDetails?: {
    termsAndAge14?: boolean;
    privacyCollection?: boolean;
    overseasTransfer?: boolean;
    digitalWithdrawal?: boolean;
  };
  policyVersion?: string;
  utm?: Partial<UtmAttribution> | null;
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

    const consentDetails = body.consentDetails;
    const hasGranularConsent = Boolean(
      consentDetails &&
        consentDetails.termsAndAge14 === true &&
        consentDetails.privacyCollection === true &&
        consentDetails.overseasTransfer === true &&
        consentDetails.digitalWithdrawal === true
    );
    const consentSatisfied = consentDetails
      ? hasGranularConsent
      : body.consented === true;

    if (!consentSatisfied) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "결제 필수 동의 항목(이용약관·만 14세 확인, 개인정보 수집·위탁, 국외 이전, 청약철회 제한)에 모두 동의해 주세요.",
        },
        { status: 400 }
      );
    }

    let walletRow: WalletDbRow | null = null;
    let phoneDigits = "";

    const utm = extractUtmFromRequest(req, body.utm);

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
          utm,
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
            "당근을 안전하게 보관하려면 먼저 휴대폰 6자리 인증을 완료해 주세요.",
        },
        { status: 401 }
      );
    }

    // 기존 지갑이 기본 임시 프로필("달토회원" / 1996-05-14)이면 결제 시점 실제 프로필로 자동 보정
    if (isPlaceholderWalletProfile(walletRow)) {
      const profilePatch = buildSafeWalletProfilePatch(body.profile);
      if (profilePatch) {
        const synced = await updateWalletFields(walletRow.wallet_id, profilePatch).catch(
          () => null
        );
        if (synced) walletRow = synced;
      }
    }

    const refCode = generateChargeRefCode();
    const policyVersion =
      typeof body.policyVersion === "string" && body.policyVersion.trim()
        ? body.policyVersion.trim().slice(0, 32)
        : POLICY_VERSION;

    // 30분 이상 방치된 미결제 pending 인텐트 백그라운드 정리
    void cleanupExpiredPendingChargeIntents(30);

    const consentedAt = new Date().toISOString();
    const consentSnapshot = {
      consented: true,
      termsAndAge14: consentDetails?.termsAndAge14 ?? true,
      privacyCollection: consentDetails?.privacyCollection ?? true,
      overseasTransfer: consentDetails?.overseasTransfer ?? true,
      digitalWithdrawal: consentDetails?.digitalWithdrawal ?? true,
      policyVersion,
      consentedAt,
    };

    const createdIntent = await createChargeIntent({
      refCode,
      walletId: walletRow.wallet_id,
      phoneDigits,
      packId: pkg.id,
      expectedAmount: pkg.price,
      expectedCoins: pkg.totalCoins,
      utm,
      rawPayload: {
        consent: consentSnapshot,
        ...(utm ? { utm } : {}),
      },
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
      setPhoneSessionCookie(res, req, phoneSession.phoneDigits, {
        isAdAccount: Boolean(phoneSession.isAdAccount),
      });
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
