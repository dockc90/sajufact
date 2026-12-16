import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { getCarrotPackageById } from "@/lib/carrot-packages";
import { BUSINESS_INFO } from "@/lib/legal";
import { findOrderByCode } from "@/lib/order-db";
import {
  authorizeOrderAccess,
  formatPhoneNumber,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";
import {
  sanitizeInquiryImages,
  sanitizeInquiryLabels,
} from "@/lib/paywall-policy";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/rate-limit";
import { calculateRefundEstimate } from "@/lib/refund-policy";
import {
  encodeRefundStepsForLabels,
  extractAdminPreReclaimFromRawPayload,
  extractStoredReclaimRecordFromLabels,
  extractStoredRefundSteps,
  stripRefundStepLabels,
} from "@/lib/refund-steps";
import {
  SNS_EVENT_REWARD_COINS,
  SNS_EVENT_TYPE_LABEL,
  encodeSnsPhoneLabel,
  extractPhoneDigitsForSnsReward,
  extractSnsRewardPaidRecord,
  extractValidKoreanMobileDigits,
  isSnsEventInquiryPaid,
  isSnsEventInquiryRow,
  isValidKoreanMobileDigits,
  stripSnsControlLabels,
} from "@/lib/sns-event";
import {
  findChargeIntentByRef,
  findChargeIntentsByRefCodes,
  findWalletById,
  findWalletByPhoneDigits,
  getEffectiveIntentRefundState,
  getRefundableWalletCoins,
  listChargeIntentsByWalletId,
  type ChargeIntentDbRow,
  type WalletDbRow,
} from "@/lib/wallet-db";
import {
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

function extractChargeRefCodeFromText(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/\b(chg_[A-Za-z0-9_-]{6,64})\b/);
  return m ? m[1] : null;
}

function extractWalletIdFromText(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/\b(wp_\d{10,11})\b/);
  return m ? m[1] : null;
}

function extractPhoneDigitsFromText(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/01[016789][-\s]?\d{3,4}[-\s]?\d{4}/);
  if (!m) return null;
  const clean = normalizePhoneDigits(m[0]);
  return /^01[016789]\d{7,8}$/.test(clean) ? clean : null;
}

function parsePaymentSummaryFromContent(content?: string | null): {
  paidAtIso: string | null;
  totalCarrots: number | null;
  paidAmount: number | null;
} {
  if (!content) return { paidAtIso: null, totalCarrots: null, paidAmount: null };
  let paidAtIso: string | null = null;
  let totalCarrots: number | null = null;
  let paidAmount: number | null = null;

  const dateMatch = content.match(
    /\[선택한 결제건\]\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(오전|오후)\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (dateMatch) {
    let hour = dateMatch[5] ? Number(dateMatch[5]) : 12;
    const min = dateMatch[6] ? Number(dateMatch[6]) : 0;
    const sec = dateMatch[7] ? Number(dateMatch[7]) : 0;
    if (dateMatch[4] === "오후" && hour < 12) hour += 12;
    if (dateMatch[4] === "오전" && hour === 12) hour = 0;
    // 한국시간(KST, +09:00) 기준 ISO 변환
    const y = dateMatch[1];
    const mo = String(Number(dateMatch[2])).padStart(2, "0");
    const d = String(Number(dateMatch[3])).padStart(2, "0");
    const hh = String(hour).padStart(2, "0");
    const mm = String(min).padStart(2, "0");
    const ss = String(sec).padStart(2, "0");
    const parsed = new Date(`${y}-${mo}-${d}T${hh}:${mm}:${ss}+09:00`);
    if (!Number.isNaN(parsed.getTime())) {
      paidAtIso = parsed.toISOString();
    }
  }

  // "당근 38개 충전", "(+12당근)", "(3당근)", "+🥕 12개" 모두 지원
  const carrotMatch =
    content.match(/당근\s*(\d+)개\s*충전/) ||
    content.match(/\(\+?(\d+)당근\)/) ||
    content.match(/\+🥕\s*(\d+)개/);
  if (carrotMatch) totalCarrots = Number(carrotMatch[1]);

  const amountMatch = content.match(/([0-9,]+)원/);
  if (amountMatch) {
    const parsed = Number(amountMatch[1].replace(/,/g, ""));
    if (!Number.isNaN(parsed) && parsed > 0) paidAmount = parsed;
  }

  return { paidAtIso, totalCarrots, paidAmount };
}

function getSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return { supabaseUrl, serviceKey };
}

function isAdminRequest(req: NextRequest): boolean {
  const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminCookieToken(cookieToken);
}

