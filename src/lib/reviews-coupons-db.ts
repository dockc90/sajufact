import { getSupabaseConfig } from "@/lib/order-db";
import { formatPhoneNumber, normalizePhoneDigits } from "@/lib/order-security";
import {
  findWalletById,
  getWalletPromoCoins,
  mutateWalletWithOptimisticLock,
  sanitizeWalletRow,
  type SanitizedWallet,
  type WalletDbRow,
} from "@/lib/wallet-db";

export const REVIEW_SERVICE_TAGS = [
  "종합 사주",
  "2027 신년운세",
  "연애·궁합",
  "재물·사업운",
  "직업·진로",
  "달토 1:1 상담실",
] as const;

export interface ReviewDbRow {
  id: string;
  wallet_id: string;
  phone_digits?: string | null;
  author_name: string;
  public_author: string;
  rating: number;
  service_tag: string;
  content: string;
  public_excerpt?: string | null;
  marketing_agreed: boolean;
  reward_coins: number;
  is_featured: boolean;
  featured_order: number;
  admin_memo?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicFeaturedReview {
  id: string;
  publicAuthor: string;
  rating: number;
  serviceTag: string;
  excerpt: string;
  createdDate: string;
}

export interface UserOwnReview {
  id: string;
  authorName: string;
  rating: number;
  serviceTag: string;
  content: string;
  marketingAgreed: boolean;
  rewardCoins: number;
  createdAt: string;
}

export interface AdminReviewRecord {
  id: string;
  walletId: string;
  phoneFormatted: string | null;
  authorName: string;
  publicAuthor: string;
  rating: number;
  serviceTag: string;
  content: string;
  publicExcerpt: string | null;
  marketingAgreed: boolean;
  rewardCoins: number;
  isFeatured: boolean;
  featuredOrder: number;
  adminMemo: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CouponDbRow {
  code: string;
  label: string;
  reward_coins: number;
  max_uses: number | null;
  used_count: number;
  is_active: boolean;
  expires_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CouponRedemptionDbRow {
  id: string;
  coupon_code: string;
  wallet_id: string;
  phone_digits: string;
  user_name: string;
  credited_coins: number;
  redeemed_at: string;
}

export interface CouponRedemptionRecord {
  id: string;
  couponCode: string;
  walletId: string;
  phoneFormatted: string;
  userName: string;
  creditedCoins: number;
  redeemedAt: string;
}

export interface AdminCouponRecord {
  code: string;
  label: string;
  rewardCoins: number;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  redemptions: CouponRedemptionRecord[];
}

export type CouponRedeemFailureReason =
  | "invalid_code"
  | "not_found"
  | "inactive"
  | "expired"
  | "exhausted"
  | "already_redeemed"
  | "wallet_not_found"
  | "schema_not_ready"
  | "server_error";

export type CouponRedeemOutcome =
  | {
      ok: true;
      couponCode: string;
      creditedCoins: number;
      wallet: SanitizedWallet;
      message: string;
    }
  | {
      ok: false;
      reason: CouponRedeemFailureReason;
      message: string;
    };

export type SubmitReviewOutcome =
  | {
      ok: true;
      review: UserOwnReview;
      rewardedCoins: number;
      wallet: SanitizedWallet;
      message: string;
    }
  | {
      ok: false;
      reason: "invalid_input" | "wallet_not_found" | "schema_not_ready" | "server_error";
      message: string;
    };

function authHeaders(supabaseKey: string, extra?: Record<string, string>) {
  return {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
    ...(extra || {}),
  };
}

export function normalizeCouponCode(raw: string): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase();
}

export function isValidCouponCode(code: string): boolean {
  return /^[A-Z0-9_-]{3,32}$/.test(code);
}

export function maskReviewAuthorName(rawName?: string | null): string {
  const clean = (rawName || "").trim();
  if (!clean) return "달**";
  const chars = Array.from(clean);
  if (chars.length === 1) return `${chars[0]}**`;
  if (chars.length === 2) return `${chars[0]}*`;
  return `${chars[0]}**`;
}

function formatKstDateDot(isoStr?: string | null): string {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const day = String(kst.getUTCDate()).padStart(2, "0");
  return `${y}.${m}.${day}`;
}

export function sanitizeFeaturedReview(row: ReviewDbRow): PublicFeaturedReview {
  const safeRating = Math.min(5, Math.max(1, Math.trunc(Number(row.rating ?? 5))));
  const excerptRaw = (row.public_excerpt || row.content || "").trim();
  return {
    id: row.id,
    publicAuthor: (row.public_author || "").trim() || maskReviewAuthorName(row.author_name),
    rating: safeRating,
    serviceTag: (row.service_tag || "종합 사주").trim().slice(0, 40),
    excerpt: excerptRaw.slice(0, 320),
    createdDate: formatKstDateDot(row.created_at),
  };
}

export function sanitizeOwnReview(row: ReviewDbRow): UserOwnReview {
  return {
    id: row.id,
    authorName: row.author_name,
    rating: Math.min(5, Math.max(1, Math.trunc(Number(row.rating ?? 5)))),
    serviceTag: row.service_tag || "종합 사주",
    content: row.content,
    marketingAgreed: Boolean(row.marketing_agreed),
    rewardCoins: Math.max(0, Math.trunc(Number(row.reward_coins ?? 0))),
    createdAt: row.created_at,
  };
}

export function sanitizeAdminReview(row: ReviewDbRow): AdminReviewRecord {
  const digits = normalizePhoneDigits(row.phone_digits || "");
  return {
    id: row.id,
    walletId: row.wallet_id,
    phoneFormatted: digits ? formatPhoneNumber(digits) : null,
    authorName: row.author_name,
    publicAuthor: (row.public_author || "").trim() || maskReviewAuthorName(row.author_name),
    rating: Math.min(5, Math.max(1, Math.trunc(Number(row.rating ?? 5)))),
    serviceTag: row.service_tag || "종합 사주",
    content: row.content,
    publicExcerpt: row.public_excerpt ?? null,
    marketingAgreed: Boolean(row.marketing_agreed),
    rewardCoins: Math.max(0, Math.trunc(Number(row.reward_coins ?? 0))),
    isFeatured: Boolean(row.is_featured),
    featuredOrder: Math.trunc(Number(row.featured_order ?? 0)),
    adminMemo: row.admin_memo ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function formatPromoReviewCaption(
  review: Pick<
    AdminReviewRecord,
    "rating" | "serviceTag" | "publicAuthor" | "publicExcerpt" | "content"
  >
): string {
  const stars =
    "★".repeat(Math.min(5, Math.max(1, review.rating))) +
    "☆".repeat(Math.max(0, 5 - Math.min(5, Math.max(1, review.rating))));
  const body = (review.publicExcerpt || review.content || "")
    .replace(/~/g, "-")
    .trim();
  const author = (review.publicAuthor || "달**").replace(/~/g, "-").trim();
  const tag = (review.serviceTag || "종합 사주").replace(/~/g, "-").trim();

  return `${stars} [${tag}]\n"${body}"\n- ${author} 님 실제 이용 후기 · 달토사주`;
}

async function isMissingTableError(res: Response): Promise<boolean> {
  if (res.status === 404) return true;
  if (res.status !== 400) return false;
  const text = await res.clone().text().catch(() => "");
  return (
    text.includes("PGRST205") ||
    text.includes("42P01") ||
    text.includes("does not exist")
  );
}

async function isMissingRpcError(res: Response): Promise<boolean> {
  if (res.status === 404) return true;
  const text = await res.clone().text().catch(() => "");
  return (
    text.includes("PGRST202") || text.includes("Could not find the function")
  );
}

export function mapCouponReasonToMessage(reason: CouponRedeemFailureReason): string {
  switch (reason) {
    case "invalid_code":
      return "쿠폰 코드는 영문·숫자 3자에서 32자 사이로 입력해 주세요.";
    case "not_found":
      return "등록되지 않은 쿠폰 코드입니다. 철자를 다시 확인해 주세요.";
    case "inactive":
      return "현재 사용이 중지된 쿠폰입니다.";
    case "expired":
      return "유효기간이 만료된 쿠폰입니다.";
    case "exhausted":
      return "선착순 준비된 쿠폰 수량이 모두 소진되었습니다.";
    case "already_redeemed":
      return "이미 사용하신 쿠폰입니다. (쿠폰당 1인 1회 사용 가능)";
    case "wallet_not_found":
      return "지갑 정보를 확인할 수 없습니다. 휴대폰 인증을 다시 진행해 주세요.";
    case "schema_not_ready":
      return "쿠폰 시스템 DB 마이그레이션 적용이 필요합니다.";
    default:
      return "쿠폰 처리 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
  }
}

export async function listFeaturedReviews(
  limit = 24
): Promise<{ items: PublicFeaturedReview[]; schemaReady: boolean }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { items: [], schemaReady: false };
  }

  const safeLimit = Math.min(60, Math.max(1, Math.trunc(limit)));
  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_reviews?is_featured=eq.true&marketing_agreed=eq.true&select=id,author_name,public_author,rating,service_tag,content,public_excerpt,created_at,updated_at,wallet_id,marketing_agreed,reward_coins,is_featured,featured_order&order=featured_order.asc,created_at.desc&limit=${safeLimit}`,
    {
      headers: authHeaders(supabaseKey),
      cache: "no-store",
    }
  ).catch(() => null);

  if (!res) return { items: [], schemaReady: false };
  if (await isMissingTableError(res)) {
    return { items: [], schemaReady: false };
  }
  if (!res.ok) return { items: [], schemaReady: true };

  const rows = (await res.json()) as ReviewDbRow[];
  return {
    items: Array.isArray(rows)
      ? rows
          .filter((r) => Boolean(r.is_featured) && Boolean(r.marketing_agreed))
          .map(sanitizeFeaturedReview)
      : [],
    schemaReady: true,
  };
}

export async function listReviewsByWallet(
  walletId: string
): Promise<{ items: UserOwnReview[]; rewardClaimed: boolean; schemaReady: boolean }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  const cleanId = walletId.trim();
  if (!supabaseUrl || !supabaseKey || !cleanId) {
    return { items: [], rewardClaimed: false, schemaReady: false };
  }

  const [wallet, res] = await Promise.all([
    findWalletById(cleanId),
    fetch(
      `${supabaseUrl}/rest/v1/saju_reviews?wallet_id=eq.${encodeURIComponent(cleanId)}&select=*&order=created_at.desc&limit=50`,
      {
        headers: authHeaders(supabaseKey),
        cache: "no-store",
      }
    ).catch(() => null),
  ]);

  if (!res) {
    return {
      items: [],
      rewardClaimed: Boolean(wallet?.review_reward_claimed),
      schemaReady: false,
    };
  }
  if (await isMissingTableError(res)) {
    return {
      items: [],
      rewardClaimed: Boolean(wallet?.review_reward_claimed),
      schemaReady: false,
    };
  }
  if (!res.ok) {
    return {
      items: [],
      rewardClaimed: Boolean(wallet?.review_reward_claimed),
      schemaReady: true,
    };
  }

  const rows = (await res.json()) as ReviewDbRow[];
  const safeRows = Array.isArray(rows) ? rows : [];
  const hasRewardedRow = safeRows.some((r) => Number(r.reward_coins ?? 0) > 0);

  return {
    items: safeRows.map(sanitizeOwnReview),
    rewardClaimed: Boolean(wallet?.review_reward_claimed) || hasRewardedRow,
    schemaReady: true,
  };
}

export async function submitReviewWithReward(params: {
  wallet: WalletDbRow;
  phoneDigits?: string | null;
  authorName: string;
  rating: number;
  serviceTag: string;
  content: string;
  marketingAgreed: boolean;
  isAdAccount?: boolean;
}): Promise<SubmitReviewOutcome> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return {
      ok: false,
      reason: "server_error",
      message: "서버 설정을 확인할 수 없습니다.",
    };
  }

  const cleanContent = (params.content || "").trim();
  if (cleanContent.length < 10 || cleanContent.length > 1000) {
    return {
      ok: false,
      reason: "invalid_input",
      message: "후기 내용은 10자 이상 1,000자 이하로 작성해 주세요.",
    };
  }

  const cleanAuthor =
    (params.authorName || params.wallet.user_name || "달토회원")
      .trim()
      .slice(0, 24) || "달토회원";
  const publicAuthor = maskReviewAuthorName(cleanAuthor);
  const safeRating = Math.min(5, Math.max(1, Math.trunc(Number(params.rating ?? 5))));
  const cleanTag = (params.serviceTag || "종합 사주").trim().slice(0, 40) || "종합 사주";
  const cleanPhone = normalizePhoneDigits(
    params.phoneDigits || params.wallet.phone_digits || params.wallet.keeper_phone || ""
  );
  const skipReward = Boolean(params.isAdAccount);

  // 1) Try atomic PL/pgSQL RPC first
  const rpcRes = await fetch(
    `${supabaseUrl}/rest/v1/rpc/submit_saju_review_with_reward`,
    {
      method: "POST",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({
        p_wallet_id: params.wallet.wallet_id,
        p_phone_digits: cleanPhone || null,
        p_author_name: cleanAuthor,
        p_public_author: publicAuthor,
        p_rating: safeRating,
        p_service_tag: cleanTag,
        p_content: cleanContent,
        p_marketing_agreed: Boolean(params.marketingAgreed),
        p_skip_reward: skipReward,
      }),
      cache: "no-store",
    }
  ).catch(() => null);

  if (rpcRes && rpcRes.ok) {
    const data = (await rpcRes.json()) as {
      ok?: boolean;
      reason?: string;
      rewarded_coins?: number;
      review?: ReviewDbRow;
    };
    if (data.ok && data.review) {
      const refreshed = (await findWalletById(params.wallet.wallet_id)) ?? params.wallet;
      const rewarded = Math.max(0, Number(data.rewarded_coins ?? 0));
      return {
        ok: true,
        review: sanitizeOwnReview(data.review),
        rewardedCoins: rewarded,
        wallet: sanitizeWalletRow(refreshed),
        message:
          rewarded > 0
            ? `소중한 첫 후기 감사합니다! 당근 ${rewarded}개가 지급되었어요.`
            : "소중한 후기가 등록되었습니다!",
      };
    }
    if (data.reason === "wallet_not_found") {
      return {
        ok: false,
        reason: "wallet_not_found",
        message: "지갑 정보를 찾을 수 없습니다.",
      };
    }
    if (data.reason && data.reason !== "rpc_missing") {
      return {
        ok: false,
        reason: "server_error",
        message: "후기 저장 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      };
    }
  } else if (rpcRes && !(await isMissingRpcError(rpcRes))) {
    return {
      ok: false,
      reason: "server_error",
      message: "후기 저장 처리 중 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
    };
  }

  // 2) Fallback path when RPC is not yet created (or in mocked PostgREST tests)
  const latestWallet = (await findWalletById(params.wallet.wallet_id)) ?? params.wallet;
  const checkRes = await fetch(
    `${supabaseUrl}/rest/v1/saju_reviews?wallet_id=eq.${encodeURIComponent(params.wallet.wallet_id)}&reward_coins=gt.0&select=id&limit=1`,
    {
      headers: authHeaders(supabaseKey),
      cache: "no-store",
    }
  ).catch(() => null);

  if (!checkRes) {
    return {
      ok: false,
      reason: "server_error",
      message: "후기 저장 중 네트워크 오류가 발생했습니다.",
    };
  }
  if (await isMissingTableError(checkRes)) {
    return {
      ok: false,
      reason: "schema_not_ready",
      message: "후기 게시판 DB 마이그레이션 적용이 필요합니다.",
    };
  }

  const prevRewardedRows = checkRes.ok ? ((await checkRes.json()) as Array<{ id: string }>) : [];
  let shouldReward =
    !skipReward &&
    !Boolean(latestWallet.review_reward_claimed) &&
    prevRewardedRows.length === 0;

  let insertRes = await fetch(`${supabaseUrl}/rest/v1/saju_reviews`, {
    method: "POST",
    headers: authHeaders(supabaseKey, {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    }),
    body: JSON.stringify({
      wallet_id: params.wallet.wallet_id,
      phone_digits: cleanPhone || null,
      author_name: cleanAuthor,
      public_author: publicAuthor,
      rating: safeRating,
      service_tag: cleanTag,
      content: cleanContent,
      marketing_agreed: Boolean(params.marketingAgreed),
      reward_coins: shouldReward ? 1 : 0,
      is_featured: false,
    }),
    cache: "no-store",
  });

  // Partial unique index conflict on concurrent double-click -> retry once with reward_coins = 0
  if (insertRes.status === 409 && shouldReward) {
    shouldReward = false;
    insertRes = await fetch(`${supabaseUrl}/rest/v1/saju_reviews`, {
      method: "POST",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify({
        wallet_id: params.wallet.wallet_id,
        phone_digits: cleanPhone || null,
        author_name: cleanAuthor,
        public_author: publicAuthor,
        rating: safeRating,
        service_tag: cleanTag,
        content: cleanContent,
        marketing_agreed: Boolean(params.marketingAgreed),
        reward_coins: 0,
        is_featured: false,
      }),
      cache: "no-store",
    });
  }

  if (!insertRes.ok) {
    return {
      ok: false,
      reason: "server_error",
      message: "후기 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.",
    };
  }

  const insertedRows = (await insertRes.json()) as ReviewDbRow[];
  const inserted = insertedRows[0];

  let finalWallet = latestWallet;
  let rewardedCoins = 0;

  if (shouldReward) {
    const creditRes = await mutateWalletWithOptimisticLock(
      params.wallet.wallet_id,
      (cur) => {
        const prevCoins = Math.max(0, Math.trunc(Number(cur.coins ?? 0)));
        const prevPromo = getWalletPromoCoins(cur);
        return {
          proceed: true,
          patch: {
            coins: prevCoins + 1,
            promo_coins: prevPromo + 1,
            review_reward_claimed: true,
            review_reward_claimed_at: new Date().toISOString(),
          },
        };
      }
    );
    if (creditRes.ok) {
      finalWallet = creditRes.wallet;
      rewardedCoins = 1;
    } else if (inserted?.id) {
      // 지갑 보상 지급 실패 시 reward_coins=0으로 되돌려 사용자가 향후 보상을 영구 상실하지 않도록 보호
      await fetch(
        `${supabaseUrl}/rest/v1/saju_reviews?id=eq.${encodeURIComponent(inserted.id)}`,
        {
          method: "PATCH",
          headers: authHeaders(supabaseKey, {
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          }),
          body: JSON.stringify({ reward_coins: 0 }),
          cache: "no-store",
        }
      ).catch(() => {});
    }
  }

  return {
    ok: true,
    review: sanitizeOwnReview(inserted),
    rewardedCoins,
    wallet: sanitizeWalletRow(finalWallet),
    message:
      rewardedCoins > 0
        ? `소중한 첫 후기 감사합니다! 당근 ${rewardedCoins}개가 지급되었어요.`
        : "소중한 후기가 등록되었습니다!",
  };
}

export async function redeemCouponForWallet(params: {
  wallet: WalletDbRow;
  phoneDigits: string;
  rawCode: string;
}): Promise<CouponRedeemOutcome> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return {
      ok: false,
      reason: "server_error",
      message: "서버 설정을 확인할 수 없습니다.",
    };
  }

  const code = normalizeCouponCode(params.rawCode);
  if (!isValidCouponCode(code)) {
    return {
      ok: false,
      reason: "invalid_code",
      message: mapCouponReasonToMessage("invalid_code"),
    };
  }

  const cleanPhone = normalizePhoneDigits(
    params.phoneDigits || params.wallet.phone_digits || params.wallet.keeper_phone || ""
  );
  if (!cleanPhone) {
    return {
      ok: false,
      reason: "wallet_not_found",
      message: mapCouponReasonToMessage("wallet_not_found"),
    };
  }

  const userName = (params.wallet.user_name || "달토회원").trim().slice(0, 24) || "달토회원";

  // 1) Primary atomic RPC path
  const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/redeem_saju_coupon`, {
    method: "POST",
    headers: authHeaders(supabaseKey, {
      "Content-Type": "application/json",
    }),
    body: JSON.stringify({
      p_code: code,
      p_wallet_id: params.wallet.wallet_id,
      p_phone_digits: cleanPhone,
      p_user_name: userName,
    }),
    cache: "no-store",
  }).catch(() => null);

