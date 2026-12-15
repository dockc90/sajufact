import { NextRequest, NextResponse } from "next/server";
import type { ChatPersonaId } from "@/lib/saju-types";
import {
  authorizeOrderAccess,
  isAdminSession,
  maskCustomerName,
} from "@/lib/order-security";
import {
  fetchOrderChatMessages,
  findOrderByCode,
  insertOrderChatMessage,
} from "@/lib/order-db";
import { getPhoneSessionFromRequest } from "@/lib/phone-session";
import { checkRateLimit, getClientIpFromRequest } from "@/lib/rate-limit";
import { generateSajuChatReply } from "@/lib/saju-chat-service";
import { getKst23ResetCycleKey } from "@/lib/saju-constants";
import {
  computeCoinRollbackPatch,
  computeCoinSpendWithPromoFirst,
  findWalletById,
  findWalletByPhoneDigits,
  getWalletPromoCoins,
  mutateWalletWithOptimisticLock,
  sanitizeWalletRow,
  type WalletDbRow,
} from "@/lib/wallet-db";
import {
  parseWalletTokenSubject,
  verifyWalletAccessToken,
  WALLET_TOKEN_HEADER,
} from "@/lib/wallet-security";

export const maxDuration = 60;

const MAX_ORDER_CHAT_TURNS = 20;
const MAX_GUEST_CHAT_TURNS_PER_CYCLE = 3; // 비로그인 무료 수다권 1장 = 3회

interface ChatRequestBody {
  orderCode?: string;
  reportId?: string;
  message?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  profile?: {
    name?: string;
    gender?: "female" | "male";
    birthDate?: string;
    calendarType?: "solar" | "lunar";
    birthHour?: string;
    birthRegion?: string;
  };
  reportContext?: string;
  reportMenu?: string;
  personaId?: ChatPersonaId;
  topicCategory?: string;
  topicDetail?: string;
  chatTier?: "free" | "paid";
}

interface WalletRollbackDelta {
  walletId: string;
  coinDelta: number;
  promoCoinDelta: number;
  ticketDelta: number;
  followUpDelta: number;
  prevResetKey: string;
}

