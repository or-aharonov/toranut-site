import { describe, expect, it } from "vitest";
import { diffSchedules } from "../diff";

describe("diffSchedules", () => {
  it("reports only days that differ", () => {
    const a = { assignments: [{ date: "2027-01-01", doctorId: "a" }, { date: "2027-01-03", doctorId: "b" }], friday: [{ date: "2027-01-01", doctorIds: ["a", "c"] }] };
    const b = { assignments: [{ date: "2027-01-01", doctorId: "a" }, { date: "2027-01-03", doctorId: "c" }], friday: [{ date: "2027-01-01", doctorIds: ["c", "a"] }] };
    expect(diffSchedules(a, b)).toEqual([{ date: "2027-01-03", duty: { from: "b", to: "c" }, office: null }]);
  });
  it("handles missing days and office changes", () => {
    const a = { assignments: [{ date: "2027-01-02", doctorId: "a" }], friday: [{ date: "2027-01-01", doctorIds: ["a", "b"] }] };
    const b = { assignments: [], friday: [{ date: "2027-01-01", doctorIds: ["a", "d"] }] };
    expect(diffSchedules(a, b)).toEqual([
      { date: "2027-01-01", duty: null, office: { from: ["a", "b"], to: ["a", "d"] } },
      { date: "2027-01-02", duty: { from: "a", to: null }, office: null },
    ]);
  });
  it("is empty for identical schedules", () => {
    const s = { assignments: [{ date: "2027-01-01", doctorId: "a" }], friday: [] };
    expect(diffSchedules(s, s)).toEqual([]);
  });
});
