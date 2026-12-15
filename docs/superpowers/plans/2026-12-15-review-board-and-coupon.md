# Review Board, Home 5-Star Marquee & Coupon System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a private review board with a one-time 1-carrot reward, a Saju-i style bottom 5-star horizontal sliding marquee curated by admin, dual coupon redemption tabs (`dalto2027` for 3 carrots), and admin tabs for review curation and dynamic coupon management (create, ON/OFF, quantity/reward adjustment, and redemption who/when logs).

**Architecture:** Dedicated PostgreSQL tables (`saju_reviews`, `saju_coupons`, `saju_coupon_redemptions`) plus `saju_wallets` extensions (`promo_coins`, `review_reward_claimed`) isolate private reviews and promotional carrots from support inquiries and paid charge intents. Atomic PL/pgSQL RPCs (with optimistic-lock PostgREST fallbacks for unmigrated/mocked environments) prevent double rewards, duplicate coupon redemptions, and `max_uses` race conditions, while `getRefundableWalletCoins` excludes unspent `promo_coins` from `calculateRefundEstimate`.

**Tech Stack:** Next.js 16.4 App Router (`RouteContext` async params), React 19, TypeScript 5, Tailwind CSS 4 (*Pastel Moonlight Atelier Refined*), Supabase PostgREST + PL/pgSQL RPC, Vitest 4.

**Spec:** `docs/superpowers/specs/2026-12-15-review-board-and-coupon-design.md`

## Global Constraints

- Follow `docs/DESIGN_SYSTEM.md` (*Pastel Moonlight Atelier Refined*): `.glass-card`, warm cream-lavender backgrounds `from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3]`, CTA gradient `from-[#4e3a8f] via-[#6d42c7] to-[#b54872]`, `font-serif` titles, carrot accent `#c2410c` / `bg-[#fff4e8]`, nested modals `z-[60]`.
- Never use Markdown strikethrough or ASCII tilde range pairs anywhere in UI copy, errors, tests, or docs; use hyphens (`1-5점`) or Korean (`1점부터 5점까지`).
- Next.js 16 dynamic route handlers must await `ctx.params` (`Promise<{ ... }>`).
- All new tables enable RLS and are accessed exclusively from server routes using `SUPABASE_SERVICE_ROLE_KEY`.
- Backward compatibility: `saju_wallets` reads (`select=*`) and `updateWalletFields` must degrade safely if `promo_coins` / `review_reward_claimed` columns have not yet been migrated on a target DB.

## Review Focus

- Paid refund inflation via free carrots: user spends all 3 paid carrots (`pack_3`), then redeems `DALTO2027` (+3 promo carrots) and requests a refund — `getRefundableWalletCoins` must return `0` so `calculateRefundEstimate` marks 3 paid carrots used (`0원` refund).
- Spend rollback consistency: user spends 1 promo carrot on `/api/wallet/spend`, `/api/saju/chat`, or `/api/orders/[orderCode]/cross-sell` and downstream AI/DB generation fails — rollback must restore both `coins` and `promo_coins`.
- Case/whitespace coupon inputs: user enters `" dalto2027 "` in lowercase with spaces — `normalizeCouponCode` normalizes to `"DALTO2027"` and succeeds once per wallet/phone.
- Private review PII leak: `GET /api/reviews?scope=featured` must strip `wallet_id`, `phone_digits`, `author_name`, and `admin_memo`, exposing only `id`, `publicAuthor`, `rating`, `serviceTag`, `excerpt`, and `createdDate`.
- Dynamic `max_uses` cap reduction: admin lowers `max_uses` to `<= used_count` or toggles `is_active = false` — immediate subsequent redemption attempts reject cleanly without incrementing `used_count` or `coins`.

---

### Task 1: Database Migration & Wallet `promo_coins` Refund Separation