  if (rpcRes) {
    if (rpcRes.ok) {
      const data = (await rpcRes.json()) as {
        ok?: boolean;
        reason?: CouponRedeemFailureReason;
        coupon_code?: string;
        credited_coins?: number;
      };
      if (data.ok) {
        const refreshed =
          (await findWalletById(params.wallet.wallet_id)) ?? params.wallet;
        const credited = Math.max(1, Number(data.credited_coins ?? 1));
        return {
          ok: true,
          couponCode: data.coupon_code || code,
          creditedCoins: credited,
          wallet: sanitizeWalletRow(refreshed),
          message: `쿠폰 등록 완료! 당근 ${credited}개가 지급되었어요.`,
        };
      }
      const failReason = data.reason || "server_error";
      return {
        ok: false,
        reason: failReason,
        message: mapCouponReasonToMessage(failReason),
      };
    }

    const rpcErrText = await rpcRes.text().catch(() => "");
    const isMissingRpc =
      rpcRes.status === 404 ||
      rpcErrText.includes("PGRST202") ||
      rpcErrText.includes("Could not find the function");
    if (!isMissingRpc) {
      return {
        ok: false,
        reason: "server_error",
        message: mapCouponReasonToMessage("server_error"),
      };
    }
  }

  // 2) Fallback PostgREST path (when RPC is not present yet)
  const couponRes = await fetch(
    `${supabaseUrl}/rest/v1/saju_coupons?code=eq.${encodeURIComponent(code)}&select=*&limit=1`,
    {
      headers: authHeaders(supabaseKey),
      cache: "no-store",
    }
  ).catch(() => null);

