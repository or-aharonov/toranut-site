import { describe, expect, it } from "vitest";
import { generateSchedule, makeRng, shiftMonth } from "../solver";
import type { Constraint, DoctorInput } from "../rules";

const names = ["Cohen", "Levi", "Mizrahi", "Peretz", "Biton", "Dahan", "Avraham", "Friedman", "Katz", "Azulay", "Malka", "Shapira", "Golan", "Barak", "Ofer", "Nir", "Tal", "Amit", "Ron", "Gal"];
const doctors = (n: number, extra: Record<string, Constraint[]> = {}): DoctorInput[] =>
  names.slice(0, n).map((name, i) => ({ id: `d${i}`, name, constraints: extra[`d${i}`] ?? [] }));

describe("makeRng / shiftMonth", () => {
  it("is deterministic and in [0, 1)", () => {
    const a = makeRng(7);
    const b = makeRng(7);
    const xs = [a(), a(), a()];
    expect(xs).toEqual([b(), b(), b()]);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });
  it("moves across year boundaries", () => {
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2027-12", 1)).toBe("2028-01");
  });
});

describe("generateSchedule", () => {
  const constraints = {
    d0: [{ kind: "pto" as const, date_from: "2027-01-10", date_to: "2027-01-16" }],
    d1: [{ kind: "clinic_day" as const, weekday: 2 }],
    d2: [{ kind: "avoid_weekday" as const, weekday: 4 }],
    d3: [{ kind: "prefer_weekend" as const }],
  };

  it("builds a valid, fair January for 20 doctors with constraints", () => {
    const r = generateSchedule({ month: "2027-01", doctors: doctors(20, constraints), seed: 42, iterations: 1500 });
    expect(r.assignments).toHaveLength(31);
    expect(r.friday).toHaveLength(5);
    expect(r.validation.hardCount).toBe(0);
    expect(r.feasible).toBe(true);
    expect(r.fairness.fairness).toBeGreaterThan(85);
    for (const f of r.friday) expect(f.doctorIds).toHaveLength(2);
  });

  it("is deterministic for a seed and differs across seeds", () => {
    const run = (seed: number) => generateSchedule({ month: "2027-01", doctors: doctors(12), seed, iterations: 300 }).assignments.map((a) => a.doctorId).join(",");
    expect(run(5)).toBe(run(5));
    expect(run(5)).not.toBe(run(6));
  });

  it("keeps locked duties exactly as given", () => {
    const r = generateSchedule({
      month: "2027-01",
      doctors: doctors(10),
      locked: [{ date: "2027-01-14", doctorId: "d3" }, { date: "2027-01-20", doctorId: "d4" }],
      seed: 3,
      iterations: 400,
    });
    expect(r.assignments.find((a) => a.date === "2027-01-14")!.doctorId).toBe("d3");
    expect(r.assignments.find((a) => a.date === "2027-01-20")!.doctorId).toBe("d4");
    expect(r.validation.hardCount).toBe(0);
  });

  it("ignores locked duties for unknown doctors or other months", () => {
    const r = generateSchedule({
      month: "2027-01",
      doctors: doctors(8),
      locked: [{ date: "2027-01-14", doctorId: "ghost" }, { date: "2027-02-01", doctorId: "d1" }],
      seed: 1,
      iterations: 0,
    });
    expect(r.assignments).toHaveLength(31);
    expect(r.assignments.some((a) => a.doctorId === "ghost")).toBe(false);
  });

  it("respects duties just outside the month", () => {
    const r = generateSchedule({
      month: "2027-01",
      doctors: doctors(8),
      neighbors: [{ date: "2026-12-31", doctorId: "d0" }, { date: "2027-02-01", doctorId: "d1" }],
      seed: 9,
      iterations: 200,
    });
    expect(r.assignments.find((a) => a.date === "2027-01-01")!.doctorId).not.toBe("d0");
    expect(r.assignments.find((a) => a.date === "2027-01-31")!.doctorId).not.toBe("d1");
    expect(r.validation.hardCount).toBe(0);
  });

  it("works without the improvement phase", () => {
    const r = generateSchedule({ month: "2027-02", doctors: doctors(10), seed: 2, iterations: 0 });
    expect(r.assignments).toHaveLength(28);
    expect(r.feasible).toBe(true);
  });

  it("still returns a complete schedule and reports violations when it cannot satisfy the rules", () => {
    const r = generateSchedule({ month: "2027-01", doctors: doctors(1), seed: 1, iterations: 50 });
    expect(r.assignments).toHaveLength(31);
    expect(r.feasible).toBe(false);
    expect(r.validation.violations.some((v) => v.rule === "H2")).toBe(true);
  });

  it("handles an empty doctor list", () => {
    const r = generateSchedule({ month: "2027-01", doctors: [], seed: 1, iterations: 10 });
    expect(r.assignments).toEqual([]);
    expect(r.feasible).toBe(false);
  });

  it("falls back to a greedy schedule when the search cannot finish", () => {
    // Everyone is on leave every day: no placement is hard-free, so the DFS fails and the fallback fills the month.
    const leave = (id: string) => [{ kind: "pto" as const, date_from: "2027-01-01", date_to: "2027-02-05" }].map((c) => ({ ...c, id }));
    const docs: DoctorInput[] = [0, 1, 2].map((i) => ({ id: `d${i}`, name: `D${i}`, constraints: leave(`d${i}`) }));
    const r = generateSchedule({ month: "2027-01", doctors: docs, seed: 1, iterations: 0 });
    expect(r.assignments).toHaveLength(31);
    expect(r.feasible).toBe(false);
  });
});
