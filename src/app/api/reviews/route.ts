import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/rate-limit";
import {
  listFeaturedReviews,
  listReviewsByWallet,
  submitReviewWithReward,
} from "@/lib/reviews-coupons-db";
import {
  formatClientWalletForSession,
  maybeRefreshPhoneCookie,
  resolveAuthenticatedWalletFromRequest,
} from "@/lib/wallet-request-auth";

export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get("scope") || "featured";

  if (scope === "featured") {
    const limitParam = Number(req.nextUrl.searchParams.get("limit") || 24);
    const hasRefreshBust = Boolean(req.nextUrl.searchParams.get("r"));
    const { items, schemaReady } = await listFeaturedReviews(
      Number.isFinite(limitParam) ? limitParam : 24
    );
    return NextResponse.json(
      {
        ok: true,
        reviews: items,
        schemaReady,
      },
      {
        headers: {
          "Cache-Control": hasRefreshBust
            ? "private, no-store"
            : "public, max-age=60, s-maxage=120, stale-while-revalidate=600",
        },
      }
    );
  }

  if (scope === "mine") {
    const { row, phoneSession } =
      await resolveAuthenticatedWalletFromRequest(req);
    if (!row) {
      return NextResponse.json(
        {
          ok: false,
          requiresPhoneAuth: true,
          error: "내가 작성한 비공개 후기를 확인하려면 휴대폰 인증이 필요합니다.",
        },
        { status: 401 }
      );
    }

    const { items, rewardClaimed, schemaReady } = await listReviewsByWallet(
      row.wallet_id
    );
    const res = NextResponse.json(
      {
        ok: true,
        reviews: items,
        rewardClaimed,
        schemaReady,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
    return maybeRefreshPhoneCookie(res, req, phoneSession);
  }

  return NextResponse.json(
    { ok: false, error: "지원하지 않는 조회 범위입니다." },
    { status: 400 }
  );
}

export async function POST(req: NextRequest) {
  const ip = getClientIpFromRequest(req);
  const rateCheck = checkRateLimit(`reviews_submit:${ip}`, {
    max: 12,
    windowMs: 60 * 60 * 1000,
  });
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "후기 등록 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
      },
      { status: 429 }
    );
  }

  const { row, phoneSession, phoneDigits } =
    await resolveAuthenticatedWalletFromRequest(req);
  if (!row) {
    return NextResponse.json(
      {
        ok: false,
        requiresPhoneAuth: true,
        error: "후기 작성 및 이용권 지급을 위해 휴대폰 6자리 인증이 필요합니다.",
      },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      authorName?: string;
      rating?: number;
      serviceTag?: string;
      content?: string;
      marketingAgreed?: boolean;
    };

    const outcome = await submitReviewWithReward({
      wallet: row,
      phoneDigits,
      authorName: body.authorName || row.user_name || "달토회원",
      rating: typeof body.rating === "number" ? body.rating : 5,
      serviceTag: body.serviceTag || "종합 사주",
      content: body.content || "",
      marketingAgreed:
        typeof body.marketingAgreed === "boolean" ? body.marketingAgreed : true,
      isAdAccount: Boolean(phoneSession?.isAdAccount),
    });

    if (!outcome.ok) {
      const status =
        outcome.reason === "invalid_input"
          ? 400
          : outcome.reason === "schema_not_ready"
            ? 503
            : 500;
      return NextResponse.json(
        { ok: false, reason: outcome.reason, error: outcome.message },
        { status }
      );
    }

    const res = NextResponse.json({
      ok: true,
      review: outcome.review,
      rewardedCoins: outcome.rewardedCoins,
      wallet: formatClientWalletForSession(outcome.wallet, phoneSession),
      message: outcome.message,
    });
    return maybeRefreshPhoneCookie(res, req, phoneSession);
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 후기 요청 형식입니다." },
      { status: 400 }
    );
  }
}
