import { describe, expect, it } from "vitest";
import { buildCompatibilityReport, generateSajuReport } from "@/lib/saju-engine";
import type { SajuInput } from "@/lib/saju-types";

const BASE_INPUT: SajuInput = {
  name: "김달토",
  gender: "female",
  birthDate: "1996-05-14",
  calendarType: "solar",
  birthHour: "14:30",
  birthRegion: "서울",
  worry: "wealth",
  menu: "newyear2027",
};

const FIXED_DATE = new Date("2026-12-08T03:00:00Z"); // 2026-12-08 12:00 KST (화)

describe("generateSajuReport", () => {
  it("is deterministic for identical input and targetDate", () => {
    const first = generateSajuReport(BASE_INPUT, FIXED_DATE);
    const second = generateSajuReport(BASE_INPUT, FIXED_DATE);

    expect(first.id).toBe(second.id);
    expect(first.pillars).toEqual(second.pillars);
    expect(first.dominantElement).toBe(second.dominantElement);
    expect(first.weakestElement).toBe(second.weakestElement);
    expect(first.elements).toEqual(second.elements);
    expect(first.monthlyFlow).toEqual(second.monthlyFlow);
    expect(first.todayReport).toEqual(second.todayReport);
    expect(first.coreFactReport).toEqual(second.coreFactReport);
    expect(first.daeunReport).toEqual(second.daeunReport);
    expect(first.talisman).toEqual(second.talisman);

    expect(first.monthlyFlow).toHaveLength(12);
    for (let i = 0; i < first.monthlyFlow.length; i++) {
      const m = first.monthlyFlow[i];
      expect(m.month).toBe(i + 1);
      expect(m.score).toBeGreaterThanOrEqual(0);
      expect(m.score).toBeLessThanOrEqual(100);
      expect(m.tag.trim().length).toBeGreaterThan(0);
      expect(m.note.trim().length).toBeGreaterThan(0);
    }

    expect(first.todayReport).toBeDefined();
    expect(first.todayReport!.dateLabel).toBe("2026년 12월 8일 (화)");
    expect(first.todayReport!.score).toBeGreaterThanOrEqual(0);
    expect(first.todayReport!.score).toBeLessThanOrEqual(100);
  });

  it("updates todayReport across dates while keeping birth pillars and monthlyFlow invariant", () => {
    const dayOne = generateSajuReport(BASE_INPUT, FIXED_DATE);
    const dayTwo = generateSajuReport(BASE_INPUT, new Date("2026-12-09T03:00:00Z"));

    expect(dayOne.pillars).toEqual(dayTwo.pillars);
    expect(dayOne.dominantElement).toBe(dayTwo.dominantElement);
    expect(dayOne.weakestElement).toBe(dayTwo.weakestElement);
    expect(dayOne.monthlyFlow).toEqual(dayTwo.monthlyFlow);
    expect(dayOne.todayReport?.dateLabel).toBe("2026년 12월 8일 (화)");
    expect(dayTwo.todayReport?.dateLabel).toBe("2026년 12월 9일 (수)");
  });

  it("supports hour-unknown (삼주) mode with 未詳 hour pillar and complete report sections", () => {
    for (const unknownHour of ["unknown", "모름"]) {
      const report = generateSajuReport(
        { ...BASE_INPUT, birthHour: unknownHour },
        FIXED_DATE
      );

      expect(report.pillars).toHaveLength(4);
      const hourPillar = report.pillars.find((p) => p.label === "시주");
      expect(hourPillar).toBeDefined();
      expect(hourPillar!.hanja).toBe("未詳");
      expect(hourPillar!.hangul).toBe("미상");

      for (const label of ["연주", "월주", "일주"]) {
        const pillar = report.pillars.find((p) => p.label === label);
        expect(pillar).toBeDefined();
        expect(pillar!.hanja).toHaveLength(2);
        expect(pillar!.hanja).not.toBe("未詳");
      }

      expect(report.monthlyFlow).toHaveLength(12);
      expect(report.daeunReport).toBeDefined();
      expect(report.daeunReport!.goldenAge.trim().length).toBeGreaterThan(0);
      expect(report.daeunReport!.headline.trim().length).toBeGreaterThan(0);
      expect(report.daeunReport!.decades.length).toBeGreaterThan(0);
      expect(report.coreFactReport.temperament.trim().length).toBeGreaterThan(0);
      expect(report.coreFactReport.moneyLeakHabit.trim().length).toBeGreaterThan(0);
      expect(report.coreFactReport.toxicRelationWarning.trim().length).toBeGreaterThan(0);
    }
  });

  it("populates compatibility when partnerName and partnerBirthDate are provided", () => {
    const report = generateSajuReport(
      {
        ...BASE_INPUT,
        menu: "compatibility",
        partnerName: "박토끼",
        partnerBirthDate: "1995-08-20",
        partnerBirthHour: "10:00",
        partnerRelation: "연인",
      },
      FIXED_DATE
    );

    expect(report.compatibility).toBeDefined();
    const compat = report.compatibility!;
    expect(compat.partnerName).toBe("박토끼");
    expect(compat.score).toBeGreaterThanOrEqual(0);
    expect(compat.score).toBeLessThanOrEqual(100);
    expect(compat.gradeLabel.trim().length).toBeGreaterThan(0);
    expect(compat.headline.trim().length).toBeGreaterThan(0);

    expect(compat.todayCompat).toBeDefined();
    expect(compat.tomorrowCompat).toBeDefined();
    expect(compat.todayCompat!.dateLabel).toBe("12월 8일 (화)");
    expect(compat.tomorrowCompat!.dateLabel).toBe("12월 9일 (수)");
    expect(compat.todayCompat!.score).toBeGreaterThanOrEqual(0);
    expect(compat.todayCompat!.score).toBeLessThanOrEqual(100);
    expect(compat.tomorrowCompat!.score).toBeGreaterThanOrEqual(0);
    expect(compat.tomorrowCompat!.score).toBeLessThanOrEqual(100);
  });

  it("omits compatibility for non-compatibility menus when partner details are absent", () => {
    const report = generateSajuReport(BASE_INPUT, FIXED_DATE);
    expect(report.compatibility).toBeUndefined();
  });
});

