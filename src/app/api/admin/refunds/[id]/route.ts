import { NextRequest, NextResponse } from "next/server";
import { getAdAccountCredentials } from "@/lib/ad-account";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { getCarrotPackageById } from "@/lib/carrot-packages";
import { getSupabaseConfig } from "@/lib/order-db";
import { normalizePhoneDigits } from "@/lib/order-security";
import {
  calculateRefundEstimate,
  type RefundEstimateResult,
  type RefundLedgerEntry,
} from "@/lib/refund-policy";
import {
  extractAdminPreReclaimFromRawPayload,
  extractStoredReclaimRecordFromLabels,
  extractStoredRefundSteps,
  type RefundPreReclaimRecord,
  type RefundStepId,
} from "@/lib/refund-steps";
import {
  findChargeIntentByRef,
  findWalletById,
  findWalletByPhoneDigits,
  getEffectiveIntentRefundState,
  getRefundableWalletCoins,
  getWalletPromoCoins,
  listChargeIntentsByWalletId,
  type ChargeIntentDbRow,
  type WalletDbRow,
} from "@/lib/wallet-db";
import { safeDecodeURIComponent } from "@/lib/utils";

export interface AdminRefundChargeDetail {
  refCode: string;
  grobleOrderId: string | null;
  walletId: string;
  packId: string;
  packName: string;
  status: ChargeIntentDbRow["status"];
  paidAmount: number;
  creditedCoins: number;
  refundedAmount: number;
  refundedCoins: number;
  remainingAmount: number;
  buyerName: string | null;
  buyerPhone: string | null;
  createdAt: string;
  completedAt: string | null;
  refundedAt: string | null;
  consentedAt: string | null;
  policyVersion: string | null;
  refundEvents: RefundLedgerEntry[];
  isTarget: boolean;
  liveEstimate: RefundEstimateResult | null;
}

export interface AdminRefundUsageReport {
  orderCode: string;
  userName: string;
  menu: string;
  paidPlan: string | null;
  amount: number | null;
  payMethod: string | null;
  createdAt: string;
}

export interface AdminRefundWebhookEvent {
  idempotencyKey: string;
  eventType: string;
  refCode: string | null;
  grobleOrderId: string | null;
  processedAt: string;
}

export interface AdminRefundDetailPayload {
  ok: true;
  grobleAdminUrl: string;
  inquiry: {
    id: string;
    userEmail: string | null;
    title: string;
    content: string;
    status: string;
    adminReply: string | null;
    contact: string | null;
    images: string[];
    refundSteps: RefundStepId[];
    createdAt: string;
    updatedAt: string | null;
  };
  wallet: {
    walletId: string;
    userName: string;
    phoneDigits: string;
    keeperPhone: string;
    birthDate: string;
    gender: string;
    calendarType: string;
    coins: number;
    promoCoins?: number;
    refundableCoins?: number;
    freeChatTickets: number;
    chatFollowUpCredits: number;
    unlockedThemes: string[];
    unlockedCount: number;
    isAdAccount: boolean;
    createdAt: string | null;
    updatedAt: string | null;
  } | null;
  charges: AdminRefundChargeDetail[];
  targetRefCode: string | null;
  preReclaim: RefundPreReclaimRecord | null;
  fallbackEstimate: RefundEstimateResult | null;
  usage: {
    reports: AdminRefundUsageReport[];
    chatSummary: {
      totalMessages: number;
      userMessages: number;
      lastChatAt: string | null;
      recentUserPrompts: Array<{ content: string; createdAt: string }>;
    };
    unlockedBreakdown: {
      total: number;
      todayCards: number;
      compat: number;
      reports: number;
    };
  };
  webhookEvents: AdminRefundWebhookEvent[];
}

function extractRefCode(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/\b(chg_[A-Za-z0-9_-]{6,64})\b/);
  return m ? m[1] : null;
}

function extractWalletId(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/\b(wp_\d{10,11})\b/);
  return m ? m[1] : null;
}

function extractPhoneDigits(text?: string | null): string | null {
  if (!text) return null;
  const m = text.match(/01[016789][-\s]?\d{3,4}[-\s]?\d{4}/);
  if (!m) return null;
  const clean = normalizePhoneDigits(m[0]);
  return /^01[016789]\d{7,8}$/.test(clean) ? clean : null;
}

function parsePaymentFromText(content?: string | null): {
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
    const parsed = new Date(
      `${dateMatch[1]}-${String(Number(dateMatch[2])).padStart(2, "0")}-${String(
        Number(dateMatch[3])
      ).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(min).padStart(
        2,
        "0"
      )}:${String(sec).padStart(2, "0")}+09:00`
    );
    if (!Number.isNaN(parsed.getTime())) {
      paidAtIso = parsed.toISOString();
    }
  }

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

