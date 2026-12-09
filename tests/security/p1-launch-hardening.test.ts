import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PHONE_SESSION_COOKIE_NAME,
  createPhoneSessionCookieToken,
} from "@/lib/phone-session";
import { creditWalletCoins } from "@/lib/wallet-db";
import { POST as postWalletSpend } from "@/app/api/wallet/spend/route";
import { POST as postGrobleWebhook } from "@/app/api/webhooks/groble/route";
import { GET as getOrderByCode } from "@/app/api/orders/[orderCode]/route";
import { GET as getChargeIntentByRef } from "@/app/api/wallet/charge-intent/[refCode]/route";
import {
  createJsonRequest,
  createSignedGrobleWebhookRequest,
} from "../helpers/http";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("P1 Launch Hardening (Concurrency, Webhook Claim, Charge Fallback, URL Safety & Assets)", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    process.env.ORDER_TOKEN_SECRET = "test-order-secret-32-chars-minimum";
    process.env.GROBLE_WEBHOOK_SECRET = "test-groble-webhook-secret-p1";
    process.env.GROBLE_FORWARD_WEBHOOK_URL = "off";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
  });

  it("prevents double-spend when 2 concurrent /api/wallet/spend calls race for the last 1 carrot", async () => {
    // In-memory atomic PostgREST simulator enforcing `?wallet_id=eq...&coins=eq...`
    const dbWallet = {
      wallet_id: "wp_01012345678",
      phone_digits: "01012345678",
      keeper_phone: "010-1234-5678",
      pin_hash: null,
      user_name: "김달토",
      birth_date: "1996-05-14",
      gender: "female" as const,
      calendar_type: "solar" as const,
      birth_hour: "10",
      coins: 1,
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: "2026-12-09",
      unlocked_themes: [] as string[],
      created_at: "2026-12-09T00:00:00.000Z",
      updated_at: "2026-12-09T00:00:00.000Z",
    };

    let sawExpectedCoinsFilter = false;
    let getCount = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const parsed = new URL(String(url));
      const method = (init?.method || "GET").toUpperCase();

      if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
        getCount += 1;
        // Delay first 2 GETs slightly so both concurrent requests observe coins=1 before either PATCHes
        if (getCount <= 2) {
          await new Promise((r) => setTimeout(r, 15));
        }
        return jsonResponse([{ ...dbWallet }]);
      }

      if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "PATCH") {
        const coinsFilter = parsed.searchParams.get("coins");
        if (coinsFilter && coinsFilter.startsWith("eq.")) {
          sawExpectedCoinsFilter = true;
          const expected = Number(coinsFilter.slice(3));
          if (dbWallet.coins !== expected) {
            // Postgres WHERE coins = expected matched 0 rows -> optimistic lock conflict!
            return jsonResponse([], 200);
          }
        }
        const patch = JSON.parse(String(init?.body || "{}")) as Partial<typeof dbWallet>;
        Object.assign(dbWallet, patch);
        return jsonResponse([{ ...dbWallet }], 200);
      }

      return jsonResponse([]);
    });

    const phoneCookie = createPhoneSessionCookieToken("01012345678");
    const req1 = createJsonRequest(
      "http://localhost/api/wallet/spend",
      { action: "redraw_card" },
      { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
    );
    const req2 = createJsonRequest(
      "http://localhost/api/wallet/spend",
      { action: "redraw_card" },
      { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
    );

    const [res1, res2] = await Promise.all([
      postWalletSpend(req1),
      postWalletSpend(req2),
    ]);
    const statuses = [res1.status, res2.status].sort((a, b) => a - b);

    expect(sawExpectedCoinsFilter).toBe(true);
    expect(statuses).toEqual([200, 402]);
    expect(dbWallet.coins).toBe(0);
  });

  it("preserves freshly credited carrots when spend and creditWalletCoins interleave", async () => {
    const dbWallet = {
      wallet_id: "wp_01012345678",
      phone_digits: "01012345678",
      keeper_phone: "010-1234-5678",
      pin_hash: null,
      user_name: "김달토",
      birth_date: "1996-05-14",
      gender: "female" as const,
      calendar_type: "solar" as const,
      birth_hour: "10",
      coins: 1,
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: "2026-12-09",
      unlocked_themes: [] as string[],
      created_at: "2026-12-09T00:00:00.000Z",
      updated_at: "2026-12-09T00:00:00.000Z",
    };

    let injectedCreditOnce = false;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const parsed = new URL(String(url));
      const method = (init?.method || "GET").toUpperCase();

      if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
        return jsonResponse([{ ...dbWallet }]);
      }

      if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "PATCH") {
        // Simulate a Groble webhook crediting +10 right before Spend's first PATCH hits DB!
        if (!injectedCreditOnce) {
          injectedCreditOnce = true;
          dbWallet.coins += 10; // now 11
        }
        const coinsFilter = parsed.searchParams.get("coins");
        if (coinsFilter && coinsFilter.startsWith("eq.")) {
          const expected = Number(coinsFilter.slice(3));
          if (dbWallet.coins !== expected) {
            return jsonResponse([], 200);
          }
        }
        const patch = JSON.parse(String(init?.body || "{}")) as Partial<typeof dbWallet>;
        Object.assign(dbWallet, patch);
        return jsonResponse([{ ...dbWallet }], 200);
      }

      return jsonResponse([]);
    });

    const phoneCookie = createPhoneSessionCookieToken("01012345678");
    const req = createJsonRequest(
      "http://localhost/api/wallet/spend",
      { action: "redraw_card" },
      { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
    );
    const res = await postWalletSpend(req);

    expect(res.status).toBe(200);
    // 1 initial + 10 concurrent credit - 1 spend = 10 (NOT 0!)
    expect(dbWallet.coins).toBe(10);

    // Also verify creditWalletCoins retries cleanly under conflict
    injectedCreditOnce = false;
    const credited = await creditWalletCoins("wp_01012345678", 5);
    expect(credited?.coins).toBe(25); // 10 + 10 injected + 5 credited
  });

  it("prevents double-credit on simultaneous duplicate Groble payment.completed webhooks", async () => {
    const dbWallet = {
      wallet_id: "wp_01012345678",
      phone_digits: "01012345678",
      keeper_phone: "010-1234-5678",
      pin_hash: null,
      user_name: "김달토",
      birth_date: "1996-05-14",
      gender: "female" as const,
      calendar_type: "solar" as const,
      birth_hour: "10",
      coins: 0,
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: "2026-12-09",
      unlocked_themes: [] as string[],
      created_at: "2026-12-09T00:00:00.000Z",
      updated_at: "2026-12-09T00:00:00.000Z",
    };

    const dbIntent = {
      ref_code: "chg_261209_RACE01",
      wallet_id: "wp_01012345678",
      phone_digits: "01012345678",
      pack_id: "pack_10",
      expected_amount: 9900,
      expected_coins: 11,
      status: "pending",
      groble_order_id: null as string | null,
      groble_event_id: null as string | null,
      groble_buyer_name: null as string | null,
      groble_buyer_phone: null as string | null,
      paid_amount: null as number | null,
      credited_coins: 0,
      refunded_amount: 0,
      refunded_coins: 0,
      raw_payload: { consent: { consented: true } },
      created_at: "2026-12-09T00:00:00.000Z",
      completed_at: null as string | null,
      refunded_at: null as string | null,
    };

    const processedEvents = new Set<string>();

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const parsed = new URL(String(url));
      const method = (init?.method || "GET").toUpperCase();
      const prefer = new Headers(init?.headers).get("prefer") || "";

      if (parsed.pathname.endsWith("/rest/v1/carrot_charge_intents")) {
        if (method === "GET") {
          await new Promise((r) => setTimeout(r, 10));
          return jsonResponse([{ ...dbIntent }]);
        }
        if (method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Partial<typeof dbIntent>;
          Object.assign(dbIntent, patch);
          return jsonResponse([{ ...dbIntent }]);
        }
      }

      if (parsed.pathname.endsWith("/rest/v1/groble_webhook_events")) {
        if (method === "GET") {
          const keyFilter = parsed.searchParams.get("idempotency_key") || "";
          const key = keyFilter.replace(/^eq\./, "");
          return jsonResponse(processedEvents.has(key) ? [{ idempotency_key: key }] : []);
        }
        if (method === "POST") {
          const row = JSON.parse(String(init?.body || "{}")) as {
            idempotency_key: string;
          };
          if (processedEvents.has(row.idempotency_key) && !prefer.includes("merge-duplicates")) {
            return jsonResponse({ code: "23505", message: "duplicate key" }, 409);
          }
          processedEvents.add(row.idempotency_key);
          return jsonResponse({}, 201);
        }
      }

      if (parsed.pathname.endsWith("/rest/v1/saju_wallets")) {
        if (method === "GET") {
          await new Promise((r) => setTimeout(r, 10));
          return jsonResponse([{ ...dbWallet }]);
        }
        if (method === "PATCH") {
          const coinsFilter = parsed.searchParams.get("coins");
          if (coinsFilter && coinsFilter.startsWith("eq.")) {
            const expected = Number(coinsFilter.slice(3));
            if (dbWallet.coins !== expected) {
              return jsonResponse([], 200);
            }
          }
          const patch = JSON.parse(String(init?.body || "{}")) as Partial<typeof dbWallet>;
          Object.assign(dbWallet, patch);
          return jsonResponse([{ ...dbWallet }]);
        }
      }

      return jsonResponse({}, 201);
    });

    const payload = {
      id: "evt_race_1",
      type: "payment.completed",
      version: "2026-04-30",
      occurredAt: "2026-12-09T09:00:00+09:00",
      data: {
        object: {
          merchantUid: "20261209_RACE_01",
          sellerReference: "chg_261209_RACE01",
          pricing: { currency: "KRW", originalAmount: 9900, finalAmount: 9900 },
        },
      },
    };

    const reqA = createSignedGrobleWebhookRequest(payload, {
      secret: "test-groble-webhook-secret-p1",
      idempotencyKey: "idem_race_concurrent_1",
    });
    const reqB = createSignedGrobleWebhookRequest(payload, {
      secret: "test-groble-webhook-secret-p1",
      idempotencyKey: "idem_race_concurrent_1",
    });

    const [resA, resB] = await Promise.all([
      postGrobleWebhook(reqA),
      postGrobleWebhook(reqB),
    ]);
    const bodyA = (await resA.json()) as { ok: boolean; duplicate?: boolean; creditedCoins?: number };
    const bodyB = (await resB.json()) as { ok: boolean; duplicate?: boolean; creditedCoins?: number };

    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    expect([Boolean(bodyA.duplicate), Boolean(bodyB.duplicate)].sort()).toEqual([false, true]);
    expect(dbWallet.coins).toBe(11);
  });

  it("handles malformed percent-encoded dynamic route params without crashing with URIError", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => jsonResponse([]));

    const badOrderReq = createJsonRequest(
      "http://localhost/api/orders/%E0%A4%A",
      undefined,
      { method: "GET" }
    );
    const badOrderRes = await getOrderByCode(badOrderReq, {
      params: Promise.resolve({ orderCode: "%E0%A4%A" }),
    } as never);
    expect([400, 404]).toContain(badOrderRes.status);

    const badRefReq = createJsonRequest(
      "http://localhost/api/wallet/charge-intent/%E0%A4%A",
      undefined,
      { method: "GET" }
    );
    const badRefRes = await getChargeIntentByRef(badRefReq, {
      params: Promise.resolve({ refCode: "%E0%A4%A" }),
    } as never);
    expect([400, 404]).toContain(badRefRes.status);
  });

  it("resolves /api/wallet/charge-intent/latest to the wallet's recent pending intent for polling recovery", async () => {
    const dbWallet = {
      wallet_id: "wp_01012345678",
      phone_digits: "01012345678",
      keeper_phone: "010-1234-5678",
      pin_hash: null,
      user_name: "김달토",
      birth_date: "1996-05-14",
      gender: "female" as const,
      calendar_type: "solar" as const,
      birth_hour: "10",
      coins: 0,
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: "2026-12-09",
      unlocked_themes: [] as string[],
      created_at: "2026-12-09T00:00:00.000Z",
      updated_at: "2026-12-09T00:00:00.000Z",
    };

    const recentPending = {
      ref_code: "chg_261209_LATEST",
      wallet_id: "wp_01012345678",
      phone_digits: "01012345678",
      pack_id: "pack_5",
      expected_amount: 4950,
      expected_coins: 5,
      status: "pending",
      credited_coins: 0,
      created_at: new Date().toISOString(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes("/rest/v1/saju_wallets")) return jsonResponse([dbWallet]);
      if (u.includes("/rest/v1/carrot_charge_intents")) {
        if (u.includes("ref_code=eq.latest")) return jsonResponse([]);
        if (u.includes("wallet_id=eq.wp_01012345678")) {
          return jsonResponse([recentPending]);
        }
      }
      return jsonResponse([]);
    });

    const phoneCookie = createPhoneSessionCookieToken("01012345678");
    const req = createJsonRequest(
      "http://localhost/api/wallet/charge-intent/latest",
      undefined,
      {
        method: "GET",
        cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
      }
    );

    const res = await getChargeIntentByRef(req, {
      params: Promise.resolve({ refCode: "latest" }),
    } as never);
    const data = (await res.json()) as {
      ok: boolean;
      intent: { refCode: string; status: string } | null;
    };

    expect(res.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.intent?.refCode).toBe("chg_261209_LATEST");
    expect(data.intent?.status).toBe("pending");
  });

  it("provides 1200x630 OG JPEG, valid public/favicon.ico, and branded error/not-found routes", async () => {
    const root = process.cwd();
    const ogJpgPath = path.join(root, "public", "og", "dalto-og-v4.jpg");
    const faviconPath = path.join(root, "public", "favicon.ico");

    expect(fs.existsSync(ogJpgPath)).toBe(true);
    const ogMeta = await sharp(ogJpgPath).metadata();
    expect(ogMeta.format).toBe("jpeg");
    expect(ogMeta.width).toBe(1200);
    expect(ogMeta.height).toBe(630);

    expect(fs.existsSync(faviconPath)).toBe(true);
    const icoHeader = fs.readFileSync(faviconPath).subarray(0, 4);
    expect(Array.from(icoHeader)).toEqual([0, 0, 1, 0]);

    expect(fs.existsSync(path.join(root, "src", "app", "not-found.tsx"))).toBe(true);
    expect(fs.existsSync(path.join(root, "src", "app", "error.tsx"))).toBe(true);
    expect(fs.existsSync(path.join(root, "src", "app", "global-error.tsx"))).toBe(true);
  });
});