**Files:**
- Create: `supabase/migrations/20261215160000_reviews_and_coupons.sql`
- Modify: `supabase/schema.sql`
- Modify: `src/lib/wallet-db.ts`
- Modify: `src/app/api/wallet/spend/route.ts`
- Modify: `src/app/api/saju/chat/route.ts`
- Modify: `src/app/api/orders/[orderCode]/cross-sell/route.ts`
- Modify: `src/app/api/wallet/charges/route.ts`
- Modify: `src/app/api/inquiries/route.ts`
- Modify: `src/app/api/webhooks/groble/route.ts`
- Modify: `src/app/api/admin/refunds/[id]/route.ts`
- Test: `tests/reviews-coupons/promo-coins-refund.test.ts`

**Interfaces:**
- Produces in `src/lib/wallet-db.ts`:
  - `WalletDbRow` extended with `promo_coins?: number | null`, `review_reward_claimed?: boolean | null`, `review_reward_claimed_at?: string | null`
  - `SanitizedWallet` extended with `promoCoins?: number`, `reviewRewardClaimed?: boolean`
  - `getWalletPromoCoins(row?: Pick<WalletDbRow, "coins" | "promo_coins"> | null): number`
  - `getRefundableWalletCoins(row?: Pick<WalletDbRow, "coins" | "promo_coins"> | null): number`
  - `computeCoinSpendWithPromoFirst(row: Pick<WalletDbRow, "coins" | "promo_coins">, cost: number): { nextCoins: number; nextPromoCoins: number; spentPromoCoins: number; spentPaidCoins: number }`
  - `computeCoinRollbackPatch(row: Pick<WalletDbRow, "coins" | "promo_coins">, restoreCoins: number, restorePromoCoins: number): { coins: number; promo_coins: number }`
  - `creditPromoWalletCoins(walletId: string, deltaCoins: number): Promise<WalletDbRow | null>`

- [ ] **Step 1: Write failing unit tests in `tests/reviews-coupons/promo-coins-refund.test.ts`**
  Assert:
  1) `computeCoinSpendWithPromoFirst({ coins: 6, promo_coins: 3 }, 2)` yields `{ nextCoins: 4, nextPromoCoins: 1, spentPromoCoins: 2, spentPaidCoins: 0 }` and `getRefundableWalletCoins` remains `3`.
  2) Paid pack (`pack_3`, `paidAmount: 2970, totalCoins: 3`) fully spent (`coins: 0, promo_coins: 0`) followed by `+4` promo coins (`coins: 4, promo_coins: 4`) gives `getRefundableWalletCoins === 0` and `calculateRefundEstimate` returns `eligible: false, finalRefundAmount: 0`.
  3) `computeCoinRollbackPatch({ coins: 2, promo_coins: 0 }, 1, 1)` restores `{ coins: 3, promo_coins: 1 }` while clamping `promo_coins <= coins`.
  4) `updateWalletFields` retries without `promo_coins`/`review_reward_claimed` when PostgREST returns HTTP 400 on an unmigrated DB.

- [ ] **Step 2: Run Vitest to confirm RED**
  Run: `npx vitest run tests/reviews-coupons/promo-coins-refund.test.ts`
  Expected: FAIL (missing functions in `src/lib/wallet-db.ts`).

- [ ] **Step 3: Implement SQL migration, `wallet-db.ts` helpers, and wire spend/refund routes**
  - Create `supabase/migrations/20261215160000_reviews_and_coupons.sql` and mirror in `supabase/schema.sql`: `saju_wallets` columns, `saju_reviews`, `saju_coupons` (seeding `DALTO2027`, `reward_coins = 3`, `max_uses = 30`, `is_active = true`), `saju_coupon_redemptions`, RLS deny-anon policies, and atomic RPCs `redeem_saju_coupon` & `submit_saju_review_with_reward`.
  - Update `WALLET_SELECT_COLS` in `src/lib/wallet-db.ts` to `"*"` so PostgREST succeeds both before and after column migration; add fallback retry in `updateWalletFields` and update `deductWalletCoinsForRefund` to clamp `promo_coins <= nextCoins`.
  - Update spend & rollback logic in `spend/route.ts`, `saju/chat/route.ts`, `cross-sell/route.ts`, and pass `getRefundableWalletCoins(wallet)` to `calculateRefundEstimate` in `charges/route.ts`, `inquiries/route.ts`, `webhooks/groble/route.ts`, and `admin/refunds/[id]/route.ts`.

