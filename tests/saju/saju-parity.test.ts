import { describe, expect, it } from "vitest";
import { calculateDetailedSaju, normalizeTheme } from "@/lib/sajuCalculator";
import { generateSajuReport, previewFourPillars } from "@/lib/saju-engine";
import type { CalendarType, SajuInput } from "@/lib/saju-types";

interface ParityCase {
  label: string;
  birthDate: string;
  calendarType: CalendarType;
  birthTime: string;
  birthRegion?: string;
  expectUnknownHour?: boolean;
}

const PARITY_CASES: ParityCase[] = [
  {
    label: "solar Seoul daytime (1996-05-14 14:30)",
    birthDate: "1996-05-14",
    calendarType: "solar",
    birthTime: "14:30",
    birthRegion: "서울",
  },
  {
    label: "solar Seoul cross-midnight (1996-05-14 00:15)",
    birthDate: "1996-05-14",
    calendarType: "solar",
    birthTime: "00:15",
    birthRegion: "서울",
  },
  {
    label: "solar Busan -24m boundary (1988-11-23 23:10)",
    birthDate: "1988-11-23",
    calendarType: "solar",
    birthTime: "23:10",
    birthRegion: "부산",
  },
  {
    label: "lunar Seoul morning (1992-08-15 09:00)",
    birthDate: "1992-08-15",
    calendarType: "lunar",
    birthTime: "09:00",
    birthRegion: "서울",
  },
  {
    label: 'unknown birth hour ("unknown")',
    birthDate: "1996-05-14",
    calendarType: "solar",
    birthTime: "unknown",
    birthRegion: "서울",
    expectUnknownHour: true,
  },
  {
    label: 'Korean unknown birth hour ("모름")',
    birthDate: "1996-05-14",
    calendarType: "solar",
    birthTime: "모름",
    birthRegion: "서울",
    expectUnknownHour: true,
  },
  {
    label: 'empty birth hour ("")',
    birthDate: "1996-05-14",
    calendarType: "solar",
    birthTime: "",
    birthRegion: "서울",
    expectUnknownHour: true,
  },
];

function extractCalculatorPillars(pillarsText: string): {
  year: string;
  month: string;
  day: string;
  hour: string;
} {
  const unknownMatch = pillarsText.match(
    /^[^\s()]+\(([^()]+)\)년 [^\s()]+\(([^()]+)\)월 [^\s()]+\(([^()]+)\)일 \(시주 미상\)$/
  );
  if (unknownMatch) {
    return {
      year: unknownMatch[1],
      month: unknownMatch[2],
      day: unknownMatch[3],
      hour: "未詳",
    };
  }

  const fullMatch = pillarsText.match(
    /^[^\s()]+\(([^()]+)\)년 [^\s()]+\(([^()]+)\)월 [^\s()]+\(([^()]+)\)일 [^\s()]+\(([^()]+)\)시$/
  );
  if (!fullMatch) {
    throw new Error(`Unexpected calculator pillars format: ${pillarsText}`);
  }
  return {
    year: fullMatch[1],
    month: fullMatch[2],
    day: fullMatch[3],
    hour: fullMatch[4],
  };
}

function makeReportInput(c: ParityCase): SajuInput {
  return {
    name: "테스터",
    gender: "female",
    birthDate: c.birthDate,
    calendarType: c.calendarType,
    birthHour: c.birthTime,
    birthRegion: c.birthRegion,
    worry: "wealth",
    menu: "newyear2027",
  };
}

