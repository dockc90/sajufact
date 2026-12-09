import { NextRequest, NextResponse } from "next/server";
import {
  getPhoneSessionFromRequest,
  setPhoneSessionCookie,
  shouldRefreshPhoneSession,
  type PhoneSessionPayload,
} from "@/lib/phone-session";
import {
  buildSafeWalletProfilePatch,
  createPhoneWallet,
  findWalletById,
  findWalletByPhoneDigits,
  sanitizeWalletRow,
  updateWalletFields,
  type WalletDbRow,
  type WalletProfileInput,
} from "@/lib/wallet-db";
import {
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

async function resolveAuthenticatedWallet(req: NextRequest): Promise<{
  row: WalletDbRow | null;
  phoneSession: PhoneSessionPayload | null;
}> {
  let row: WalletDbRow | null = null;
  const phoneSession = getPhoneSessionFromRequest(req);

  if (phoneSession) {
    row = await findWalletByPhoneDigits(phoneSession.phoneDigits);
    if (!row) {
      const created = await createPhoneWallet({
        phoneDigits: phoneSession.phoneDigits,
        pinHash: null,
        initialCoins: 0,
      });
      row = created.row;
    }
  }

  if (!row) {
    const token = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
    if (token) {
      const walletId = parseWalletTokenSubject(token);
      if (walletId) {
        const candidate = await findWalletById(walletId);
        if (
          candidate &&
          verifyWalletAccessToken(token, candidate.wallet_id, candidate.pin_hash)
        ) {
          row = candidate;
        }
      }
    }
  }

  return { row, phoneSession };
}

function formatClientWallet(
  row: WalletDbRow,
  phoneSession: PhoneSessionPayload | null
) {
  return phoneSession?.isAdAccount
    ? {
        ...sanitizeWalletRow(row),
        coins: Math.max(999, Number(row.coins ?? 0)),
      }
    : sanitizeWalletRow(row);
}

export async function GET(req: NextRequest) {
  const { row, phoneSession } = await resolveAuthenticatedWallet(req);

  if (!row) {
    return NextResponse.json(
      {
        ok: false,
        requiresPhoneAuth: true,
        error: "휴대폰 6자리 인증이 필요합니다.",
      },
      { status: 401 }
    );
  }

  const res = NextResponse.json({
    ok: true,
    authenticated: true,
    isAdAccount: Boolean(phoneSession?.isAdAccount),
    wallet: formatClientWallet(row, phoneSession),
  });

  if (phoneSession && shouldRefreshPhoneSession(phoneSession)) {
    setPhoneSessionCookie(res, req, phoneSession.phoneDigits, {
      isAdAccount: Boolean(phoneSession.isAdAccount),
    });
  }

  return res;
}

/**
 * 인증된 본인 휴대폰 지갑의 프로필(이름·생년월일·성별·양/음력·태어난 시간)만 안전하게 동기화합니다.
 * 당근 잔액·해금 목록 등 재무 컬럼은 절대 수정하지 않습니다.
 */
export async function PATCH(req: NextRequest) {
  const { row, phoneSession } = await resolveAuthenticatedWallet(req);

  if (!row) {
    return NextResponse.json(
      {
        ok: false,
        requiresPhoneAuth: true,
        error: "휴대폰 6자리 인증이 필요합니다.",
      },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      profile?: WalletProfileInput;
      name?: string;
      birthDate?: string;
      gender?: "female" | "male" | string;
      calendarType?: "solar" | "lunar" | string;
      birthHour?: string;
    };

    const rawProfile: WalletProfileInput | undefined = body.profile ?? {
      name: body.name,
      birthDate: body.birthDate,
      gender: body.gender,
      calendarType: body.calendarType,
      birthHour: body.birthHour,
    };

    const patch = buildSafeWalletProfilePatch(rawProfile);
    if (!patch) {
      return NextResponse.json(
        {
          ok: false,
          error: "유효한 프로필 정보(이름, 생년월일 YYYY-MM-DD, 성별)를 입력해 주세요.",
        },
        { status: 400 }
      );
    }

    const updated = await updateWalletFields(row.wallet_id, patch);
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "프로필 저장에 실패했습니다. 잠시 후 다시 시도해 주세요." },
        { status: 500 }
      );
    }

    const res = NextResponse.json({
      ok: true,
      authenticated: true,
      isAdAccount: Boolean(phoneSession?.isAdAccount),
      wallet: formatClientWallet(updated, phoneSession),
    });

    if (phoneSession && shouldRefreshPhoneSession(phoneSession)) {
      setPhoneSessionCookie(res, req, phoneSession.phoneDigits, {
        isAdAccount: Boolean(phoneSession.isAdAccount),
      });
    }

    return res;
  } catch (err) {
    console.error("[Wallet Me PATCH] Unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "프로필 요청 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }
}