- [ ] **Step 4: Run Vitest to confirm GREEN**
  Run: `npx vitest run tests/reviews-coupons/promo-coins-refund.test.ts`
  Expected: PASS.

---

### Task 2: Reviews & Coupons Server Data Layer (`src/lib/reviews-coupons-db.ts`)

**Files:**
- Create: `src/lib/reviews-coupons-db.ts`
- Test: `tests/reviews-coupons/reviews-coupons-db.test.ts`

**Interfaces:**
- Consumes: `WalletDbRow`, `findWalletById`, `mutateWalletWithOptimisticLock`, `sanitizeWalletRow` from `src/lib/wallet-db.ts`
- Produces in `src/lib/reviews-coupons-db.ts`:
  - Types: `PublicFeaturedReview`, `UserOwnReview`, `AdminReviewRecord`, `AdminCouponRecord`, `CouponRedemptionRecord`, `CouponRedeemOutcome`, `SubmitReviewOutcome`
  - Pure helpers:
    - `normalizeCouponCode(raw: string): string`
    - `isValidCouponCode(code: string): boolean`
    - `maskReviewAuthorName(rawName?: string | null): string`
    - `sanitizeFeaturedReview(row: ReviewDbRow): PublicFeaturedReview`
    - `formatPromoReviewCaption(review: Pick<AdminReviewRecord, "rating" | "serviceTag" | "publicAuthor" | "publicExcerpt" | "content">): string`
  - DB operations (RPC primary + PostgREST optimistic fallback):
    - `listFeaturedReviews(limit?: number): Promise<{ items: PublicFeaturedReview[]; schemaReady: boolean }>`
    - `listReviewsByWallet(walletId: string): Promise<{ items: UserOwnReview[]; rewardClaimed: boolean; schemaReady: boolean }>`
    - `submitReviewWithReward(params: { wallet: WalletDbRow; authorName: string; rating: number; serviceTag: string; content: string; marketingAgreed: boolean; isAdAccount?: boolean }): Promise<SubmitReviewOutcome>`
    - `redeemCouponForWallet(params: { wallet: WalletDbRow; phoneDigits: string; rawCode: string }): Promise<CouponRedeemOutcome>`
    - `listAdminReviews(): Promise<{ items: AdminReviewRecord[]; schemaReady: boolean }>`
    - `createAdminManualReview(input: { authorName: string; publicAuthor?: string; rating: number; serviceTag: string; content: string; publicExcerpt?: string; isFeatured?: boolean; adminMemo?: string }): Promise<{ ok: boolean; review?: AdminReviewRecord; error?: string }>`
    - `updateAdminReview(id: string, patch: Partial<{ isFeatured: boolean; publicAuthor: string; publicExcerpt: string | null; featuredOrder: number; adminMemo: string | null }>): Promise<{ ok: boolean; review?: AdminReviewRecord; error?: string }>`
    - `listAdminCouponsWithRedemptions(): Promise<{ coupons: AdminCouponRecord[]; schemaReady: boolean }>`
    - `createAdminCoupon(input: { code: string; label: string; rewardCoins: number; maxUses: number | null; isActive?: boolean }): Promise<{ ok: boolean; coupon?: AdminCouponRecord; error?: string }>`
    - `updateAdminCoupon(code: string, patch: Partial<{ label: string; rewardCoins: number; maxUses: number | null; isActive: boolean }>): Promise<{ ok: boolean; coupon?: AdminCouponRecord; error?: string }>`

- [ ] **Step 1: Write failing tests in `tests/reviews-coupons/reviews-coupons-db.test.ts`**
  Cover `normalizeCouponCode(" dalto2027 ") === "DALTO2027"`, `maskReviewAuthorName` edge cases, PII stripping in `sanitizeFeaturedReview`, first-review `+1` promo carrot vs second-review `0` carrot, coupon `+3` promo carrots, `is_active = false` rejection, `max_uses` cap exhaustion & dynamic cap increase, and duplicate redemption rejection.

