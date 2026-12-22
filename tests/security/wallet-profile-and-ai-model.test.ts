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
import { POST as postAnalyze } from "@/app/api/analyze/route";
import { POST as postChargeIntent } from "@/app/api/wallet/charge-intent/route";
import { POST as postWalletSpend } from "@/app/api/wallet/spend/route";
import { LOCKED_PREVIEW_NOTICE } from "@/lib/paywall-policy";
import { createJsonRequest } from "../helpers/http";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeGeminiCompatSuccessResponse(tag = "AI") {
  const fields = {
    headline: `[${tag}] 목(木) 일간이 화(火) 일간을 살려주는 상생 커플`,
    dynamicRole: `[${tag}] 김갑수님의 목(木) 기운이 김수연님의 화(火) 기운을 자연스럽게 북돋아 주는 목생화 상생 구도입니다. 서로의 장점이 맞물릴수록 추진력이 크게 살아납니다.`,
    conflictPoint: `[${tag}] 김갑수님이 혼자 배려하다 지칠 때 표현이 늦어지면 김수연님이 무관심으로 오해할 수 있으니 미리 속마음을 나누세요.`,
    solutionTip: `[${tag}] 주 1회 짧은 산책이나 식사 자리에서 고마웠던 일 1가지와 바라는 점 1가지를 가볍게 나누면 갈등이 빠르게 풀립니다.`,
    mission1Title: "1. 서로의 수고 한 줄 칭찬 나누기",
    mission1Reason: "목생화 구도에서는 주는 쪽과 받는 쪽의 균형 인식이 가장 중요합니다.",
    mission1Action: "오늘 저녁 식사 후 상대가 챙겨준 사소한 배려 1가지를 구체적으로 칭찬해 보세요.",
    mission2Title: "2. 리듬 맞추는 주말 브런치 데이트",
    mission2Reason: "화 기운의 빠른 속도와 목 기운의 꾸준한 호흡이 자연스럽게 어우러집니다.",
    mission2Action: "이번 주말엔 평소 가고 싶던 카페나 전시회에 여유 있게 함께 다녀오세요.",
    mission3Title: "3. 서운함은 그날 안에 부드럽게 풀기",
    mission3Reason: "작은 오해를 묵히면 자존심 싸움으로 커지기 쉬우니 즉시 온도를 맞추는 게 좋습니다.",
    mission3Action: "마음이 걸리는 일이 생기면 1시간 안에 '나는 이렇게 느껴졌어'라고 담백하게 말해보세요.",
    charmLine: `[${tag}] 화(火) 기운의 김수연님은 즉각적이고 따뜻한 리액션에 크게 감동하니 "오늘 너 덕분에 진짜 즐거웠어!"라고 바로 표현해 주세요.`,
    reconcileSignal: `[${tag}] 어색할 땐 침묵으로 끌지 말고 1시간 안에 먼저 다정한 안부를 건네며 가벼운 미소로 분위기를 풀어보세요.`,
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
      promptTokenCount: 380,
      candidatesTokenCount: 420,
      thoughtsTokenCount: 40,
      totalTokenCount: 840,
    },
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

describe("Wallet Profile Auto-Sync & Gemini-Helium Primary Routing", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    process.env.ORDER_TOKEN_SECRET = "test-order-secret-32-chars-minimum";
    process.env.GEMINI_API_KEY = "AIzaTestFakeKeyForUnitTest123456";
    process.env.GEMINI_MODEL_STANDARD = "gemini-helium";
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

  describe("2-Tier AI routing: gemini-helium (low) for paid menus/chat, gemini-3.5-flash-lite for free today/chat", () => {
    it("calls gemini-helium with thinkingLevel low first for 990원 lifetime menu (falling back to lite only on failure)", async () => {
      const calledModels: string[] = [];
      const calledThinkingLevels: Array<string | undefined> = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const urlStr = String(url);
        const match = urlStr.match(/\/models\/([^/:]+):generateContent/);
        if (match) {
          calledModels.push(match[1]);
          const parsedBody = JSON.parse(String(init?.body || "{}")) as {
            generationConfig?: { thinkingConfig?: { thinkingLevel?: string } };
          };
          calledThinkingLevels.push(
            parsedBody.generationConfig?.thinkingConfig?.thinkingLevel
          );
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

      expect(calledModels[0]).toBe("gemini-helium");
      expect(calledThinkingLevels[0]).toBe("low");
      expect(enhanced.enhanced).toBe(true);
      expect(enhanced.model).toBe("gemini-helium");
    });

    it("calls gemini-3.5-flash-lite first for free today menu and falls back to gemini-helium if lite fails", async () => {
      const calledModels: string[] = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const urlStr = String(url);
        const match = urlStr.match(/\/models\/([^/:]+):generateContent/);
        if (match) {
          calledModels.push(match[1]);
          if (match[1] === "gemini-3.5-flash-lite") {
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

      expect(calledModels[0]).toBe("gemini-3.5-flash-lite");
      expect(calledModels).toContain("gemini-helium");
      expect(enhanced.enhanced).toBe(true);
      expect(enhanced.model).toBe("gemini-helium");
    });

    it("calls gemini-3.5-flash-lite first for free ticket chat (chatTier: free) and gemini-helium first for paid chat (chatTier: paid)", async () => {
      const freeCalledModels: string[] = [];
      const paidCalledModels: string[] = [];
      let currentBucket = freeCalledModels;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const urlStr = String(url);
        const match = urlStr.match(/\/models\/([^/:]+):generateContent/);
        if (match) {
          currentBucket.push(match[1]);
          return makeGeminiChatSuccessResponse();
        }
        return jsonResponse([]);
      });

      const freeRes = await generateSajuChatReply({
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

      expect(freeCalledModels[0]).toBe("gemini-3.5-flash-lite");
      expect(freeRes.engine).toBe("gemini-3.5-flash-lite");

      currentBucket = paidCalledModels;
      const paidRes = await generateSajuChatReply({
        personaId: "fact",
        message: "올해 하반기 이직 운이 어떤가요?",
        chatTier: "paid",
        profile: {
          name: "민수",
          gender: "male",
          birthDate: "1990-10-06",
          calendarType: "solar",
          birthHour: "10",
        },
        history: [],
      });

      expect(paidCalledModels[0]).toBe("gemini-helium");
      expect(paidRes.engine).toBe("gemini-helium");
    });
  });

  describe("Paid Compatibility AI Activation Across All Endpoints", () => {
    it("runs Gemini AI for unlock_report with compatibility menu and persists AI fields", async () => {
      const dbWallet = makePlaceholderWalletRow({
        user_name: "김갑수",
        birth_date: "1988-09-07",
        gender: "male",
        coins: 3,
      });
      const calledModels: string[] = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const urlStr = String(url);
        const match = urlStr.match(/\/models\/([^/:]+):generateContent/);
        if (match) {
          calledModels.push(match[1]);
          return makeGeminiCompatSuccessResponse("UNLOCK_REPORT");
        }
        const parsed = new URL(urlStr);
        const method = (init?.method || "GET").toUpperCase();
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...dbWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Partial<typeof dbWallet>;
          Object.assign(dbWallet, patch);
          return jsonResponse([{ ...dbWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/saju_reports") && method === "POST") {
          const row = JSON.parse(String(init?.body || "{}"));
          return jsonResponse([row]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01033973500");
      const req = createJsonRequest(
        "http://localhost/api/wallet/spend",
        {
          action: "unlock_report",
          input: {
            name: "김갑수",
            gender: "male",
            birthDate: "1988-09-07",
            calendarType: "solar",
            birthHour: "16",
            worry: "love",
            menu: "compatibility",
            partnerName: "김수연",
            partnerBirthDate: "1989-05-12",
            partnerRelation: "연인",
          },
        },
        { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
      );

      const res = await postWalletSpend(req);
      expect(res.status).toBe(200);
      const data = (await res.json()) as {
        ok?: boolean;
        report?: { compatibility?: { headline?: string; cheatKeys?: { charmLine?: string } } };
      };
      expect(data.ok).toBe(true);
      expect(calledModels[0]).toBe("gemini-helium");
      expect(data.report?.compatibility?.headline).toContain("[UNLOCK_REPORT]");
      expect(data.report?.compatibility?.cheatKeys?.charmLine).toContain("[UNLOCK_REPORT]");
    });

    it("runs Gemini AI for in-report unlock_compat and returns AI compatibility", async () => {
      const dbWallet = makePlaceholderWalletRow({
        user_name: "김갑수",
        birth_date: "1988-09-07",
        gender: "male",
        coins: 2,
      });
      const calledModels: string[] = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const urlStr = String(url);
        const match = urlStr.match(/\/models\/([^/:]+):generateContent/);
        if (match) {
          calledModels.push(match[1]);
          return makeGeminiCompatSuccessResponse("UNLOCK_COMPAT");
        }
        const parsed = new URL(urlStr);
        const method = (init?.method || "GET").toUpperCase();
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...dbWallet }]);
        }
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Partial<typeof dbWallet>;
          Object.assign(dbWallet, patch);
          return jsonResponse([{ ...dbWallet }]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01033973500");
      const req = createJsonRequest(
        "http://localhost/api/wallet/spend",
        {
          action: "unlock_compat",
          unlockKey: "compat-sf-abc-김수연-1989-05-12",
          input: {
            name: "김갑수",
            gender: "male",
            birthDate: "1988-09-07",
            calendarType: "solar",
            birthHour: "16",
            worry: "love",
            menu: "compatibility",
            partnerName: "김수연",
            partnerBirthDate: "1989-05-12",
            partnerRelation: "연인",
          },
        },
        { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
      );

      const res = await postWalletSpend(req);
      expect(res.status).toBe(200);
      const data = (await res.json()) as {
        ok?: boolean;
        compatibility?: { headline?: string; cheatKeys?: { reconcileSignal?: string } };
      };
      expect(data.ok).toBe(true);
      expect(calledModels[0]).toBe("gemini-helium");
      expect(data.compatibility?.headline).toContain("[UNLOCK_COMPAT]");
      expect(data.compatibility?.cheatKeys?.reconcileSignal).toContain("[UNLOCK_COMPAT]");
    });

    it("keeps unpaid /api/analyze compatibility preview locked without calling AI and masks cheatKeys", async () => {
      const aiCalls: string[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        aiCalls.push(String(url));
        return makeGeminiCompatSuccessResponse("SHOULD_NOT_RUN");
      });

      const req = createJsonRequest("http://localhost/api/analyze", {
        name: "김갑수",
        gender: "male",
        birthDate: "1988-09-07",
        calendarType: "solar",
        birthHour: "16",
        worry: "love",
        menu: "compatibility",
        partnerName: "김수연",
        partnerBirthDate: "1989-05-12",
        partnerRelation: "연인",
      });

      const res = await postAnalyze(req);
      expect(res.status).toBe(200);
      const data = (await res.json()) as {
        locked?: boolean;
        aiEnhanced?: boolean;
        report?: {
          compatibility?: {
            dynamicRole?: string;
            cheatKeys?: { charmLine?: string; reconcileSignal?: string };
          };
        };
      };
      expect(data.locked).toBe(true);
      expect(data.aiEnhanced).toBe(false);
      expect(aiCalls).toHaveLength(0);
      expect(data.report?.compatibility?.dynamicRole).toBe(LOCKED_PREVIEW_NOTICE);
      expect(data.report?.compatibility?.cheatKeys?.charmLine).toBe(LOCKED_PREVIEW_NOTICE);
      expect(data.report?.compatibility?.cheatKeys?.reconcileSignal).toBe(LOCKED_PREVIEW_NOTICE);
    });

    it("blocks 2-carrot daeun paywall bypass via unlock_today_card with sf-* unlockKey", async () => {
      const dbWallet = makePlaceholderWalletRow({
        user_name: "민수",
        birth_date: "1990-10-06",
        gender: "male",
        coins: 5,
      });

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
        "http://localhost/api/wallet/spend",
        {
          action: "unlock_today_card",
          unlockKey: "sf-daeun-bypass-attempt",
        },
        { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
      );

      const res = await postWalletSpend(req);
      expect(res.status).toBe(400);
      expect(dbWallet.coins).toBe(5);
    });

    it("rejects unknown spend actions and preserves specialized daeun paywall redaction on /api/analyze", async () => {
      const dbWallet = makePlaceholderWalletRow({
        user_name: "민수",
        birth_date: "1990-10-06",
        gender: "male",
        coins: 5,
      });
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const parsed = new URL(String(url));
        const method = (init?.method || "GET").toUpperCase();
        if (parsed.pathname.endsWith("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...dbWallet }]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01033973500");
      const badActionReq = createJsonRequest(
        "http://localhost/api/wallet/spend",
        {
          action: "hack_free_unlock",
          unlockKey: "sf-abc",
        },
        { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
      );
      const badActionRes = await postWalletSpend(badActionReq);
      expect(badActionRes.status).toBe(400);

      const analyzeReq = createJsonRequest("http://localhost/api/analyze", {
        name: "김달토",
        gender: "female",
        birthDate: "1996-05-14",
        calendarType: "solar",
        birthHour: "14:30",
        worry: "career",
        menu: "daeun",
      });
      const analyzeRes = await postAnalyze(analyzeReq);
      expect(analyzeRes.status).toBe(200);
      const analyzeData = (await analyzeRes.json()) as {
        locked?: boolean;
        report?: {
          daeunReport?: {
            goldenAge?: string;
            headline?: string;
            decades?: Array<{ score?: number; summary?: string }>;
          };
        };
      };
      expect(analyzeData.locked).toBe(true);
      expect(analyzeData.report?.daeunReport?.goldenAge).toContain("잠금 해제 후 공개");
      expect(analyzeData.report?.daeunReport?.headline).toBe(LOCKED_PREVIEW_NOTICE);
      expect(analyzeData.report?.daeunReport?.decades?.[0]?.summary).toBe(
        LOCKED_PREVIEW_NOTICE
      );
    });
  });
});
