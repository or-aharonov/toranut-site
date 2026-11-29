import { describe, expect, it } from "vitest";
import { COMP_USE_DAYS, SHIFT_HOURS, isCompUseDay, isWeekend } from "../constants";

describe("domain constants", () => {
  it("shifts are 26 hours", () => {
    expect(SHIFT_HOURS).toBe(26);
  });

  it("Friday and Saturday are the weekend", () => {
    expect([0, 1, 2, 3, 4, 5, 6].filter(isWeekend)).toEqual([5, 6]);
  });

  it("comp days can be taken Sunday to Thursday only", () => {
    expect([...COMP_USE_DAYS]).toEqual([0, 1, 2, 3, 4]);
    expect(isCompUseDay(4)).toBe(true);
    expect(isCompUseDay(5)).toBe(false);
    expect(isCompUseDay(6)).toBe(false);
  });
});
