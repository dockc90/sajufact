import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateSajuReport } from "@/lib/saju-engine";
import { getKst23ResetCycleKey } from "@/lib/saju-constants";
import {
  PHONE_SESSION_COOKIE_NAME,
  createPhoneSessionCookieToken,
} from "@/lib/phone-session";
import { enhanceSajuReportWithAi } from "@/lib/saju-ai-report";
import { generateSajuChatReply } from "@/lib/saju-chat-service";
import type { SajuInput } from "@/lib/saju-types";
import * as walletMeRoute from "@/app/api/wallet/me/route";
import { POST as postChargeIntent } from "@/app/api/wallet/charge-intent/route";
import { POST as postWalletSpend } from "@/app/api/wallet/spend/route";
import { createJsonRequest } from "../helpers/http";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeGeminiReportSuccessResponse() {
  const fields = {
    oneLineFact: "재물 흐름을 차분히 지키는 한 해",
    mistakeTitle: "성급한 지출을 경계하세요",
    dangerDetail:
      "봄철과 초여름 사이에 일시적인 지출 변수가 생기기 쉬우니 큰 금액 결정 전에는 반드시 하루 이상 숙고하고 예산을 분리해 두는 습관이 필요합니다.",
    dangerActionRule: "계약·지출 전 24시간 보류 규칙을 지키세요.",
    moneyDetail:
      "타고난 오행 균형을 살려 고정 수입을 지키고 변동성 높은 지출을 줄이면 하반기로 갈수록 현금 흐름이 단단하게 안정됩니다.",
    temperamentDetail:
      "겉으로는 차분하고 신중하지만 내면에는 목표를 끝까지 밀어붙이는 추진력이 강해 꾸준히 쌓는 분야에서 두각을 드러냅니다.",
    moneyLeakDetail:
      "피곤할 때 충동적으로 결제하는 소액 구독이나 즉흥 소비가 새는 구멍이 되기 쉬우니 월초 자동이체 구조를 미리 고정해 두세요.",
    healthDetail:
      "늦은 밤 수면 리듬이 흐트러지면 피로가 빠르게 누적될 수 있으니 주 3회 가벼운 산책과 일정한 취침 시간을 챙겨 컨디션을 관리하세요.",
    lovePrescription: "상대의 속도를 존중하며 짧고 다정한 안부를 자주 건네세요.",
    todayHeadline: "차분한 집중력이 좋은 흐름을 부르는 날",
  };
  return jsonResponse({
    candidates: [
      {
        content: {
          parts: [{ text: JSON.stringify(fields) }],
        },
      },
    ],
    usageMetadata: {
      promptTokenCount: 300,
      candidatesTokenCount: 400,
      thoughtsTokenCount: 50,
      totalTokenCount: 750,
    },
  });
}

function makeGeminiChatSuccessResponse() {
  const fields = {
    reply:
      "말씀하신 고민을 사주 원국의 흐름으로 풀어보면 지금은 조급하게 방향을 바꾸기보다 핵심 기반을 다질 때예요. 상반기에 정리한 루틴이 하반기 좋은 기회로 이어집니다.",
    followUpSuggestions: [
      "하반기 재물운이 언제 가장 좋아지나요?",
      "지금 조심해야 할 인간관계 패턴은요?",
      "나에게 맞는 개운 습관이 궁금해요",
    ],
  };
  return jsonResponse({
    candidates: [
      {
        content: {
          parts: [{ text: JSON.stringify(fields) }],
        },
      },
    ],
    usageMetadata: {
      promptTokenCount: 220,
      candidatesTokenCount: 180,
      thoughtsTokenCount: 30,
      totalTokenCount: 430,
    },
  });
}