  if (!couponRes) {
    return {
      ok: false,
      reason: "server_error",
      message: mapCouponReasonToMessage("server_error"),
    };
  }
  if (await isMissingTableError(couponRes)) {
    return {
      ok: false,
      reason: "schema_not_ready",
      message: mapCouponReasonToMessage("schema_not_ready"),
    };
  }

  const couponRows = couponRes.ok ? ((await couponRes.json()) as CouponDbRow[]) : [];
  const coupon = couponRows[0];
  if (!coupon) {
    return {
      ok: false,
      reason: "not_found",
      message: mapCouponReasonToMessage("not_found"),
    };
  }
  if (!coupon.is_active) {
    return {
      ok: false,
      reason: "inactive",
      message: mapCouponReasonToMessage("inactive"),
    };
  }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now()) {
    return {
      ok: false,
      reason: "expired",
      message: mapCouponReasonToMessage("expired"),
    };
  }

  const dupRes = await fetch(
    `${supabaseUrl}/rest/v1/saju_coupon_redemptions?coupon_code=eq.${encodeURIComponent(code)}&or=(wallet_id.eq.${encodeURIComponent(params.wallet.wallet_id)},phone_digits.eq.${encodeURIComponent(cleanPhone)})&select=id&limit=1`,
    {
      headers: authHeaders(supabaseKey),
      cache: "no-store",
    }
  ).catch(() => null);

