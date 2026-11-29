import { describe, expect, it } from "vitest";
import { DEFAULT_WEIGHTS, excess, fairness } from "../scoring";

describe("excess", () => {
  it("is zero for the most even whole-number split, even when not divisible", () => {
    expect(excess([])).toBe(0);
    expect(excess([2, 2, 2])).toBe(0);
    expect(excess([2, 2, 1])).toBeLessThan(1e-9); // 5 over 3: best possible
    expect(excess([3, 1, 1])).toBeGreaterThan(1);
  });
});

describe("fairness", () => {
  const even = { a: { duties: 2, weekendDuties: 1, fridayOffice: 1 }, b: { duties: 2, weekendDuties: 1, fridayOffice: 1 } };
  it("scores a perfectly even schedule 100", () => {
    expect(fairness(even, ["a", "b"]).fairness).toBe(100);
  });
  it("penalises imbalance and fills in doctors with no duties", () => {
    const skew = { a: { duties: 4, weekendDuties: 2, fridayOffice: 2 } };
    const r = fairness(skew, ["a", "b"]);
    expect(r.fairness).toBeLessThan(80);
    expect(r.perDoctor.b).toEqual({ duties: 0, weekendDuties: 0, fridayOffice: 0 });
  });
  it("honours custom weights, including all-zero", () => {
    const skew = { a: { duties: 4, weekendDuties: 0, fridayOffice: 0 } };
    const dutiesOnly = fairness(skew, ["a", "b"], { duties: 1, weekend: 0, fridayOffice: 0 });
    const weekendOnly = fairness(skew, ["a", "b"], { duties: 0, weekend: 1, fridayOffice: 0 });
    expect(dutiesOnly.fairness).toBeLessThan(weekendOnly.fairness);
    expect(fairness(skew, ["a", "b"], { duties: 0, weekend: 0, fridayOffice: 0 }).fairness).toBe(100);
    expect(DEFAULT_WEIGHTS.duties + DEFAULT_WEIGHTS.weekend + DEFAULT_WEIGHTS.fridayOffice).toBe(1);
  });
});
