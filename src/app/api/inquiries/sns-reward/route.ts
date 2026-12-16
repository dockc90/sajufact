import { NextRequest, NextResponse } from "next/server";
import { scheduleAdminAuditLog } from "@/lib/admin-audit";
import { ADMIN_COOKIE_NAME, verifyAdminCookieToken } from "@/lib/admin-auth";
import { formatPhoneNumber } from "@/lib/order-security";
import {
  SNS_EVENT_PAID_STATUS,
  SNS_EVENT_REWARD_COINS,
  appendSnsRewardPaidLabel,
  buildSnsRewardAutoReply,
  extractPhoneDigitsForSnsReward,
  extractSnsRewardPaidRecord,
  extractValidKoreanMobileDigits,
  isSnsEventInquiryPaid,
  isSnsEventInquiryRow,
} from "@/lib/sns-event";
import {
  createPhoneWallet,
  creditPromoWalletCoins,
  findWalletByPhoneDigits,
  sanitizeWalletRow,
} from "@/lib/wallet-db";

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

interface InquiryRowLite {
  id: string;
  type: string;
  title?: string | null;
  content?: string | null;
  status: string;
  admin_reply?: string | null;
  contact?: string | null;
  user_email?: string | null;
  selected_report_labels?: string[] | null;
}

