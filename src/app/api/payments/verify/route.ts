import { NextRequest, NextResponse } from "next/server";
import { authorizeOrderAccess, maskCustomerName } from "@/lib/order-security";
import { findOrderByCode } from "@/lib/order-db";

interface VerifyPaymentBody {
  paymentId?: string;
  expectedAmount?: number;
  orderCode?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as VerifyPaymentBody;
    const paymentId = body.paymentId?.trim();
    const expectedAmount = Number(body.expectedAmount);

    if (!paymentId || !Number.isFinite(expectedAmount) || expectedAmount <= 0) {
      return NextResponse.json(
        { ok: false, error: "결제 검증 요청값이 올바르지 않습니다." },
        { status: 400 }
      );
    }

    // 기존 주문 결제 시작/검증 시 주문 열람 토큰 인가 확인
    if (body.orderCode?.trim()) {
      const { row } = await findOrderByCode(body.orderCode.trim());
      if (row) {
        const auth = authorizeOrderAccess(req, row);
        if (!auth.authorized) {
          return NextResponse.json(
            {
              ok: false,
              error: "해당 주문의 결제를 진행하려면 열람 인증이 필요합니다.",
              requiresPin: true,
              orderCode: row.order_code || row.id,
              customerNameMasked: maskCustomerName(row.user_name),
            },
            { status: 401 }
          );
        }
      }
    }

    const portoneSecret = process.env.PORTONE_API_SECRET?.trim();
    if (!portoneSecret) {
      return NextResponse.json({
        ok: true,
        verified: false,
        mode: "sandbox",
        paymentId,
        amount: expectedAmount,
      });
    }

    const res = await fetch(
      `https://api.portone.io/payments/${encodeURIComponent(paymentId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `PortOne ${portoneSecret}`,
        },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "포트원 결제 조회에 실패했습니다." },
        { status: 400 }
      );
    }

    const data = (await res.json()) as {
      status?: string;
      amount?: { total?: number };
    };

    if (data.status !== "PAID" || data.amount?.total !== expectedAmount) {
      return NextResponse.json(
        {
          ok: false,
          error: "결제 상태 또는 금액이 일치하지 않습니다.",
          status: data.status ?? "UNKNOWN",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      verified: true,
      mode: "live",
      paymentId,
      amount: data.amount.total,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "결제 검증 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
