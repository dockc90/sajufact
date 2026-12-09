import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateSajuReport } from "@/lib/saju-engine";
import { getKst23ResetCycleKey } from "@/lib/saju-constants";
import { clearRateLimitStore } from "@/lib/rate-limit";
import {
  PHONE_SESSION_COOKIE_NAME,
  createPhoneSessionCookieToken,
} from "@/lib/phone-session";
import { ADMIN_COOKIE_NAME, createAdminCookieToken } from "@/lib/admin-auth";
import { createOrderAccessToken, ORDER_TOKEN_HEADER } from "@/lib/order-security";
import type { SajuInput, SajuReport } from "@/lib/saju-types";
import { createJsonRequest } from "../helpers/http";

const mockEnhanceSajuReportWithAi = vi.fn();
vi.mock("@/lib/saju-ai-report", () => ({
  enhanceSajuReportWithAi: (...args: unknown[]) =>
    mockEnhanceSajuReportWithAi(...args),
}));

const mockGenerateSajuChatReply = vi.fn();
vi.mock("@/lib/saju-chat-service", () => ({
  generateSajuChatReply: (...args: unknown[]) =>
    mockGenerateSajuChatReply(...args),
}));

import { PATCH as patchReports } from "@/app/api/reports/route";
import { PATCH as patchOrderByCode } from "@/app/api/orders/[orderCode]/route";
import { POST as postWalletSpend } from "@/app/api/wallet/spend/route";
import { POST as postCrossSell } from "@/app/api/orders/[orderCode]/cross-sell/route";
import { POST as postAnalyze } from "@/app/api/analyze/route";
import { POST as postSajuChat } from "@/app/api/saju/chat/route";
import { POST as postInquiry } from "@/app/api/inquiries/route";

const SAMPLE_INPUT: SajuInput = {
  name: "김달토",
  gender: "female",
  birthDate: "1996-05-14",
  calendarType: "solar",
  birthHour: "10",
  birthRegion: "서울",
  worry: "wealth",
  menu: "newyear2027",
};

function makeOrderRow(overrides: Record<string, unknown> = {}) {
  const report = generateSajuReport(SAMPLE_INPUT);
  return {
    id: "DT-261209-TEST01",
    order_code: "DT-261209-TEST01",
    user_name: SAMPLE_INPUT.name,
    gender: SAMPLE_INPUT.gender,
    birth_date: SAMPLE_INPUT.birthDate,
    calendar_type: SAMPLE_INPUT.calendarType,
    birth_hour: SAMPLE_INPUT.birthHour,
    worry: SAMPLE_INPUT.worry,
    menu: SAMPLE_INPUT.menu,
    dominant_element: report.dominantElement,
    report_json: { ...report, id: "DT-261209-TEST01" },
    paid_plan: "single",
    keeper_phone: "010-1234-5678",
    phone_digits: "01012345678",
    pin_hash: "otp_protected",
    created_at: "2026-12-09T00:00:00.000Z",
    updated_at: "2026-12-09T00:00:00.000Z",
    ...overrides,
  };
}