describe("buildCompatibilityReport", () => {
  it("produces deterministic bounded scores and daily compatibility items across relations", () => {
    const relations = ["연인", "직장·동료", "친구", "가족", "썸·짝사랑"];
    for (const relation of relations) {
      const a = buildCompatibilityReport(
        "김달토",
        "1996-05-14",
        " 박토끼 ",
        "1995-08-20",
        "wood",
        relation,
        FIXED_DATE,
        "14:30"
      );
      const b = buildCompatibilityReport(
        "김달토",
        "1996-05-14",
        " 박토끼 ",
        "1995-08-20",
        "wood",
        relation,
        FIXED_DATE,
        "14:30"
      );

      expect(a).toEqual(b);
      expect(a.partnerName).toBe("박토끼");
      expect(a.relationLabel).toBe(relation);
      expect(a.score).toBeGreaterThanOrEqual(0);
      expect(a.score).toBeLessThanOrEqual(100);
      expect(a.todayCompat).toBeDefined();
      expect(a.tomorrowCompat).toBeDefined();
      expect(a.todayCompat!.score).toBeGreaterThanOrEqual(0);
      expect(a.todayCompat!.score).toBeLessThanOrEqual(100);
      expect(a.tomorrowCompat!.score).toBeGreaterThanOrEqual(0);
      expect(a.tomorrowCompat!.score).toBeLessThanOrEqual(100);
      expect(a.actionMissions).toHaveLength(3);
    }

    const fallbackPartner = buildCompatibilityReport(
      "김달토",
      "1996-05-14",
      "   ",
      "1995-08-20",
      "fire",
      "연인",
      FIXED_DATE,
      "unknown"
    );
    expect(fallbackPartner.partnerName).toBe("상대방");
    expect(fallbackPartner.partnerBirthHour).toBeUndefined();
  });
});