export async function POST(req: NextRequest) {
  let rollbackDelta: WalletRollbackDelta | null = null;

  try {
    const body = (await req.json()) as ChatRequestBody;
    const message = (body.message || "").trim();
    if (!message) {
      return NextResponse.json(
        { ok: false, error: "질문 내용을 입력해 주세요." },
        { status: 400 }
      );
    }

    const linkedOrderCode = (body.orderCode || body.reportId || "").trim();
    let authorizedOrderCode: string | null = null;
    let resolvedProfile = body.profile;
    let resolvedReportMenu = body.reportMenu;

    // 1) 주문/리포트 연동 1:1 상담: 인가 확인 + 주문당 20턴 상한 검증
    if (linkedOrderCode) {
      const { row } = await findOrderByCode(linkedOrderCode);
      if (row) {
        const auth = authorizeOrderAccess(req, row);
        const canonicalCode = row.order_code || row.id;
        if (!auth.authorized) {
          return NextResponse.json(
            {
              ok: false,
              error: "1:1 상담을 이용하려면 4자리 PIN 열람 인증이 필요합니다.",
              requiresPin: true,
              orderCode: canonicalCode,
              customerNameMasked: maskCustomerName(row.user_name),
            },
            { status: 401 }
          );
        }

        const existingMessages = await fetchOrderChatMessages(canonicalCode);
        const usedTurns = existingMessages.filter((m) => m.role === "user").length;
        if (usedTurns >= MAX_ORDER_CHAT_TURNS) {
          return NextResponse.json(
            {
              ok: false,
              quotaExceeded: true,
              quotaTotal: MAX_ORDER_CHAT_TURNS,
              quotaUsed: usedTurns,
              error: `이 결과지의 주문 전용 1:1 상담 횟수(${MAX_ORDER_CHAT_TURNS}회)를 모두 사용했어요. 홈의 달토 1:1 상담실에서 매일 무료 수다권이나 당근으로 이어서 상담할 수 있어요.`,
            },
            { status: 429 }
          );
        }

        authorizedOrderCode = canonicalCode;
        resolvedProfile = resolvedProfile ?? {
          name: row.user_name,
          gender: row.gender,
          birthDate: row.birth_date,
          calendarType: row.calendar_type,
          birthHour: row.birth_hour,
          birthRegion: row.report_json?.input?.birthRegion || "서울",
        };
        resolvedReportMenu = resolvedReportMenu ?? row.menu;
      }
    }

    const personaId: ChatPersonaId =
      body.personaId === "master" ||
      body.personaId === "warm" ||
      body.personaId === "strategist"
        ? body.personaId
        : "fact";

    const currentCycle = getKst23ResetCycleKey();
    let resolvedChatTier: "free" | "paid" = "free";
    let updatedWalletRow: WalletDbRow | null = null;
    const isAdmin = isAdminSession(req);
    const phoneSession = getPhoneSessionFromRequest(req);
    const isAdAccount = Boolean(phoneSession?.isAdAccount);

    // 2) 비주문(홈/상담실) 채팅: 서버 원장 수다권·당근 검증 및 게스트 일일 한도 강제
    if (authorizedOrderCode || isAdmin || isAdAccount) {
      resolvedChatTier = "paid";
    } else {
      let wallet: WalletDbRow | null = null;
      if (phoneSession) {
        wallet = await findWalletByPhoneDigits(phoneSession.phoneDigits);
      }
      if (!wallet) {
        const walletToken = req.headers.get(WALLET_TOKEN_HEADER)?.trim();
        if (walletToken) {
          const walletId = parseWalletTokenSubject(walletToken);
          if (walletId) {
            const candidate = await findWalletById(walletId);
            if (
              candidate &&
              verifyWalletAccessToken(
                walletToken,
                candidate.wallet_id,
                candidate.pin_hash
              )
            ) {
              wallet = candidate;
            }
          }
        }
      }

      if (wallet) {
        const walletRate = checkRateLimit(`chat_wallet:${wallet.wallet_id}`, {
          max: 60,
          windowMs: 60 * 60 * 1000,
        });
        if (!walletRate.allowed) {
          return NextResponse.json(
            {
              ok: false,
              error: "상담 요청이 너무 많습니다. 잠시 후 다시 질문해 주세요.",
            },
            {
              status: 429,
              headers: { "Retry-After": String(walletRate.retryAfterSeconds) },
            }
          );
        }

        const deductAttempt = await mutateWalletWithOptimisticLock<{
          tier: "free" | "paid";
          coins?: number;
          coinDelta: number;
          promoCoinDelta: number;
          ticketDelta: number;
          followUpDelta: number;
          prevResetKey: string;
        }>(wallet.wallet_id, (latest) => {
          const prevCoins = Math.max(0, Math.trunc(Number(latest.coins ?? 0)));
          const prevPromo = getWalletPromoCoins(latest);
          const prevRawTickets = Math.max(
            0,
            Math.trunc(Number(latest.free_chat_tickets ?? 0))
          );
          const prevFollowUp = Math.max(
            0,
            Math.trunc(Number(latest.chat_follow_up_credits ?? 0))
          );
          const prevResetKey = latest.last_free_reset_key || "";
          const needsReset = prevResetKey !== currentCycle;
          const effectiveFreeTickets = needsReset
            ? Math.max(1, prevRawTickets)
            : prevRawTickets;

          let nextCoins = prevCoins;
          let nextPromoCoins = prevPromo;
          let nextTickets = effectiveFreeTickets;
          let nextFollowUp = prevFollowUp;
          let tier: "free" | "paid" = "free";
          let coinDelta = 0;
          let promoCoinDelta = 0;
          let ticketDelta = 0;
          let followUpDelta = 0;

          if (prevFollowUp > 0) {
            nextFollowUp = prevFollowUp - 1;
            followUpDelta = 1;
            const hasPaidCreditHistory =
              prevFollowUp > 2 ||
              prevCoins > 0 ||
              (Array.isArray(latest.unlocked_themes) &&
                latest.unlocked_themes.length > 0);
            tier =
              body.chatTier === "paid" && hasPaidCreditHistory ? "paid" : "free";
          } else if (effectiveFreeTickets > 0) {
            nextTickets = effectiveFreeTickets - 1;
            nextFollowUp = 2; // 무료 수다권 1장 = 이번 1회 + 추가 2회 (총 3회)
            ticketDelta = 1;
            followUpDelta = -2;
            tier = "free";
          } else if (prevCoins >= 1) {
            const spentCalc = computeCoinSpendWithPromoFirst(latest, 1);
            nextCoins = spentCalc.nextCoins;
            nextPromoCoins = spentCalc.nextPromoCoins;
            nextFollowUp = 8; // 당근 1개 = 이번 1회 + 추가 8회 (총 9회)
            coinDelta = 1;
            promoCoinDelta = spentCalc.spentPromoCoins;
            followUpDelta = -8;
            tier = "paid";
          } else {
            return {
              proceed: false,
              reason: "insufficient_coins",
              meta: {
                tier: "free",
                coins: prevCoins,
                coinDelta: 0,
                promoCoinDelta: 0,
                ticketDelta: 0,
                followUpDelta: 0,
                prevResetKey,
              },
            };
          }

          return {
            proceed: true,
            patch: {
              coins: nextCoins,
              promo_coins: nextPromoCoins,
              free_chat_tickets: nextTickets,
              chat_follow_up_credits: nextFollowUp,
              last_free_reset_key: currentCycle,
            },
            meta: {
              tier,
              coins: nextCoins,
              coinDelta,
              promoCoinDelta,
              ticketDelta,
              followUpDelta,
              prevResetKey,
            },
          };
        });

        if (!deductAttempt.ok && deductAttempt.reason === "insufficient_coins") {
          return NextResponse.json(
            {
              ok: false,
              insufficientCoins: true,
              coins: deductAttempt.meta?.coins ?? 0,
              error:
                "무료 수다권과 보유 당근을 모두 사용했어요. 당근 충전 후 이어서 상담하실 수 있어요.",
            },
            { status: 402 }
          );
        }

        if (!deductAttempt.ok) {
          return NextResponse.json(
            { ok: false, error: "상담 크레딧 확인에 실패했습니다. 다시 시도해 주세요." },
            { status: deductAttempt.reason === "conflict" ? 409 : 500 }
          );
        }

        resolvedChatTier = deductAttempt.meta?.tier ?? "free";
        updatedWalletRow = deductAttempt.wallet;
        rollbackDelta = {
          walletId: wallet.wallet_id,
          coinDelta: deductAttempt.meta?.coinDelta ?? 0,
          promoCoinDelta: deductAttempt.meta?.promoCoinDelta ?? 0,
          ticketDelta: deductAttempt.meta?.ticketDelta ?? 0,
          followUpDelta: deductAttempt.meta?.followUpDelta ?? 0,
          prevResetKey: deductAttempt.meta?.prevResetKey ?? "",
        };
      } else {
        // 비로그인 게스트: 항상 무료 경량 티어 강제 + IP당 하루 3회(무료 수다권 1장 분량) 제한
        resolvedChatTier = "free";
        const ip = getClientIpFromRequest(req);
        const guestRate = checkRateLimit(`chat_guest:${ip}:${currentCycle}`, {
          max: MAX_GUEST_CHAT_TURNS_PER_CYCLE,
          windowMs: 24 * 60 * 60 * 1000,
        });
        if (!guestRate.allowed) {
          return NextResponse.json(
            {
              ok: false,
              quotaExceeded: true,
              requiresPhoneAuth: true,
              error:
                "오늘의 무료 수다(3회)를 모두 사용했어요. 로그인 없이 바로 당근을 충전하거나 기존 지갑을 불러와 이어서 상담하실 수 있어요!",
            },
            {
              status: 429,
              headers: { "Retry-After": String(guestRate.retryAfterSeconds) },
            }
          );
        }
      }
    }

    const [, result] = await Promise.all([
      authorizedOrderCode
        ? insertOrderChatMessage({
            orderCode: authorizedOrderCode,
            personaId,
            role: "user",
            content: message,
          })
        : Promise.resolve(null),
      generateSajuChatReply({
        message,
        history: body.history,
        profile: resolvedProfile,
        reportContext: body.reportContext,
        reportMenu: resolvedReportMenu,
        personaId,
        topicCategory: body.topicCategory,
        topicDetail: body.topicDetail,
        orderCode: authorizedOrderCode || undefined,
        chatTier: resolvedChatTier,
      }),
    ]);

    // 응답 성공 후 롤백 델타 해제
    rollbackDelta = null;

    if (authorizedOrderCode) {
      await insertOrderChatMessage({
        orderCode: authorizedOrderCode,
        personaId,
        role: "assistant",
        content: result.reply,
        suggestions: result.suggestions,
      });
    }

    return NextResponse.json({
      ok: true,
      reply: result.reply,
      suggestions: result.suggestions,
      engine: result.engine,
      personaId: result.personaId,
      dayIlju: result.dayIlju,
      ...(authorizedOrderCode ? { orderCode: authorizedOrderCode } : {}),
      ...(updatedWalletRow
        ? { wallet: sanitizeWalletRow(updatedWalletRow) }
        : {}),
    });
  } catch (err) {
    if (rollbackDelta) {
      const rb = rollbackDelta;
      await mutateWalletWithOptimisticLock(rb.walletId, (cur) => ({
        proceed: true,
        patch: {
          ...computeCoinRollbackPatch(cur, rb.coinDelta, rb.promoCoinDelta),
          free_chat_tickets: Math.max(
            0,
            Math.trunc(Number(cur.free_chat_tickets ?? 0)) + rb.ticketDelta
          ),
          chat_follow_up_credits: Math.max(
            0,
            Math.trunc(Number(cur.chat_follow_up_credits ?? 0)) + rb.followUpDelta
          ),
          ...(rb.prevResetKey ? { last_free_reset_key: rb.prevResetKey } : {}),
        },
      })).catch(() => {});
    }
    console.error("[SajuChat] Unhandled error:", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          "달토가 달에서 절구 찧으며 잠시 생각 중이에요. 다시 한 번 질문해 주세요! 🐇",
      },
      { status: 500 }
    );
  }
}
