import { NextResponse } from "next/server";

const TEST_ID = process.env.PG_TEST_LOGIN_ID || "testservice";
const TEST_PW = process.env.PG_TEST_LOGIN_PW || "testservice123!";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { id?: string; password?: string };
    const id = (body.id || "").trim();
    const password = body.password || "";

    if (id === TEST_ID && password === TEST_PW) {
      return NextResponse.json({
        ok: true,
        provider: "quick",
        label: `테스트 계정 (${TEST_ID})`,
        accountKey: TEST_ID,
      });
    }

    return NextResponse.json(
      { ok: false, error: "아이디 또는 비밀번호가 올바르지 않습니다." },
      { status: 401 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "로그인 요청을 처리할 수 없습니다." },
      { status: 400 }
    );
  }
}
