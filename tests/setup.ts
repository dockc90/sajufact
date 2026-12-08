import { afterEach, beforeEach, vi } from "vitest";

const SCRUBBED_ENV_KEYS = [
  "SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SOLAPI_API_KEY",
  "SOLAPI_API_SECRET",
  "GROBLE_WEBHOOK_SECRET",
  "GROBLE_WEBHOOK_SECRET_PREVIOUS",
  "ADMIN_PASSWORD",
  "ADMIN_SESSION_SECRET",
  "ADMIN_TOKEN_SECRET",
  "AD_ACCOUNT_ID",
  "AD_ACCOUNT_PW",
  "OTP_TEST_MODE",
  "OTP_TEST_FIXED_CODE",
] as const;

const ORIGINAL_NODE_ENV = process.env.NODE_ENV;
const TEST_ORDER_TOKEN_SECRET = "test-order-secret-32-chars-minimum";

function resetTestEnv(): void {
  const env = process.env as Record<string, string | undefined>;
  for (const key of SCRUBBED_ENV_KEYS) {
    delete env[key];
  }
  env.GROBLE_FORWARD_WEBHOOK_URL = "off";
  env.ORDER_TOKEN_SECRET = TEST_ORDER_TOKEN_SECRET;
  if (ORIGINAL_NODE_ENV === undefined) {
    delete env.NODE_ENV;
  } else {
    env.NODE_ENV = ORIGINAL_NODE_ENV;
  }
}

resetTestEnv();

beforeEach(() => {
  resetTestEnv();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetTestEnv();
});
