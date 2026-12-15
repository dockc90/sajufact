import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Task 5 Admin tabs: AdminCouponsTab and AdminReviewsTab", () => {
  it("creates AdminCouponsTab and AdminReviewsTab without strikethrough or tilde ranges", () => {
    const files = [
      "src/components/admin/AdminCouponsTab.tsx",
      "src/components/admin/AdminReviewsTab.tsx",
    ];
    for (const f of files) {
      const full = path.join(ROOT, f);
      expect(fs.existsSync(full), `${f} should exist`).toBe(true);
      const src = fs.readFileSync(full, "utf8");
      expect(src).not.toContain("~~");
      expect(src).not.toMatch(/\d+~\d+/);
    }
  });

  it("supports coupon creation, ON/OFF toggle, quantity adjustment, and who/when redemption logs in AdminCouponsTab", () => {
    const src = readRepoFile("src/components/admin/AdminCouponsTab.tsx");
    expect(src).toContain("/api/admin/coupons");
    expect(src).toContain("maxUses");
    expect(src).toContain("isActive");
    expect(src).toContain("redemptions");
    expect(src).toContain("DALTO2027");
  });

  it("supports home slider toggle, public excerpt polishing, and promo copy in AdminReviewsTab", () => {
    const src = readRepoFile("src/components/admin/AdminReviewsTab.tsx");
    expect(src).toContain("/api/admin/reviews");
    expect(src).toContain("isFeatured");
    expect(src).toContain("formatPromoReviewCaption");
  });

  it("wires reviews and coupons tabs into AdminHeader and AdminPage", () => {
    const headerSrc = readRepoFile("src/components/admin/AdminHeader.tsx");
    expect(headerSrc).toContain('"reviews"');
    expect(headerSrc).toContain('"coupons"');

    const adminPageSrc = readRepoFile("src/app/admin/page.tsx");
    expect(adminPageSrc).toContain("AdminReviewsTab");
    expect(adminPageSrc).toContain("AdminCouponsTab");
  });
});
