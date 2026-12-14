import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getKst23ResetCycleKey } from "@/lib/saju-constants";
import {
  PHONE_SESSION_COOKIE_NAME,
  verifyPhoneSessionCookieToken,
} from "@/lib/phone-session";
import * as phoneSessionModule from "@/lib/phone-session";
import { POST as postChargeIntent } from "@/app/api/wallet/charge-intent/route";
import { GET as getChargeIntentByRef } from "@/app/api/wallet/charge-intent/[refCode]/route";
import { GET as getOtpSession } from "@/app/api/auth/otp/session/route";
import { POST as postGrobleWebhook } from "@/app/api/webhooks/groble/route";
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

function extractSetCookieValue(res: Response, cookieName: string): string | null {
  const getSetCookie = (res.headers as unknown as { getSetCookie?: () => string[] })
    .getSetCookie;
  const rawList =
    typeof getSetCookie === "function"
      ? getSetCookie.call(res.headers)
      : [res.headers.get("set-cookie") || ""].filter(Boolean);

  for (const header of rawList) {
    const parts = header.split(/,(?=\s*[A-Za-z0-9_-]+=)/);
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(`${cookieName}=`)) {
        const eqIdx = trimmed.indexOf("=");
        const semiIdx = trimmed.indexOf(";");
        return semiIdx === -1
          ? trimmed.slice(eqIdx + 1)
          : trimmed.slice(eqIdx + 1, semiIdx);
      }
    }
  }
  return null;
}

