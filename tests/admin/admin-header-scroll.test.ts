import { describe, expect, it } from "vitest";
import {
  computeAdminHeaderMinimized,
  computeCenteredTabScrollLeft,
} from "@/lib/admin-header-scroll";

describe("Admin header scroll minimization helpers", () => {
  it("stays expanded at the top of the page and while the full header is still visible", () => {
    expect(
      computeAdminHeaderMinimized({
        scrollY: 0,
        headerBottom: 330,
        isCurrentlyMinimized: false,
      })
    ).toBe(false);

    expect(
      computeAdminHeaderMinimized({
        scrollY: 160,
        headerBottom: 170,
        isCurrentlyMinimized: false,
      })
    ).toBe(false);

    expect(
      computeAdminHeaderMinimized({
        scrollY: 310,
        headerBottom: 20,
        isCurrentlyMinimized: false,
      })
    ).toBe(false);
  });

  it("activates minimized mode once the full header scrolls out of view", () => {
    expect(
      computeAdminHeaderMinimized({
        scrollY: 325,
        headerBottom: 5,
        isCurrentlyMinimized: false,
      })
    ).toBe(true);

    expect(
      computeAdminHeaderMinimized({
        scrollY: 140,
        headerBottom: -5,
        isCurrentlyMinimized: false,
      })
    ).toBe(true);
  });

  it("applies hysteresis when scrolling back up to prevent boundary flickering", () => {
    // Still inside hysteresis band (<= 36px) -> stays minimized
    expect(
      computeAdminHeaderMinimized({
        scrollY: 305,
        headerBottom: 25,
        isCurrentlyMinimized: true,
      })
    ).toBe(true);

    expect(
      computeAdminHeaderMinimized({
        scrollY: 294,
        headerBottom: 36,
        isCurrentlyMinimized: true,
      })
    ).toBe(true);

    // Past hysteresis band (> 36px) -> restores full header
    expect(
      computeAdminHeaderMinimized({
        scrollY: 290,
        headerBottom: 40,
        isCurrentlyMinimized: true,
      })
    ).toBe(false);
  });

  it("always resets to expanded near scrollY = 0 even if headerBottom is stale", () => {
    expect(
      computeAdminHeaderMinimized({
        scrollY: 0,
        headerBottom: 0,
        isCurrentlyMinimized: true,
      })
    ).toBe(false);

    expect(
      computeAdminHeaderMinimized({
        scrollY: 6,
        headerBottom: -10,
        isCurrentlyMinimized: true,
      })
    ).toBe(false);
  });

  it("handles non-finite values safely", () => {
    expect(
      computeAdminHeaderMinimized({
        scrollY: Number.NaN,
        headerBottom: -100,
        isCurrentlyMinimized: false,
      })
    ).toBe(false);

    expect(
      computeAdminHeaderMinimized({
        scrollY: 500,
        headerBottom: Number.POSITIVE_INFINITY,
        isCurrentlyMinimized: true,
      })
    ).toBe(false);
  });

  it("centers active tab horizontally inside the minimized tab bar and clamps bounds", () => {
    // Middle tab -> centered
    expect(
      computeCenteredTabScrollLeft({
        tabOffsetLeft: 320,
        tabWidth: 100,
        containerWidth: 240,
        containerScrollWidth: 900,
      })
    ).toBe(250);

    // First tab -> clamped to 0
    expect(
      computeCenteredTabScrollLeft({
        tabOffsetLeft: 0,
        tabWidth: 120,
        containerWidth: 240,
        containerScrollWidth: 900,
      })
    ).toBe(0);

    // Last tab -> clamped to maxScroll (900 - 240 = 660)
    expect(
      computeCenteredTabScrollLeft({
        tabOffsetLeft: 780,
        tabWidth: 120,
        containerWidth: 240,
        containerScrollWidth: 900,
      })
    ).toBe(660);

    // Desktop where all tabs fit without scrolling -> 0
    expect(
      computeCenteredTabScrollLeft({
        tabOffsetLeft: 400,
        tabWidth: 100,
        containerWidth: 1000,
        containerScrollWidth: 880,
      })
    ).toBe(0);
  });
});
