import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { BUSINESS_INFO } from "@/lib/legal";
import { findOrderByCode } from "@/lib/order-db";
import {
  authorizeOrderAccess,
  formatPhoneNumber,
  normalizePhoneDigits,
} from "@/lib/order-security";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";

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

    const rows = await res.json();
    return NextResponse.json({ ok: true, inquiries: rows });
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

  const sanitizedRows = ownedRows.map((row) => ({
    ...row,
    content:
      typeof row.content === "string"
        ? row.content.split("\n\n[약관 자동 검토:")[0]
        : row.content,
  }));
  return NextResponse.json({ ok: true, inquiries: sanitizedRows });
}

export async function POST(req: NextRequest) {
  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      type: "error" | "feedback" | "review" | "refund";
      title: string;
      content: string;
      rating?: number;
      marketingAgreed?: boolean;
      contact?: string;
      orderCode?: string;
      userLabel?: string;
      selectedReportLabels?: string[];
      images?: string[];
      remainingCoins?: number;
    };

    if (!body.type || !body.title || !body.content) {
      return NextResponse.json(
        { ok: false, error: "필수 항목이 누락되었습니다." },
        { status: 400 }
      );
    }

    let autoReviewNote = "";
    let refundReview: {
      eligible: boolean | null;
      reason: string;
      remainingCoins: number | null;
      within7Days: boolean | null;
    } | null = null;

    if (body.type === "refund") {
      const walletId = body.orderCode?.trim() || null;
      let remainingCoins: number | null = null;
      let within7Days: boolean | null = null;

      if (walletId) {
        try {
          const walletRes = await fetch(
            `${supabaseUrl}/rest/v1/saju_wallets?wallet_id=eq.${encodeURIComponent(walletId)}&select=coins&limit=1`,
            {
              headers: {
                apikey: serviceKey,
                Authorization: `Bearer ${serviceKey}`,
              },
              cache: "no-store",
            }
          );
          if (walletRes.ok) {
            const wRows = (await walletRes.json()) as Array<{ coins?: number }>;
            if (wRows[0] && typeof wRows[0].coins === "number") {
              remainingCoins = wRows[0].coins;
            }
          }
        } catch {
          // ignore wallet lookup error
        }

        if (remainingCoins === null && typeof body.remainingCoins === "number") {
          remainingCoins = body.remainingCoins;
        }

        try {
          const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
          const payRes = await fetch(
            `${supabaseUrl}/rest/v1/saju_payments?report_id=eq.${encodeURIComponent(walletId)}&status=eq.paid&created_at=gte.${encodeURIComponent(sevenDaysAgo)}&select=id,created_at,amount&order=created_at.desc&limit=1`,
            {
              headers: {
                apikey: serviceKey,
                Authorization: `Bearer ${serviceKey}`,
              },
              cache: "no-store",
            }
          );
          if (payRes.ok) {
            const pRows = (await payRes.json()) as Array<{ id: string }>;
            within7Days = pRows.length > 0;
          }
        } catch {
          // ignore payment lookup error
        }
      }

      if (!within7Days && body.content) {
        const match = body.content.match(
          /\[선택한 결제건\]\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\./
        );
        if (match) {
          const parsedDate = new Date(
            Number(match[1]),
            Number(match[2]) - 1,
            Number(match[3])
          );
          if (!Number.isNaN(parsedDate.getTime())) {
            const diffDays =
              (Date.now() - parsedDate.getTime()) / (24 * 60 * 60 * 1000);
            if (diffDays >= -1 && diffDays <= 7) {
              within7Days = true;
            }
          }
        }
      }

      // 결제건 정보 파싱 (보너스 당근 구분 및 환불 예정 금액 산정)
      let totalCarrots: number | null = null;
      let paidAmount: number | null = null;
      if (body.content) {
        const carrotMatch = body.content.match(/당근\s*(\d+)개\s*충전/);
        if (carrotMatch) totalCarrots = Number(carrotMatch[1]);
        const amountMatch = body.content.match(/([0-9,]+)원/);
        if (amountMatch) {
          const parsed = Number(amountMatch[1].replace(/,/g, ""));
          if (!Number.isNaN(parsed) && parsed > 0) paidAmount = parsed;
        }
      }

      let paidCarrots = totalCarrots ?? 0;
      let bonusCarrots = 0;
      if (totalCarrots === 38) {
        paidCarrots = 30;
        bonusCarrots = 8;
      } else if (totalCarrots === 12) {
        paidCarrots = 10;
        bonusCarrots = 2;
      } else if (totalCarrots && paidAmount) {
        const inferredPaid = Math.min(totalCarrots, Math.round(paidAmount / 990));
        paidCarrots = inferredPaid > 0 ? inferredPaid : totalCarrots;
        bonusCarrots = Math.max(0, totalCarrots - paidCarrots);
      }

      let refundCalcNote = "";
      let estimatedRefundAmount: number | null = null;
      let refundableCarrots: number | null = null;
      let usedFromPurchase = 0;
      let unitPrice = 990;

      if (
        typeof remainingCoins === "number" &&
        totalCarrots &&
        totalCarrots > 0 &&
        paidAmount &&
        paidAmount > 0
      ) {
        usedFromPurchase = Math.max(0, totalCarrots - remainingCoins);
        refundableCarrots = Math.max(0, paidCarrots - usedFromPurchase);
        unitPrice = paidCarrots > 0 ? Math.round(paidAmount / paidCarrots) : 990;
        estimatedRefundAmount =
          usedFromPurchase === 0
            ? paidAmount
            : Math.min(paidAmount, refundableCarrots * unitPrice);

        refundCalcNote =
          `\n\n[환불 예정 금액] ${estimatedRefundAmount.toLocaleString("ko-KR")}원` +
          `\n- 결제 구성: 유료 ${paidCarrots}개${bonusCarrots > 0 ? ` + 보너스 ${bonusCarrots}개(무상)` : ""} (결제액 ${paidAmount.toLocaleString("ko-KR")}원)` +
          `\n- 사용 차감: ${usedFromPurchase}개 (유료 당근 우선 차감) → 환불 가능 유료 당근 ${refundableCarrots}개 × ${unitPrice.toLocaleString("ko-KR")}원` +
          (bonusCarrots > 0
            ? `\n- 안내: 보너스 당근(${bonusCarrots}개)은 무상 지급 혜택으로 환불 금액 산정에서 제외됩니다.`
            : "");
      }

      if (remainingCoins === 0 || refundableCarrots === 0) {
        refundReview = {
          eligible: false,
          reason:
            refundableCarrots === 0 && usedFromPurchase > 0
              ? `유료 당근(${paidCarrots}개)을 모두 사용(${usedFromPurchase}개 사용)하여 환불 가능한 유료 잔여 당근이 0개입니다. 보너스 당근은 무상 혜택으로 환불 대상에서 제외됩니다.`
              : "미사용 잔여 당근이 0개입니다. 이미 당근을 사용하여 열람한 디지털 콘텐츠는 약관에 따라 청약철회가 제한됩니다.",
          remainingCoins,
          within7Days,
        };
      } else if (within7Days === false) {
        refundReview = {
          eligible: false,
          reason: "최근 7일 이내 결제 내역이 확인되지 않아 약관상 청약철회 기한(구매일로부터 7일)이 경과했을 수 있습니다. (담당자 수동 확인 예정)",
          remainingCoins,
          within7Days,
        };
      } else if (within7Days === true && typeof remainingCoins === "number" && remainingCoins > 0) {
        refundReview = {
          eligible: true,
          reason: `구매일로부터 7일 이내 결제 및 미사용 잔여 당근(${remainingCoins}개)이 확인되어 환불 요건을 충족합니다.${refundCalcNote}`,
          remainingCoins,
          within7Days,
        };
      } else {
        refundReview = {
          eligible: null,
          reason: `결제 내역 또는 잔여 당근 정보를 자동 확인하지 못해 담당자가 수동 검토 후 안내해 드립니다.${refundCalcNote}`,
          remainingCoins,
          within7Days,
        };
      }

      const statusLabel =
        refundReview.eligible === true
          ? "요건 충족"
          : refundReview.eligible === false
            ? "청약철회 제한/기한경과 가능"
            : "수동 확인 필요";
      const draftReply =
        refundReview.eligible === true
          ? estimatedRefundAmount !== null
            ? `안녕하세요, 달토사주입니다. 요청하신 결제건에 대해 환불 접수가 완료되었습니다. ${
                usedFromPurchase > 0
                  ? `결제하신 유료 당근 ${paidCarrots}개 중 사용하신 ${usedFromPurchase}개를 차감한 잔여 유료 당근 ${refundableCarrots}개(${estimatedRefundAmount.toLocaleString("ko-KR")}원)가`
                  : `결제 금액 전액(${estimatedRefundAmount.toLocaleString("ko-KR")}원)이`
              }${bonusCarrots > 0 ? " (무상 보너스 당근 제외)" : ""} 영업일 기준 2~3일 내 결제 수단으로 환불 처리될 예정입니다.`
            : "안녕하세요, 달토사주입니다. 요청하신 결제건(구매일로부터 7일 이내 및 미사용 잔여 당근 확인)에 대해 환불 접수가 완료되었습니다. 영업일 기준 2~3일 내 결제 수단으로 환불 처리될 예정입니다."
          : refundReview.eligible === false
            ? `안녕하세요, 달토사주입니다. 확인 결과 ${refundReview.reason} 추가 확인이 필요하신 경우 고객센터 이메일(${BUSINESS_INFO.email})로 회신 부탁드립니다.`
            : "안녕하세요, 달토사주입니다. 요청하신 환불 건은 담당자가 결제 내역 확인 후 영업일 기준 1~2일 내 순차적으로 안내해 드리겠습니다.";
      autoReviewNote = `\n\n[약관 자동 검토: ${statusLabel}]\n${refundReview.reason}\n\n[답변 초안]\n${draftReply}`;
    }

    const phoneSession = getPhoneSessionFromRequest(req);
    const resolvedContact =
      body.contact?.trim() ||
      (phoneSession ? formatPhoneNumber(phoneSession.phoneDigits) : "");

    const payload = {
      user_id: null,
      user_email: body.userLabel ? body.userLabel.slice(0, 120) : null,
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
        ? body.orderCode
          ? `${resolvedContact.slice(0, 120)} (${body.orderCode.slice(0, 60)})`
          : resolvedContact.slice(0, 200)
        : body.orderCode
          ? body.orderCode.slice(0, 200)
          : null,
      selected_report_labels: body.selectedReportLabels ?? null,
      images: Array.isArray(body.images) ? body.images.slice(0, 4) : null,
    };

    const res = await fetch(`${supabaseUrl}/rest/v1/saju_inquiries`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "문의 저장에 실패했습니다." },
        { status: 500 }
      );
    }

    const inserted = (await res.json()) as Array<Record<string, unknown>>;
    return NextResponse.json({
      ok: true,
      inquiry: inserted[0] ?? null,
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
    scheduleAdminAuditLog(req, {
      action: "inquiries.update",
      targetType: "saju_inquiries",
      targetId: body.id,
      detail: {
        status: body.status ?? null,
        hasReply: typeof body.admin_reply === "string" && body.admin_reply.trim().length > 0,
      },
    });
    return NextResponse.json({ ok: true, inquiry: updated[0] ?? null });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
