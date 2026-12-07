import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import {
  hashPin,
  isAdminSession,
  isValidPin,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { phoneAttemptScope, resetPinAttempts } from "@/lib/pin-attempts";
import {
  findWalletById,
  findWalletByPhoneDigits,
  updateWalletFields,
} from "@/lib/wallet-db";
import { getSupabaseConfig } from "@/lib/order-db";

/**
 * 어드민 당근 지갑 PIN 재설정:
 * - 해당 지갑의 pin_hash 교체 (기존 X-Wallet-Token 자동 무효화)
 * - 같은 휴대폰 번호로 생성된 사주 주문 pin_hash도 함께 갱신하여 일원화 유지
 * - 5회 오입력 잠금(pin_attempts) 즉시 해제
 */
export async function POST(req: NextRequest) {
  if (!isAdminSession(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      walletId?: string;
      phone?: string;
      newPin?: string;
    };
    const newPin = (body.newPin || "").trim();
    if (!isValidPin(newPin)) {
      return NextResponse.json(
        { ok: false, error: "새 PIN은 숫자 4자리로 입력해 주세요." },
        { status: 400 }
      );
    }

    const phoneDigits = normalizePhoneDigits(body.phone);
    const wallet =
      (body.walletId ? await findWalletById(body.walletId) : null) ||
      (phoneDigits ? await findWalletByPhoneDigits(phoneDigits) : null);

    if (!wallet) {
      return NextResponse.json(
        { ok: false, error: "해당 당근 지갑을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    const newPinHash = hashPin(newPin);
    const updated = await updateWalletFields(wallet.wallet_id, {
      pin_hash: newPinHash,
    });
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "지갑 PIN 재설정에 실패했습니다." },
        { status: 500 }
      );
    }

    const resolvedPhone = normalizePhoneDigits(
      wallet.phone_digits || wallet.keeper_phone || phoneDigits
    );
    if (resolvedPhone) {
      await resetPinAttempts(phoneAttemptScope(resolvedPhone));
      const { supabaseUrl, supabaseKey } = getSupabaseConfig();
      if (supabaseUrl && supabaseKey) {
        await fetch(
          `${supabaseUrl}/rest/v1/saju_reports?phone_digits=eq.${encodeURIComponent(resolvedPhone)}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              apikey: supabaseKey,
              Authorization: `Bearer ${supabaseKey}`,
              Prefer: "return=minimal",
            },
            body: JSON.stringify({
              pin_hash: newPinHash,
              updated_at: new Date().toISOString(),
            }),
            cache: "no-store",
          }
        ).catch(() => {});
      }
    }

    scheduleAdminAuditLog(req, {
      action: "wallets.reset_pin",
      targetType: "saju_wallets",
      targetId: wallet.wallet_id,
    });

    return NextResponse.json({
      ok: true,
      walletId: wallet.wallet_id,
      tokensInvalidated: true,
      lockCleared: true,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "지갑 PIN 재설정 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
