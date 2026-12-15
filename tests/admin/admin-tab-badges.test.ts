import { describe, expect, it } from "vitest";
import {
  computeUnconfirmedInquiryCounts,
  computeUnseenTimestampCount,
  computeUnseenUtmPaidCount,
  formatUnseenTabLabel,
  getLatestIsoTimestamp,
} from "@/lib/admin-tab-badges";

describe("Admin tab unseen / unconfirmed badge helpers", () => {
  it("hides parenthesized count when count is 0 or negative", () => {
    expect(formatUnseenTabLabel("SNS · UTM", 0)).toBe("SNS · UTM");
    expect(formatUnseenTabLabel("피드백", -2)).toBe("피드백");
    expect(formatUnseenTabLabel("문의 · 리뷰", 3)).toBe("문의 · 리뷰 (3)");
  });

  it("counts only items newer than lastSeenAt for timestamped tabs (orders / insights)", () => {
    const items = [
      { createdAt: "2026-12-08T10:00:00.000Z" },
      { createdAt: "2026-12-09T09:00:00.000Z" },
      { createdAt: "2026-12-09T10:05:00.000Z" },
    ];

    // Never viewed yet -> all 3 items are unseen
    expect(computeUnseenTimestampCount(items, undefined)).toBe(3);

    // Marked seen at latest item timestamp -> 0 unseen
    const latest = getLatestIsoTimestamp(items.map((i) => i.createdAt));
    expect(latest).toBe("2026-12-09T10:05:00.000Z");
    expect(computeUnseenTimestampCount(items, latest)).toBe(0);

    // One newer order arrives -> 1 unseen
    const withNew = [...items, { createdAt: "2026-12-09T10:15:00.000Z" }];
    expect(computeUnseenTimestampCount(withNew, latest)).toBe(1);
  });

  it("computes unseen UTM paid orders cleanly without showing (0) or false positives across periods", () => {
    // 0 paid orders -> always 0
    expect(
      computeUnseenUtmPaidCount({
        paidOrders: 0,
        byContent: [],
        periodKey: "15",
        seenState: {},
      })
    ).toBe(0);

    // 2 paid orders, unseen -> 2
    const rows = [
      { paidOrders: 1, lastSeenAt: "2026-12-09T08:00:00.000Z" },
      { paidOrders: 1, lastSeenAt: "2026-12-09T09:00:00.000Z" },
    ];
    expect(
      computeUnseenUtmPaidCount({
        paidOrders: 2,
        byContent: rows,
        periodKey: "15",
        seenState: {},
      })
    ).toBe(2);

    // After viewing UTM tab -> 0
    const seenState = {
      utmLastSeenAt: "2026-12-09T09:00:00.000Z",
      utmSeenPaidByPeriod: { "15": 2 },
    };
    expect(
      computeUnseenUtmPaidCount({
        paidOrders: 2,
        byContent: rows,
        periodKey: "15",
        seenState,
      })
    ).toBe(0);

    // 1 new paid order arrives -> 1
    expect(
      computeUnseenUtmPaidCount({
        paidOrders: 3,
        byContent: [
          ...rows,
          { paidOrders: 1, lastSeenAt: "2026-12-09T10:30:00.000Z" },
        ],
        periodKey: "15",
        seenState,
      })
    ).toBe(1);
  });

  it("counts only unconfirmed/unresolved inquiries across error, feedback, review, and sns_event", () => {
    const result = computeUnconfirmedInquiryCounts([
      { type: "error", status: "답변 완료" },
      { type: "error", status: "접수됨" },
      { type: "feedback", status: "확인 완료" },
      { type: "feedback", status: "접수됨" },
      { type: "review", status: "확인 완료" },
      { type: "sns_event", status: "지급 완료" },
      { type: "sns_event", status: "접수 완료" },
      { type: "refund", status: "접수됨" },
    ]);

    expect(result).toEqual({
      unresolvedError: 1,
      unconfirmedFeedback: 1,
      unconfirmedReview: 0,
      unconfirmedSnsEvent: 1,
      unresolvedAll: 3,
    });
  });
});