  const dupRows = dupRes && dupRes.ok ? ((await dupRes.json()) as Array<{ id: string }>) : [];
  if (dupRows.length > 0) {
    return {
      ok: false,
      reason: "already_redeemed",
      message: mapCouponReasonToMessage("already_redeemed"),
    };
  }

  if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
    return {
      ok: false,
      reason: "exhausted",
      message: mapCouponReasonToMessage("exhausted"),
    };
  }

  // CAS-claim 1 slot on saju_coupons first so concurrent fallback requests cannot exceed max_uses
  const claimSlotRes = await fetch(
    `${supabaseUrl}/rest/v1/saju_coupons?code=eq.${encodeURIComponent(code)}&is_active=eq.true&used_count=eq.${coupon.used_count}`,
    {
      method: "PATCH",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify({
        used_count: coupon.used_count + 1,
        updated_at: new Date().toISOString(),
      }),
      cache: "no-store",
    }
  ).catch(() => null);

  const claimedSlots =
    claimSlotRes && claimSlotRes.ok
      ? ((await claimSlotRes.json()) as CouponDbRow[])
      : [];
  if (!Array.isArray(claimedSlots) || claimedSlots.length === 0) {
    return {
      ok: false,
      reason: "exhausted",
      message: mapCouponReasonToMessage("exhausted"),
    };
  }

  const rollbackClaimedSlot = async () => {
    await fetch(
      `${supabaseUrl}/rest/v1/saju_coupons?code=eq.${encodeURIComponent(code)}&used_count=eq.${coupon.used_count + 1}`,
      {
        method: "PATCH",
        headers: authHeaders(supabaseKey, {
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        }),
        body: JSON.stringify({
          used_count: coupon.used_count,
          updated_at: new Date().toISOString(),
        }),
        cache: "no-store",
      }
    ).catch(() => null);
  };

  // Insert redemption (protected by unique indexes on wallet_id and phone_digits)
  const insertRedeemRes = await fetch(
    `${supabaseUrl}/rest/v1/saju_coupon_redemptions`,
    {
      method: "POST",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify({
        coupon_code: code,
        wallet_id: params.wallet.wallet_id,
        phone_digits: cleanPhone,
        user_name: userName,
        credited_coins: coupon.reward_coins,
      }),
      cache: "no-store",
    }
  );

  if (insertRedeemRes.status === 409) {
    await rollbackClaimedSlot();
    return {
      ok: false,
      reason: "already_redeemed",
      message: mapCouponReasonToMessage("already_redeemed"),
    };
  }
  if (!insertRedeemRes.ok) {
    await rollbackClaimedSlot();
    return {
      ok: false,
      reason: "server_error",
      message: mapCouponReasonToMessage("server_error"),
    };
  }

  const insertedRedemptions =
    (await insertRedeemRes.json()) as Array<{ id?: string }>;
  const redemptionId = insertedRedemptions[0]?.id;

  const creditRes = await mutateWalletWithOptimisticLock(
    params.wallet.wallet_id,
    (cur) => {
      const prevCoins = Math.max(0, Math.trunc(Number(cur.coins ?? 0)));
      const prevPromo = getWalletPromoCoins(cur);
      return {
        proceed: true,
        patch: {
          coins: prevCoins + coupon.reward_coins,
          promo_coins: prevPromo + coupon.reward_coins,
        },
      };
    }
  );

  if (!creditRes.ok) {
    if (redemptionId) {
      await fetch(
        `${supabaseUrl}/rest/v1/saju_coupon_redemptions?id=eq.${encodeURIComponent(redemptionId)}`,
        {
          method: "DELETE",
          headers: authHeaders(supabaseKey, { Prefer: "return=minimal" }),
          cache: "no-store",
        }
      ).catch(() => null);
    }
    await rollbackClaimedSlot();
    return {
      ok: false,
      reason: "server_error",
      message: mapCouponReasonToMessage("server_error"),
    };
  }

  return {
    ok: true,
    couponCode: code,
    creditedCoins: coupon.reward_coins,
    wallet: sanitizeWalletRow(creditRes.wallet),
    message: `쿠폰 등록 완료! 당근 ${coupon.reward_coins}개가 지급되었어요.`,
  };
}

