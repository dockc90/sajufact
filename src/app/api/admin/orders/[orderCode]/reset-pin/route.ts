import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import {
  hashPin,
  isAdminSession,
  isValidPin,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { findOrderByCode, getSupabaseConfig } from "@/lib/order-db";
import { findWalletByPhoneDigits, updateWalletFields } from "@/lib/wallet-db";
import {
  orderAttemptScope,
  phoneAttemptScope,
  resetPinAttempts,
} from "@/lib/pin-attempts";
import { safeDecodeURIComponent } from "@/lib/utils";

/**
 * 어드민 PIN 재설정:
 * 1) 새 4자리 PIN을 새 랜덤 솔트 PBKDF2-SHA256으로 해싱하여 pin_hash 교체
 *    -> 기존 기기에 발급된 X-Order-Token은 pin_hash 변경으로 자동 무효화됨
 * 2) pin_attempts 테이블에서 해당 주문번호 및 휴대폰 번호의 잠금/실패 카운터 즉시 초기화
 */
export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/admin/orders/[orderCode]/reset-pin">
) {
  if (!isAdminSession(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const { orderCode: rawCode } = await ctx.params;
  const orderCode = safeDecodeURIComponent(rawCode);
  if (!orderCode) {
    return NextResponse.json(
      { ok: false, error: "주문번호가 필요합니다." },
      { status: 400 }
    );
  }

  try {
    const body = (await req.json()) as { newPin?: string; pin?: string };
    const newPin = (body.newPin ?? body.pin ?? "").trim();

    if (!isValidPin(newPin)) {
      return NextResponse.json(
        { ok: false, error: "새 PIN은 숫자 4자리로 입력해 주세요." },
        { status: 400 }
      );
    }

    const { row } = await findOrderByCode(orderCode);
    if (!row) {
      return NextResponse.json(
        { ok: false, error: "해당 주문을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    const resolvedCode = row.order_code || row.id;
    const newPinHash = hashPin(newPin);

    const patchRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_reports?id=eq.${encodeURIComponent(row.id)}`,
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
    );

    if (!patchRes.ok) {
      const errDetail = await patchRes.text().catch(() => "");
      console.error("[Admin Reset PIN] Patch failed:", patchRes.status, errDetail);
      return NextResponse.json(
        {
          ok: false,
          error: "PIN 재설정에 실패했습니다. DB 마이그레이션 상태를 확인해 주세요.",
        },
        { status: 500 }
      );
    }

    // 주문번호 기준 + 휴대폰 번호 기준 브루트포스 잠금 모두 해제 + 연동된 당근 지갑 PIN 동기화
    const resetTasks: Array<Promise<unknown>> = [
      resetPinAttempts(orderAttemptScope(resolvedCode)),
    ];
    if (row.id !== resolvedCode) {
      resetTasks.push(resetPinAttempts(orderAttemptScope(row.id)));
    }
    const phoneDigits = normalizePhoneDigits(row.phone_digits || row.keeper_phone);
    if (phoneDigits) {
      resetTasks.push(resetPinAttempts(phoneAttemptScope(phoneDigits)));
      // 동일 휴대폰 번호로 등록된 타 주문들의 PIN도 동기화해 휴대폰 통합 조회 단절 방지
      resetTasks.push(
        fetch(
          `${supabaseUrl}/rest/v1/saju_reports?phone_digits=eq.${encodeURIComponent(phoneDigits)}&pin_hash=neq.otp_protected`,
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
        ).catch(() => {})
      );
      const linkedWallet = await findWalletByPhoneDigits(phoneDigits);
      if (linkedWallet) {
        resetTasks.push(
          updateWalletFields(linkedWallet.wallet_id, { pin_hash: newPinHash })
        );
      }
    }
    await Promise.all(resetTasks);

    scheduleAdminAuditLog(req, {
      action: "orders.reset_pin",
      targetType: "saju_reports",
      targetId: resolvedCode,
    });

    return NextResponse.json({
      ok: true,
      orderCode: resolvedCode,
      hasPin: true,
      tokensInvalidated: true,
      lockCleared: true,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "PIN 재설정 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