describe("cross-engine Saju calculation parity", () => {
  it.each(PARITY_CASES)(
    "matches 1:1 Hanja pillars between calculateDetailedSaju and previewFourPillars for $label",
    (c) => {
      const calcResult = calculateDetailedSaju({
        name: "테스터",
        gender: "female",
        birthDate: c.birthDate,
        calendarType: c.calendarType,
        birthTime: c.birthTime,
        birthRegion: c.birthRegion,
      });
      const preview = previewFourPillars(
        c.birthDate,
        c.calendarType,
        c.birthTime,
        c.birthRegion
      );
      const report = generateSajuReport(
        makeReportInput(c),
        new Date("2026-12-08T03:00:00Z")
      );

      const calcPillars = extractCalculatorPillars(calcResult.saju_summary.pillars);
      const previewHanjas = preview.map((p) => p.hanja);
      const previewByLabel = Object.fromEntries(preview.map((p) => [p.label, p.hanja]));

      expect(previewHanjas).toHaveLength(4);
      expect(previewByLabel["연주"]).toBe(calcPillars.year);
      expect(previewByLabel["월주"]).toBe(calcPillars.month);
      expect(previewByLabel["일주"]).toBe(calcPillars.day);
      expect(previewByLabel["시주"]).toBe(calcPillars.hour);

      expect(previewHanjas).toEqual([
        calcPillars.hour,
        calcPillars.day,
        calcPillars.month,
        calcPillars.year,
      ]);
      expect(report.pillars.map((p) => p.hanja)).toEqual(previewHanjas);
      expect(report.dayMasterHanja + (report.dayBranchHanja ?? "")).toBe(calcPillars.day);

      if (c.expectUnknownHour) {
        expect(calcPillars.hour).toBe("未詳");
        expect(previewByLabel["시주"]).toBe("未詳");
      } else {
        expect(calcPillars.hour).not.toBe("未詳");
        expect(calcPillars.hour).toHaveLength(2);
      }
    }
  );

  it("reflects true-solar-time midnight and hour boundaries in pillars", () => {
    // 1996-05-14 00:15 Seoul (-32m) -> 1996-05-13 23:43 (crosses midnight back to 05-13)
    const seoulMidnight = previewFourPillars("1996-05-14", "solar", "00:15", "서울").map(
      (p) => p.hanja
    );
    const prevDayLateEquivalent = previewFourPillars(
      "1996-05-13",
      "solar",
      "23:43",
      "해외/기타"
    ).map((p) => p.hanja);
    const sameWallClockNoOffset = previewFourPillars(
      "1996-05-14",
      "solar",
      "00:15",
      "해외/기타"
    ).map((p) => p.hanja);

    expect(seoulMidnight).toEqual(prevDayLateEquivalent);
    expect(seoulMidnight).not.toEqual(sameWallClockNoOffset);

    // 1988-11-23 23:10 Busan (-24m) -> 22:46 (亥시), whereas no-offset 23:10 is 子시
    const busanLate = previewFourPillars("1988-11-23", "solar", "23:10", "부산").map(
      (p) => p.hanja
    );
    const noOffsetLate = previewFourPillars(
      "1988-11-23",
      "solar",
      "23:10",
      "해외/기타"
    ).map((p) => p.hanja);
    expect(busanLate[0]).not.toBe(noOffsetLate[0]);
  });

  it.each(PARITY_CASES)(
    "sums five elements to 100 and matches distributions in both engines for $label",
    (c) => {
      const calcResult = calculateDetailedSaju({
        name: "테스터",
        gender: "female",
        birthDate: c.birthDate,
        calendarType: c.calendarType,
        birthTime: c.birthTime,
        birthRegion: c.birthRegion,
      });
      const report = generateSajuReport(
        makeReportInput(c),
        new Date("2026-12-08T03:00:00Z")
      );

      const r = calcResult.saju_summary.five_elements_ratio;
      const calcSum = r.wood + r.fire + r.earth + r.metal + r.water;
      const engineSum = report.elements.reduce((s, e) => s + e.percentage, 0);

      expect(calcSum).toBe(100);
      expect(engineSum).toBe(100);

      const engineByKey = Object.fromEntries(
        report.elements.map((e) => [e.key, e.percentage])
      );
      expect(engineByKey).toEqual(r);
      expect(report.dominantElement).toBe(calcResult.dominantKey);
      expect(report.weakestElement).toBe(calcResult.missingKey);
    }
  );
});

describe("normalizeTheme", () => {
  it("normalizes documented theme aliases and falls back to 2027_newyear", () => {
    expect(normalizeTheme("newyear2027")).toBe("2027_newyear");
    expect(normalizeTheme("2027_newyear")).toBe("2027_newyear");
    expect(normalizeTheme("compatibility")).toBe("love_match");
    expect(normalizeTheme("love_match")).toBe("love_match");
    expect(normalizeTheme("lifetime")).toBe("lifetime_fact");
    expect(normalizeTheme("wealth")).toBe("wealth_career");
    expect(normalizeTheme("today")).toBe("today");
    expect(normalizeTheme("health")).toBe("health");
    expect(normalizeTheme("invalid")).toBe("2027_newyear");
    expect(normalizeTheme(undefined)).toBe("2027_newyear");
  });
});

describe("malformed and out-of-range birthDate resilience", () => {
  const malformedInputs: Array<{
    label: string;
    birthDate: string;
    calendarType: CalendarType;
    birthTime: string;
  }> = [
    {
      label: "out-of-range Feb 31 in 1800 with daytime hour",
      birthDate: "1800-02-31",
      calendarType: "solar",
      birthTime: "12:00",
    },
    {
      label: "out-of-range Feb 31 in 1800 with unknown hour (triggers catch fallback)",
      birthDate: "1800-02-31",
      calendarType: "solar",
      birthTime: "unknown",
    },
    {
      label: "out-of-range Feb 31 in 1800 lunar",
      birthDate: "1800-02-31",
      calendarType: "lunar",
      birthTime: "09:00",
    },
    {
      label: 'non-date string "not-a-date"',
      birthDate: "not-a-date",
      calendarType: "solar",
      birthTime: "14:30",
    },
    {
      label: "empty birthDate string",
      birthDate: "",
      calendarType: "solar",
      birthTime: "unknown",
    },
  ];

  it.each(malformedInputs)(
    "does not throw and produces valid 4-pillar + 100%-sum outputs for $label",
    (m) => {
      const calcResult = calculateDetailedSaju({
        name: "예외테스트",
        gender: "male",
        birthDate: m.birthDate,
        calendarType: m.calendarType,
        birthTime: m.birthTime,
        birthRegion: "서울",
      });
      const report = generateSajuReport(
        {
          name: "예외테스트",
          gender: "male",
          birthDate: m.birthDate,
          calendarType: m.calendarType,
          birthHour: m.birthTime,
          birthRegion: "서울",
          worry: "career",
          menu: "lifetime",
        },
        new Date("2026-12-08T03:00:00Z")
      );

      expect(() => extractCalculatorPillars(calcResult.saju_summary.pillars)).not.toThrow();
      expect(report.pillars).toHaveLength(4);
      for (const pillar of report.pillars) {
        expect(pillar.hanja.length).toBeGreaterThanOrEqual(2);
      }

      const r = calcResult.saju_summary.five_elements_ratio;
      expect(r.wood + r.fire + r.earth + r.metal + r.water).toBe(100);
      expect(report.elements.reduce((s, e) => s + e.percentage, 0)).toBe(100);
    }
  );
});