function extractConsentMeta(rawPayload?: Record<string, unknown> | null): {
  consentedAt: string | null;
  policyVersion: string | null;
} {
  if (!rawPayload || typeof rawPayload !== "object") {
    return { consentedAt: null, policyVersion: null };
  }
  const c = rawPayload.consent;
  if (!c || typeof c !== "object") {
    return { consentedAt: null, policyVersion: null };
  }
  const obj = c as Record<string, unknown>;
  return {
    consentedAt: typeof obj.consentedAt === "string" ? obj.consentedAt : null,
    policyVersion:
      typeof obj.policyVersion === "string" ? obj.policyVersion : null,
  };
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!verifyAdminCookieToken(token)) {
    return NextResponse.json(
      { ok: false, error: "관리자 로그인이 필요합니다." },
      { status: 401 }
    );
  }

  const { supabaseUrl, supabaseKey } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json(
      { ok: false, error: "Supabase 환경변수가 설정되지 않았습니다." },
      { status: 503 }
    );
  }

  const { id: rawId } = await ctx.params;
  const inquiryId = safeDecodeURIComponent(rawId);
  if (!inquiryId) {
    return NextResponse.json(
      { ok: false, error: "환불 문의 ID가 필요합니다." },
      { status: 400 }
    );
  }

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  try {
    const inqRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?id=eq.${encodeURIComponent(inquiryId)}&select=*&limit=1`,
      { headers, cache: "no-store" }
    );
    if (!inqRes.ok) {
      return NextResponse.json(
        { ok: false, error: "환불 문의를 조회하지 못했습니다." },
        { status: 502 }
      );
    }
    const inqRows = (await inqRes.json()) as Array<Record<string, unknown>>;
    const row = inqRows[0];
    if (!row) {
      return NextResponse.json(
        { ok: false, error: "해당 환불 문의를 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    const content = typeof row.content === "string" ? row.content : "";
    const contact = typeof row.contact === "string" ? row.contact : null;
    const userEmail =
      typeof row.user_email === "string" ? row.user_email : null;
    const images = Array.isArray(row.images)
      ? row.images.filter((v): v is string => typeof v === "string" && v.length > 0)
      : [];

    const explicitRefCode =
      extractRefCode(content) || extractRefCode(contact) || null;
    const walletIdHint =
      extractWalletId(content) ||
      extractWalletId(userEmail) ||
      extractWalletId(contact) ||
      null;
    const phoneHint =
      extractPhoneDigits(contact) || extractPhoneDigits(content) || null;

    // 1) 타겟 충전건 및 지갑 해석
    let targetIntent: ChargeIntentDbRow | null = explicitRefCode
      ? await findChargeIntentByRef(explicitRefCode)
      : null;

    let wallet: WalletDbRow | null = null;
    if (targetIntent?.wallet_id) {
      wallet = await findWalletById(targetIntent.wallet_id);
    }
    if (!wallet && walletIdHint) {
      wallet = await findWalletById(walletIdHint);
    }
    if (!wallet && phoneHint) {
      wallet = await findWalletByPhoneDigits(phoneHint);
    }
    // 무제한 계정 텍스트 힌트(예: "무제한", "테스트 계정")가 있는 경우 광고 계정 지갑 보조 확인
    const adPhone = getAdAccountCredentials()?.phoneDigits || "01000009998";
    if (
      !wallet &&
      ((userEmail && /무제한|testservice|광고/i.test(userEmail)) ||
        /무제한|테스트계정/i.test(content))
    ) {
      wallet = await findWalletById(`wp_${adPhone}`);
    }

    const resolvedWalletId = wallet?.wallet_id || targetIntent?.wallet_id || walletIdHint || null;
    const resolvedPhoneDigits = normalizePhoneDigits(
      wallet?.phone_digits ||
        wallet?.keeper_phone ||
        targetIntent?.phone_digits ||
        phoneHint ||
        ""
    );

    // 2) 충전 결제 내역(carrot_charge_intents), 사용 리포트(saju_reports), 1:1 상담(saju_chat_messages) 병렬 조회
    const [walletIntents, phoneIntentsRes, reportsRes, chatsRes] =
      await Promise.all([
        resolvedWalletId
          ? listChargeIntentsByWalletId(resolvedWalletId, 30)
          : Promise.resolve([] as ChargeIntentDbRow[]),
        resolvedPhoneDigits
          ? fetch(
              `${supabaseUrl}/rest/v1/carrot_charge_intents?phone_digits=eq.${encodeURIComponent(resolvedPhoneDigits)}&status=in.(completed,partial_refunded,refunded)&order=created_at.desc&limit=30`,
              { headers, cache: "no-store" }
            ).catch(() => null)
          : Promise.resolve(null),
        resolvedPhoneDigits
          ? fetch(
              `${supabaseUrl}/rest/v1/saju_reports?phone_digits=eq.${encodeURIComponent(resolvedPhoneDigits)}&select=id,order_code,user_name,menu,paid_plan,amount,pay_method,created_at&order=created_at.desc&limit=30`,
              { headers, cache: "no-store" }
            ).catch(() => null)
          : Promise.resolve(null),
        resolvedWalletId
          ? fetch(
              `${supabaseUrl}/rest/v1/saju_chat_messages?wallet_id=eq.${encodeURIComponent(resolvedWalletId)}&select=role,content,created_at&order=created_at.desc&limit=40`,
              { headers, cache: "no-store" }
            ).catch(() => null)
          : Promise.resolve(null),
      ]);

    const mergedIntentMap = new Map<string, ChargeIntentDbRow>();
    if (targetIntent) {
      mergedIntentMap.set(targetIntent.ref_code, targetIntent);
    }
    for (const it of walletIntents) {
      if (!mergedIntentMap.has(it.ref_code)) {
        mergedIntentMap.set(it.ref_code, it);
      }
    }
    if (phoneIntentsRes && phoneIntentsRes.ok) {
      const pIntents = (await phoneIntentsRes.json()) as ChargeIntentDbRow[];
      for (const it of pIntents) {
        if (!mergedIntentMap.has(it.ref_code)) {
          mergedIntentMap.set(it.ref_code, it);
        }
      }
    }

    const allIntents = Array.from(mergedIntentMap.values()).sort(
      (a, b) =>
        new Date(b.completed_at || b.created_at).getTime() -
        new Date(a.completed_at || a.created_at).getTime()
    );

    const parsedText = parsePaymentFromText(content);
    if (!targetIntent && allIntents.length > 0) {
      targetIntent =
        (parsedText.paidAmount
          ? allIntents.find(
              (c) => (c.paid_amount ?? c.expected_amount) === parsedText.paidAmount
            )
          : undefined) || allIntents[0];
    }

    const liveWalletCoins = wallet ? getRefundableWalletCoins(wallet) : null;

    const charges: AdminRefundChargeDetail[] = allIntents.map((intent) => {
      const state = getEffectiveIntentRefundState(intent);
      const pkg = getCarrotPackageById(intent.pack_id);
      const consent = extractConsentMeta(intent.raw_payload);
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
        buyerName: intent.groble_buyer_name ?? null,
        buyerPhone: intent.groble_buyer_phone ?? null,
        createdAt: intent.created_at,
        completedAt: intent.completed_at ?? null,
        refundedAt: intent.refunded_at ?? null,
        consentedAt: consent.consentedAt,
        policyVersion: consent.policyVersion,
        refundEvents: state.ledger.events,
        isTarget: Boolean(targetIntent && intent.ref_code === targetIntent.ref_code),
        liveEstimate,
      };
    });

    // 3) 웹훅 이벤트 이력 조회
    let webhookEvents: AdminRefundWebhookEvent[] = [];
    const refList = charges.map((c) => c.refCode).slice(0, 20);
    if (refList.length > 0) {
      const inRefs = refList.map((r) => `"${r.replace(/"/g, "")}"`).join(",");
      const whRes = await fetch(
        `${supabaseUrl}/rest/v1/groble_webhook_events?ref_code=in.(${encodeURIComponent(inRefs)})&select=idempotency_key,event_type,ref_code,groble_order_id,processed_at&order=processed_at.desc&limit=20`,
        { headers, cache: "no-store" }
      ).catch(() => null);
      if (whRes && whRes.ok) {
        const whRows = (await whRes.json()) as Array<{
          idempotency_key: string;
          event_type: string;
          ref_code: string | null;
          groble_order_id: string | null;
          processed_at: string;
        }>;
        webhookEvents = whRows.map((w) => ({
          idempotencyKey: w.idempotency_key,
          eventType: w.event_type,
          refCode: w.ref_code,
          grobleOrderId: w.groble_order_id,
          processedAt: w.processed_at,
        }));
      }
    }

    // 4) 사용 내역 정리 (리포트 + 1:1 상담 + 해금 테마)
    const reports: AdminRefundUsageReport[] = [];
    if (reportsRes && reportsRes.ok) {
      const rRows = (await reportsRes.json()) as Array<{
        id: string;
        order_code: string | null;
        user_name: string;
        menu: string;
        paid_plan: string | null;
        amount: number | null;
        pay_method: string | null;
        created_at: string;
      }>;
      for (const r of rRows) {
        reports.push({
          orderCode: r.order_code || r.id,
          userName: r.user_name,
          menu: r.menu,
          paidPlan: r.paid_plan,
          amount: typeof r.amount === "number" ? r.amount : null,
          payMethod: r.pay_method,
          createdAt: r.created_at,
        });
      }
    }

    let totalMessages = 0;
    let userMessages = 0;
    let lastChatAt: string | null = null;
    const recentUserPrompts: Array<{ content: string; createdAt: string }> = [];
    if (chatsRes && chatsRes.ok) {
      const cRows = (await chatsRes.json()) as Array<{
        role: string;
        content: string;
        created_at: string;
      }>;
      totalMessages = cRows.length;
      lastChatAt = cRows[0]?.created_at ?? null;
      for (const c of cRows) {
        if (c.role === "user") {
          userMessages += 1;
          if (recentUserPrompts.length < 5) {
            recentUserPrompts.push({
              content: c.content.slice(0, 120),
              createdAt: c.created_at,
            });
          }
        }
      }
    }

    const unlockedThemes = Array.isArray(wallet?.unlocked_themes)
      ? wallet.unlocked_themes.filter((t) => t !== "basic")
      : [];
    const todayCards = unlockedThemes.filter(
      (t) => t.startsWith("today_card_") || t.startsWith("unlock_today_")
    ).length;
    const compat = unlockedThemes.filter((t) => t.includes("compat")).length;
    const unlockedBreakdown = {
      total: unlockedThemes.length,
      todayCards,
      compat,
      reports: Math.max(0, unlockedThemes.length - todayCards - compat),
    };

    // 5) 서버 충전 원장이 없을 때의 폴백 실시간 약관 계산
    let fallbackEstimate: RefundEstimateResult | null = null;
    if (
      !targetIntent &&
      parsedText.paidAmount &&
      parsedText.totalCarrots &&
      liveWalletCoins !== null
    ) {
      fallbackEstimate = calculateRefundEstimate({
        paidAmount: parsedText.paidAmount,
        totalCoins: parsedText.totalCarrots,
        walletCoins: liveWalletCoins,
        paidAtIso: parsedText.paidAtIso,
      });
    }

    const grobleAdminUrl =
      process.env.GROBLE_ADMIN_URL?.trim() || "https://www.groble.im";

    scheduleAdminAuditLog(req, {
      action: "refunds.detail",
      targetType: "saju_inquiries",
      targetId: inquiryId,
      detail: {
        resolvedWalletId,
        targetRefCode: targetIntent?.ref_code ?? null,
        chargeCount: charges.length,
        reportCount: reports.length,
      },
    });

    const rawLabels = Array.isArray(row.selected_report_labels)
      ? (row.selected_report_labels as string[])
      : null;
    const preReclaim =
      (targetIntent
        ? extractAdminPreReclaimFromRawPayload(targetIntent.raw_payload)
        : null) ?? extractStoredReclaimRecordFromLabels(rawLabels);

    const payload: AdminRefundDetailPayload = {
      ok: true,
      grobleAdminUrl,
      inquiry: {
        id: String(row.id),
        userEmail,
        title: String(row.title || ""),
        content,
        status: String(row.status || "접수 완료"),
        adminReply: typeof row.admin_reply === "string" ? row.admin_reply : null,
        contact,
        images,
        refundSteps: extractStoredRefundSteps(rawLabels),
        createdAt: String(row.created_at || ""),
        updatedAt: typeof row.updated_at === "string" ? row.updated_at : null,
      },
      wallet: wallet
        ? {
            walletId: wallet.wallet_id,
            userName: wallet.user_name || "달토회원",
            phoneDigits: normalizePhoneDigits(
              wallet.phone_digits || wallet.keeper_phone || ""
            ),
            keeperPhone: wallet.keeper_phone || "",
            birthDate: wallet.birth_date || "",
            gender: wallet.gender || "female",
            calendarType: wallet.calendar_type || "solar",
            coins: Math.max(0, Number(wallet.coins ?? 0)),
            promoCoins: getWalletPromoCoins(wallet),
            refundableCoins: getRefundableWalletCoins(wallet),
            freeChatTickets: Math.max(0, Number(wallet.free_chat_tickets ?? 0)),
            chatFollowUpCredits: Math.max(
              0,
              Number(wallet.chat_follow_up_credits ?? 0)
            ),
            unlockedThemes,
            unlockedCount: unlockedThemes.length,
            isAdAccount:
              wallet.wallet_id === `wp_${adPhone}` ||
              normalizePhoneDigits(wallet.phone_digits || "") === adPhone,
            createdAt: wallet.created_at ?? null,
            updatedAt: wallet.updated_at ?? null,
          }
        : null,
      charges,
      targetRefCode: targetIntent?.ref_code ?? null,
      preReclaim,
      fallbackEstimate,
      usage: {
        reports,
        chatSummary: {
          totalMessages,
          userMessages,
          lastChatAt,
          recentUserPrompts,
        },
        unlockedBreakdown,
      },
      webhookEvents,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("[Admin Refund Detail GET] Error:", err);
    return NextResponse.json(
      { ok: false, error: "환불 상세 정보를 불러오는 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