export async function listAdminReviews(): Promise<{
  items: AdminReviewRecord[];
  schemaReady: boolean;
}> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { items: [], schemaReady: false };
  }

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_reviews?select=*&order=created_at.desc&limit=300`,
    {
      headers: authHeaders(supabaseKey),
      cache: "no-store",
    }
  ).catch(() => null);

  if (!res) return { items: [], schemaReady: false };
  if (await isMissingTableError(res)) {
    return { items: [], schemaReady: false };
  }
  if (!res.ok) return { items: [], schemaReady: true };

  const rows = (await res.json()) as ReviewDbRow[];
  return {
    items: Array.isArray(rows) ? rows.map(sanitizeAdminReview) : [],
    schemaReady: true,
  };
}

export async function createAdminManualReview(input: {
  authorName: string;
  publicAuthor?: string;
  rating: number;
  serviceTag: string;
  content: string;
  publicExcerpt?: string | null;
  isFeatured?: boolean;
  adminMemo?: string | null;
}): Promise<{ ok: boolean; review?: AdminReviewRecord; error?: string }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." };
  }

  const cleanContent = (input.content || "").trim();
  if (cleanContent.length < 5 || cleanContent.length > 1000) {
    return { ok: false, error: "후기 내용은 5자 이상 1,000자 이하로 입력해 주세요." };
  }

  const cleanAuthor = (input.authorName || "지인 후기").trim().slice(0, 24) || "지인 후기";
  const cleanPublicAuthor =
    (input.publicAuthor || "").trim().slice(0, 24) ||
    maskReviewAuthorName(cleanAuthor);
  const safeRating = Math.min(5, Math.max(1, Math.trunc(Number(input.rating ?? 5))));
  const cleanTag = (input.serviceTag || "종합 사주").trim().slice(0, 40) || "종합 사주";

  const res = await fetch(`${supabaseUrl}/rest/v1/saju_reviews`, {
    method: "POST",
    headers: authHeaders(supabaseKey, {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    }),
    body: JSON.stringify({
      wallet_id: "admin_manual",
      phone_digits: null,
      author_name: cleanAuthor,
      public_author: cleanPublicAuthor,
      rating: safeRating,
      service_tag: cleanTag,
      content: cleanContent,
      public_excerpt: input.publicExcerpt?.trim() || null,
      marketing_agreed: true,
      reward_coins: 0,
      is_featured: input.isFeatured ?? true,
      admin_memo: input.adminMemo?.trim() || null,
    }),
    cache: "no-store",
  });

  if (await isMissingTableError(res)) {
    return { ok: false, error: "후기 테이블 마이그레이션 적용이 필요합니다." };
  }
  if (!res.ok) {
    return { ok: false, error: "후기 등록에 실패했습니다." };
  }

  const rows = (await res.json()) as ReviewDbRow[];
  return { ok: true, review: rows[0] ? sanitizeAdminReview(rows[0]) : undefined };
}

export async function updateAdminReview(
  id: string,
  patch: Partial<{
    isFeatured: boolean;
    publicAuthor: string;
    publicExcerpt: string | null;
    featuredOrder: number;
    adminMemo: string | null;
  }>
): Promise<{ ok: boolean; review?: AdminReviewRecord; error?: string }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." };
  }

  if (patch.isFeatured === true) {
    const checkRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_reviews?id=eq.${encodeURIComponent(id.trim())}&select=id,marketing_agreed&limit=1`,
      {
        headers: authHeaders(supabaseKey),
        cache: "no-store",
      }
    ).catch(() => null);
    const existingRows =
      checkRes && checkRes.ok
        ? ((await checkRes.json()) as Array<{
            id: string;
            marketing_agreed?: boolean;
          }>)
        : [];
    if (existingRows[0] && existingRows[0].marketing_agreed === false) {
      return {
        ok: false,
        error: "홍보 활용에 동의하지 않은 후기는 홈 슬라이더에 노출할 수 없습니다.",
      };
    }
  }

  const dbPatch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (typeof patch.isFeatured === "boolean") {
    dbPatch.is_featured = patch.isFeatured;
  }
  if (typeof patch.publicAuthor === "string") {
    dbPatch.public_author = patch.publicAuthor.trim().slice(0, 24) || "달**";
  }
  if (patch.publicExcerpt !== undefined) {
    dbPatch.public_excerpt = patch.publicExcerpt
      ? patch.publicExcerpt.trim().slice(0, 500)
      : null;
  }
  if (typeof patch.featuredOrder === "number" && Number.isFinite(patch.featuredOrder)) {
    dbPatch.featured_order = Math.trunc(patch.featuredOrder);
  }
  if (patch.adminMemo !== undefined) {
    dbPatch.admin_memo = patch.adminMemo ? patch.adminMemo.trim().slice(0, 300) : null;
  }

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_reviews?id=eq.${encodeURIComponent(id.trim())}`,
    {
      method: "PATCH",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify(dbPatch),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    return { ok: false, error: "후기 설정 변경에 실패했습니다." };
  }
  const rows = (await res.json()) as ReviewDbRow[];
  if (!rows[0]) {
    return { ok: false, error: "대상 후기를 찾을 수 없습니다." };
  }
  return { ok: true, review: sanitizeAdminReview(rows[0]) };
}

export async function deleteAdminReview(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." };
  }

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_reviews?id=eq.${encodeURIComponent(id.trim())}`,
    {
      method: "DELETE",
      headers: authHeaders(supabaseKey, { Prefer: "return=minimal" }),
      cache: "no-store",
    }
  );
  if (!res.ok) {
    return { ok: false, error: "후기 삭제에 실패했습니다." };
  }
  return { ok: true };
}