export async function POST(req: NextRequest) {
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
      inquiryId?: string;
      phoneOverride?: string;
    };

    const inquiryId = typeof body.inquiryId === "string" ? body.inquiryId.trim() : "";
    if (!inquiryId) {
      return NextResponse.json(
        { ok: false, error: "문의 ID가 필요합니다." },
        { status: 400 }
      );
    }

    // 1) 대상 게시글 조회
    const targetRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?id=eq.${encodeURIComponent(inquiryId)}&select=*&limit=1`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        cache: "no-store",
      }
    );

    if (!targetRes.ok) {
      return NextResponse.json(
        { ok: false, error: "문의 내역 조회에 실패했습니다." },
        { status: 500 }
      );
    }

    const targetRows = (await targetRes.json()) as InquiryRowLite[];
    const target = targetRows[0];
    if (!target) {
      return NextResponse.json(
        { ok: false, error: "해당 게시글을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    if (target.type !== "sns_event" && target.type !== "feedback") {
      return NextResponse.json(
        {
          ok: false,
          error: `SNS 인증 또는 피드백 게시글에서만 당근 ${SNS_EVENT_REWARD_COINS}개 지급이 가능합니다.`,
        },
        { status: 400 }
      );
    }

    if (isSnsEventInquiryPaid(target)) {
      return NextResponse.json(
        { ok: false, error: "이미 이 게시글로 당근 지급이 완료되었습니다." },
        { status: 409 }
      );
    }

    // 2) 지급 대상 휴대폰 번호 추출 (관리자 직접 입력 > 게시글 연락처/내용/지갑 ID)
    const phoneDigits =
      (body.phoneOverride
        ? extractValidKoreanMobileDigits(body.phoneOverride)
        : null) ||
      extractPhoneDigitsForSnsReward({
        contact: target.contact,
        content: target.content,
        userEmail: target.user_email,
        selectedReportLabels: target.selected_report_labels,
      });

    if (!phoneDigits) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "지급할 휴대폰 번호(010-0000-0000)를 찾을 수 없습니다. 번호를 입력한 뒤 다시 시도해 주세요.",
        },
        { status: 400 }
      );
    }

    // 3) 계정(휴대폰 번호)당 1회 한정 중복 지급 검사
    const paidCheckRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?type=in.(sns_event,feedback)&status=eq.${encodeURIComponent(SNS_EVENT_PAID_STATUS)}&select=id,type,status,contact,content,user_email,selected_report_labels&order=created_at.desc&limit=1000`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        cache: "no-store",
      }
    );

    if (!paidCheckRes.ok) {
      return NextResponse.json(
        { ok: false, error: "중복 지급 여부 확인에 실패했습니다." },
        { status: 500 }
      );
    }

    const paidRows = (await paidCheckRes.json()) as InquiryRowLite[];
    const alreadyPaidRow = paidRows.find((row) => {
      if (row.id === target.id) return false;
      if (!isSnsEventInquiryPaid(row)) return false;
      const rowPhone = extractPhoneDigitsForSnsReward({
        contact: row.contact,
        content: row.content,
        userEmail: row.user_email,
        selectedReportLabels: row.selected_report_labels,
      });
      return rowPhone === phoneDigits;
    });

    if (alreadyPaidRow) {
      const paidCoins =
        extractSnsRewardPaidRecord(alreadyPaidRow.selected_report_labels)
          ?.coins ?? SNS_EVENT_REWARD_COINS;
      return NextResponse.json(
        {
          ok: false,
          error: `${formatPhoneNumber(phoneDigits)} 번호는 이미 인스타 스토리 인증 당근 ${paidCoins}개를 지급받은 계정입니다. (계정당 1회 한정)`,
        },
        { status: 409 }
      );
    }

    // 4) 지갑 조회 또는 신규 생성 후 무상 프로모션 당근 지급 (SNS_EVENT_REWARD_COINS)
    let wallet = await findWalletByPhoneDigits(phoneDigits);
    let walletCreated = false;
    if (!wallet) {
      const created = await createPhoneWallet({
        phoneDigits,
        initialCoins: 0,
      });
      if (!created.row) {
        return NextResponse.json(
          {
            ok: false,
            error:
              created.error ||
              "해당 휴대폰 번호의 당근 지갑 생성에 실패했습니다.",
          },
          { status: 500 }
        );
      }
      wallet = created.row;
      walletCreated = true;
    }

    const creditedWallet = await creditPromoWalletCoins(
      wallet.wallet_id,
      SNS_EVENT_REWARD_COINS
    );
    if (!creditedWallet) {
      return NextResponse.json(
        { ok: false, error: "당근 지갑 지급 처리에 실패했습니다." },
        { status: 500 }
      );
    }

    // 5) 문의글 상태·답변·지급 증빙 태그 업데이트
    const nowIso = new Date().toISOString();
    const rewardRecord = {
      coins: SNS_EVENT_REWARD_COINS,
      walletId: creditedWallet.wallet_id,
      phoneDigits,
      paidAtIso: nowIso,
    };
    const nextLabels = appendSnsRewardPaidLabel(
      target.selected_report_labels,
      rewardRecord
    );
    const formattedPhone = formatPhoneNumber(phoneDigits);
    const autoReply = buildSnsRewardAutoReply(phoneDigits);

    const patchPayload: Record<string, unknown> = {
      status: SNS_EVENT_PAID_STATUS,
      admin_reply: autoReply,
      selected_report_labels: nextLabels,
      updated_at: nowIso,
    };
    if (!target.contact || !extractValidKoreanMobileDigits(target.contact)) {
      patchPayload.contact = `${formattedPhone} (${creditedWallet.wallet_id})`;
    }

    const patchRes = await fetch(
      `${supabaseUrl}/rest/v1/saju_inquiries?id=eq.${encodeURIComponent(target.id)}`,
      {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify(patchPayload),
      }
    );

    const updatedRows = patchRes.ok
      ? ((await patchRes.json()) as Array<Record<string, unknown>>)
      : [];
    const updatedRow = updatedRows[0] ?? {
      ...target,
      ...patchPayload,
    };

    scheduleAdminAuditLog(req, {
      action: "inquiries.sns_reward",
      targetType: "saju_inquiries",
      targetId: target.id,
      detail: {
        inquiryType: target.type,
        walletId: creditedWallet.wallet_id,
        rewardedCoins: SNS_EVENT_REWARD_COINS,
        walletCreated,
        newTotalCoins: creditedWallet.coins,
      },
    });

    return NextResponse.json({
      ok: true,
      inquiry: {
        ...updatedRow,
        type: isSnsEventInquiryRow(updatedRow) ? "sns_event" : updatedRow.type,
        sns_reward_paid: rewardRecord,
        sns_phone_digits: phoneDigits,
      },
      wallet: sanitizeWalletRow(creditedWallet),
      rewardedCoins: SNS_EVENT_REWARD_COINS,
      walletCreated,
      message: `${formattedPhone} 지갑에 무상 당근 ${SNS_EVENT_REWARD_COINS}개가 지급되었습니다.${walletCreated ? " (신규 지갑 자동 생성)" : ""}`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}
