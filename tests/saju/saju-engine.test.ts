import { describe, expect, it } from "vitest";
import { buildCompatibilityReport, generateSajuReport } from "@/lib/saju-engine";
import { withParticle } from "@/lib/korean";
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

  it("uses day-master element instead of dominant 8-char element and differentiates A->B vs B->A perspectives", () => {
    // 甲(목) 일간이지만 원국 내 금(金)이 최다인 날짜와 화(火) 일간 날짜를 탐색해 검증
    let woodDayMasterWithMetalDominantDate = "";
    let fireDayMasterDate = "";
    for (let day = 1; day <= 31; day++) {
      const birthDate = `1988-09-${String(day).padStart(2, "0")}`;
      const sample = generateSajuReport(
        {
          ...BASE_INPUT,
          name: "김갑수",
          gender: "male",
          birthDate,
          birthHour: "16:00",
          menu: "lifetime",
        },
        FIXED_DATE
      );
      if (
        sample.dayMasterHanja === "甲" &&
        sample.dominantElement === "metal" &&
        !woodDayMasterWithMetalDominantDate
      ) {
        woodDayMasterWithMetalDominantDate = birthDate;
      }
      if (
        (sample.dayMasterHanja === "丙" || sample.dayMasterHanja === "丁") &&
        !fireDayMasterDate
      ) {
        fireDayMasterDate = birthDate;
      }
    }

    expect(woodDayMasterWithMetalDominantDate).not.toBe("");
    expect(fireDayMasterDate).not.toBe("");

    const husbandView = generateSajuReport(
      {
        ...BASE_INPUT,
        name: "김갑수",
        gender: "male",
        birthDate: woodDayMasterWithMetalDominantDate,
        birthHour: "16:00",
        menu: "compatibility",
        partnerName: "김수연",
        partnerBirthDate: fireDayMasterDate,
        partnerRelation: "연인",
      },
      FIXED_DATE
    );
    const wifeView = generateSajuReport(
      {
        ...BASE_INPUT,
        name: "김수연",
        gender: "female",
        birthDate: fireDayMasterDate,
        birthHour: "unknown",
        menu: "compatibility",
        partnerName: "김갑수",
        partnerBirthDate: woodDayMasterWithMetalDominantDate,
        partnerRelation: "연인",
      },
      FIXED_DATE
    );

    // 본원(일간) 오행 기준 일관성: 甲 일간은 금(金) 최다여도 목(木) 기운으로 표기
    expect(husbandView.dominantElement).toBe("metal");
    expect(husbandView.compatibility?.userElementKo).toBe("목(木)");
    expect(husbandView.compatibility?.partnerElementKo).toBe("화(火)");
    expect(husbandView.compatibility?.dynamicRole).toContain("목(木)");
    expect(husbandView.compatibility?.dynamicRole).not.toContain("금(金)");

    // 배우자 시점(화 -> 목)에서는 본인/상대 오행이 정확히 반전되고 점수는 일관성 유지
    expect(wifeView.compatibility?.userElementKo).toBe("화(火)");
    expect(wifeView.compatibility?.partnerElementKo).toBe("목(木)");
    expect(husbandView.compatibility?.score).toBe(wifeView.compatibility?.score);

    // A->B 와 B->A 의 본문·미션·대화 치트키가 서로 다른 시점으로 생성됨
    expect(husbandView.compatibility?.headline).not.toBe(wifeView.compatibility?.headline);
    expect(husbandView.compatibility?.dynamicRole).not.toBe(wifeView.compatibility?.dynamicRole);
    expect(husbandView.compatibility?.conflictPoint).not.toBe(wifeView.compatibility?.conflictPoint);
    expect(husbandView.compatibility?.solutionTip).not.toBe(wifeView.compatibility?.solutionTip);
    expect(husbandView.compatibility?.actionMissions?.[0]?.title).not.toBe(
      wifeView.compatibility?.actionMissions?.[0]?.title
    );
    expect(husbandView.compatibility?.cheatKeys?.charmLine).not.toBe(
      wifeView.compatibility?.cheatKeys?.charmLine
    );
    expect(husbandView.compatibility?.cheatKeys?.reconcileSignal).not.toBe(
      wifeView.compatibility?.cheatKeys?.reconcileSignal
    );
  });
});

