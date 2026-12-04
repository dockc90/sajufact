import { NextRequest, NextResponse } from "next/server";
import type { ChatPersonaId } from "@/lib/saju-types";
import { authorizeOrderAccess, maskCustomerName } from "@/lib/order-security";
import {
  fetchOrderChatMessages,
  findOrderByCode,
  insertOrderChatMessage,
} from "@/lib/order-db";
import { generateSajuChatReply } from "@/lib/saju-chat-service";

export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[orderCode]/chat">
) {
  const { orderCode: rawCode } = await ctx.params;
  const orderCode = decodeURIComponent(rawCode || "").trim();
  if (!orderCode) {
    return NextResponse.json(
      { ok: false, error: "주문번호가 필요합니다." },
      { status: 400 }
    );
  }

  const { row, schemaError } = await findOrderByCode(orderCode);
  if (schemaError) {
    return NextResponse.json(
      { ok: false, error: schemaError },
      { status: 503 }
    );
  }
  if (!row) {
    return NextResponse.json(
      { ok: false, error: "해당 주문을 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const auth = authorizeOrderAccess(req, row);
  const resolvedCode = row.order_code || row.id;
  if (!auth.authorized) {
    return NextResponse.json(
      {
        ok: false,
        error: "상담 내역을 열람하려면 4자리 비밀번호 인증이 필요합니다.",
        requiresPin: true,
        orderCode: resolvedCode,
        customerNameMasked: maskCustomerName(row.user_name),
      },
      { status: 401 }
    );
  }

  const personaParam = req.nextUrl.searchParams.get("personaId") as
    | ChatPersonaId
    | null;
  const messages = await fetchOrderChatMessages(
    resolvedCode,
    personaParam || undefined
  );

  return NextResponse.json({
    ok: true,
    orderCode: resolvedCode,
    messages,
  });
}

export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[orderCode]/chat">
) {
  const { orderCode: rawCode } = await ctx.params;
  const orderCode = decodeURIComponent(rawCode || "").trim();
  if (!orderCode) {
    return NextResponse.json(
      { ok: false, error: "주문번호가 필요합니다." },
      { status: 400 }
    );
  }

  const { row, schemaError } = await findOrderByCode(orderCode);
  if (schemaError) {
    return NextResponse.json(
      { ok: false, error: schemaError },
      { status: 503 }
    );
  }
  if (!row) {
    return NextResponse.json(
      { ok: false, error: "해당 주문을 찾을 수 없습니다." },
      { status: 404 }
    );
  }

  const auth = authorizeOrderAccess(req, row);
  const resolvedCode = row.order_code || row.id;
  if (!auth.authorized) {
    return NextResponse.json(
      {
        ok: false,
        error: "1:1 상담을 진행하려면 4자리 비밀번호 인증이 필요합니다.",
        requiresPin: true,
        orderCode: resolvedCode,
        customerNameMasked: maskCustomerName(row.user_name),
      },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      message?: string;
      history?: Array<{ role: "user" | "assistant"; content: string }>;
      personaId?: ChatPersonaId;
      topicCategory?: string;
      topicDetail?: string;
      reportContext?: string;
    };

    const message = (body.message || "").trim();
    if (!message) {
      return NextResponse.json(
        { ok: false, error: "질문 내용을 입력해 주세요." },
        { status: 400 }
      );
    }

    const personaId: ChatPersonaId =
      body.personaId === "master" ||
      body.personaId === "warm" ||
      body.personaId === "strategist"
        ? body.personaId
        : "fact";

    // DB에 저장된 기존 대화 내역을 우선 참조 (기기 변경 시에도 문맥 유지)
    const dbHistory = await fetchOrderChatMessages(resolvedCode, personaId);
    const mergedHistory =
      dbHistory.length > 0
        ? dbHistory.slice(-8).map((m) => ({ role: m.role, content: m.content }))
        : body.history || [];

    const userMsg = await insertOrderChatMessage({
      orderCode: resolvedCode,
      personaId,
      role: "user",
      content: message,
    });

    const chatResult = await generateSajuChatReply({
      message,
      history: mergedHistory,
      profile: {
        name: row.user_name,
        gender: row.gender,
        birthDate: row.birth_date,
        calendarType: row.calendar_type,
        birthHour: row.birth_hour,
      },
      reportContext:
        body.reportContext ||
        `[주문 ${resolvedCode} · ${row.menu}] ${row.report_json?.oneLineFact || ""}`,
      reportMenu: row.menu,
      personaId,
      topicCategory: body.topicCategory,
      topicDetail: body.topicDetail,
    });

    const assistantMsg = await insertOrderChatMessage({
      orderCode: resolvedCode,
      personaId,
      role: "assistant",
      content: chatResult.reply,
      suggestions: chatResult.suggestions,
    });

    return NextResponse.json({
      ok: true,
      orderCode: resolvedCode,
      reply: chatResult.reply,
      suggestions: chatResult.suggestions,
      engine: chatResult.engine,
      personaId: chatResult.personaId,
      dayIlju: chatResult.dayIlju,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    });
  } catch (err) {
    console.error("[OrderChat POST] Error:", err);
    return NextResponse.json(
      {
        ok: false,
        error: "달토가 잠시 생각 중이에요. 다시 한 번 질문해 주세요! 🐇",
      },
      { status: 500 }
    );
  }
}
