# DaltoSaju Automated Testing Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a fast, deterministic Vitest automated test suite covering DaltoSaju's three business-critical pillars — Saju calculation parity, Groble payment & refund processing, and phone-OTP / PIN / session authentication — without hitting live external APIs.

**Architecture:** Install `vitest` in Node test mode with TypeScript `@/*` alias resolution matching `tsconfig.json`, and isolate pure domain tests from Next.js Route Handler integration tests using `vi.stubGlobal("fetch", ...)` and module-scoped env/timer fakes (`vi.useFakeTimers()`). Organize tests by domain under `tests/` (`tests/saju/`, `tests/payments/`, `tests/auth/`) plus a shared helper module `tests/helpers/http.ts` for constructing `NextRequest` objects and signed Groble webhooks.

**Tech Stack:** TypeScript 5, Next.js 16.4.6 (`NextRequest` / `NextResponse`), Vitest 3+, `lunar-javascript`, Node built-in `crypto`.

**Spec:** Production source-of-truth modules in `src/lib/` and `src/app/api/`:
- Saju: `src/lib/solar-time.ts`, `src/lib/sajuCalculator.ts`, `src/lib/saju-engine.ts`
- Payments & Refunds: `src/lib/carrot-packages.ts`, `src/lib/groble.ts`, `src/lib/refund-policy.ts`, `src/lib/wallet-db.ts`, `src/app/api/webhooks/groble/route.ts`, `src/app/api/wallet/charge-intent/route.ts`, `src/app/api/wallet/spend/route.ts`
- Auth & Security: `src/lib/order-security.ts`, `src/lib/wallet-security.ts`, `src/lib/phone-session.ts`, `src/lib/otp-store.ts`, `src/lib/pin-attempts.ts`, `src/lib/admin-auth.ts`, `src/app/api/auth/otp/send/route.ts`, `src/app/api/auth/otp/verify/route.ts`, `src/app/api/auth/otp/session/route.ts`

## Global Constraints

