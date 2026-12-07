import { NextRequest, NextResponse } from "next/server";
import { getRequestClientIp, scheduleAdminAuditLog } from "@/lib/admin-audit";
import {
  ADMIN_COOKIE_MAX_AGE_SECONDS,
  ADMIN_COOKIE_NAME,
  createAdminCookieToken,
  getAdminPassword,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import {
  checkPinLock,
  recordPinFailure,
  resetPinAttempts,
} from "@/lib/pin-attempts";

export async function POST(req: NextRequest) {
  try {
    const clientIp = getRequestClientIp(req);
    const lockScope = `admin_login:${clientIp}`;
    const lock = await checkPinLock(lockScope);
    if (lock.locked) {
      return NextResponse.json(
        {
          ok: false,
          locked: true,
          retryAfterSeconds: lock.retryAfterSeconds,
          error:
            "관리자 비밀번호를 5회 연속 잘못 입력하여 10분간 로그인이 제한되었습니다.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(lock.retryAfterSeconds) },
        }
      );
    }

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
      const fail = await recordPinFailure(lockScope);
      scheduleAdminAuditLog(req, {
        action: "admin.login_failed",
        targetType: "auth",
        detail: { failedCount: fail.failedCount, locked: fail.locked },
      });
      if (fail.locked) {
        return NextResponse.json(
          {
            ok: false,
            locked: true,
            retryAfterSeconds: fail.retryAfterSeconds,
            error:
              "관리자 비밀번호를 5회 연속 잘못 입력하여 10분간 로그인이 제한되었습니다.",
          },
          {
            status: 429,
            headers: { "Retry-After": String(fail.retryAfterSeconds) },
          }
        );
      }
      return NextResponse.json(
        {
          ok: false,
          remainingAttempts: fail.remainingAttempts,
          error: `관리자 비밀번호가 올바르지 않습니다. (남은 시도 ${fail.remainingAttempts}회)`,
        },
        { status: 401 }
      );
    }

    await resetPinAttempts(lockScope);
    scheduleAdminAuditLog(req, {
      action: "admin.login_success",
      targetType: "auth",
    });

    const res = NextResponse.json({ ok: true });
    res.cookies.set(ADMIN_COOKIE_NAME, createAdminCookieToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure:
        req.nextUrl.origin.startsWith("https://") ||
        process.env.NODE_ENV === "production",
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
  scheduleAdminAuditLog(req, {
    action: "admin.logout",
    targetType: "auth",
  });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure:
      req.nextUrl.origin.startsWith("https://") ||
      process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/",
  });
  return res;
}