describe("Full-audit Saju & Korean particle regression suite", () => {
  it("handles lunar day-30 dates safely without throwing and applies true solar time after lunar->solar conversion", () => {
    const lunar30 = generateSajuReport(
      {
        ...BASE_INPUT,
        birthDate: "1996-02-30",
        calendarType: "lunar",
        birthHour: "12:00",
        menu: "lifetime",
      },
      FIXED_DATE
    );
    expect(lunar30.pillars).toHaveLength(4);
    expect(lunar30.dayMasterHanja).toHaveLength(1);

    const lunarMidnight = generateSajuReport(
      {
        ...BASE_INPUT,
        birthDate: "1995-03-01",
        calendarType: "lunar",
        birthHour: "00:15",
        birthRegion: "서울",
        menu: "lifetime",
      },
      FIXED_DATE
    );
    const lunarNoon = generateSajuReport(
      {
        ...BASE_INPUT,
        birthDate: "1995-03-01",
        calendarType: "lunar",
        birthHour: "12:00",
        birthRegion: "서울",
        menu: "lifetime",
      },
      FIXED_DATE
    );
    // 00:15 서울(-32분 진태양시)은 전날 23:43 → 일주가 정오와 달라야 함
    const midnightDay = lunarMidnight.pillars.find((p) => p.label === "일주")?.hanja;
    const noonDay = lunarNoon.pillars.find((p) => p.label === "일주")?.hanja;
    expect(midnightDay).toBeDefined();
    expect(midnightDay).not.toBe(noonDay);
  });

  it("does not shift day pillar across regions when 12-shijin code '0' (자시) is selected", () => {
    const seoul = generateSajuReport(
      { ...BASE_INPUT, birthHour: "0", birthRegion: "서울", menu: "lifetime" },
      FIXED_DATE
    );
    const busan = generateSajuReport(
      { ...BASE_INPUT, birthHour: "0", birthRegion: "부산", menu: "lifetime" },
      FIXED_DATE
    );
    expect(seoul.pillars.find((p) => p.label === "일주")?.hanja).toBe(
      busan.pillars.find((p) => p.label === "일주")?.hanja
    );
  });

  it("computes real non-duplicate 5-decade daeun, real 3-year yeonun, and 60-day taekil", () => {
    const daeun = generateSajuReport({ ...BASE_INPUT, menu: "daeun" }, FIXED_DATE);
    expect(daeun.daeunReport).toBeDefined();
    expect(daeun.daeunReport!.decades).toHaveLength(5);
    const ganZhis = new Set(daeun.daeunReport!.decades.map((d) => d.ganZhi));
    expect(ganZhis.size).toBe(5);
    expect(daeun.oneLineFact).toContain(daeun.daeunReport!.goldenAge);

    const yeonun = generateSajuReport({ ...BASE_INPUT, menu: "yeonun" }, FIXED_DATE);
    expect(yeonun.yeonunReport?.years.map((y) => y.year)).toEqual([2026, 2027, 2028]);
    expect(yeonun.yeonunReport?.years.map((y) => y.ganZhi)).toEqual([
      "병오(丙午)",
      "정미(丁未)",
      "무신(戊申)",
    ]);

    const taekil = generateSajuReport({ ...BASE_INPUT, menu: "taekil" }, FIXED_DATE);
    expect(taekil.taekilReport?.recommendedDates).toHaveLength(3);
    const taekilReasons = new Set(
      taekil.taekilReport?.recommendedDates.map((d) => d.reason)
    );
    expect(taekilReasons.size).toBe(3);
  });

  it("keeps tomorrow compatibility consistent with next day's today compatibility", () => {
    const day1 = generateSajuReport(
      {
        ...BASE_INPUT,
        menu: "compatibility",
        partnerName: "박토끼",
        partnerBirthDate: "1995-08-20",
        partnerRelation: "연인",
      },
      new Date("2026-12-08T03:00:00Z")
    );
    const day2 = generateSajuReport(
      {
        ...BASE_INPUT,
        menu: "compatibility",
        partnerName: "박토끼",
        partnerBirthDate: "1995-08-20",
        partnerRelation: "연인",
      },
      new Date("2026-12-09T03:00:00Z")
    );
    expect(day1.compatibility?.tomorrowCompat?.score).toBe(
      day2.compatibility?.todayCompat?.score
    );
    expect(day1.compatibility?.tomorrowCompat?.keyword).toBe(
      day2.compatibility?.todayCompat?.keyword
    );
  });

  it("never tags the danger month as positive windfall and selects particles accurately across annotations", () => {
    const report = generateSajuReport(BASE_INPUT, FIXED_DATE);
    const dangerMonthNum = parseInt(report.criticalMistake2027.dangerMonth, 10);
    const dangerEntry = report.monthlyFlow.find((m) => m.month === dangerMonthNum);
    expect(dangerEntry?.tag).not.toBe("횡재수 도래");

    expect(withParticle("목(木)", "과/와")).toBe("목(木)과");
    expect(withParticle("화(火)", "과/와")).toBe("화(火)와");
    expect(withParticle("물(수)", "을/를")).toBe("물(수)을");
    expect(withParticle("'성과급'", "은/는")).toBe("'성과급'은");
  });
});