- Zero live network traffic in tests: never call real Supabase, Solapi, Groble, Gemini, or `oneulbam-saju.com`; unset `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `tests/setup.ts` unless a specific route test explicitly stubs `globalThis.fetch`.
- Windows PowerShell compatibility: every npm command in docs/CI runs cleanly with `npm.cmd run test` on Windows and `npm run test` on macOS/Linux.
- Never alter production package prices (`990 / 2970 / 4950 / 9900 / 29700`), coin totals (`1 / 3 / 5 / 11 / 34`), or signing key prefixes (`::PHONE_SESSION_V2`, `::WALLET::`) to satisfy tests.
- Keep `npm run typecheck` (`tsc --noEmit`), `npm run lint`, and `npm run build` green; exclude `tests/` from production bundles while preserving strict TypeScript checking over `tests/**/*.ts`.
- Never log or commit `.env.local` secrets; all signing secrets in tests use deterministic synthetic strings (e.g., `"test-secret-do-not-use-in-prod"`).

## Review Focus

The five highest-risk failure modes that silently break production users if left untested — each is pinned to an explicit test in the owning task below:

1. **Midnight True-Solar-Time Day Rollover (Saju — Task 2):** A user born in Seoul (`-32분`) at `00:15` on `1996-05-14` shifts across midnight to `1996-05-13 23:43`; both `sajuCalculator.ts` and `saju-engine.ts` MUST produce identical Year/Month/Day/Hour pillars and a five-elements ratio summing to exactly `100`.
2. **Groble Webhook Replay, Amount Tampering & Pre-Reclaim Double Deduction (Payments — Task 3):** Replaying an identical `X-Groble-Idempotency-Key` MUST NOT credit carrots twice; paying `990` against a `pack_10` (`9900`) intent MUST return `422` and credit `0`; and a `payment.refunded` webhook following an admin `adminPreReclaim` MUST only deduct `max(0, targetDeductCoins - alreadyPreReclaimedCoins)` (never double-deducting the user's wallet).
3. **Refund Policy Fee-Threshold & Bonus-Only Edge Case (Payments — Task 3):** A user who bought `pack_10` (`9,900원 ≤ 10,000원`, 80% fee-waiver threshold, 10 paid + 1 bonus) and spent all 10 paid carrots leaving only the 1 free bonus carrot MUST be rejected (`eligible: false`, `reasonCode: "no_refundable_paid_coins"`), while a `pack_30` buyer (`29,700원 > 10,000원`, 60% threshold) spending 18/30 paid carrots MUST get `0%` fee vs `10%` floor fee at 17/30 spent.
4. **OTP Single-Use Replay & Solapi Failure Rollback (Auth — Task 4):** Re-submitting an already-verified 6-digit OTP code MUST return `401` (because `code_hash` is overwritten with `"CONSUMED"`) while preserving `send_count_today` so attackers cannot bypass the 5/day SMS cap; conversely, if Solapi fails to deliver the SMS in `/api/auth/otp/send`, `rollbackOtpIssue` MUST clear the row so the legitimate user isn't stuck in a 60-second cooldown.
5. **PIN Reset Token Revocation & Production Missing-Secret Fail-Closed (Auth — Task 4):** Changing a wallet or order's `pin_hash` MUST immediately invalidate previously issued `X-Wallet-Token` and `X-Order-Token` HMAC tokens; when `NODE_ENV === "production"` and all signing env vars are empty, token creation/verification MUST fail closed (throw / return `false`/`null`) rather than falling back to a dev secret.

---

### Task 1: Vitest Runner Foundation & Shared Test Helpers

**Files:**
- Modify: `package.json` (add `vitest` devDependency and `test` / `test:watch` scripts)
- Create: `vitest.config.ts`
- Create: `tests/setup.ts`
- Create: `tests/helpers/http.ts`
- Test: `tests/smoke.test.ts` (verifies `@/*` alias, fake timers, and clean env setup; kept minimal or replaced once domain suites exist)

**Interfaces:**
- Consumes: `tsconfig.json` `@/*` path mapping (`./src/*`), `next/server` `NextRequest`, Node `crypto`.
- Produces:
  - `npm.cmd run test` (`vitest run`) and `npm.cmd run test:watch` (`vitest`)
  - `tests/helpers/http.ts`:
    - `createJsonRequest(url: string, body: unknown, opts?: { method?: string; headers?: Record<string, string>; cookies?: Record<string, string> }): NextRequest`
    - `createSignedGrobleWebhookRequest(payload: Record<string, unknown>, opts: { secret: string; timestamp?: number; idempotencyKey?: string; previousSignature?: string; signatureOverride?: string; headers?: Record<string, string> }): NextRequest`
    - `signGrobleBody(rawBody: string | Buffer, timestamp: string, secret: string): string`

- [ ] **Step 1: Install `vitest` and add test scripts to `package.json`**

Run: `npm.cmd install -D vitest`
Add to `package.json` `"scripts"`:
```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 2: Create `vitest.config.ts` with Node environment and `@` path alias**

Configure `test.environment: "node"`, `test.setupFiles: ["./tests/setup.ts"]`, `test.include: ["tests/**/*.test.ts"]`, `test.restoreMocks: true`, and `resolve.alias: { "@": path.resolve(__dirname, "./src") }`.

- [ ] **Step 3: Create `tests/setup.ts` to guarantee zero live external calls**

