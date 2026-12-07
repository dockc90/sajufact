import { NextRequest, NextResponse } from "next/server";
import type { ChatPersonaId } from "@/lib/saju-types";
import { authorizeOrderAccess, maskCustomerName } from "@/lib/order-security";
import { findOrderByCode, insertOrderChatMessage } from "@/lib/order-db";
import { generateSajuChatReply } from "@/lib/saju-chat-service";

export const maxDuration = 60;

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

export async function POST(req: NextRequest) {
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

    // 주문/리포트가 연결된 1:1 상담은 반드시 X-Order-Token / 관리자 세션 / 레거시 주문 인가 확인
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

    const resolvedChatTier: "free" | "paid" =
      authorizedOrderCode || body.chatTier === "paid" ? "paid" : "free";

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
    });
  } catch (err) {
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
