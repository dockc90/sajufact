import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");
  const cookieState = req.cookies.get("naver_oauth_state")?.value;

  if (oauthError || !code || !state || !cookieState || state !== cookieState) {
    const errRes = NextResponse.redirect(
      new URL("/?auth_error=naver_cancelled", origin)
    );
    errRes.cookies.delete("naver_oauth_state");
    return errRes;
  }

  const clientId = process.env.NAVER_CLIENT_ID?.trim();
  const clientSecret = process.env.NAVER_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL("/?auth_error=naver_not_configured", origin)
    );
  }

  try {
    const tokenUrl = new URL("https://nid.naver.com/oauth2.0/token");
    tokenUrl.searchParams.set("grant_type", "authorization_code");
    tokenUrl.searchParams.set("client_id", clientId);
    tokenUrl.searchParams.set("client_secret", clientSecret);
    tokenUrl.searchParams.set("code", code);
    tokenUrl.searchParams.set("state", state);

    const tokenRes = await fetch(tokenUrl.toString(), { cache: "no-store" });
    if (!tokenRes.ok) {
      throw new Error("Naver token exchange failed");
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new Error("Missing Naver access token");
    }

    const profileRes = await fetch("https://openapi.naver.com/v1/nid/me", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
      cache: "no-store",
    });
    if (!profileRes.ok) {
      throw new Error("Naver profile fetch failed");
    }

    const profileData = (await profileRes.json()) as {
      resultcode?: string;
      response?: {
        id?: string;
        name?: string;
        nickname?: string;
        email?: string;
      };
    };

    const uid = profileData.response?.id;
    if (!uid) {
      throw new Error("Missing Naver user id");
    }

    const displayName =
      profileData.response?.name ||
      profileData.response?.nickname ||
      "네이버 회원";

    const callbackUrl = new URL("/auth/callback", origin);
    callbackUrl.searchParams.set("provider", "naver");
    callbackUrl.searchParams.set("uid", uid);
    callbackUrl.searchParams.set("name", displayName);

    const res = NextResponse.redirect(callbackUrl.toString());
    res.cookies.delete("naver_oauth_state");
    return res;
  } catch {
    const errRes = NextResponse.redirect(
      new URL("/?auth_error=naver_failed", origin)
    );
    errRes.cookies.delete("naver_oauth_state");
    return errRes;
  }
}
