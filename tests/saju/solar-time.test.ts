import { describe, expect, it } from "vitest";
import {
  BIRTH_REGION_OPTIONS,
  REGION_CORRECTION_MINUTES,
  applyTrueSolarTime,
  parseBirthTimeParts,
} from "@/lib/solar-time";

describe("parseBirthTimeParts", () => {
  it('returns "unknown" for unknown, Korean unknown, empty, nullish, and non-numeric values', () => {
    expect(parseBirthTimeParts("unknown")).toBe("unknown");
    expect(parseBirthTimeParts("UNKNOWN")).toBe("unknown");
    expect(parseBirthTimeParts("모름")).toBe("unknown");
    expect(parseBirthTimeParts(" 모름 ")).toBe("unknown");
    expect(parseBirthTimeParts("")).toBe("unknown");
    expect(parseBirthTimeParts("   ")).toBe("unknown");
    expect(parseBirthTimeParts(null)).toBe("unknown");
    expect(parseBirthTimeParts(undefined)).toBe("unknown");
    expect(parseBirthTimeParts("not-a-time")).toBe("unknown");
  });

  it("parses HH:mm strings and single-hour strings accurately", () => {
    expect(parseBirthTimeParts("14:05")).toEqual({ hour: 14, minute: 5 });
    expect(parseBirthTimeParts("00:15")).toEqual({ hour: 0, minute: 15 });
    expect(parseBirthTimeParts("9")).toEqual({ hour: 9, minute: 30 });
    expect(parseBirthTimeParts("0")).toEqual({ hour: 0, minute: 30 });
    expect(parseBirthTimeParts("23")).toEqual({ hour: 23, minute: 30 });
  });

  it("clamps out-of-range hour and minute values safely", () => {
    expect(parseBirthTimeParts("29:99")).toEqual({ hour: 23, minute: 59 });
    expect(parseBirthTimeParts("-3:-15")).toEqual({ hour: 0, minute: 0 });
    expect(parseBirthTimeParts("25")).toEqual({ hour: 23, minute: 30 });
    expect(parseBirthTimeParts("14:bad")).toEqual({ hour: 14, minute: 0 });
  });
});

describe("applyTrueSolarTime", () => {
  it("rolls back across midnight for Seoul (-32m) at 1996-05-14 00:15", () => {
    expect(applyTrueSolarTime(1996, 5, 14, 0, "서울", 15)).toEqual({
      year: 1996,
      month: 5,
      day: 13,
      hour: 23,
      minute: 43,
    });
  });

  it("rolls back across year boundary for Jeju (-34m) at 2000-01-01 00:10", () => {
    expect(applyTrueSolarTime(2000, 1, 1, 0, "제주", 10)).toEqual({
      year: 1999,
      month: 12,
      day: 31,
      hour: 23,
      minute: 36,
    });
  });

  it("rolls back onto leap-day Feb 29 for Seoul (-32m) at 2000-03-01 00:10", () => {
    expect(applyTrueSolarTime(2000, 3, 1, 0, "서울", 10)).toEqual({
      year: 2000,
      month: 2,
      day: 29,
      hour: 23,
      minute: 38,
    });
  });

  it("applies zero offset for 해외/기타", () => {
    expect(applyTrueSolarTime(1996, 5, 14, 0, "해외/기타", 15)).toEqual({
      year: 1996,
      month: 5,
      day: 14,
      hour: 0,
      minute: 15,
    });
  });

  it("defaults omitted, blank, or unknown regions to Seoul (-32m)", () => {
    const expected = { year: 1996, month: 5, day: 13, hour: 23, minute: 43 };
    expect(applyTrueSolarTime(1996, 5, 14, 0, undefined, 15)).toEqual(expected);
    expect(applyTrueSolarTime(1996, 5, 14, 0, "  ", 15)).toEqual(expected);
    expect(applyTrueSolarTime(1996, 5, 14, 0, "미등록지역", 15)).toEqual(expected);
  });

  it("applies Busan (-24m), trims region names, and defaults minute to 30", () => {
    expect(applyTrueSolarTime(1988, 11, 23, 23, "부산", 10)).toEqual({
      year: 1988,
      month: 11,
      day: 23,
      hour: 22,
      minute: 46,
    });
    expect(applyTrueSolarTime(1988, 11, 23, 23, " 부산 ", 10)).toEqual({
      year: 1988,
      month: 11,
      day: 23,
      hour: 22,
      minute: 46,
    });
    expect(applyTrueSolarTime(1996, 5, 14, 14, "서울")).toEqual({
      year: 1996,
      month: 5,
      day: 14,
      hour: 13,
      minute: 58,
    });
  });

  it("keeps BIRTH_REGION_OPTIONS aligned with REGION_CORRECTION_MINUTES", () => {
    for (const option of BIRTH_REGION_OPTIONS) {
      expect(REGION_CORRECTION_MINUTES[option.value]).toBe(option.offsetMin);
    }
  });
});