describe("Guest Pre-Payment (No Pre-OTP) + Groble Verified Phone Auto-Login", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    process.env.ORDER_TOKEN_SECRET = "test-order-secret-32-chars-minimum";
    process.env.GROBLE_WEBHOOK_SECRET = "test-groble-webhook-secret-guest";
    process.env.GROBLE_FORWARD_WEBHOOK_URL = "off";
    process.env.GROBLE_PAY_URL_PACK_1 = "https://groble.im/products/pack-1";
    process.env.GROBLE_PAY_URL_PACK_3 = "https://groble.im/products/pack-3";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
  });

  it("completes full guest checkout -> Groble webhook wallet creation -> claim-bound 180-day auto-login & blocks other browsers", async () => {
    const wallets = new Map<string, Record<string, unknown>>();
    const intents = new Map<string, Record<string, unknown>>();
    const processedEvents = new Set<string>();
    const orders = [
      {
        id: "DT-261201-OLD001",
        order_code: "DT-261201-OLD001",
        user_name: "김달토",
        gender: "female",
        birth_date: "1996-05-14",
        calendar_type: "solar",
        birth_hour: "10",
        worry: "wealth",
        menu: "lifetime",
        dominant_element: "wood",
        report_json: null,
        paid_plan: "single",
        keeper_phone: "010-9876-5432",
        phone_digits: "01098765432",
        pin_hash: "otp_protected",
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
      },
    ];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const parsed = new URL(String(url));
      const method = (init?.method || "GET").toUpperCase();

      if (parsed.pathname.endsWith("/rest/v1/carrot_charge_intents")) {
        if (method === "POST") {
          const row = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
          intents.set(String(row.ref_code), row);
          return jsonResponse([row], 201);
        }
        if (method === "GET") {
          const refFilter = parsed.searchParams.get("ref_code");
          if (refFilter?.startsWith("eq.")) {
            const ref = refFilter.slice(3);
            const found = intents.get(ref);
            return jsonResponse(found ? [{ ...found }] : []);
          }
          return jsonResponse([]);
        }
        if (method === "PATCH") {
          const refFilter = parsed.searchParams.get("ref_code") || "";
          const ref = refFilter.replace(/^eq\./, "");
          const existing = intents.get(ref);
          if (!existing) return jsonResponse([]);
          const patch = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
          const next = { ...existing, ...patch };
          intents.set(ref, next);
          return jsonResponse([next]);
        }
        if (method === "DELETE") {
          return jsonResponse([], 200);
        }
      }

      if (parsed.pathname.endsWith("/rest/v1/saju_wallets")) {
        if (method === "GET") {
          const idFilter = parsed.searchParams.get("wallet_id");
          if (idFilter?.startsWith("eq.")) {
            const id = idFilter.slice(3);
            const w = wallets.get(id);
            return jsonResponse(w ? [{ ...w }] : []);
          }
          const phoneFilter = parsed.searchParams.get("phone_digits");
          if (phoneFilter?.startsWith("eq.")) {
            const ph = phoneFilter.slice(3);
            const found = Array.from(wallets.values()).find(
              (w) => w.phone_digits === ph
            );
            return jsonResponse(found ? [{ ...found }] : []);
          }
          return jsonResponse([]);
        }
        if (method === "POST") {
          const row = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
          wallets.set(String(row.wallet_id), row);
          return jsonResponse([row], 201);
        }
        if (method === "PATCH") {
          const idFilter = parsed.searchParams.get("wallet_id") || "";
          const id = idFilter.replace(/^eq\./, "");
          const existing = wallets.get(id);
          if (!existing) return jsonResponse([]);
          const coinsFilter = parsed.searchParams.get("coins");
          if (coinsFilter?.startsWith("eq.")) {
            const expected = Number(coinsFilter.slice(3));
            if (Number(existing.coins ?? 0) !== expected) {
              return jsonResponse([]);
            }
          }
          const patch = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
          const next = { ...existing, ...patch };
          wallets.set(id, next);
          return jsonResponse([next]);
        }
      }

      if (parsed.pathname.endsWith("/rest/v1/groble_webhook_events")) {
        if (method === "GET") {
          const key = (parsed.searchParams.get("idempotency_key") || "").replace(
            /^eq\./,
            ""
          );
          return jsonResponse(
            processedEvents.has(key) ? [{ idempotency_key: key }] : []
          );
        }
        if (method === "POST") {
          const row = JSON.parse(String(init?.body || "{}")) as {
            idempotency_key: string;
          };
          processedEvents.add(row.idempotency_key);
          return jsonResponse({}, 201);
        }
      }

      if (parsed.pathname.endsWith("/rest/v1/saju_reports") && method === "GET") {
        const phoneFilter = parsed.searchParams.get("phone_digits");
        if (phoneFilter === "eq.01098765432") {
          return jsonResponse(orders);
        }
        return jsonResponse([]);
      }

      return jsonResponse({}, 201);
    });

    // 1) 비로그인 상태에서 당근 충전 인텐트 생성 -> 201 + HttpOnly 클레임 쿠키 발급
    const intentReq = createJsonRequest("http://localhost/api/wallet/charge-intent", {
      packId: "pack_3",
      consented: true,
      consentDetails: {
        termsAndAge14: true,
        privacyCollection: true,
        overseasTransfer: true,
        digitalWithdrawal: true,
      },
      profile: {
        name: "김달토",
        birthDate: "1996-05-14",
        gender: "female",
        calendarType: "solar",
        birthHour: "10",
      },
      utm: {
        utmSource: "threads",
        utmMedium: "organic",
        utmCampaign: "mon_990_unboxing",
      },
    });

    const intentRes = await postChargeIntent(intentReq);
    expect(intentRes.status).toBe(201);
    const intentJson = (await intentRes.json()) as {
      ok: boolean;
      refCode: string;
      checkoutUrl: string | null;
      guestCheckout?: boolean;
      wallet: unknown;
    };
    expect(intentJson.ok).toBe(true);
    expect(intentJson.guestCheckout).toBe(true);
    expect(intentJson.wallet).toBeNull();
    expect(intentJson.refCode).toMatch(/^chg_/);
    expect(intentJson.checkoutUrl).toContain(`ref=${intentJson.refCode}`);

    const claimCookieName =
      (phoneSessionModule as Record<string, unknown>).CHARGE_CLAIM_COOKIE_NAME as string;
    expect(typeof claimCookieName).toBe("string");
    const claimCookieVal = extractSetCookieValue(intentRes, claimCookieName);
    expect(claimCookieVal).toBeTruthy();

    // 2) 웹훅 도착 전: 클레임 쿠키가 없는 다른 브라우저는 pending 상태조차 조회 불가(401)
    const attackerPendingReq = createJsonRequest(
      `http://localhost/api/wallet/charge-intent/${intentJson.refCode}`,
      undefined,
      { method: "GET" }
    );
    const attackerPendingRes = await getChargeIntentByRef(attackerPendingReq, {
      params: Promise.resolve({ refCode: intentJson.refCode }),
    } as never);
    expect(attackerPendingRes.status).toBe(401);

    // 반면 결제를 시작한 본래 브라우저(클레임 쿠키 보유)는 pending 폴링 가능(200)
    const ownerPendingReq = createJsonRequest(
      `http://localhost/api/wallet/charge-intent/${intentJson.refCode}`,
      undefined,
      {
        method: "GET",
        cookies: { [claimCookieName]: claimCookieVal! },
      }
    );
    const ownerPendingRes = await getChargeIntentByRef(ownerPendingReq, {
      params: Promise.resolve({ refCode: intentJson.refCode }),
    } as never);
    expect(ownerPendingRes.status).toBe(200);
    const ownerPendingJson = (await ownerPendingRes.json()) as {
      ok: boolean;
      intent: { status: string };
    };
    expect(ownerPendingJson.intent.status).toBe("pending");

    // 3) 그로블 결제 완료 웹훅 수신 (+82 형식 번호 정규화 포함) -> 지갑 자동 생성 + 프로필/UTM 반영 + 3당근 적립
    const webhookPayload = {
      id: "evt_guest_comp_1",
      type: "payment.completed",
      version: "2026-04-30",
      occurredAt: "2026-12-14T10:50:00+09:00",
      data: {
        object: {
          merchantUid: "20261214_GUEST_001",
          sellerReference: intentJson.refCode,
          buyer: {
            type: "GUEST",
            displayName: "김달토",
            email: "dalto@example.com",
            phoneNumber: "+82 10-9876-5432",
          },
          pricing: {
            currency: "KRW",
            originalAmount: 2970,
            finalAmount: 2970,
          },
        },
      },
    };
    const webhookReq = createSignedGrobleWebhookRequest(webhookPayload, {
      secret: "test-groble-webhook-secret-guest",
      idempotencyKey: "idem_guest_comp_1",
    });
    const webhookRes = await postGrobleWebhook(webhookReq);
    expect(webhookRes.status).toBe(200);

    const createdWallet = wallets.get("wp_01098765432");
    expect(createdWallet).toBeDefined();
    expect(createdWallet?.coins).toBe(3);
    expect(createdWallet?.user_name).toBe("김달토");
    expect(createdWallet?.birth_date).toBe("1996-05-14");
    expect(createdWallet?.birth_hour).toBe("10");

    const updatedIntent = intents.get(intentJson.refCode);
    expect(updatedIntent?.wallet_id).toBe("wp_01098765432");
    expect(updatedIntent?.phone_digits).toBe("01098765432");
    expect(updatedIntent?.status).toBe("completed");

    // 4) 완료 후에도 클레임 쿠키가 없는 제3자 브라우저는 refCode만 알아도 401 차단 + 로그인 쿠키 미발급
    const attackerCompleteReq = createJsonRequest(
      `http://localhost/api/wallet/charge-intent/${intentJson.refCode}`,
      undefined,
      { method: "GET" }
    );
    const attackerCompleteRes = await getChargeIntentByRef(attackerCompleteReq, {
      params: Promise.resolve({ refCode: intentJson.refCode }),
    } as never);
    expect(attackerCompleteRes.status).toBe(401);
    expect(
      extractSetCookieValue(attackerCompleteRes, PHONE_SESSION_COOKIE_NAME)
    ).toBeNull();

    // 5) 결제를 시작했던 본래 브라우저(클레임 쿠키 보유)가 복귀하면 추가 OTP 없이 180일 자동 로그인 쿠키 발급 + 과거 주문까지 통합 반환
    const ownerCompleteReq = createJsonRequest(
      `http://localhost/api/wallet/charge-intent/${intentJson.refCode}`,
      undefined,
      {
        method: "GET",
        cookies: { [claimCookieName]: claimCookieVal! },
      }
    );
    const ownerCompleteRes = await getChargeIntentByRef(ownerCompleteReq, {
      params: Promise.resolve({ refCode: intentJson.refCode }),
    } as never);
    expect(ownerCompleteRes.status).toBe(200);
    const autoPhoneCookie = extractSetCookieValue(
      ownerCompleteRes,
      PHONE_SESSION_COOKIE_NAME
    );
    expect(autoPhoneCookie).toBeTruthy();
    const verifiedSession = verifyPhoneSessionCookieToken(autoPhoneCookie);
    expect(verifiedSession?.phoneDigits).toBe("01098765432");
    expect(verifiedSession?.walletId).toBe("wp_01098765432");

    const ownerCompleteJson = (await ownerCompleteRes.json()) as {
      ok: boolean;
      authenticated?: boolean;
      phoneMasked?: string;
      wallet?: { coins: number; walletId: string };
      orders?: Array<{ orderCode: string; accessToken: string }>;
    };
    expect(ownerCompleteJson.authenticated).toBe(true);
    expect(ownerCompleteJson.phoneMasked).toBe("010-****-5432");
    expect(ownerCompleteJson.wallet?.coins).toBe(3);
    expect(ownerCompleteJson.orders?.length).toBe(1);
    expect(ownerCompleteJson.orders?.[0]?.orderCode).toBe("DT-261201-OLD001");
    expect(ownerCompleteJson.orders?.[0]?.accessToken).toBeTruthy();

    // 6) 그로블 결제 완료 후 /charge/complete 대신 홈(/)으로 바로 닫고 돌아온 경우에도 /api/auth/otp/session이 클레임 쿠키를 180일 로그인 세션으로 자동 승격
    const directHomeSessionReq = createJsonRequest(
      "http://localhost/api/auth/otp/session",
      undefined,
      {
        method: "GET",
        cookies: { [claimCookieName]: claimCookieVal! },
      }
    );
    const directHomeSessionRes = await getOtpSession(directHomeSessionReq);
    expect(directHomeSessionRes.status).toBe(200);
    const homeSessionJson = (await directHomeSessionRes.json()) as {
      ok: boolean;
      authenticated: boolean;
      phoneMasked: string;
      wallet: { coins: number } | null;
    };
    expect(homeSessionJson.authenticated).toBe(true);
    expect(homeSessionJson.phoneMasked).toBe("010-****-5432");
    expect(homeSessionJson.wallet?.coins).toBe(3);
    expect(
      extractSetCookieValue(directHomeSessionRes, PHONE_SESSION_COOKIE_NAME)
    ).toBeTruthy();

    // 7) localStorage refCode가 유실된 경우에도 /api/wallet/charge-intent/latest가 클레임 쿠키로 자동 복구
    const latestFallbackReq = createJsonRequest(
      "http://localhost/api/wallet/charge-intent/latest",
      undefined,
      {
        method: "GET",
        cookies: { [claimCookieName]: claimCookieVal! },
      }
    );
    const latestFallbackRes = await getChargeIntentByRef(latestFallbackReq, {
      params: Promise.resolve({ refCode: "latest" }),
    } as never);
    expect(latestFallbackRes.status).toBe(200);
    const latestJson = (await latestFallbackRes.json()) as {
      ok: boolean;
      intent: { refCode: string; status: string } | null;
    };
    expect(latestJson.intent?.refCode).toBe(intentJson.refCode);
    expect(latestJson.intent?.status).toBe("completed");
  });

  it("tops up existing wallet and backfills placeholder profile without overwriting real profile when guest pays with an existing phone", async () => {
    const existingWallet: Record<string, unknown> = {
      wallet_id: "wp_01055556666",
      phone_digits: "01055556666",
      keeper_phone: "010-5555-6666",
      pin_hash: null,
      user_name: "달토회원",
      birth_date: "1996-05-14",
      gender: "female",
      calendar_type: "solar",
      birth_hour: "unknown",
      coins: 4,
      free_chat_tickets: 1,
      chat_follow_up_credits: 0,
      last_free_reset_key: getKst23ResetCycleKey(),
      unlocked_themes: ["lifetime"],
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-01T00:00:00.000Z",
    };
    const intents = new Map<string, Record<string, unknown>>();
    const processedEvents = new Set<string>();

    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const parsed = new URL(String(url));
      const method = (init?.method || "GET").toUpperCase();

      if (parsed.pathname.endsWith("/rest/v1/carrot_charge_intents")) {
        if (method === "POST") {
          const row = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
          intents.set(String(row.ref_code), row);
          return jsonResponse([row], 201);
        }
        if (method === "GET") {
          const ref = (parsed.searchParams.get("ref_code") || "").replace(/^eq\./, "");
          const found = intents.get(ref);
          return jsonResponse(found ? [{ ...found }] : []);
        }
        if (method === "PATCH") {
          const ref = (parsed.searchParams.get("ref_code") || "").replace(/^eq\./, "");
          const existing = intents.get(ref);
          if (!existing) return jsonResponse([]);
          const patch = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
          const next = { ...existing, ...patch };
          intents.set(ref, next);
          return jsonResponse([next]);
        }
      }

      if (parsed.pathname.endsWith("/rest/v1/saju_wallets")) {
        if (method === "GET") {
          const id = (parsed.searchParams.get("wallet_id") || "").replace(/^eq\./, "");
          const ph = (parsed.searchParams.get("phone_digits") || "").replace(/^eq\./, "");
          if (id === "wp_01055556666" || ph === "01055556666") {
            return jsonResponse([{ ...existingWallet }]);
          }
          return jsonResponse([]);
        }
        if (method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
          Object.assign(existingWallet, patch);
          return jsonResponse([{ ...existingWallet }]);
        }
      }

      if (parsed.pathname.endsWith("/rest/v1/groble_webhook_events")) {
        if (method === "GET") {
          const key = (parsed.searchParams.get("idempotency_key") || "").replace(
            /^eq\./,
            ""
          );
          return jsonResponse(
            processedEvents.has(key) ? [{ idempotency_key: key }] : []
          );
        }
        if (method === "POST") {
          const row = JSON.parse(String(init?.body || "{}")) as {
            idempotency_key: string;
          };
          processedEvents.add(row.idempotency_key);
          return jsonResponse({}, 201);
        }
      }

      return jsonResponse({}, 201);
    });

    const intentRes = await postChargeIntent(
      createJsonRequest("http://localhost/api/wallet/charge-intent", {
        packId: "pack_1",
        consented: true,
        profile: {
          name: "박준호",
          birthDate: "1992-08-19",
          gender: "male",
          calendarType: "solar",
          birthHour: "14",
        },
      })
    );
    expect(intentRes.status).toBe(201);
    const { refCode } = (await intentRes.json()) as { refCode: string };

    const webhookRes = await postGrobleWebhook(
      createSignedGrobleWebhookRequest(
        {
          id: "evt_guest_existing_1",
          type: "payment.completed",
          version: "2026-04-30",
          occurredAt: "2026-12-14T10:55:00+09:00",
          data: {
            object: {
              merchantUid: "20261214_GUEST_002",
              sellerReference: refCode,
              buyer: {
                type: "GUEST",
                displayName: "박준호",
                phoneNumber: "010-5555-6666",
              },
              pricing: {
                currency: "KRW",
                originalAmount: 990,
                finalAmount: 990,
              },
            },
          },
        },
        {
          secret: "test-groble-webhook-secret-guest",
          idempotencyKey: "idem_guest_existing_1",
        }
      )
    );
    expect(webhookRes.status).toBe(200);

    // 기존 보유 4당근 + 신규 1당근 = 5당근 합산 + 임시 프로필 자동 보정
    expect(existingWallet.coins).toBe(5);
    expect(existingWallet.user_name).toBe("박준호");
    expect(existingWallet.birth_date).toBe("1992-08-19");
    expect(existingWallet.gender).toBe("male");
  });
});
