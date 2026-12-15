import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import {
  createAdminCoupon,
  listAdminCouponsWithRedemptions,
} from "@/lib/reviews-coupons-db";
import { isAdminRequest } from "@/lib/wallet-request-auth";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  scheduleAdminAuditLog(req, {
    action: "coupons.list",
    targetType: "saju_coupons",
  });

  const { coupons, schemaReady } = await listAdminCouponsWithRedemptions();
  return NextResponse.json({
    ok: true,
    coupons,
    schemaReady,
  });
}

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      code?: string;
      label?: string;
      rewardCoins?: number;
      maxUses?: number | null;
      isActive?: boolean;
    };

    const result = await createAdminCoupon({
      code: body.code || "",
      label: body.label || "",
      rewardCoins: typeof body.rewardCoins === "number" ? body.rewardCoins : 3,
      maxUses:
        body.maxUses === null || body.maxUses === undefined
          ? null
          : Number(body.maxUses),
      isActive: body.isActive ?? true,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error || "쿠폰 추가에 실패했습니다." },
        { status: 400 }
      );
    }

    scheduleAdminAuditLog(req, {
      action: "coupons.create",
      targetType: "saju_coupons",
      targetId: result.coupon?.code,
      detail: {
        rewardCoins: result.coupon?.rewardCoins,
        maxUses: result.coupon?.maxUses,
      },
    });

    return NextResponse.json(
      { ok: true, coupon: result.coupon },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