function mapRedemptionRow(row: CouponRedemptionDbRow): CouponRedemptionRecord {
  const digits = normalizePhoneDigits(row.phone_digits);
  return {
    id: row.id,
    couponCode: row.coupon_code,
    walletId: row.wallet_id,
    phoneFormatted: digits ? formatPhoneNumber(digits) : row.phone_digits,
    userName: row.user_name || "달토회원",
    creditedCoins: Math.max(0, Math.trunc(Number(row.credited_coins ?? 0))),
    redeemedAt: row.redeemed_at,
  };
}

function mapAdminCoupon(
  row: CouponDbRow,
  redemptions: CouponRedemptionRecord[]
): AdminCouponRecord {
  return {
    code: row.code,
    label: row.label || "",
    rewardCoins: Math.max(1, Math.trunc(Number(row.reward_coins ?? 1))),
    maxUses:
      row.max_uses === null || row.max_uses === undefined
        ? null
        : Math.max(0, Math.trunc(Number(row.max_uses))),
    usedCount: Math.max(0, Math.trunc(Number(row.used_count ?? 0))),
    isActive: Boolean(row.is_active),
    expiresAt: row.expires_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    redemptions,
  };
}

export async function listAdminCouponsWithRedemptions(): Promise<{
  coupons: AdminCouponRecord[];
  schemaReady: boolean;
}> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { coupons: [], schemaReady: false };
  }

  const [couponsRes, redemptionsRes] = await Promise.all([
    fetch(
      `${supabaseUrl}/rest/v1/saju_coupons?select=*&order=created_at.desc&limit=200`,
      {
        headers: authHeaders(supabaseKey),
        cache: "no-store",
      }
    ).catch(() => null),
    fetch(
      `${supabaseUrl}/rest/v1/saju_coupon_redemptions?select=*&order=redeemed_at.desc&limit=500`,
      {
        headers: authHeaders(supabaseKey),
        cache: "no-store",
      }
    ).catch(() => null),
  ]);

  if (!couponsRes || (await isMissingTableError(couponsRes))) {
    return { coupons: [], schemaReady: false };
  }
  if (!couponsRes.ok) {
    return { coupons: [], schemaReady: true };
  }

  let couponRows = (await couponsRes.json()) as CouponDbRow[];
  if (!Array.isArray(couponRows)) couponRows = [];

  // Ensure default DALTO2027 exists if table is empty
  if (couponRows.length === 0) {
    const seedRes = await fetch(`${supabaseUrl}/rest/v1/saju_coupons`, {
      method: "POST",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=representation",
      }),
      body: JSON.stringify({
        code: "DALTO2027",
        label: "지인 초대 후기 이벤트 쿠폰",
        reward_coins: 3,
        max_uses: 30,
        used_count: 0,
        is_active: true,
      }),
      cache: "no-store",
    }).catch(() => null);
    if (seedRes && seedRes.ok) {
      const seeded = (await seedRes.json()) as CouponDbRow[];
      if (Array.isArray(seeded) && seeded.length > 0) {
        couponRows = seeded;
      }
    }
  }

  const redemptionRows =
    redemptionsRes && redemptionsRes.ok
      ? ((await redemptionsRes.json()) as CouponRedemptionDbRow[])
      : [];
  const grouped = new Map<string, CouponRedemptionRecord[]>();
  if (Array.isArray(redemptionRows)) {
    for (const r of redemptionRows) {
      const list = grouped.get(r.coupon_code) || [];
      list.push(mapRedemptionRow(r));
      grouped.set(r.coupon_code, list);
    }
  }

  return {
    coupons: couponRows.map((c) => mapAdminCoupon(c, grouped.get(c.code) || [])),
    schemaReady: true,
  };
}