function makePlaceholderWalletRow(overrides: Record<string, unknown> = {}) {
  return {
    wallet_id: "wp_01033973500",
    phone_digits: "01033973500",
    keeper_phone: "010-3397-3500",
    pin_hash: null,
    user_name: "달토회원",
    birth_date: "1996-05-14",
    gender: "female" as const,
    calendar_type: "solar" as const,
    birth_hour: "unknown",
    coins: 5,
    free_chat_tickets: 1,
    chat_follow_up_credits: 0,
    last_free_reset_key: getKst23ResetCycleKey(),
    unlocked_themes: [] as string[],
    created_at: "2026-12-09T00:00:00.000Z",
    updated_at: "2026-12-09T00:00:00.000Z",
    ...overrides,
  };
}

describe("Wallet Profile Auto-Sync & Gemini-4-Hydrogen Primary Routing", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    process.env.ORDER_TOKEN_SECRET = "test-order-secret-32-chars-minimum";
    process.env.GEMINI_API_KEY = "AIzaTestFakeKeyForUnitTest123456";
    process.env.GEMINI_MODEL_STANDARD = "gemini-4-hydrogen";
    process.env.GEMINI_MODEL_LITE = "gemini-3.5-flash-lite";
    process.env.GROBLE_PAY_URL_PACK_1 = "https://groble.im/products/test-pack-1";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
  });

  describe("PATCH /api/wallet/me", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const patchHandler = (walletMeRoute as Record<string, unknown>).PATCH as
        | ((req: Request) => Promise<Response>)
        | undefined;
      expect(typeof patchHandler).toBe("function");

      const req = createJsonRequest(
        "http://localhost/api/wallet/me",
        {
          profile: {
            name: "홍길동",
            birthDate: "1990-10-06",
            gender: "male",
            calendarType: "solar",
            birthHour: "10",
          },
        },
        { method: "PATCH" }
      );
      const res = await patchHandler!(req);
      expect(res.status).toBe(401);
    });

    it("updates only the 5 profile columns for authenticated phone wallet and ignores tampered coins/unlocked_themes", async () => {
      const patchHandler = (walletMeRoute as Record<string, unknown>).PATCH as
        | ((req: Request) => Promise<Response>)
        | undefined;
      expect(typeof patchHandler).toBe("function");

      const dbWallet = makePlaceholderWalletRow({ coins: 2 });
      const capturedPatches: Array<Record<string, unknown>> = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const parsed = new URL(String(url));
        const method = (init?.method || "GET").toUpperCase();
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...dbWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
          capturedPatches.push(patch);
          Object.assign(dbWallet, patch);
          return jsonResponse([{ ...dbWallet }]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01033973500");
      const req = createJsonRequest(
        "http://localhost/api/wallet/me",
        {
          profile: {
            name: "민수",
            birthDate: "1990-10-06",
            gender: "male",
            calendarType: "solar",
            birthHour: "14",
          },
          coins: 9999,
          unlocked_themes: ["hacked_theme"],
        },
        {
          method: "PATCH",
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
        }
      );

      const res = await patchHandler!(req);
      const data = (await res.json()) as {
        ok: boolean;
        wallet?: {
          coins: number;
          profile: {
            name: string;
            birthDate: string;
            gender: string;
            calendarType: string;
            birthHour: string;
          };
        };
      };

      expect(res.status).toBe(200);
      expect(data.ok).toBe(true);
      expect(data.wallet?.profile).toEqual({
        name: "민수",
        birthDate: "1990-10-06",
        gender: "male",
        calendarType: "solar",
        birthHour: "14",
      });
      expect(data.wallet?.coins).toBe(2);
      expect(capturedPatches.length).toBe(1);
      expect(capturedPatches[0]).not.toHaveProperty("coins");
      expect(capturedPatches[0]).not.toHaveProperty("unlocked_themes");
      expect(dbWallet.user_name).toBe("민수");
      expect(dbWallet.gender).toBe("male");
      expect(dbWallet.birth_date).toBe("1990-10-06");
    });

    it("rejects placeholder or malformed profile payloads with 400", async () => {
      const patchHandler = (walletMeRoute as Record<string, unknown>).PATCH as
        | ((req: Request) => Promise<Response>)
        | undefined;
      expect(typeof patchHandler).toBe("function");

      const dbWallet = makePlaceholderWalletRow();
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const parsed = new URL(String(url));
        const method = (init?.method || "GET").toUpperCase();
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...dbWallet }]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01033973500");
      const req = createJsonRequest(
        "http://localhost/api/wallet/me",
        {
          profile: {
            name: "달토회원",
            birthDate: "not-a-date",
            gender: "male",
          },
        },
        {
          method: "PATCH",
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
        }
      );

      const res = await patchHandler!(req);
      expect(res.status).toBe(400);
    });
  });

  describe("Placeholder wallet profile backfill during charge-intent and unlock_report", () => {
    it("backfills placeholder wallet profile on POST /api/wallet/charge-intent", async () => {
      const dbWallet = makePlaceholderWalletRow();

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const parsed = new URL(String(url));
        const method = (init?.method || "GET").toUpperCase();
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...dbWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Partial<typeof dbWallet>;
          Object.assign(dbWallet, patch);
          return jsonResponse([{ ...dbWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/carrot_charge_intents") && method === "POST") {
          const row = JSON.parse(String(init?.body || "{}"));
          return jsonResponse([row]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01033973500");
      const req = createJsonRequest(
        "http://localhost/api/wallet/charge-intent",
        {
          packId: "pack_1",
          consented: true,
          profile: {
            name: "민수",
            birthDate: "1990-10-06",
            gender: "male",
            calendarType: "solar",
            birthHour: "10",
          },
        },
        { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
      );

      const res = await postChargeIntent(req);
      expect(res.status).toBe(201);
      expect(dbWallet.user_name).toBe("민수");
      expect(dbWallet.gender).toBe("male");
      expect(dbWallet.birth_date).toBe("1990-10-06");
    });

    it("does NOT overwrite an already-real wallet profile during POST /api/wallet/charge-intent", async () => {
      const dbWallet = makePlaceholderWalletRow({
        user_name: "민수",
        birth_date: "1990-10-06",
        gender: "male",
      });

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const parsed = new URL(String(url));
        const method = (init?.method || "GET").toUpperCase();
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...dbWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Partial<typeof dbWallet>;
          Object.assign(dbWallet, patch);
          return jsonResponse([{ ...dbWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/carrot_charge_intents") && method === "POST") {
          const row = JSON.parse(String(init?.body || "{}"));
          return jsonResponse([row]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01033973500");
      const req = createJsonRequest(
        "http://localhost/api/wallet/charge-intent",
        {
          packId: "pack_1",
          consented: true,
          profile: {
            name: "지영",
            birthDate: "1995-03-21",
            gender: "female",
            calendarType: "solar",
            birthHour: "14",
          },
        },
        { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
      );

      const res = await postChargeIntent(req);
      expect(res.status).toBe(201);
      expect(dbWallet.user_name).toBe("민수");
      expect(dbWallet.gender).toBe("male");
      expect(dbWallet.birth_date).toBe("1990-10-06");
    });

    it("backfills placeholder wallet profile on unlock_report, but preserves existing real owner profile", async () => {
      const placeholderWallet = makePlaceholderWalletRow({ coins: 5 });

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const urlStr = String(url);
        const parsed = new URL(urlStr);
        const method = (init?.method || "GET").toUpperCase();

        if (urlStr.includes("generativelanguage.googleapis.com")) {
          return makeGeminiReportSuccessResponse();
        }
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...placeholderWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Partial<typeof placeholderWallet>;
          Object.assign(placeholderWallet, patch);
          return jsonResponse([{ ...placeholderWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/saju_reports") && method === "POST") {
          const row = JSON.parse(String(init?.body || "{}"));
          return jsonResponse([row]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01033973500");
      const ownerInput: SajuInput = {
        name: "민수",
        gender: "male",
        birthDate: "1990-10-06",
        calendarType: "solar",
        birthHour: "10",
        worry: "wealth",
        menu: "lifetime",
      };

      const res1 = await postWalletSpend(
        createJsonRequest(
          "http://localhost/api/wallet/spend",
          { action: "unlock_report", input: ownerInput },
          { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
        )
      );
      expect(res1.status).toBe(200);
      expect(placeholderWallet.user_name).toBe("민수");
      expect(placeholderWallet.gender).toBe("male");
      expect(placeholderWallet.birth_date).toBe("1990-10-06");

      // Second unlock for a friend's profile must NOT overwrite the real owner profile
      const friendInput: SajuInput = {
        name: "지영",
        gender: "female",
        birthDate: "1995-03-21",
        calendarType: "solar",
        birthHour: "14",
        worry: "love",
        menu: "lifetime",
      };
      const res2 = await postWalletSpend(
        createJsonRequest(
          "http://localhost/api/wallet/spend",
          { action: "unlock_report", input: friendInput },
          { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
        )
      );
      expect(res2.status).toBe(200);
      expect(placeholderWallet.user_name).toBe("민수");
      expect(placeholderWallet.gender).toBe("male");
      expect(placeholderWallet.birth_date).toBe("1990-10-06");
    });
  });

  describe("Primary AI model is gemini-4-hydrogen for lifetime, today, and free chat", () => {
    it("calls gemini-4-hydrogen first for 990원 lifetime menu (falling back to lite only on failure)", async () => {
      const calledModels: string[] = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const urlStr = String(url);
        const match = urlStr.match(/\/models\/([^/:]+):generateContent/);
        if (match) {
          calledModels.push(match[1]);
          return makeGeminiReportSuccessResponse();
        }
        return jsonResponse([]);
      });

      const input: SajuInput = {
        name: "민수",
        gender: "male",
        birthDate: "1990-10-06",
        calendarType: "solar",
        birthHour: "10",
        worry: "wealth",
        menu: "lifetime",
      };
      const base = generateSajuReport(input);
      const enhanced = await enhanceSajuReportWithAi(input, base);

      expect(calledModels[0]).toBe("gemini-4-hydrogen");
      expect(enhanced.enhanced).toBe(true);
      expect(enhanced.model).toBe("gemini-4-hydrogen");
    });

    it("calls gemini-4-hydrogen first for today menu and falls back to lite if standard fails", async () => {
      const calledModels: string[] = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const urlStr = String(url);
        const match = urlStr.match(/\/models\/([^/:]+):generateContent/);
        if (match) {
          calledModels.push(match[1]);
          if (match[1] === "gemini-4-hydrogen") {
            return jsonResponse({ error: { message: "overloaded" } }, 503);
          }
          return makeGeminiReportSuccessResponse();
        }
        return jsonResponse([]);
      });

      const input: SajuInput = {
        name: "민수",
        gender: "male",
        birthDate: "1990-10-06",
        calendarType: "solar",
        birthHour: "10",
        worry: "wealth",
        menu: "today",
      };
      const base = generateSajuReport(input);
      const enhanced = await enhanceSajuReportWithAi(input, base);

      expect(calledModels[0]).toBe("gemini-4-hydrogen");
      expect(calledModels).toContain("gemini-3.5-flash-lite");
      expect(enhanced.enhanced).toBe(true);
      expect(enhanced.model).toBe("gemini-3.5-flash-lite");
    });

    it("calls gemini-4-hydrogen first for free ticket chat (chatTier: free)", async () => {
      const calledModels: string[] = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const urlStr = String(url);
        const match = urlStr.match(/\/models\/([^/:]+):generateContent/);
        if (match) {
          calledModels.push(match[1]);
          return makeGeminiChatSuccessResponse();
        }
        return jsonResponse([]);
      });

      const res = await generateSajuChatReply({
        personaId: "fact",
        message: "올해 하반기 이직 운이 어떤가요?",
        chatTier: "free",
        profile: {
          name: "민수",
          gender: "male",
          birthDate: "1990-10-06",
          calendarType: "solar",
          birthHour: "10",
        },
        history: [],
      });

      expect(calledModels[0]).toBe("gemini-4-hydrogen");
      expect(res.engine).toBe("gemini-4-hydrogen");
    });
  });
});