function makeWalletRow(overrides: Record<string, unknown> = {}) {
  return {
    wallet_id: "wp_01012345678",
    phone_digits: "01012345678",
    keeper_phone: "010-1234-5678",
    pin_hash: null,
    user_name: "김달토",
    birth_date: "1996-05-14",
    gender: "female",
    calendar_type: "solar",
    birth_hour: "10",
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("P0 Launch Security & Product Hardening", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    clearRateLimitStore();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    process.env.ORDER_TOKEN_SECRET = "test-order-secret-32-chars-minimum";
    process.env.ADMIN_TOKEN_SECRET = "test-admin-secret-32-chars-minimum";
    process.env.ADMIN_PASSWORD = "test-admin-password";

    mockEnhanceSajuReportWithAi.mockReset();
    mockEnhanceSajuReportWithAi.mockImplementation(
      async (_input: SajuInput, baseReport: SajuReport) => ({
        report: {
          ...baseReport,
          oneLineFact: "[AI-ENHANCED] 정밀 AI 사주 한줄 팩트",
          criticalMistake2027: {
            ...baseReport.criticalMistake2027,
            detail: "[AI-ENHANCED] AI 정밀 주의 상세 해설",
          },
        },
        enhanced: true,
        provider: "gemini",
        model: "gemini-4-hydrogen",
        attempts: 1,
        estimatedCostKrw: 12,
      })
    );

    mockGenerateSajuChatReply.mockReset();
    mockGenerateSajuChatReply.mockResolvedValue({
      reply: "달토 AI 상담 답변입니다.",
      suggestions: ["다음 질문 1", "다음 질문 2"],
      engine: "gemini-4-hydrogen",
      personaId: "fact",
      dayIlju: "갑자",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
  });

  describe("P0-3: Block unauthorized paidPlan upgrades and fake saju_payments inserts", () => {
    it("blocks non-admin PATCH /api/reports with 403 even with valid phone session", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/reports",
        {
          id: "DT-261209-TEST01",
          paidPlan: "allinone",
          payment: {
            plan: "allinone",
            amount: 2900,
            payMethod: "kakao",
            merchantUid: "fake-uid-1",
          },
        },
        {
          method: "PATCH",
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
        }
      );

      const res = await patchReports(req);
      expect(res.status).toBe(403);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("blocks non-admin PATCH /api/orders/[orderCode] when attempting to modify paidPlan or insert payment", async () => {
      const orderRow = makeOrderRow({ paid_plan: "single" });
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const u = String(url);
        if (u.includes("/rest/v1/saju_reports")) {
          return jsonResponse([orderRow]);
        }
        return jsonResponse([], 500);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/orders/DT-261209-TEST01",
        {
          paidPlan: "allinone",
          payment: {
            plan: "allinone",
            amount: 99000,
            payMethod: "card",
            merchantUid: "fake-order-pay-1",
          },
        },
        {
          method: "PATCH",
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
        }
      );

      const res = await patchOrderByCode(req, {
        params: Promise.resolve({ orderCode: "DT-261209-TEST01" }),
      } as never);
      expect(res.status).toBe(403);
    });

    it("allows non-admin PATCH /api/orders/[orderCode] ONLY to merge compatibility onto existing report_json", async () => {
      const orderRow = makeOrderRow({ paid_plan: "allinone" });
      let patchedBody: Record<string, unknown> | null = null;
      let paymentInsertCalled = false;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const u = String(url);
        const method = (init?.method || "GET").toUpperCase();
        if (u.includes("/rest/v1/saju_payments")) {
          paymentInsertCalled = true;
          return jsonResponse({}, 201);
        }
        if (u.includes("/rest/v1/saju_reports") && method === "GET") {
          return jsonResponse([orderRow]);
        }
        if (u.includes("/rest/v1/saju_reports") && method === "PATCH") {
          patchedBody = JSON.parse(String(init?.body || "{}")) as Record<
            string,
            unknown
          >;
          return jsonResponse([{ ...orderRow, ...patchedBody }]);
        }
        return jsonResponse([]);
      });

      const token = createOrderAccessToken("DT-261209-TEST01", "otp_protected");
      const fakeCompat = {
        partnerName: "박인연",
        score: 88,
        gradeLabel: "천생연분",
        headline: "궁합 헤드라인",
        dynamicRole: "역할",
        conflictPoint: "갈등",
        solutionTip: "해결",
      };
      const req = createJsonRequest(
        "http://localhost/api/orders/DT-261209-TEST01",
        {
          report: {
            ...orderRow.report_json,
            oneLineFact: "TAMPERED_FACT",
            compatibility: fakeCompat,
          },
        },
        {
          method: "PATCH",
          headers: { [ORDER_TOKEN_HEADER]: token },
        }
      );

      const res = await patchOrderByCode(req, {
        params: Promise.resolve({ orderCode: "DT-261209-TEST01" }),
      } as never);
      expect(res.status).toBe(200);
      expect(paymentInsertCalled).toBe(false);
      expect(patchedBody).not.toBeNull();
      const savedReport = (patchedBody as unknown as { report_json: SajuReport })
        .report_json;
      // Original fact must NOT be tampered; only compatibility merged
      expect(savedReport.oneLineFact).toBe(orderRow.report_json.oneLineFact);
      expect(savedReport.compatibility?.partnerName).toBe("박인연");
    });
  });

  describe("P0-1, P0-2, P0-4: POST /api/wallet/spend hardening & AI persistence", () => {
    it("P0-4: enforces server-side menu pricing (daeun = 2 carrots) ignoring client cost=1", async () => {
      const wallet = makeWalletRow({ coins: 1 });
      const daeunReport = generateSajuReport({ ...SAMPLE_INPUT, menu: "daeun" });

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const u = String(url);
        if (u.includes("/rest/v1/saju_wallets")) {
          return jsonResponse([wallet]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/wallet/spend",
        {
          action: "unlock_report",
          cost: 1, // attacker tries to pay 1 instead of 2
          unlockKey: daeunReport.id,
          report: daeunReport,
        },
        {
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
        }
      );

      const res = await postWalletSpend(req);
      const data = (await res.json()) as {
        ok: boolean;
        insufficientCoins?: boolean;
        requiredCoins?: number;
      };
      expect(res.status).toBe(402);
      expect(data.insufficientCoins).toBe(true);
      expect(data.requiredCoins).toBe(2);
    });

    it("P0-4: blocks reusing an old unlocked unlockKey to mint a free paid order for a different report", async () => {
      const oldReport = generateSajuReport({
        ...SAMPLE_INPUT,
        menu: "lifetime",
      });
      const newReport = generateSajuReport({
        ...SAMPLE_INPUT,
        name: "다른사람",
        birthDate: "1992-03-11",
        menu: "newyear2027",
      });
      const wallet = makeWalletRow({
        coins: 0,
        unlocked_themes: [oldReport.id],
      });

      let orderInsertCalled = false;
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const u = String(url);
        const method = (init?.method || "GET").toUpperCase();
        if (u.includes("/rest/v1/saju_wallets")) return jsonResponse([wallet]);
        if (u.includes("/rest/v1/saju_reports") && method === "POST") {
          orderInsertCalled = true;
          return jsonResponse([], 201);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/wallet/spend",
        {
          action: "unlock_report",
          cost: 1,
          unlockKey: oldReport.id, // reused old unlockKey!
          report: newReport, // totally different report!
        },
        {
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
        }
      );

      const res = await postWalletSpend(req);
      expect(res.status).toBe(402);
      expect(orderInsertCalled).toBe(false);
    });

    it("P0-1: persists AI-enhanced report into saju_reports and returns it on unlock_report", async () => {
      const wallet = makeWalletRow({ coins: 3 });
      const previewReport = generateSajuReport(SAMPLE_INPUT);
      let persistedOrderPayload: Record<string, unknown> | null = null;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const u = String(url);
        const method = (init?.method || "GET").toUpperCase();
        if (u.includes("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([wallet]);
        }
        if (u.includes("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Record<
            string,
            unknown
          >;
          return jsonResponse([{ ...wallet, ...patch }]);
        }
        if (u.includes("/rest/v1/saju_reports") && method === "POST") {
          persistedOrderPayload = JSON.parse(
            String(init?.body || "{}")
          ) as Record<string, unknown>;
          return jsonResponse([persistedOrderPayload], 201);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/wallet/spend",
        {
          action: "unlock_report",
          unlockKey: previewReport.id,
          report: previewReport,
        },
        {
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
        }
      );

      const res = await postWalletSpend(req);
      const data = (await res.json()) as {
        ok: boolean;
        report?: SajuReport;
        order?: { order: { report: SajuReport } };
      };
      expect(res.status).toBe(200);
      expect(data.ok).toBe(true);
      expect(mockEnhanceSajuReportWithAi).toHaveBeenCalledTimes(1);
      expect(persistedOrderPayload).not.toBeNull();
      const savedJson = (
        persistedOrderPayload as unknown as { report_json: SajuReport }
      ).report_json;
      expect(savedJson.oneLineFact).toContain("[AI-ENHANCED]");
      expect(data.report?.oneLineFact).toContain("[AI-ENHANCED]");
    });

    it("P0-4: rolls back deducted carrots when saju_reports insert fails", async () => {
      const wallet = makeWalletRow({ coins: 3, unlocked_themes: [] });
      const previewReport = generateSajuReport(SAMPLE_INPUT);
      const walletPatches: Array<Record<string, unknown>> = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const u = String(url);
        const method = (init?.method || "GET").toUpperCase();
        if (u.includes("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...wallet }]);
        }
        if (u.includes("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Record<
            string,
            unknown
          >;
          walletPatches.push(patch);
          Object.assign(wallet, patch);
          return jsonResponse([{ ...wallet }]);
        }
        if (u.includes("/rest/v1/saju_reports") && method === "POST") {
          return jsonResponse({ error: "db down" }, 500);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/wallet/spend",
        {
          action: "unlock_report",
          unlockKey: previewReport.id,
          report: previewReport,
        },
        {
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
        }
      );

      const res = await postWalletSpend(req);
      expect(res.status).toBe(500);
      // First patch deducts to 2, second patch rolls back to 3!
      expect(walletPatches.length).toBeGreaterThanOrEqual(2);
      expect(walletPatches[0].coins).toBe(2);
      expect(walletPatches[walletPatches.length - 1].coins).toBe(3);
    });

    it("P0-2: spend_chat credits chat_follow_up_credits on server instead of losing them", async () => {
      const wallet = makeWalletRow({ coins: 2, chat_follow_up_credits: 0 });
      const walletPatches: Array<Record<string, unknown>> = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const u = String(url);
        const method = (init?.method || "GET").toUpperCase();
        if (u.includes("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...wallet }]);
        }
        if (u.includes("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Record<
            string,
            unknown
          >;
          walletPatches.push(patch);
          Object.assign(wallet, patch);
          return jsonResponse([{ ...wallet }]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/wallet/spend",
        { action: "spend_chat", cost: 1 },
        { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
      );

      const res = await postWalletSpend(req);
      expect(res.status).toBe(200);
      expect(walletPatches.length).toBeGreaterThanOrEqual(1);
      const patchedWallet = walletPatches[0];
      expect(patchedWallet.coins).toBe(1);
      // Must persist follow-up chat credits (9 so immediate /api/saju/chat leaves 8, or >=8)
      expect(Number(patchedWallet.chat_follow_up_credits ?? 0)).toBeGreaterThanOrEqual(8);
    });
  });

  describe("P0-1: Cross-sell generates AI-enhanced report", () => {
    it("calls enhanceSajuReportWithAi when creating a paid cross-sell report", async () => {
      const parentOrder = makeOrderRow();
      const wallet = makeWalletRow({ coins: 3 });
      let insertedOrder: Record<string, unknown> | null = null;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const u = String(url);
        const method = (init?.method || "GET").toUpperCase();
        if (u.includes("/rest/v1/saju_reports") && method === "GET") {
          return jsonResponse([parentOrder]);
        }
        if (u.includes("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([wallet]);
        }
        if (u.includes("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Record<
            string,
            unknown
          >;
          return jsonResponse([{ ...wallet, ...patch }]);
        }
        if (u.includes("/rest/v1/saju_reports") && method === "POST") {
          insertedOrder = JSON.parse(String(init?.body || "{}")) as Record<
            string,
            unknown
          >;
          return jsonResponse([insertedOrder], 201);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/orders/DT-261209-TEST01/cross-sell",
        { menu: "love", paidPlan: "allinone" },
        { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
      );

      const res = await postCrossSell(req, {
        params: Promise.resolve({ orderCode: "DT-261209-TEST01" }),
      } as never);
      expect(res.status).toBe(201);
      expect(mockEnhanceSajuReportWithAi).toHaveBeenCalledTimes(1);
      const savedJson = (insertedOrder as unknown as { report_json: SajuReport })
        .report_json;
      expect(savedJson.oneLineFact).toContain("[AI-ENHANCED]");
    });
  });

  describe("P0-5: Paywall redaction & AI abuse protection (/api/analyze & /api/saju/chat)", () => {
    it("unpaid /api/analyze does NOT invoke AI and redacts paid-only prose fields", async () => {
      const req = createJsonRequest("http://localhost/api/analyze", SAMPLE_INPUT, {
        headers: { "x-forwarded-for": "203.0.113.10" },
      });

      const res = await postAnalyze(req);
      const data = (await res.json()) as {
        report: SajuReport;
        locked?: boolean;
      };
      expect(res.status).toBe(200);
      expect(mockEnhanceSajuReportWithAi).not.toHaveBeenCalled();
      expect(data.locked).toBe(true);
      // Paid prose must be redacted while free teaser remains
      expect(data.report.pillars.length).toBeGreaterThan(0);
      expect(data.report.oneLineFact).toBeTruthy();
      expect(data.report.criticalMistake2027.detail).toContain("잠금");
      expect(data.report.windfallTiming.detail).toContain("잠금");
      expect(data.report.coreFactReport.temperament).toContain("잠금");
    });

    it("unlocked wallet /api/analyze invokes AI and returns unredacted report", async () => {
      const baseReport = generateSajuReport(SAMPLE_INPUT);
      const wallet = makeWalletRow({ unlocked_themes: [baseReport.id] });

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        if (String(url).includes("/rest/v1/saju_wallets")) {
          return jsonResponse([wallet]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest("http://localhost/api/analyze", SAMPLE_INPUT, {
        cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
        headers: { "x-forwarded-for": "203.0.113.11" },
      });

      const res = await postAnalyze(req);
      const data = (await res.json()) as {
        report: SajuReport;
        locked?: boolean;
      };
      expect(res.status).toBe(200);
      expect(mockEnhanceSajuReportWithAi).toHaveBeenCalledTimes(1);
      expect(data.locked).toBe(false);
      expect(data.report.oneLineFact).toContain("[AI-ENHANCED]");
    });

    it("unauthenticated /api/saju/chat ignores client chatTier='paid' and rate-limits after 3 free turns", async () => {
      const ip = "198.51.100.77";
      for (let i = 1; i <= 3; i++) {
        const req = createJsonRequest(
          "http://localhost/api/saju/chat",
          { message: `질문 ${i}`, chatTier: "paid" },
          { headers: { "x-forwarded-for": ip } }
        );
        const res = await postSajuChat(req);
        expect(res.status).toBe(200);
        // Must force free tier for guests!
        const lastCall = mockGenerateSajuChatReply.mock.calls.at(-1)?.[0] as {
          chatTier?: string;
        };
        expect(lastCall?.chatTier).toBe("free");
      }

      // 4th turn from same guest IP must be rejected with 429
      const fourthReq = createJsonRequest(
        "http://localhost/api/saju/chat",
        { message: "질문 4", chatTier: "paid" },
        { headers: { "x-forwarded-for": ip } }
      );
      const fourthRes = await postSajuChat(fourthReq);
      expect(fourthRes.status).toBe(429);
    });

    it("authenticated wallet /api/saju/chat deducts 1 carrot -> grants 8 follow-ups on server and rolls back on error", async () => {
      const wallet = makeWalletRow({
        coins: 1,
        free_chat_tickets: 0,
        chat_follow_up_credits: 0,
      });
      const walletPatches: Array<Record<string, unknown>> = [];

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const u = String(url);
        const method = (init?.method || "GET").toUpperCase();
        if (u.includes("/rest/v1/saju_wallets") && method === "GET") {
          return jsonResponse([{ ...wallet }]);
        }
        if (u.includes("/rest/v1/saju_wallets") && method === "PATCH") {
          const patch = JSON.parse(String(init?.body || "{}")) as Record<
            string,
            unknown
          >;
          walletPatches.push(patch);
          Object.assign(wallet, patch);
          return jsonResponse([{ ...wallet }]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");

      // 1) Failure path must roll back deducted carrot
      mockGenerateSajuChatReply.mockRejectedValueOnce(new Error("AI timeout"));
      const failReq = createJsonRequest(
        "http://localhost/api/saju/chat",
        { message: "실패 테스트", chatTier: "paid" },
        {
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
          headers: { "x-forwarded-for": "198.51.100.88" },
        }
      );
      const failRes = await postSajuChat(failReq);
      expect(failRes.status).toBe(500);
      expect(walletPatches[0]?.coins).toBe(0);
      expect(walletPatches[0]?.chat_follow_up_credits).toBe(8);
      expect(walletPatches[walletPatches.length - 1]?.coins).toBe(1);
      expect(walletPatches[walletPatches.length - 1]?.chat_follow_up_credits).toBe(0);

      // 2) Success path returns updated server wallet with 0 coins & 8 follow-ups
      walletPatches.length = 0;
      const okReq = createJsonRequest(
        "http://localhost/api/saju/chat",
        { message: "성공 테스트", chatTier: "paid" },
        {
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
          headers: { "x-forwarded-for": "198.51.100.89" },
        }
      );
      const okRes = await postSajuChat(okReq);
      const okData = (await okRes.json()) as {
        ok: boolean;
        wallet?: { coins: number; chatFollowUpCredits: number };
      };
      expect(okRes.status).toBe(200);
      expect(okData.wallet?.coins).toBe(0);
      expect(okData.wallet?.chatFollowUpCredits).toBe(8);
    });

    it("authenticated wallet /api/saju/chat returns 402 when all tickets, follow-ups, and coins are 0", async () => {
      const wallet = makeWalletRow({
        coins: 0,
        free_chat_tickets: 0,
        chat_follow_up_credits: 0,
      });

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        if (String(url).includes("/rest/v1/saju_wallets")) {
          return jsonResponse([wallet]);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/saju/chat",
        { message: "잔액 없음 테스트" },
        {
          cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie },
          headers: { "x-forwarded-for": "198.51.100.90" },
        }
      );
      const res = await postSajuChat(req);
      expect(res.status).toBe(402);
      expect(mockGenerateSajuChatReply).not.toHaveBeenCalled();
    });

    it("order-linked /api/saju/chat enforces the 20-turn quota cap", async () => {
      const orderRow = makeOrderRow();
      const twentyUserMessages = Array.from({ length: 20 }, (_, idx) => ({
        id: `m-${idx}`,
        order_code: "DT-261209-TEST01",
        persona_id: "fact",
        role: "user",
        content: `질문 ${idx + 1}`,
        created_at: "2026-12-09T00:00:00.000Z",
      }));

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const u = String(url);
        if (u.includes("/rest/v1/saju_reports")) return jsonResponse([orderRow]);
        if (u.includes("/rest/v1/saju_chat_messages")) {
          return jsonResponse(twentyUserMessages);
        }
        return jsonResponse([]);
      });

      const phoneCookie = createPhoneSessionCookieToken("01012345678");
      const req = createJsonRequest(
        "http://localhost/api/saju/chat",
        { orderCode: "DT-261209-TEST01", message: "21번째 질문" },
        { cookies: { [PHONE_SESSION_COOKIE_NAME]: phoneCookie } }
      );
      const res = await postSajuChat(req);
      expect(res.status).toBe(429);
      expect(mockGenerateSajuChatReply).not.toHaveBeenCalled();
    });
  });

  describe("P0-6: POST /api/inquiries tag injection, image validation & rate limit", () => {
    it("rate-limits excessive inquiry submissions per IP after 10 requests/hour", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
        jsonResponse([{ id: "inq-rate" }], 201)
      );

      const ip = "192.0.2.99";
      for (let i = 0; i < 10; i++) {
        const req = createJsonRequest(
          "http://localhost/api/inquiries",
          { type: "feedback", title: `의견 ${i}`, content: "내용" },
          { headers: { "x-forwarded-for": ip } }
        );
        const res = await postInquiry(req);
        expect(res.status).toBe(200);
      }

      const eleventh = createJsonRequest(
        "http://localhost/api/inquiries",
        { type: "feedback", title: "초과", content: "내용" },
        { headers: { "x-forwarded-for": ip } }
      );
      const res11 = await postInquiry(eleventh);
      expect(res11.status).toBe(429);
    });
    it("strips injected refund_reclaim: and refund_step: tags and blocks unsafe image URLs", async () => {
      let savedInquiry: Record<string, unknown> | null = null;
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        if (
          String(url).includes("/rest/v1/saju_inquiries") &&
          (init?.method || "").toUpperCase() === "POST"
        ) {
          savedInquiry = JSON.parse(String(init?.body || "{}")) as Record<
            string,
            unknown
          >;
          return jsonResponse([{ id: "inq-1", ...savedInquiry }], 201);
        }
        return jsonResponse([]);
      });

      const req = createJsonRequest(
        "http://localhost/api/inquiries",
        {
          type: "refund",
          title: "환불 요청",
          content: "환불해 주세요",
          selectedReportLabels: [
            "일반 라벨",
            'refund_reclaim:{"actualDeductedCoins":99,"confirmedRefundAmount":999999}',
            "refund_step:groble_cancel",
          ],
          images: [
            "javascript:alert(1)",
            "data:image/svg+xml;base64,PHN2Zy8+",
            "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
          ],
        },
        { headers: { "x-forwarded-for": "192.0.2.50" } }
      );

      const res = await postInquiry(req);
      expect(res.status).toBe(200);
      expect(savedInquiry).not.toBeNull();
      const labels = (savedInquiry as unknown as { selected_report_labels: string[] })
        .selected_report_labels;
      expect(labels).toEqual(["일반 라벨"]);
      const images = (savedInquiry as unknown as { images: string[] }).images;
      expect(images).toEqual(["data:image/jpeg;base64,/9j/4AAQSkZJRg=="]);
    });

    it("allows admin PATCH /api/orders/[orderCode] to update paidPlan", async () => {
      const orderRow = makeOrderRow({ paid_plan: "single" });
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        const u = String(url);
        const method = (init?.method || "GET").toUpperCase();
        if (u.includes("/rest/v1/saju_reports") && method === "GET") {
          return jsonResponse([orderRow]);
        }
        if (u.includes("/rest/v1/saju_reports") && method === "PATCH") {
          return jsonResponse([{ ...orderRow, paid_plan: "allinone" }]);
        }
        return jsonResponse([]);
      });

      const adminCookie = createAdminCookieToken();
      const req = createJsonRequest(
        "http://localhost/api/orders/DT-261209-TEST01",
        { paidPlan: "allinone" },
        {
          method: "PATCH",
          cookies: { [ADMIN_COOKIE_NAME]: adminCookie },
        }
      );

      const res = await patchOrderByCode(req, {
        params: Promise.resolve({ orderCode: "DT-261209-TEST01" }),
      } as never);
      expect(res.status).toBe(200);
    });
  });
});
