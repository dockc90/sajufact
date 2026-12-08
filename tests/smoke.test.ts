import { describe, expect, it, vi } from "vitest";
import { CARROT_PACKAGES } from "@/lib/carrot-packages";
import { verifyGrobleWebhookSignature } from "@/lib/groble";
import {
  createJsonRequest,
  createSignedGrobleWebhookRequest,
  signGrobleBody,
} from "./helpers/http";

describe("test runner foundation", () => {
  it("resolves @/* path aliases and isolates external env", () => {
    expect(CARROT_PACKAGES).toHaveLength(5);
    expect(process.env.SUPABASE_URL).toBeUndefined();
    expect(process.env.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
    expect(process.env.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
    expect(process.env.SOLAPI_API_KEY).toBeUndefined();
    expect(process.env.GROBLE_FORWARD_WEBHOOK_URL).toBe("off");
    expect(process.env.ORDER_TOKEN_SECRET).toBe("test-order-secret-32-chars-minimum");
  });

  it("supports fake timers without leaking across tests", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    expect(Date.now()).toBe(Date.parse("2026-01-01T00:00:00.000Z"));
  });

  it("resets real timers after the previous test", () => {
    expect(Date.now()).toBeGreaterThan(Date.parse("2026-01-02T00:00:00.000Z"));
  });

  it("creates NextRequest with JSON body and cookies", async () => {
    const req = createJsonRequest(
      "http://localhost/api/test",
      { hello: "world" },
      { cookies: { admin_session: "token.sig=1" }, headers: { "x-custom": "ok" } }
    );

    expect(req.method).toBe("POST");
    expect(req.headers.get("content-type")).toBe("application/json");
    expect(req.headers.get("x-custom")).toBe("ok");
    expect(req.cookies.get("admin_session")?.value).toBe("token.sig=1");
    await expect(req.json()).resolves.toEqual({ hello: "world" });
  });

  it("signs Groble webhook payloads compatibly with verifyGrobleWebhookSignature", async () => {
    const secret = "groble-test-secret";
    process.env.GROBLE_WEBHOOK_SECRET = secret;
    const timestamp = Math.floor(Date.now() / 1000);
    const payload = { event: "payment.completed", orderId: "ord_123" };

    const req = createSignedGrobleWebhookRequest(
      { ...payload, itemName: "맛보기 달토" },
      {
        secret,
        timestamp,
        idempotencyKey: "idem-1",
        previousSignature: "prev-sig-hex",
        headers: { "x-groble-event": "payment.completed" },
      }
    );

    const rawBody = Buffer.from(await req.text(), "utf8");
    const result = verifyGrobleWebhookSignature(rawBody, {
      signature: req.headers.get("x-groble-signature"),
      signaturePrevious: req.headers.get("x-groble-signature-previous"),
      timestamp: req.headers.get("x-groble-timestamp"),
      idempotencyKey: req.headers.get("x-groble-idempotency-key"),
    });

    expect(result).toEqual({ valid: true });
    expect(req.headers.get("x-groble-signature-previous")).toBe("prev-sig-hex");
    expect(req.headers.get("x-groble-event")).toBe("payment.completed");
    expect(signGrobleBody(rawBody, String(timestamp), secret)).toBe(
      req.headers.get("x-groble-signature")
    );

    const tampered = createSignedGrobleWebhookRequest(payload, {
      secret,
      timestamp,
      signatureOverride: "bad-sig",
    });
    expect(tampered.headers.get("x-groble-signature")).toBe("bad-sig");
  });

  it("resets mutated env and global stubs between tests", () => {
    process.env.ADMIN_PASSWORD = "mutated-password";
    vi.stubGlobal("fetch", vi.fn());
    expect(process.env.ADMIN_PASSWORD).toBe("mutated-password");
  });

  it("sees scrubbed env after previous test mutated it", () => {
    expect(process.env.ADMIN_PASSWORD).toBeUndefined();
    expect(process.env.GROBLE_WEBHOOK_SECRET).toBeUndefined();
  });
});
