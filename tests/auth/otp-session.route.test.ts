import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/auth/otp/session/route";
import {
  PHONE_SESSION_COOKIE_NAME,
  createPhoneSessionCookieToken,
} from "@/lib/phone-session";
import { createJsonRequest } from "../helpers/http";

describe("GET /api/auth/otp/session", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns authenticated=false without network calls when no session cookie is set", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const req = createJsonRequest(
      "http://localhost/api/auth/otp/session?checkOnly=1",
      undefined,
      { method: "GET" }
    );

    const res = await GET(req);
    const data = (await res.json()) as {
      ok: boolean;
      authenticated: boolean;
      phoneMasked: string;
    };

    expect(res.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.authenticated).toBe(false);
    expect(data.phoneMasked).toBe("");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("verifies valid phone session cookie in checkOnly=1 mode with zero DB fetch calls", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const token = createPhoneSessionCookieToken("01012345678");
    const req = createJsonRequest(
      "http://localhost/api/auth/otp/session?checkOnly=1",
      undefined,
      {
        method: "GET",
        cookies: { [PHONE_SESSION_COOKIE_NAME]: token },
      }
    );

    const res = await GET(req);
    const data = (await res.json()) as {
      ok: boolean;
      authenticated: boolean;
      phoneMasked: string;
      walletId: string;
      wallet: unknown;
      orders: unknown[];
    };

    expect(res.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.authenticated).toBe(true);
    expect(data.phoneMasked).toBe("010-****-5678");
    expect(data.walletId).toBeTruthy();
    expect(data.wallet).toBeNull();
    expect(data.orders).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
