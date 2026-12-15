import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { updateAdminCoupon } from "@/lib/reviews-coupons-db";
import { safeDecodeURIComponent } from "@/lib/utils";
import { isAdminRequest } from "@/lib/wallet-request-auth";

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ code: string }> }
) {
  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  const { code: rawCode } = await ctx.params;
  const code = safeDecodeURIComponent(rawCode).trim();
  if (!code) {
    return NextResponse.json(
      { ok: false, error: "쿠폰 코드가 필요합니다." },
      { status: 400 }
    );
  }

  try {
    const body = (await req.json()) as {
      label?: string;
      rewardCoins?: number;
      maxUses?: number | null;
      isActive?: boolean;
    };

    const result = await updateAdminCoupon(code, body);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error || "쿠폰 수정에 실패했습니다." },
        { status: 400 }
      );
    }

    scheduleAdminAuditLog(req, {
      action: "coupons.update",
      targetType: "saju_coupons",
      targetId: result.coupon?.code || code,
      detail: {
        isActive: body.isActive,
        maxUses: body.maxUses,
        rewardCoins: body.rewardCoins,
      },
    });

    return NextResponse.json({ ok: true, coupon: result.coupon });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
