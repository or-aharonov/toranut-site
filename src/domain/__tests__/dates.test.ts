import { describe, expect, it } from "vitest";
import { addDays, dayOfWeek, eachDayOfMonth } from "../dates";

describe("dates", () => {
  it("weekday and offsets", () => {
    expect(dayOfWeek("2027-01-03")).toBe(0);
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("lists every day of a month, including leap February", () => {
    expect(eachDayOfMonth("2027-02")).toHaveLength(28);
    expect(eachDayOfMonth("2028-02")).toHaveLength(29);
    expect(eachDayOfMonth("2027-01")[30]).toBe("2027-01-31");
  });
});
