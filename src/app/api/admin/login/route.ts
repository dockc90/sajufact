import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_MAX_AGE_SECONDS,
  ADMIN_COOKIE_NAME,
  createAdminCookieToken,
  getAdminPassword,
  verifyAdminPassword,
} from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { password?: string };
    const password = typeof body.password === "string" ? body.password : "";

    if (!password.trim()) {
      return NextResponse.json(
        { ok: false, error: "비밀번호를 입력해 주세요." },
        { status: 400 }
      );
    }

    if (!getAdminPassword()) {
      return NextResponse.json(
        { ok: false, error: "서버에 ADMIN_PASSWORD 환경변수가 설정되지 않았습니다." },
        { status: 503 }
      );
    }

    if (!verifyAdminPassword(password)) {
      return NextResponse.json(
        { ok: false, error: "관리자 비밀번호가 올바르지 않습니다." },
        { status: 401 }
      );
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set(ADMIN_COOKIE_NAME, createAdminCookieToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure: req.nextUrl.origin.startsWith("https://"),
      maxAge: ADMIN_COOKIE_MAX_AGE_SECONDS,
      path: "/",
    });
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "잘못된 요청입니다." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: req.nextUrl.origin.startsWith("https://"),
    maxAge: 0,
    path: "/",
  });
  return res;
}
