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

  it("keeps top home navigation as 3 tabs with '정밀 사주' as default center home tab and '행운 / 사주 카드뽑기' on the left, plus HomeReviewMarquee + bottom ReviewBoardSection", () => {
    const pageSrc = readRepoFile("src/app/page.tsx");
    expect(pageSrc).not.toContain('{ id: "reviews"');
    expect(pageSrc).toContain(
      'useState<"today" | "reports" | "faq">("reports")'
    );
    expect(pageSrc).toContain('{ id: "reports", label: "정밀 사주" }');
    expect(pageSrc).toContain(
      '{ id: "today", label: "행운 / 사주 카드뽑기" }'
    );
    expect(pageSrc).not.toContain('{ id: "today", label: "오늘의 달토" }');
    const todayIdx = pageSrc.indexOf(
      '{ id: "today", label: "행운 / 사주 카드뽑기" }'
    );
    const reportsIdx = pageSrc.indexOf('{ id: "reports", label: "정밀 사주" }');
    const faqIdx = pageSrc.indexOf('{ id: "faq", label: "자주 묻는 질문" }');
    expect(todayIdx).toBeGreaterThan(-1);
    expect(reportsIdx).toBeGreaterThan(todayIdx);
    expect(faqIdx).toBeGreaterThan(reportsIdx);
    expect(pageSrc).toContain("HomeReviewMarquee");
    expect(pageSrc).toContain("ReviewBoardSection");
    expect(pageSrc).not.toContain("HomeMicroDemoSection");
    expect(pageSrc).not.toContain("달토 데일리 서비스 바로가기");
    expect(pageSrc).not.toContain("정밀 사주 8종 보기");
    expect(pageSrc).not.toContain("home-guide-heading");
    expect(pageSrc).not.toContain("home-pricing-heading");
  });

  it("exposes both coupon input tab and review board view in MyPageDrawer, plus coupon tab in WalletChargeModal", () => {
    const chargeSrc = readRepoFile("src/components/WalletChargeModal.tsx");
    expect(chargeSrc).toContain("CouponRedeemPanel");
    expect(chargeSrc).toContain("쿠폰 입력");

    const myPageSrc = readRepoFile("src/components/MyPageDrawer.tsx");
    expect(myPageSrc).toContain("CouponRedeemPanel");
    expect(myPageSrc).toContain("쿠폰 등록하기");
    expect(myPageSrc).toContain('setView("coupon")');
    expect(myPageSrc).toContain("ReviewBoardSection");
    expect(myPageSrc).toContain('setView("reviews")');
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
