import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Task 4 UI integration: Home 4-tab review board, 5-star marquee, and dual coupon tabs", () => {
  it("exposes CouponRedeemPanel, ReviewBoardSection, and HomeReviewMarquee components with zero strikethrough or tilde ranges", () => {
    const files = [
      "src/components/CouponRedeemPanel.tsx",
      "src/components/ReviewBoardSection.tsx",
      "src/components/HomeReviewMarquee.tsx",
    ];
    for (const f of files) {
      const full = path.join(ROOT, f);
      expect(fs.existsSync(full), `${f} should exist`).toBe(true);
      const src = fs.readFileSync(full, "utf8");
      expect(src).not.toContain("~~");
      expect(src).not.toMatch(/\d+~\d+/);
    }
  });

  it("wires 4 home tabs including 'reviews' and renders HomeReviewMarquee on HomePage", () => {
    const pageSrc = readRepoFile("src/app/page.tsx");
    expect(pageSrc).toContain('{ id: "reviews"');
    expect(pageSrc).toContain("ReviewBoardSection");
    expect(pageSrc).toContain("HomeReviewMarquee");
  });

  it("exposes coupon input tab in both WalletChargeModal and MyPageDrawer", () => {
    const chargeSrc = readRepoFile("src/components/WalletChargeModal.tsx");
    expect(chargeSrc).toContain("CouponRedeemPanel");
    expect(chargeSrc).toContain("쿠폰 입력");

    const myPageSrc = readRepoFile("src/components/MyPageDrawer.tsx");
    expect(myPageSrc).toContain("CouponRedeemPanel");
    expect(myPageSrc).toContain("쿠폰 등록하기");
    expect(myPageSrc).toContain('setView("coupon")');
  });

  it("never leaks real active coupon codes (such as DALTO2027) in user-facing UI placeholders or copy", () => {
    const publicUiFiles = [
      "src/components/CouponRedeemPanel.tsx",
      "src/components/WalletChargeModal.tsx",
      "src/components/MyPageDrawer.tsx",
      "src/components/ReviewBoardSection.tsx",
      "src/components/HomeReviewMarquee.tsx",
      "src/app/page.tsx",
    ];
    for (const f of publicUiFiles) {
      const src = readRepoFile(f);
      expect(src, `${f} must not leak DALTO2027`).not.toMatch(/dalto2027/i);
    }
  });
});