- [ ] **Step 2: Run Vitest to confirm RED**
  Run: `npx vitest run tests/reviews-coupons/reviews-coupons-db.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/reviews-coupons-db.ts`**
  Implement pure helpers, RPC callers, and PostgREST fallback handlers (handling `PGRST202`/`PGRST205`/`42P01` schema-not-ready and `23505` unique constraint conflicts cleanly).

- [ ] **Step 4: Run Vitest to confirm GREEN**
  Run: `npx vitest run tests/reviews-coupons/reviews-coupons-db.test.ts`
  Expected: PASS.

---

### Task 3: User & Admin API Routes

**Files:**
- Create: `src/app/lib-wallet-auth.ts` or `src/lib/wallet-request-auth.ts` (shared helper to resolve authenticated wallet from `getPhoneSessionFromRequest` or `WALLET_TOKEN_HEADER`)
- Create: `src/app/api/reviews/route.ts`
- Create: `src/app/api/coupons/redeem/route.ts`
- Create: `src/app/api/admin/reviews/route.ts`
- Create: `src/app/api/admin/reviews/[id]/route.ts`
- Create: `src/app/api/admin/coupons/route.ts`
- Create: `src/app/api/admin/coupons/[code]/route.ts`
- Test: `tests/reviews-coupons/api-routes.test.ts`

**Interfaces:**
- Consumes: `src/lib/reviews-coupons-db.ts`, `ADMIN_COOKIE_NAME` / `verifyAdminCookieToken`, `scheduleAdminAuditLog`, `checkRateLimit`
- Produces:
  - `GET /api/reviews?scope=featured` -> `{ ok: true, reviews: PublicFeaturedReview[] }`
  - `GET /api/reviews?scope=mine` -> `{ ok: true, reviews: UserOwnReview[], rewardClaimed: boolean }` (401 when unauthenticated)
  - `POST /api/reviews` -> `{ ok: true, review: UserOwnReview, rewardedCoins: number, wallet: SanitizedWallet, message: string }`
  - `POST /api/coupons/redeem` -> `{ ok: true, creditedCoins: number, couponCode: string, wallet: SanitizedWallet, message: string }` (or 400/401/409/429 with Korean message)
  - `GET / POST /api/admin/reviews` & `PATCH /api/admin/reviews/[id]` (403 without valid admin cookie)
  - `GET / POST /api/admin/coupons` & `PATCH /api/admin/coupons/[code]` (403 without valid admin cookie)

