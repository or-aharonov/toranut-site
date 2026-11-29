import { describe, expect, it } from "vitest";
import { islamicHolidaysForYear } from "../islamic-holidays";

describe("islamicHolidaysForYear", () => {
  const rows = islamicHolidaysForYear(2027);
  const days = (name: string) => rows.filter((r) => r.name_en === name).map((r) => r.day);

  it("finds Eid al-Fitr as three days in March 2027", () => {
    const d = days("Eid al-Fitr");
    expect(d).toHaveLength(3);
    expect(d[0]!.startsWith("2027-03")).toBe(true);
  });
  it("finds Eid al-Adha as four days in May 2027", () => {
    const d = days("Eid al-Adha");
    expect(d).toHaveLength(4);
    expect(d[0]!.startsWith("2027-05")).toBe(true);
  });
  it("returns sorted, unique, non-eve rows", () => {
    const all = rows.map((r) => r.day);
    expect([...all].sort()).toEqual(all);
    expect(new Set(all).size).toBe(all.length);
    expect(rows.every((r) => !r.is_eve)).toBe(true);
  });
  it("includes the Islamic New Year and Mawlid at most once or twice a Gregorian year", () => {
    expect(days("Islamic New Year").length).toBeLessThanOrEqual(2);
    expect(days("Mawlid al-Nabi").length).toBeLessThanOrEqual(2);
  });
});