In `beforeEach` / module init, clear `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `GROBLE_FORWARD_WEBHOOK_URL` (set `"off"` by default), and pin `ORDER_TOKEN_SECRET = "test-order-secret-32-chars-minimum"`. Restore `vi.useRealTimers()` in `afterEach`.

- [ ] **Step 4: Create `tests/helpers/http.ts` implementing `createJsonRequest`, `signGrobleBody`, and `createSignedGrobleWebhookRequest`**

Use `crypto.createHmac("sha256", secret).update(Buffer.concat([Buffer.from(\`\${timestamp}.\`, "utf8"), rawBuf])).digest("hex")` matching `src/lib/groble.ts:31-39`, and pass a `Cookie` header when `opts.cookies` is supplied so `NextRequest.cookies.get(...)` works identically to Next.js runtime.

- [ ] **Step 5: Write `tests/smoke.test.ts` and run Vitest to verify setup**

```ts
import { describe, expect, it } from "vitest";
import { CARROT_PACKAGES } from "@/lib/carrot-packages";

describe("test runner foundation", () => {
  it("resolves @/* path aliases and isolates Supabase env", () => {
    expect(CARROT_PACKAGES).toHaveLength(5);
    expect(process.env.SUPABASE_URL).toBeUndefined();
  });
});
```

Run: `npm.cmd run test`
Expected: PASS (`1 passed`).

- [ ] **Step 6: Verify `npm.cmd run typecheck` passes with `tests/` included and commit**

Run: `npm.cmd run typecheck`
Expected: Exit code `0`.

```bash
git add package.json package-lock.json vitest.config.ts tests/setup.ts tests/helpers/http.ts tests/smoke.test.ts
git commit -m "test: bootstrap vitest runner and shared http/webhook helpers"
```

---

### Task 2: Saju Calculation Core & Cross-Engine Parity Tests

**Files:**
- Test (Create): `tests/saju/solar-time.test.ts`
- Test (Create): `tests/saju/saju-parity.test.ts`
- Test (Create): `tests/saju/saju-engine.test.ts`
- Target production modules (read-only unless a real bug is discovered): `src/lib/solar-time.ts`, `src/lib/sajuCalculator.ts`, `src/lib/saju-engine.ts`

**Interfaces:**
- Consumes:
  - `applyTrueSolarTime(year, month, day, hour, birthRegion?, minute?)` & `parseBirthTimeParts(birthTime?)` from `@/lib/solar-time`
  - `calculateDetailedSaju(input: SajuCalcInput)` & `normalizeTheme(theme?)` from `@/lib/sajuCalculator`
  - `generateSajuReport(input: SajuInput, targetDate?)`, `previewFourPillars(birthDate, calendarType, birthHour, birthRegion?)`, `buildCompatibilityReport(...)` from `@/lib/saju-engine`
- Produces: Permanent regression suite guarding astronomical true-solar-time math, dual-engine pillar parity, five-element sums, and malformed-date resilience.

- [ ] **Step 1: Write `tests/saju/solar-time.test.ts`**

Include tests with exact assertions:
- `parseBirthTimeParts`: handles `"unknown"`, `"모름"`, `""`, `null` → `"unknown"`; `"14:05"` → `{ hour: 14, minute: 5 }`; `"9"` → `{ hour: 9, minute: 30 }`; clamps out-of-range `"29:99"` → `{ hour: 23, minute: 59 }`.
- `applyTrueSolarTime` **midnight rollover (Review Focus #1)**: `applyTrueSolarTime(1996, 5, 14, 0, "서울", 15)` → `{ year: 1996, month: 5, day: 13, hour: 23, minute: 43 }`.
- `applyTrueSolarTime` **year-boundary rollover**: `applyTrueSolarTime(2000, 1, 1, 0, "제주", 10)` (`-34분`) → `{ year: 1999, month: 12, day: 31, hour: 23, minute: 36 }`.
- `applyTrueSolarTime` **overseas zero-offset**: `applyTrueSolarTime(1996, 5, 14, 0, "해외/기타", 15)` → `{ year: 1996, month: 5, day: 14, hour: 0, minute: 15 }`.
- `applyTrueSolarTime` **unknown region defaults to Seoul `-32분`**.

- [ ] **Step 2: Run `solar-time.test.ts` and verify it passes**

Run: `npx.cmd vitest run tests/saju/solar-time.test.ts`
Expected: PASS (all assertions green).

- [ ] **Step 3: Write `tests/saju/saju-parity.test.ts`**

Pin cross-engine parity and mathematical invariants:
- **Dual-engine pillar parity (Review Focus #1)**: For a matrix of cases — (a) solar Seoul daytime `1996-05-14 14:30`, (b) solar Seoul cross-midnight `1996-05-14 00:15`, (c) solar Busan `-24분` `1988-11-23 23:10`, (d) lunar `1992-08-15 09:00`, (e) `"unknown"` birth hour — extract the 4 (or 3) Hanja pillar strings from `calculateDetailedSaju(...)` (`saju_summary.pillars`) and compare against `previewFourPillars(...)` (`pillars.map(p => p.hanja)`). Assert exact 1:1 Hanja equality for year, month, day, and hour (and `"未詳"` when `"unknown"`).
- **Five-elements ratio sum invariant**: Assert `wood + fire + earth + metal + water === 100` for every case in the matrix in BOTH `calculateDetailedSaju().saju_summary.five_elements_ratio` and `generateSajuReport().elements.reduce((s, e) => s + e.percent, 0)`.
- **Theme normalization**: `normalizeTheme("newyear2027") === "2027_newyear"`, `normalizeTheme("compatibility") === "love_match"`, `normalizeTheme("invalid") === "2027_newyear"`.
- **Malformed/out-of-range input resilience**: `birthDate: "1800-02-31"` and `birthDate: "not-a-date"` do not throw and still return valid 4-pillar structures with ratio sum `100`.

- [ ] **Step 4: Write `tests/saju/saju-engine.test.ts`**

Pin `generateSajuReport` and `buildCompatibilityReport`:
- **Determinism**: Calling `generateSajuReport(input, new Date("2026-12-08T03:00:00Z"))` twice produces identical `pillars`, `dominantElement`, `weakestElement`, `monthlyFlow` (length `12`, scores `0..100`), and `todayFortune.score` (`0..100`).
- **Hour-unknown (삼주) mode**: `birthHour: "unknown"` sets the 4th pillar to `"未詳"` while still generating non-empty `monthlyFlow`, `daeunReport`, and `coreFactReport`.
- **Compatibility calculation**: Passing `partnerName` + `partnerBirthDate` populates `compatibility` with bounded `score` (`0..100`), `partnerName`, and `todayCompat` / `tomorrowCompat`.

- [ ] **Step 5: Run all Saju tests and commit**

Run: `npx.cmd vitest run tests/saju/`
Expected: PASS (0 failures). If any parity bug surfaces between `sajuCalculator.ts` and `saju-engine.ts`, fix the bug minimally first and re-run until green.

```bash
git add tests/saju/
git commit -m "test(saju): add solar-time, dual-engine parity, and report generation tests"
```

---

### Task 3: Payment Verification, Refund Ledger & Groble Webhook Tests

**Files:**
- Test (Create): `tests/payments/carrot-packages.test.ts`
- Test (Create): `tests/payments/groble-signature.test.ts`
- Test (Create): `tests/payments/refund-policy.test.ts`
- Test (Create): `tests/payments/groble-webhook.route.test.ts`
- Test (Create): `tests/payments/wallet-charge-and-spend.route.test.ts`
- Target production modules: `src/lib/carrot-packages.ts`, `src/lib/groble.ts`, `src/lib/refund-policy.ts`, `src/lib/wallet-db.ts`, `src/app/api/webhooks/groble/route.ts`, `src/app/api/wallet/charge-intent/route.ts`, `src/app/api/wallet/spend/route.ts`

**Interfaces:**
- Consumes: `tests/helpers/http.ts` (`createJsonRequest`, `createSignedGrobleWebhookRequest`, `signGrobleBody`); `createPhoneSessionCookieToken` from `@/lib/phone-session` (used in route tests to inject authenticated cookie headers).
- Produces: Full unit + route integration coverage for checkout URL generation, HMAC webhook security, refund math, idempotency, amount tampering, pre-reclaim reconciliation, consent enforcement, and coin spending.

- [ ] **Step 1: Write `tests/payments/carrot-packages.test.ts` and `tests/payments/groble-signature.test.ts`**

Assertions:
- `carrot-packages.ts`: All 5 packages (`pack_1`, `pack_3`, `pack_5`, `pack_10`, `pack_30`) verify `baseCoins + bonusCoins === totalCoins`, `buildGrobleCheckoutUrl("pack_10", "chg_261208_ABC123")` appends `?ref=chg_261208_ABC123` (or `&ref=` when query params already exist), and rejects non-HTTP(S) env URLs (`javascript:alert(1)` → `null`).
- `groble.ts` `verifyGrobleWebhookSignature`:
  - Missing `GROBLE_WEBHOOK_SECRET` → `{ valid: false, reason: "missing_secret" }`.
  - Missing signature or timestamp header → `{ valid: false, reason: "missing_headers" }`.
  - Timestamp older than `301` seconds (both sec and ms formats) → `{ valid: false, reason: "expired_timestamp" }`.
  - Valid HMAC-SHA256 hex (and `sha256=` prefixed hex) within `±300s` → `{ valid: true }`.
  - Key rotation: old secret in `GROBLE_WEBHOOK_SECRET_PREVIOUS` + `signaturePrevious` header → `{ valid: true }`.
  - 1-byte tampered raw body → `{ valid: false, reason: "invalid_signature" }`.
- `groble.ts` `parseGrobleWebhookPayload`: parses nested `data.object.payment` / `data.order` / `data.refund`, comma-formatted strings (`"9,900"` → `9900`), and prioritizes `merchantUid` as `orderId`.

- [ ] **Step 2: Write `tests/payments/refund-policy.test.ts` (Review Focus #3)**

Pin exact boundary math on `calculateRefundEstimate`, `estimateCoinsToDeductForGroblePartialRefund`, and `getEffectiveIntentRefundState`:
- **7-day unused full refund**: `pack_10` (`9900`, `11` coins, `walletCoins: 11`, paid 3 days ago) → `eligible: true`, `refundKind: "full"`, `finalRefundAmount: 9900`, `feeAmount: 0`, `coinsToDeduct: 11`, `reasonCode: "full_within_7_days"`.
- **>7 days expired**: same input paid 8 days ago → `eligible: false`, `reasonCode: "window_7d_expired"`, `finalRefundAmount: 0`.
- **5-year statute expired**: paid 1826 days ago → `eligible: false`, `reasonCode: "statute_expired"`.
- **Bonus-only remaining (Review Focus #3)**: `pack_10` (10 paid + 1 bonus), `walletCoins: 1` (10 used) → `eligible: false`, `reasonCode: "no_refundable_paid_coins"`, `finalRefundAmount: 0`.
- **≤10,000원 80% fee-waiver threshold (`pack_10`)**:
  - 8 paid used (`walletCoins: 3`, `usageRatioPct: 80`) → `feeApplied: false`, `feeAmount: 0`, `finalRefundAmount: 1980`, `reasonCode: "partial_no_fee_threshold_met"`.
  - 7 paid used (`walletCoins: 4`, `usageRatioPct: 70 < 80`) → `feeApplied: true`, `feeAmount: Math.floor(2970 * 0.1) === 297`, `finalRefundAmount: 2673`, `reasonCode: "partial_with_10pct_fee"`.
- **>10,000원 60% fee-waiver threshold (`pack_30`, `29700원`, 30 paid + 4 bonus)**:
  - 18 paid used (`walletCoins: 16`, `usageRatioPct: 60`) → `feeApplied: false`, `reasonCode: "partial_no_fee_threshold_met"`.
  - 17 paid used (`walletCoins: 17`, `usageRatioPct: 56.7 < 60`) → `feeApplied: true`, `reasonCode: "partial_with_10pct_fee"`.
- **Already fully refunded**: `alreadyRefundedAmount: 9900` → `eligible: false`, `reasonCode: "already_fully_refunded"`.
- **`estimateCoinsToDeductForGroblePartialRefund`**: exact reverse-lookup matches `exact_no_fee` and `exact_10pct_fee` modes and caps deduction at `min(currentWalletCoins, remainingOrderCoins)`.
- **`getEffectiveIntentRefundState`**: computes `effectiveStatus: "partial_refunded"` / `"refunded"` accurately from `raw_payload.refundLedger` even when migration columns `refunded_amount` / `refunded_coins` are `0`/missing.

- [ ] **Step 3: Write `tests/payments/groble-webhook.route.test.ts` (Review Focus #2)**

Mock `@/lib/wallet-db` and `globalThis.fetch` via `vi.mock` / `vi.stubGlobal`, import `POST` from `@/app/api/webhooks/groble/route`, and assert:
- Invalid signature → HTTP `401`; expired timestamp → HTTP `400`; missing secret → HTTP `503`.
- **Happy path `payment.completed`**: valid signed webhook with `sellerReference: "chg_261208_AAAAAA"` and `amount: 9900` credits `11` coins via `creditWalletCoins`, updates intent to `"completed"`, records idempotency event, and returns HTTP `200 { ok: true, matched: true, creditedCoins: 11 }`.
- **Idempotency replay guard (Review Focus #2)**: when `hasProcessedGrobleEvent` returns `true`, returns HTTP `200 { ok: true, duplicate: true }` and `creditWalletCoins` is called `0` times.
- **Amount tampering guard (Review Focus #2)**: `evt.amount: 990` against `expected_amount: 9900` returns HTTP `422 { ok: false, error: "Amount mismatch" }`, marks intent `"failed"`, and `creditWalletCoins` is called `0` times.
- **Admin pre-reclaim double-deduction guard (Review Focus #2)**: `payment.refunded` webhook on an intent whose `raw_payload.adminPreReclaim` already deducted `11` coins (`grobleWebhookMatched: false`) calls `deductWalletCoinsForRefund(walletId, 0)` (zero additional deduction) and updates `adminPreReclaim.grobleWebhookMatched = true`.
- **Secondary service forwarding**: non-`chg_` order with no local intent forwards raw body bytes + `X-Groble-*` headers + `x-dalto-forwarded: 1` to `GROBLE_FORWARD_WEBHOOK_URL` and returns HTTP `200 { ok: true, forwarded: true }` (or `502` on downstream failure).

- [ ] **Step 4: Write `tests/payments/wallet-charge-and-spend.route.test.ts`**

Mock `@/lib/wallet-db` and import `POST` from `@/app/api/wallet/charge-intent/route` and `@/app/api/wallet/spend/route`:
- `charge-intent`: invalid `packId` → `400`; missing any 1 of the 4 granular `consentDetails` flags (`overseasTransfer: false`) → `400`; unauthenticated request → `401 { requiresPhoneAuth: true }`; authenticated cookie + all 4 consents → `200` with `refCode` matching `/^chg_\d{6}_[A-Z0-9]{6}$/` and `checkoutUrl` containing `ref=`.
- `spend`: unauthenticated → `401`; `action: "unlock_report"` with `coins: 0` and `cost: 1` → `402` (insufficient coins) without calling `updateWalletFields`; `action: "exchange_chat"` (`exchangeQty: 1`) with `coins: 2` deducts `1` coin and adds `9` `chat_follow_up_credits`.

- [ ] **Step 5: Run all payment tests and commit**

Run: `npx.cmd vitest run tests/payments/`
Expected: PASS (0 failures).

```bash
git add tests/payments/
git commit -m "test(payments): add groble webhook, refund ledger, charge-intent, and spend tests"
```

---

### Task 4: Authentication, OTP Rate-Limiting & Security Token Tests

**Files:**
- Test (Create): `tests/auth/security-tokens.test.ts`
- Test (Create): `tests/auth/otp-store.test.ts`
- Test (Create): `tests/auth/pin-attempts.test.ts`
- Test (Create): `tests/auth/otp-routes.route.test.ts`
- Target production modules: `src/lib/order-security.ts`, `src/lib/wallet-security.ts`, `src/lib/phone-session.ts`, `src/lib/otp-store.ts`, `src/lib/pin-attempts.ts`, `src/lib/admin-auth.ts`, `src/app/api/auth/otp/send/route.ts`, `src/app/api/auth/otp/verify/route.ts`, `src/app/api/auth/otp/session/route.ts`

**Interfaces:**
- Consumes: `tests/helpers/http.ts` (`createJsonRequest`).
- Produces: Complete coverage for PBKDF2 PIN hashing, HMAC token lifecycle & revocation, 180-day phone session cookies, 12-hour admin cookies, OTP anti-abuse limits, PIN lockout state machine, and `/api/auth/otp/*` route contracts.

- [ ] **Step 1: Write `tests/auth/security-tokens.test.ts` (Review Focus #5)**

Assertions:
- `order-security.ts`:
  - `normalizePhoneDigits`, `isValidPhoneDigits`, `formatPhoneNumber`, `maskPhoneNumber` (10-digit & 11-digit), `maskCustomerName` (1/2/3/4 chars).
  - `hashPin("1234")` generates unique random salt per call; `verifyPin("1234", hash)` === `true`; `verifyPin("1235", hash)` === `false`; malformed hash / invalid PIN (`"12a4"`) === `false`.
  - **PIN-reset token revocation (Review Focus #5)**: `token = createOrderAccessToken("DT-261208-ABC123", hash1)` verifies `true` with `hash1`, immediately returns `false` with `hash2` (new PIN), returns `false` for another `orderCode`, and returns `false` after `ttlMs` expires via `vi.advanceTimersByTime`.
  - `authorizeOrderAccess` precedence: admin cookie → `"admin"`, matching phone session → `"phone_session"`, valid `x-order-token` → `"token"`, legacy `pin_hash: null` → `"legacy"`, mismatched phone + missing token on protected order → `{ authorized: false }`.
- `wallet-security.ts`:
  - `buildPhoneWalletId("010-1234-5678")` === `"wp_01012345678"`, `isPhoneWalletId("wp_01012345678")` === `true`, `isPhoneWalletId("w_guest")` === `false`.
  - **Wallet PIN-reset revocation (Review Focus #5)**: `verifyWalletAccessToken` fails immediately after `pin_hash` changes.
  - `authorizeWalletAccess` precedence: `"admin"` > `"phone_session"` > `"token"` > `{ authorized: false }`.
- `phone-session.ts` & `admin-auth.ts`:
  - `createPhoneSessionCookieToken` → `verifyPhoneSessionCookieToken` round-trips `phoneDigits`, `walletId`, `phoneMasked`; tampering 1 char of payload or sig returns `null`; expired token returns `null`.
  - `shouldRefreshPhoneSession`: `false` when 179 days remain, `true` when 149 days remain (`< 150d`).
  - `createAdminCookieToken` / `verifyAdminCookieToken` valid within 12h, fails after 12h+1s.
  - **Production fail-closed (Review Focus #5)**: With `NODE_ENV="production"` and all secret env vars deleted, `createPhoneSessionCookieToken`, `createWalletAccessToken`, and `createAdminCookieToken` throw, and `verify*` functions return `null`/`false`.

- [ ] **Step 2: Write `tests/auth/otp-store.test.ts` (Review Focus #4)**

Use `vi.useFakeTimers()` and distinct phone numbers per test to isolate in-memory fallback maps:
- Happy path: `prepareOtpIssue("01011110001", "10.0.0.1")` returns `{ ok: true, code, expiresInSeconds: 180, cooldownSeconds: 60 }`; `verifyAndConsumeOtp("01011110001", code)` returns `{ ok: true }`.
- **Single-use replay block (Review Focus #4)**: Re-verifying the exact same `code` immediately returns `{ ok: false, status: 401 }` (code hash set to `"CONSUMED"`).
- **60-second resend cooldown**: Second `prepareOtpIssue` after 10s returns `{ ok: false, status: 429, retryAfterSeconds: 50 }`; after 61s succeeds.
- **5/day per-phone cap (preserved even after verification)**: After 5 successful issue+verify cycles on the same KST date (61s apart), the 6th `prepareOtpIssue` returns `{ ok: false, status: 429 }`; advancing past KST midnight (`+24h`) resets the counter and succeeds.
- **3-minute TTL expiry**: Advancing `181_000ms` before `verifyAndConsumeOtp` returns `{ ok: false, status: 401 }` with expiry message.
- **5-attempt brute-force lockout**: 4 wrong codes return `status: 401` with `remainingAttempts: 4, 3, 2, 1`; 5th wrong code returns `status: 429, remainingAttempts: 0`; subsequent correct code still returns `429`.
- **15/hour per-IP SMS bomb guard**: 15 distinct phone numbers from `"10.0.0.99"` succeed; 16th returns `{ ok: false, status: 429 }`.
- **`rollbackOtpIssue`**: Rolling back immediately allows re-issuing for the same phone without waiting 60s.

- [ ] **Step 3: Write `tests/auth/pin-attempts.test.ts`**

Use `vi.useFakeTimers()`:
- Fresh scope → `{ locked: false, failedCount: 0, remainingAttempts: 5 }`.
- Failures 1..4 → `locked: false`, `remainingAttempts: 4..1`.
- Failure 5 → `locked: true`, `remainingAttempts: 0`, `retryAfterSeconds` ≈ `600` (10 min).
- After `10 * 60 * 1000 + 1000ms` → `checkPinLock` auto-resets to `{ locked: false, failedCount: 0, remainingAttempts: 5 }`.
- `resetPinAttempts` clears lock immediately.

- [ ] **Step 4: Write `tests/auth/otp-routes.route.test.ts` (Review Focus #4)**

Mock `@/lib/solapi`, `@/lib/wallet-db`, `@/lib/order-db`, and test the actual Route Handlers:
- `POST /api/auth/otp/send`:
  - Invalid phone `"010-12"` → `400`.
  - Solapi unconfigured & `OTP_TEST_MODE !== "true"` → `503 { notConfigured: true }`.
  - **Solapi failure triggers `rollbackOtpIssue` (Review Focus #4)**: mock `sendOtpViaSolapi` returning `{ ok: false, error: "provider down" }` → `502`, and an immediate retry when Solapi recovers succeeds (`200`) instead of hitting `429` cooldown.
- `POST /api/auth/otp/verify`:
  - Invalid 6-digit format `"12345"` → `400`.
  - Valid OTP → `200 { ok: true, authenticated: true, wallet, orders }` AND sets `Set-Cookie` header containing `sajufact_phone_session=...; Max-Age=15552000; Path=/; HttpOnly; SameSite=Lax`.
- `GET` & `DELETE /api/auth/otp/session`:
  - Missing cookie → `200 { ok: true, authenticated: false }`.
  - Valid cookie near expiry (<150d remaining) → `200 { ok: true, authenticated: true }` AND refreshes `Set-Cookie` with fresh 180-day `Max-Age`.
  - `DELETE` → clears `sajufact_phone_session` and `dalto_ad_session` (`Max-Age=0`).

- [ ] **Step 5: Run all auth tests and commit**

Run: `npx.cmd vitest run tests/auth/`
Expected: PASS (0 failures).

```bash
git add tests/auth/
git commit -m "test(auth): add otp rate-limit, session cookie, pin lockout, and token security tests"
```

---

### Task 5: Full Suite Verification Gate & Smoke Cleanup

**Files:**
- Delete (optional): `tests/smoke.test.ts` (superseded by Tasks 2–4)
- Verify: `package.json`, `tsconfig.json`

**Interfaces:**
- Consumes: All test suites from Tasks 2, 3, and 4.
- Produces: Single green quality gate (`test` + `typecheck` + `lint` + `build`).

- [ ] **Step 1: Remove redundant `tests/smoke.test.ts` if superseded**

Remove `tests/smoke.test.ts` so every test file maps cleanly to a business domain (`saju`, `payments`, `auth`).

- [ ] **Step 2: Run the complete verification chain**

Run:
```powershell
npm.cmd run test; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }; if ($LASTEXITCODE -eq 0) { npm.cmd run lint }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
```
Expected:
- `vitest run`: all test files (`tests/saju/`, `tests/payments/`, `tests/auth/`) PASS in `< 10s` with zero external network calls.
- `tsc --noEmit`: 0 errors.
- `eslint`: 0 errors.
- `next build`: succeeds cleanly with zero test files bundled.

- [ ] **Step 3: Commit final verification cleanup**

```bash
git add -A tests/
git commit -m "test: finalize automated test suite for saju, payments, and auth"
```