- [ ] **Step 1: Write failing route tests in `tests/reviews-coupons/api-routes.test.ts`**
  Verify 401 on unauthenticated private review/coupon endpoints, PII-free featured feed, user isolation (`scope=mine` returns only caller's wallet reviews), 403 on unauthenticated admin endpoints, and full admin coupon create -> toggle OFF -> adjust `maxUses` -> inspect redemptions flow.

- [ ] **Step 2: Run Vitest to confirm RED**
  Run: `npx vitest run tests/reviews-coupons/api-routes.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/wallet-request-auth.ts` and the 6 route handlers**
  Ensure Next.js 16 `ctx: { params: Promise<{ id: string }> }` / `Promise<{ code: string }>` awaiting, rate limiting, and zero ASCII tilde ranges in response messages.

- [ ] **Step 4: Run Vitest to confirm GREEN**
  Run: `npx vitest run tests/reviews-coupons/api-routes.test.ts`
  Expected: PASS.

---

### Task 4: User-Facing UI (Home 4-Tab Review Board, Bottom 5-Star Marquee, Dual Coupon Tabs)

**Files:**
- Create: `src/components/CouponRedeemPanel.tsx`
- Create: `src/components/ReviewBoardSection.tsx`
- Create: `src/components/HomeReviewMarquee.tsx`
- Modify: `src/components/WalletChargeModal.tsx`
- Modify: `src/components/MyPageDrawer.tsx`
- Modify: `src/components/SupportCenterModal.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/app/globals.css`
- Test: `tests/reviews-coupons/ui-integration.test.ts`

**Interfaces:**
- Consumes: `/api/reviews`, `/api/coupons/redeem`, `PhoneOtpAuthBox`, `appendPaymentHistory`, `SanitizedWallet`
- Produces:
  - 4-tab home navigation (`today` | `reports` | `reviews` | `faq`)
  - `HomeReviewMarquee` displayed above footer on home phase, linking to `selectHomeTab("reviews")`
  - `WalletChargeModal` top tab bar (`charge` | `coupon`) + `MyPageDrawer` `쿠폰 등록하기` menu entry

- [ ] **Step 1: Write failing UI integration tests in `tests/reviews-coupons/ui-integration.test.ts`**
  Verify home tab definitions include `"reviews"` (`후기`), no new component or spec/copy contains Markdown strikethrough (`~~`) or paired tildes, `WalletChargeModal` exposes the `쿠폰 입력` tab, `MyPageDrawer` exposes `쿠폰 등록하기` in main menu, and `HomeReviewMarquee` connects to `/api/reviews?scope=featured`.

- [ ] **Step 2: Run Vitest to confirm RED**
  Run: `npx vitest run tests/reviews-coupons/ui-integration.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `CouponRedeemPanel`, `ReviewBoardSection`, `HomeReviewMarquee`, CSS marquee rules, and integrate into `WalletChargeModal`, `MyPageDrawer`, `SupportCenterModal`, and `page.tsx`**

- [ ] **Step 4: Run Vitest to confirm GREEN**
  Run: `npx vitest run tests/reviews-coupons/ui-integration.test.ts`
  Expected: PASS.

---

### Task 5: Admin Dashboard Tabs (`후기·슬라이더` & `쿠폰 관리`)

**Files:**
- Create: `src/components/admin/AdminCouponsTab.tsx`
- Create: `src/components/admin/AdminReviewsTab.tsx`
- Modify: `src/components/admin/AdminHeader.tsx`
- Modify: `src/app/admin/page.tsx`
- Test: `tests/reviews-coupons/admin-tabs.test.ts`

**Interfaces:**
- Consumes: `/api/admin/coupons`, `/api/admin/coupons/[code]`, `/api/admin/reviews`, `/api/admin/reviews/[id]`, `formatPromoReviewCaption`
- Produces:
  - `AdminTab` extended with `"reviews"` (`후기·슬라이더`) and `"coupons"` (`쿠폰 관리`)
  - `AdminCouponsTab` with coupon creation, ON/OFF toggle, `maxUses` quantity input + unlimited toggle, `rewardCoins` edit, expandable redemption table (`이름 · 휴대폰 번호 · 지갑 ID · 지급 당근 · 사용 일시`), and SQL migration copy helper if `schemaReady === false`
  - `AdminReviewsTab` with summary cards, filters, manual featured review entry, `홈 슬라이더 노출 ON/OFF` toggle, `publicAuthor` & `publicExcerpt` inline editing, and 1-click promo/Instagram caption copy

- [ ] **Step 1: Write failing admin tests in `tests/reviews-coupons/admin-tabs.test.ts`**
  Verify `AdminHeader` / `AdminPage` includes `"reviews"` and `"coupons"` tabs, promo caption copy formatting, and coupon quantity/redemption helpers.

- [ ] **Step 2: Run Vitest to confirm RED**
  Run: `npx vitest run tests/reviews-coupons/admin-tabs.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `AdminCouponsTab.tsx`, `AdminReviewsTab.tsx`, and wire `AdminHeader.tsx` & `src/app/admin/page.tsx`**

- [ ] **Step 4: Run Vitest to confirm GREEN**
  Run: `npx vitest run tests/reviews-coupons/admin-tabs.test.ts`
  Expected: PASS.

---

### Task 6: Full Suite Verification, Final Code Review & Sync/Push ("다 올려줘")

- [ ] **Step 1: Run full Vitest suite, TypeScript check, ESLint, and production Next.js build**
  Run: `npm.cmd test`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`
  Expected: All exit 0 with 0 failures.

- [ ] **Step 2: Dispatch fresh whole-branch code-reviewer subagent and resolve any Critical/Important findings with TDD**

- [ ] **Step 3: Execute `다 올려줘` workflow (`npm.cmd run env:push`, stage non-env files, commit, `git push`) and verify live Supabase table status**
