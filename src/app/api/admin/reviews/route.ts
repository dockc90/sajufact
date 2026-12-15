import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import {
  createAdminManualReview,
  listAdminReviews,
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
    action: "reviews.list",
    targetType: "saju_reviews",
  });

  const { items, schemaReady } = await listAdminReviews();
  return NextResponse.json({
    ok: true,
    reviews: items,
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
      authorName?: string;
      publicAuthor?: string;
      rating?: number;
      serviceTag?: string;
      content?: string;
      publicExcerpt?: string | null;
      isFeatured?: boolean;
      adminMemo?: string | null;
    };

    const result = await createAdminManualReview({
      authorName: body.authorName || "지인 후기",
      publicAuthor: body.publicAuthor,
      rating: typeof body.rating === "number" ? body.rating : 5,
      serviceTag: body.serviceTag || "종합 사주",
      content: body.content || "",
      publicExcerpt: body.publicExcerpt,
      isFeatured: body.isFeatured ?? true,
      adminMemo: body.adminMemo,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error || "후기 추가에 실패했습니다." },
        { status: 400 }
      );
    }

    scheduleAdminAuditLog(req, {
      action: "reviews.create_manual",
      targetType: "saju_reviews",
      targetId: result.review?.id,
    });

    return NextResponse.json(
      { ok: true, review: result.review },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