export async function createAdminCoupon(input: {
  code: string;
  label: string;
  rewardCoins: number;
  maxUses: number | null;
  isActive?: boolean;
}): Promise<{ ok: boolean; coupon?: AdminCouponRecord; error?: string }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." };
  }

  const cleanCode = normalizeCouponCode(input.code);
  if (!isValidCouponCode(cleanCode)) {
    return {
      ok: false,
      error: "쿠폰 코드는 영문·숫자·하이픈(-) 3자에서 32자 사이로 입력해 주세요.",
    };
  }

  const safeReward = Math.min(100, Math.max(1, Math.trunc(Number(input.rewardCoins || 3))));
  const safeMaxUses =
    input.maxUses === null || input.maxUses === undefined
      ? null
      : Math.max(0, Math.trunc(Number(input.maxUses)));

  const res = await fetch(`${supabaseUrl}/rest/v1/saju_coupons`, {
    method: "POST",
    headers: authHeaders(supabaseKey, {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    }),
    body: JSON.stringify({
      code: cleanCode,
      label: (input.label || "").trim().slice(0, 120),
      reward_coins: safeReward,
      max_uses: safeMaxUses,
      used_count: 0,
      is_active: input.isActive ?? true,
    }),
    cache: "no-store",
  });

  if (await isMissingTableError(res)) {
    return { ok: false, error: "쿠폰 테이블 마이그레이션 적용이 필요합니다." };
  }
  if (res.status === 409) {
    return { ok: false, error: `이미 존재하는 쿠폰 코드입니다: ${cleanCode}` };
  }
  if (!res.ok) {
    return { ok: false, error: "쿠폰 생성에 실패했습니다." };
  }

  const rows = (await res.json()) as CouponDbRow[];
  return {
    ok: true,
    coupon: rows[0] ? mapAdminCoupon(rows[0], []) : undefined,
  };
}