export async function GET(req: NextRequest) {
  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const isAdminQuery = searchParams.get("admin") === "1";

  if (isAdminQuery) {
    if (!isAdminRequest(req)) {
      return NextResponse.json(
        { ok: false, error: "관리자 로그인이 필요합니다." },
        { status: 403 }
      );
    }

    scheduleAdminAuditLog(req, {
      action: "inquiries.list",
      targetType: "saju_inquiries",
    });

    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?select=*&order=created_at.desc&limit=200`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "문의 내역 조회에 실패했습니다." },
        { status: 500 }
      );
    }

    const rows = (await res.json()) as Array<Record<string, unknown>>;

    // 환불 문의 건에 대해 서버 충전 원장(carrot_charge_intents) + 지갑 실시간 잔액을 조인해
    // 관리자 화면에서 그로블 주문번호·웹훅 자동 차감 여부·최신 환불 산출액을 바로 확인할 수 있게 제공
    // (구버전/레거시 접수 건도 지갑 ID·연락처 휴대폰 번호로 역추적 매칭)
    const refCodesToLoad: string[] = [];
    const rowRefMap = new Map<string, string>();
    const rowWalletHintMap = new Map<string, string>();
    const rowPhoneHintMap = new Map<string, string>();
    const fallbackWalletIds = new Set<string>();
    const fallbackPhoneDigits = new Set<string>();

    for (const row of rows) {
      if (row.type !== "refund" || typeof row.id !== "string") continue;
      const contentStr = typeof row.content === "string" ? row.content : "";
      const contactStr = typeof row.contact === "string" ? row.contact : "";
      const emailStr = typeof row.user_email === "string" ? row.user_email : "";

      const refCode =
        extractChargeRefCodeFromText(contentStr) ||
        extractChargeRefCodeFromText(contactStr);
      if (refCode) {
        rowRefMap.set(row.id, refCode);
        refCodesToLoad.push(refCode);
      }

      const walletHint =
        extractWalletIdFromText(contentStr) ||
        extractWalletIdFromText(emailStr) ||
        extractWalletIdFromText(contactStr);
      if (walletHint) {
        rowWalletHintMap.set(row.id, walletHint);
        fallbackWalletIds.add(walletHint);
      }

      const phoneHint =
        extractPhoneDigitsFromText(contactStr) ||
        extractPhoneDigitsFromText(contentStr);
      if (phoneHint) {
        rowPhoneHintMap.set(row.id, phoneHint);
        fallbackPhoneDigits.add(phoneHint);
        fallbackWalletIds.add(`wp_${phoneHint}`);
      }
    }

    const intentByRef = new Map<string, ChargeIntentDbRow>();
    const intentsByWalletId = new Map<string, ChargeIntentDbRow[]>();
    const intentsByPhone = new Map<string, ChargeIntentDbRow[]>();
    const walletCoinsById = new Map<string, number>();
    const walletIdsToLoad = new Set<string>(fallbackWalletIds);

    if (refCodesToLoad.length > 0) {
      const intents = await findChargeIntentsByRefCodes(refCodesToLoad);
      for (const intent of intents) {
        intentByRef.set(intent.ref_code, intent);
        if (intent.wallet_id) walletIdsToLoad.add(intent.wallet_id);
      }
    }

    // refCode가 없는 환불 건의 지갑/휴대폰 충전 내역도 일괄 로드
    if (fallbackWalletIds.size > 0 || fallbackPhoneDigits.size > 0) {
      const orParts: string[] = [];
      if (fallbackWalletIds.size > 0) {
        const wList = Array.from(fallbackWalletIds)
          .slice(0, 60)
          .map((id) => `"${id.replace(/"/g, "")}"`)
          .join(",");
        orParts.push(`wallet_id.in.(${wList})`);
      }
      if (fallbackPhoneDigits.size > 0) {
        const pList = Array.from(fallbackPhoneDigits)
          .slice(0, 60)
          .map((p) => `"${p.replace(/"/g, "")}"`)
          .join(",");
        orParts.push(`phone_digits.in.(${pList})`);
      }
      const fbIntentRes = await fetch(
        `${supabaseUrl}/rest/v1/carrot_charge_intents?or=(${encodeURIComponent(orParts.join(","))})&status=in.(completed,partial_refunded,refunded)&order=created_at.desc&limit=120`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          cache: "no-store",
        }
      ).catch(() => null);
      if (fbIntentRes && fbIntentRes.ok) {
        const fbIntents = (await fbIntentRes.json()) as ChargeIntentDbRow[];
        for (const it of fbIntents) {
          if (it.wallet_id) {
            walletIdsToLoad.add(it.wallet_id);
            const arr = intentsByWalletId.get(it.wallet_id) || [];
            arr.push(it);
            intentsByWalletId.set(it.wallet_id, arr);
          }
          const cleanP = normalizePhoneDigits(it.phone_digits);
          if (cleanP) {
            const arr = intentsByPhone.get(cleanP) || [];
            arr.push(it);
            intentsByPhone.set(cleanP, arr);
          }
        }
      }
    }

    if (walletIdsToLoad.size > 0) {
      const wInList = Array.from(walletIdsToLoad)
        .slice(0, 100)
        .map((id) => `"${id.replace(/"/g, "")}"`)
        .join(",");
      const wRes = await fetch(
        `${supabaseUrl}/rest/v1/saju_wallets?wallet_id=in.(${encodeURIComponent(wInList)})&select=*`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          cache: "no-store",
        }
      ).catch(() => null);
      if (wRes && wRes.ok) {
        const wRows = (await wRes.json()) as Array<{
          wallet_id: string;
          coins: number | null;
          promo_coins?: number | null;
        }>;
        for (const w of wRows) {
          walletCoinsById.set(
            w.wallet_id,
            getRefundableWalletCoins({
              coins: Number(w.coins ?? 0),
              promo_coins: w.promo_coins ?? 0,
            })
          );
        }
      }
    }

    const enrichedRows = rows.map((row) => {
      const labels = Array.isArray(row.selected_report_labels)
        ? (row.selected_report_labels as string[])
        : null;
      const effectiveType = isSnsEventInquiryRow(row)
        ? "sns_event"
        : typeof row.type === "string"
          ? row.type
          : "feedback";
      if (effectiveType === "sns_event" || effectiveType === "feedback") {
        const snsRewardPaid = extractSnsRewardPaidRecord(labels);
        const snsPhoneDigits = extractPhoneDigitsForSnsReward({
          contact: typeof row.contact === "string" ? row.contact : null,
          content: typeof row.content === "string" ? row.content : null,
          userEmail: typeof row.user_email === "string" ? row.user_email : null,
          selectedReportLabels: labels,
        });
        return {
          ...row,
          type: effectiveType,
          sns_reward_paid: snsRewardPaid,
          sns_phone_digits: snsPhoneDigits,
        };
      }
      if (row.type !== "refund" || typeof row.id !== "string") return row;
      const contentStr = typeof row.content === "string" ? row.content : "";
      const refCode = rowRefMap.get(row.id);
      let intent: ChargeIntentDbRow | undefined = refCode
        ? intentByRef.get(refCode)
        : undefined;

      const walletHint = rowWalletHintMap.get(row.id);
      const phoneHint = rowPhoneHintMap.get(row.id);
      const parsedFromText = parsePaymentSummaryFromContent(contentStr);

      if (!intent) {
        const candidates =
          (walletHint ? intentsByWalletId.get(walletHint) : undefined) ||
          (phoneHint ? intentsByPhone.get(phoneHint) : undefined) ||
          (phoneHint ? intentsByWalletId.get(`wp_${phoneHint}`) : undefined) ||
          [];
        if (candidates.length > 0) {
          intent =
            (parsedFromText.paidAmount
              ? candidates.find(
                  (c) =>
                    (c.paid_amount ?? c.expected_amount) ===
                    parsedFromText.paidAmount
                )
              : undefined) || candidates[0];
        }
      }

      const resolvedWalletId =
        intent?.wallet_id ||
        (walletHint && walletCoinsById.has(walletHint) ? walletHint : null) ||
        (phoneHint && walletCoinsById.has(`wp_${phoneHint}`)
          ? `wp_${phoneHint}`
          : walletHint || null);

      const rawLabels = Array.isArray(row.selected_report_labels)
        ? (row.selected_report_labels as string[])
        : null;
      const refundSteps = extractStoredRefundSteps(rawLabels);
      const labelPreReclaim = extractStoredReclaimRecordFromLabels(rawLabels);

      if (!intent) {
        return {
          ...row,
          refund_steps: refundSteps,
          pre_reclaim: labelPreReclaim,
          matched_wallet_id: resolvedWalletId,
        };
      }

      const preReclaim =
        extractAdminPreReclaimFromRawPayload(intent.raw_payload) ??
        labelPreReclaim;
      const state = getEffectiveIntentRefundState(intent);
      const pkg = getCarrotPackageById(intent.pack_id);
      const liveWalletCoins = walletCoinsById.get(intent.wallet_id) ?? null;
      const liveEstimate =
        liveWalletCoins !== null
          ? calculateRefundEstimate({
              packId: intent.pack_id,
              paidAmount: state.paidAmount,
              totalCoins: state.creditedCoins,
              walletCoins: liveWalletCoins,
              paidAtIso: intent.completed_at || intent.created_at,
              alreadyRefundedAmount: state.refundedAmount,
              alreadyRefundedCoins: state.refundedCoins,
            })
          : null;

      return {
        ...row,
        refund_steps: refundSteps,
        pre_reclaim: preReclaim,
        matched_wallet_id: intent.wallet_id,
        linked_charge: {
          refCode: intent.ref_code,
          grobleOrderId: intent.groble_order_id ?? null,
          walletId: intent.wallet_id,
          packId: intent.pack_id,
          packName: pkg?.name || intent.pack_id,
          status: state.effectiveStatus,
          paidAmount: state.paidAmount,
          creditedCoins: state.creditedCoins,
          refundedAmount: state.refundedAmount,
          refundedCoins: state.refundedCoins,
          remainingAmount: state.remainingAmount,
          refundedAt: intent.refunded_at ?? null,
          completedAt: intent.completed_at ?? intent.created_at,
          webhookEventCount: state.ledger.events.length,
          liveWalletCoins,
          liveEstimate: liveEstimate
            ? {
                eligible: liveEstimate.eligible,
                refundKind: liveEstimate.refundKind,
                within7Days: liveEstimate.within7Days,
                reasonCode: liveEstimate.reasonCode,
                finalRefundAmount: liveEstimate.finalRefundAmount,
                feeApplied: liveEstimate.feeApplied,
                feeRatePct: liveEstimate.feeRatePct,
                feeAmount: liveEstimate.feeAmount,
                refundablePaidCoins: liveEstimate.refundablePaidCoins,
                coinsToDeduct: liveEstimate.coinsToDeduct,
                usedCoins: liveEstimate.usedCoins,
                customerSummary: liveEstimate.customerSummary,
              }
            : null,
        },
      };
    });

    return NextResponse.json({ ok: true, inquiries: enrichedRows });
  }

  // 보안 강화 (개인정보보호법 제29조): 비관리자 조회는 반드시 인증된 휴대폰 OTP 세션
  // 또는 유효한 주문 접근 토큰(레거시 무인증 제외)이 확인된 본인 데이터만 반환한다.
  const phoneSession = getPhoneSessionFromRequest(req);
  const requestedOrderCode = searchParams.get("orderCode")?.trim() || "";

  let verifiedPhoneDigits = "";
  let verifiedFormattedPhone = "";
  let verifiedOrderCode = "";

  if (phoneSession && /^\d{10,11}$/.test(phoneSession.phoneDigits)) {
    verifiedPhoneDigits = phoneSession.phoneDigits;
    verifiedFormattedPhone = formatPhoneNumber(verifiedPhoneDigits);
  } else if (requestedOrderCode && /^[A-Za-z0-9_-]{4,64}$/.test(requestedOrderCode)) {
    const { row: orderRow } = await findOrderByCode(requestedOrderCode);
    if (orderRow) {
      const auth = authorizeOrderAccess(req, orderRow);
      if (auth.authorized && auth.via !== "legacy") {
        verifiedOrderCode = orderRow.order_code || orderRow.id;
      }
    }
  }

  if (!verifiedPhoneDigits && !verifiedOrderCode) {
    return NextResponse.json({ ok: true, inquiries: [], requiresAuth: true });
  }

  const orClauses: string[] = [];
  if (verifiedPhoneDigits) {
    orClauses.push(
      `contact.eq.${encodeURIComponent(verifiedPhoneDigits)}`,
      `contact.eq.${encodeURIComponent(verifiedFormattedPhone)}`,
      `contact.like.${encodeURIComponent(`${verifiedPhoneDigits} *`)}`,
      `contact.like.${encodeURIComponent(`${verifiedFormattedPhone} *`)}`
    );
  }
  if (verifiedOrderCode) {
    orClauses.push(
      `contact.eq.${encodeURIComponent(verifiedOrderCode)}`,
      `contact.like.${encodeURIComponent(`*(${verifiedOrderCode})`)}`
    );
  }

  const filterQuery = `or=(${orClauses.join(",")})`;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/saju_inquiries?${filterQuery}&select=id,type,title,content,status,admin_reply,rating,selected_report_labels,images,created_at,updated_at,contact&order=created_at.desc&limit=40`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: "내 문의 내역 조회에 실패했습니다." },
      { status: 500 }
    );
  }

  const rows = (await res.json()) as Array<Record<string, unknown>>;
  // 이중 방어: DB 필터 결과를 서버에서 본인 번호/주문번호 정확 일치로 재검증
  const ownedRows = rows.filter((row) => {
    const rawContact = typeof row.contact === "string" ? row.contact.trim() : "";
    if (!rawContact) return false;
    if (verifiedPhoneDigits) {
      const contactHead = rawContact.split(" (")[0];
      if (normalizePhoneDigits(contactHead) === verifiedPhoneDigits) return true;
    }
    if (verifiedOrderCode) {
      if (
        rawContact === verifiedOrderCode ||
        rawContact.endsWith(`(${verifiedOrderCode})`)
      ) {
        return true;
      }
    }
    return false;
  });

  const sanitizedRows = ownedRows.map((row) => {
    const rawLabels = Array.isArray(row.selected_report_labels)
      ? (row.selected_report_labels as string[])
      : null;
    const effectiveType = isSnsEventInquiryRow(row) ? "sns_event" : row.type;
    const withoutRefund = stripRefundStepLabels(rawLabels);
    return {
      ...row,
      type: effectiveType,
      selected_report_labels: stripSnsControlLabels(withoutRefund),
      content:
        typeof row.content === "string"
          ? row.content.split("\n\n[약관 자동 검토:")[0]
          : row.content,
    };
  });
  return NextResponse.json({ ok: true, inquiries: sanitizedRows });
}

export async function POST(req: NextRequest) {
  const ip = getClientIpFromRequest(req);
  const rateCheck = checkRateLimit(`inquiries:${ip}`, {
    max: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "문의 접수가 너무 잦습니다. 잠시 후 다시 시도해 주세요.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
      }
    );
  }

  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      type: "error" | "feedback" | "review" | "refund" | "sns_event";
      title: string;
      content: string;
      rating?: number;
      marketingAgreed?: boolean;
      contact?: string;
      orderCode?: string;
      chargeRefCode?: string;
      userLabel?: string;
      selectedReportLabels?: string[];
      images?: string[];
      remainingCoins?: number;
    };

    const allowedTypes = new Set([
      "error",
      "feedback",
      "review",
      "refund",
      "sns_event",
    ]);
    if (!body.type || !allowedTypes.has(body.type) || !body.title || !body.content) {
      return NextResponse.json(
        { ok: false, error: "필수 항목이 누락되었습니다." },
        { status: 400 }
      );
    }

    const phoneSession = getPhoneSessionFromRequest(req);
    let authedWallet: WalletDbRow | null = null;
    if (phoneSession) {
      authedWallet = await findWalletByPhoneDigits(phoneSession.phoneDigits);
    }
    if (!authedWallet) {
      const headerToken = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
      if (headerToken) {
        const subjectId = parseWalletTokenSubject(headerToken);
        if (subjectId) {
          const candidate = await findWalletById(subjectId);
          if (
            candidate &&
            verifyWalletAccessToken(headerToken, candidate.wallet_id, candidate.pin_hash)
          ) {
            authedWallet = candidate;
          }
        }
      }
    }

    let autoReviewNote = "";
    let resolvedChargeRefCode =
      body.chargeRefCode?.trim() ||
      extractChargeRefCodeFromText(body.content) ||
      null;
    let refundReview: {
      eligible: boolean | null;
      reason: string;
      remainingCoins: number | null;
      within7Days: boolean | null;
      refundKind?: "full" | "partial" | "ineligible";
      finalRefundAmount?: number | null;
      coinsToDeduct?: number | null;
      feeApplied?: boolean;
    } | null = null;

    const isAdAccountSession = Boolean(phoneSession?.isAdAccount);

    if (body.type === "refund") {
      // 1) 서버 충전 원장(carrot_charge_intents) 우선 조회 (인증된 본인 지갑 소유권 검증 포함)
      let matchedIntent: ChargeIntentDbRow | null = null;
      let targetWallet: WalletDbRow | null = authedWallet;
      const parsedFromText = parsePaymentSummaryFromContent(body.content);

      if (resolvedChargeRefCode) {
        const candidateIntent = await findChargeIntentByRef(resolvedChargeRefCode);
        if (candidateIntent) {
          const ownsIntent =
            (authedWallet && candidateIntent.wallet_id === authedWallet.wallet_id) ||
            (phoneSession &&
              normalizePhoneDigits(candidateIntent.phone_digits) ===
                phoneSession.phoneDigits);
          if (ownsIntent) {
            matchedIntent = candidateIntent;
            if (!targetWallet) {
              targetWallet = await findWalletById(candidateIntent.wallet_id);
            }
          }
        }
      }

      if (!matchedIntent && authedWallet) {
        const walletIntents = await listChargeIntentsByWalletId(
          authedWallet.wallet_id,
          15
        );
        const byAmount = parsedFromText.paidAmount
          ? walletIntents.find(
              (it) =>
                (it.paid_amount ?? it.expected_amount) ===
                parsedFromText.paidAmount
            )
          : undefined;
        const activeIntent =
          byAmount ||
          walletIntents.find((it) => {
            const st = getEffectiveIntentRefundState(it).effectiveStatus;
            return st === "completed" || st === "partial_refunded";
          }) ||
          walletIntents[0] ||
          null;
        if (activeIntent) {
          matchedIntent = activeIntent;
          resolvedChargeRefCode = activeIntent.ref_code;
        }
      }

      if (matchedIntent) {
        const state = getEffectiveIntentRefundState(matchedIntent);
        // 무제한 계정의 화면 표시 999개가 아니라 항상 DB 실제 지갑 잔액 기준
        const liveCoins =
          targetWallet && typeof targetWallet.coins === "number"
            ? getRefundableWalletCoins(targetWallet)
            : typeof body.remainingCoins === "number"
              ? Math.max(0, body.remainingCoins)
              : 0;

        const estimate = calculateRefundEstimate({
          packId: matchedIntent.pack_id,
          paidAmount: state.paidAmount,
          totalCoins: state.creditedCoins,
          walletCoins: liveCoins,
          paidAtIso: matchedIntent.completed_at || matchedIntent.created_at,
          alreadyRefundedAmount: state.refundedAmount,
          alreadyRefundedCoins: state.refundedCoins,
        });

        refundReview = {
          eligible: estimate.eligible,
          reason: estimate.summaryLines.join("\n"),
          remainingCoins: liveCoins,
          within7Days: estimate.within7Days,
          refundKind: estimate.refundKind,
          finalRefundAmount: estimate.finalRefundAmount,
          coinsToDeduct: estimate.coinsToDeduct,
          feeApplied: estimate.feeApplied,
        };

        const statusLabel = estimate.eligible
          ? estimate.refundKind === "full"
            ? "전액 환불 요건 충족"
            : "부분 환불 요건 충족"
          : estimate.reasonCode === "window_7d_expired"
            ? "환불 불가 (결제 7일 경과)"
            : "환불 불가 (청약철회 제한)";

        const draftReply = estimate.eligible
          ? `안녕하세요, 달토사주입니다. 요청하신 결제건의 환불 접수가 완료되었습니다. ${estimate.customerSummary} 영업일 기준 2~3일 내 기존 결제 수단으로 환불 처리될 예정입니다.`
          : `안녕하세요, 달토사주입니다. 확인 결과 ${estimate.customerSummary} 추가 확인이 필요하신 경우 고객센터 이메일(${BUSINESS_INFO.email})로 회신 부탁드립니다.`;

        const metaHeader =
          `[충전 참조] ${matchedIntent.ref_code}` +
          (matchedIntent.groble_order_id
            ? ` | [그로블 주문] ${matchedIntent.groble_order_id}`
            : "") +
          ` | [지갑 ID] ${matchedIntent.wallet_id}` +
          (isAdAccountSession ? " | [계정] 무제한 테스트계정" : "");

        autoReviewNote =
          `\n\n[약관 자동 검토: ${statusLabel}]\n${metaHeader}\n` +
          `${estimate.summaryLines.join("\n")}\n\n[답변 초안]\n${draftReply}`;
      } else {
        // 2) 서버 충전 원장 미매칭 폴백: 인증 지갑 DB 잔액 + 본문 파싱 결과로 약관 계산기 적용
        const remainingCoins =
          targetWallet && typeof targetWallet.coins === "number"
            ? getRefundableWalletCoins(targetWallet)
            : typeof body.remainingCoins === "number"
              ? Math.max(0, Math.trunc(body.remainingCoins))
              : null;

        const { paidAtIso: parsedPaidAtIso, totalCarrots, paidAmount } =
          parsedFromText;

        const walletMetaLine = targetWallet
          ? `[지갑 ID] ${targetWallet.wallet_id} (DB 보유 🥕 ${Math.max(0, targetWallet.coins ?? 0)}개${isAdAccountSession ? " · 무제한 테스트계정" : ""})\n`
          : "";

        if (
          remainingCoins !== null &&
          totalCarrots &&
          totalCarrots > 0 &&
          paidAmount &&
          paidAmount > 0
        ) {
          const estimate = calculateRefundEstimate({
            paidAmount,
            totalCoins: totalCarrots,
            walletCoins: remainingCoins,
            paidAtIso: parsedPaidAtIso,
          });
          refundReview = {
            eligible: estimate.eligible,
            reason:
              `${walletMetaLine}${estimate.summaryLines.join("\n")}\n` +
              `(참고: 서버 충전 원장(refCode) 미매칭 건으로 담당자가 그로블 주문 내역과 대조 후 최종 확정합니다.)`,
            remainingCoins,
            within7Days: estimate.within7Days,
            refundKind: estimate.refundKind,
            finalRefundAmount: estimate.finalRefundAmount,
            coinsToDeduct: estimate.coinsToDeduct,
            feeApplied: estimate.feeApplied,
          };
        } else {
          refundReview = {
            eligible: null,
            reason:
              `${walletMetaLine}서버 충전 원장 또는 결제 금액 정보를 자동 매칭하지 못해 담당자가 그로블 주문 내역과 지갑 잔액을 수동 확인 후 안내해 드립니다.`,
            remainingCoins,
            within7Days: null,
          };
        }

        const statusLabel =
          refundReview.eligible === true
            ? refundReview.refundKind === "full"
              ? "전액 환불 요건 충족(수동대조 필요)"
              : "부분 환불 요건 충족(수동대조 필요)"
            : refundReview.eligible === false
              ? refundReview.within7Days === false
                ? "환불 불가 (결제 7일 경과)"
                : "환불 불가 (청약철회 제한)"
              : "수동 확인 필요";

        const draftReply =
          refundReview.eligible === true && refundReview.finalRefundAmount
            ? `안녕하세요, 달토사주입니다. 요청하신 결제건 확인 후 영업일 기준 2~3일 내 기존 결제 수단으로 ${refundReview.finalRefundAmount.toLocaleString("ko-KR")}원 환불 처리될 예정입니다.`
            : refundReview.eligible === false
              ? `안녕하세요, 달토사주입니다. 확인 결과 ${refundReview.within7Days === false ? "결제일로부터 7일(청약철회 기간)이 경과하여 이용약관 제6조에 따라 환불이 어렵습니다." : "약관상 환불 가능한 미사용 유료 당근이 없어 환불이 어렵습니다."} 추가 확인이 필요하신 경우 고객센터 이메일(${BUSINESS_INFO.email})로 회신 부탁드립니다.`
              : "안녕하세요, 달토사주입니다. 요청하신 환불 건은 담당자가 결제 내역 확인 후 영업일 기준 1~2일 내 순차적으로 안내해 드리겠습니다.";

        autoReviewNote = `\n\n[약관 자동 검토: ${statusLabel}]\n${refundReview.reason}\n\n[답변 초안]\n${draftReply}`;
      }
    }

    const sanitizedImages = sanitizeInquiryImages(body.images);
    let snsPhoneDigits: string | null = null;

    if (body.type === "sns_event") {
      const candidatePhone =
        extractValidKoreanMobileDigits(body.contact) ||
        (phoneSession && isValidKoreanMobileDigits(phoneSession.phoneDigits)
          ? normalizePhoneDigits(phoneSession.phoneDigits)
          : null) ||
        (authedWallet && isValidKoreanMobileDigits(authedWallet.phone_digits)
          ? normalizePhoneDigits(authedWallet.phone_digits)
          : null);

      if (!candidatePhone) {
        return NextResponse.json(
          {
            ok: false,
            error: "당근을 받으실 휴대폰 번호(010-0000-0000)를 정확히 입력해 주세요.",
          },
          { status: 400 }
        );
      }

      if (!sanitizedImages || sanitizedImages.length === 0) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "daltosaju.com 링크가 포함된 인스타 스토리 캡처 이미지를 1장 이상 첨부해 주세요.",
          },
          { status: 400 }
        );
      }

      snsPhoneDigits = candidatePhone;

      // 계정(휴대폰 번호)당 1회 참여/지급 중복 검사
      const existingRes = await fetch(
        `${supabaseUrl}/rest/v1/saju_inquiries?type=in.(sns_event,feedback)&select=id,type,status,contact,content,user_email,selected_report_labels&order=created_at.desc&limit=500`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          cache: "no-store",
        }
      ).catch(() => null);

      if (existingRes && existingRes.ok) {
        const existingRows = (await existingRes.json()) as Array<{
          id: string;
          type: string;
          status: string;
          contact?: string | null;
          content?: string | null;
          user_email?: string | null;
          selected_report_labels?: string[] | null;
        }>;
        for (const row of existingRows) {
          const rowPhone = extractPhoneDigitsForSnsReward({
            contact: row.contact,
            content: row.content,
            userEmail: row.user_email,
            selectedReportLabels: row.selected_report_labels,
          });
          if (rowPhone !== snsPhoneDigits) continue;

          if (isSnsEventInquiryPaid(row)) {
            const paidCoins =
              extractSnsRewardPaidRecord(row.selected_report_labels)?.coins ??
              SNS_EVENT_REWARD_COINS;
            return NextResponse.json(
              {
                ok: false,
                error: `해당 휴대폰 번호는 이미 인스타 스토리 인증 당근 ${paidCoins}개를 지급받으셨어요. (계정당 1회 한정)`,
              },
              { status: 409 }
            );
          }

          if (isSnsEventInquiryRow(row) && row.status !== "확인 완료") {
            return NextResponse.json(
              {
                ok: false,
                error:
                  "이미 접수된 인스타 스토리 인증 건이 확인 대기 중이에요! 확인 후 지갑으로 지급해 드릴게요.",
              },
              { status: 409 }
            );
          }
        }
      }
    }

    const resolvedContact = snsPhoneDigits
      ? formatPhoneNumber(snsPhoneDigits)
      : body.contact?.trim() ||
        (phoneSession ? formatPhoneNumber(phoneSession.phoneDigits) : "");
    const contactRefSuffix = snsPhoneDigits
      ? `wp_${snsPhoneDigits}`
      : resolvedChargeRefCode ||
        body.orderCode ||
        (authedWallet ? authedWallet.wallet_id : "");

    const resolvedUserEmail = isAdAccountSession
      ? `${authedWallet?.user_name || "달토회원"} (무제한계정 · ${authedWallet?.wallet_id || "wp_01000009998"})`
      : authedWallet && (!body.userLabel || body.userLabel === "비로그인 고객")
        ? `${authedWallet.user_name || "달토회원"} (휴대폰 인증)`
        : body.userLabel
          ? body.userLabel.slice(0, 120)
          : null;

    const baseLabels = sanitizeInquiryLabels(body.selectedReportLabels);
    const finalLabels = snsPhoneDigits
      ? [
          ...(baseLabels ?? []),
          SNS_EVENT_TYPE_LABEL,
          encodeSnsPhoneLabel(snsPhoneDigits),
        ]
      : baseLabels;

    const payload = {
      user_id: null,
      user_email: resolvedUserEmail ? resolvedUserEmail.slice(0, 120) : null,
      type: body.type,
      title: body.title.slice(0, 200),
      content: `${body.content}${autoReviewNote}`.slice(0, 5000),
      status:
        body.type === "feedback" || body.type === "review"
          ? "등록완료"
          : "접수 완료",
      rating: typeof body.rating === "number" ? body.rating : null,
      marketing_agreed: Boolean(body.marketingAgreed),
      contact: resolvedContact
        ? contactRefSuffix
          ? `${resolvedContact.slice(0, 120)} (${contactRefSuffix.slice(0, 60)})`
          : resolvedContact.slice(0, 200)
        : contactRefSuffix
          ? contactRefSuffix.slice(0, 200)
          : null,
      selected_report_labels: finalLabels,
      images: sanitizedImages,
    };

    let res = await fetch(`${supabaseUrl}/rest/v1/saju_inquiries`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(payload),
    });

    // 레거시 DB의 saju_inquiries_type_check 제약(error/feedback/review/refund) 호환 폴백:
    // sns_event:v1 제어 라벨을 유지한 채 DB type='feedback'으로 안전 저장하고 응답/조회 시 sns_event로 복원
    if (!res.ok && body.type === "sns_event" && res.status === 400) {
      const errText = await res.text().catch(() => "");
      if (
        errText.includes("23514") ||
        errText.includes("saju_inquiries_type_check")
      ) {
        res = await fetch(`${supabaseUrl}/rest/v1/saju_inquiries`, {
          method: "POST",
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            "Content-Type": "application/json",
            Prefer: "return=representation",
          },
          body: JSON.stringify({
            ...payload,
            type: "feedback",
          }),
        });
      }
    }

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "문의 저장에 실패했습니다." },
        { status: 500 }
      );
    }

    const inserted = (await res.json()) as Array<Record<string, unknown>>;
    const insertedRow = inserted[0] ?? null;
    const normalizedInserted = insertedRow
      ? {
          ...insertedRow,
          type: isSnsEventInquiryRow(insertedRow)
            ? "sns_event"
            : insertedRow.type,
        }
      : null;
    return NextResponse.json({
      ok: true,
      inquiry: normalizedInserted,
      refundReview,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      id: string;
      status?: string;
      admin_reply?: string;
      refund_steps?: string[];
    };

    if (!body.id) {
      return NextResponse.json(
        { ok: false, error: "문의 ID가 필요합니다." },
        { status: 400 }
      );
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.status) updatePayload.status = body.status;
    if (typeof body.admin_reply === "string") {
      updatePayload.admin_reply = body.admin_reply;
    }
    if (Array.isArray(body.refund_steps)) {
      // 기존 selected_report_labels(특히 refund_reclaim:* 선회수 기록)을 덮어쓰지 않고 보존
      let existingLabels: string[] | null = null;
      const curRes = await fetch(
        `${supabaseUrl}/rest/v1/saju_inquiries?id=eq.${encodeURIComponent(body.id)}&select=selected_report_labels&limit=1`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
          cache: "no-store",
        }
      ).catch(() => null);
      if (curRes && curRes.ok) {
        const curRows = (await curRes.json()) as Array<{
          selected_report_labels?: string[] | null;
        }>;
        if (Array.isArray(curRows[0]?.selected_report_labels)) {
          existingLabels = curRows[0].selected_report_labels;
        }
      }
      updatePayload.selected_report_labels = encodeRefundStepsForLabels(
        body.refund_steps,
        existingLabels
      );
    }

    const res = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?id=eq.${encodeURIComponent(body.id)}`,
      {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify(updatePayload),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "문의 상태 업데이트에 실패했습니다." },
        { status: 500 }
      );
    }

    const updated = (await res.json()) as Array<Record<string, unknown>>;
    const updatedRow = updated[0] ?? null;
    const savedRefundSteps = updatedRow
      ? extractStoredRefundSteps(
          Array.isArray(updatedRow.selected_report_labels)
            ? (updatedRow.selected_report_labels as string[])
            : null
        )
      : Array.isArray(body.refund_steps)
        ? body.refund_steps
        : undefined;

    scheduleAdminAuditLog(req, {
      action: "inquiries.update",
      targetType: "saju_inquiries",
      targetId: body.id,
      detail: {
        status: body.status ?? null,
        hasReply: typeof body.admin_reply === "string" && body.admin_reply.trim().length > 0,
        refundStepsCount: Array.isArray(body.refund_steps)
          ? body.refund_steps.length
          : null,
      },
    });
    return NextResponse.json({
      ok: true,
      inquiry: updatedRow
        ? {
            ...updatedRow,
            ...(savedRefundSteps !== undefined
              ? { refund_steps: savedRefundSteps }
              : {}),
          }
        : null,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
