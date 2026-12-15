import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import {
  deleteAdminReview,
  updateAdminReview,
} from "@/lib/reviews-coupons-db";
import { safeDecodeURIComponent } from "@/lib/utils";
import { isAdminRequest } from "@/lib/wallet-request-auth";

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  const { id: rawId } = await ctx.params;
  const id = safeDecodeURIComponent(rawId).trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "후기 ID가 필요합니다." },
      { status: 400 }
    );
  }

  try {
    const body = (await req.json()) as {
      isFeatured?: boolean;
      publicAuthor?: string;
      publicExcerpt?: string | null;
      featuredOrder?: number;
      adminMemo?: string | null;
    };

    const result = await updateAdminReview(id, body);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error || "후기 수정에 실패했습니다." },
        { status: 400 }
      );
    }

    scheduleAdminAuditLog(req, {
      action: "reviews.update",
      targetType: "saju_reviews",
      targetId: id,
      detail: {
        isFeatured: body.isFeatured,
      },
    });

    return NextResponse.json({ ok: true, review: result.review });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  const { id: rawId } = await ctx.params;
  const id = safeDecodeURIComponent(rawId).trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "후기 ID가 필요합니다." },
      { status: 400 }
    );
  }

  const result = await deleteAdminReview(id);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error || "후기 삭제에 실패했습니다." },
      { status: 400 }
    );
  }

  scheduleAdminAuditLog(req, {
    action: "reviews.delete",
    targetType: "saju_reviews",
    targetId: id,
  });

  return NextResponse.json({ ok: true });
}