export async function updateAdminCoupon(
  rawCode: string,
  patch: Partial<{
    label: string;
    rewardCoins: number;
    maxUses: number | null;
    isActive: boolean;
  }>
): Promise<{ ok: boolean; coupon?: AdminCouponRecord; error?: string }> {
  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." };
  }

  const code = normalizeCouponCode(rawCode);
  if (!isValidCouponCode(code)) {
    return { ok: false, error: "유효하지 않은 쿠폰 코드입니다." };
  }

  const dbPatch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (typeof patch.label === "string") {
    dbPatch.label = patch.label.trim().slice(0, 120);
  }
  if (typeof patch.rewardCoins === "number" && Number.isFinite(patch.rewardCoins)) {
    dbPatch.reward_coins = Math.min(100, Math.max(1, Math.trunc(patch.rewardCoins)));
  }
  if (patch.maxUses !== undefined) {
    dbPatch.max_uses =
      patch.maxUses === null
        ? null
        : Math.max(0, Math.trunc(Number(patch.maxUses)));
  }
  if (typeof patch.isActive === "boolean") {
    dbPatch.is_active = patch.isActive;
  }

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_coupons?code=eq.${encodeURIComponent(code)}`,
    {
      method: "PATCH",
      headers: authHeaders(supabaseKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify(dbPatch),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    return { ok: false, error: "쿠폰 정보 수정에 실패했습니다." };
  }

  const rows = (await res.json()) as CouponDbRow[];
  if (!rows[0]) {
    return { ok: false, error: "해당 쿠폰을 찾을 수 없습니다." };
  }

  return {
    ok: true,
    coupon: mapAdminCoupon(rows[0], []),
  };
}
