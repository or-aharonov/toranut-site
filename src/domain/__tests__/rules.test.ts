import { describe, expect, it } from "vitest";
import {
  type Assignment,
  type Constraint,
  type DoctorInput,
  type FridayOfficeRow,
  checkDuty,
  checkFridayOffice,
  checkPlacement,
  clinicWeekday,
  deriveCompDays,
  isOnLeave,
  validateSchedule,
} from "../rules";
import { eachDayOfMonth } from "../dates";

const doc = (id: string, constraints: Constraint[] = []): DoctorInput => ({ id, name: id.toUpperCase(), constraints });
const rules = (vs: { rule: string }[]) => vs.map((x) => x.rule).sort();

// January 2027: Fri = 1, 8, 15, 22, 29; Sat = 2, 9, 16, 23, 30; Thu = 7, 14, 21, 28.
describe("isOnLeave / clinicWeekday", () => {
  const d = doc("a", [
    { kind: "pto", date_from: "2027-01-10", date_to: "2027-01-12" },
    { kind: "day_off", date_from: "2027-01-20", date_to: "2027-01-20", status: "pending" },
    { kind: "pto", date_from: null, date_to: null },
    { kind: "clinic_day", weekday: 2 },
  ]);
  it("covers inclusive ranges and ignores pending or incomplete constraints", () => {
    expect(isOnLeave(d, "2027-01-10")).toBe(true);
    expect(isOnLeave(d, "2027-01-12")).toBe(true);
    expect(isOnLeave(d, "2027-01-13")).toBe(false);
    expect(isOnLeave(d, "2027-01-20")).toBe(false);
  });
  it("returns the clinic weekday or null", () => {
    expect(clinicWeekday(d)).toBe(2);
    expect(clinicWeekday(doc("b"))).toBeNull();
  });
});

describe("checkDuty", () => {
  it("H2: consecutive days, both directions", () => {
    const a = doc("a");
    expect(rules(checkDuty(a, "2027-01-05", new Set(["2027-01-04"]), 1))).toEqual(["H2"]);
    expect(rules(checkDuty(a, "2027-01-05", new Set(["2027-01-06"]), 1))).toEqual(["H2"]);
    expect(checkDuty(a, "2027-01-05", new Set(["2027-01-07"]), 1)).toEqual([]);
  });
  it("H3 and H4: leave on the start day and on the end day", () => {
    const a = doc("a", [{ kind: "pto", date_from: "2027-01-10", date_to: "2027-01-10" }]);
    expect(rules(checkDuty(a, "2027-01-10", new Set(), 1))).toEqual(["H3"]);
    expect(rules(checkDuty(a, "2027-01-09", new Set(), 1))).toEqual(["H4"]);
    expect(checkDuty(a, "2027-01-08", new Set(), 1)).toEqual([]);
  });
  it("H7: no duty the day before the clinic day, clinic day itself is fine", () => {
    const a = doc("a", [{ kind: "clinic_day", weekday: 2 }]); // Tuesday
    expect(rules(checkDuty(a, "2027-01-04", new Set(), 1))).toEqual(["H7"]); // Monday
    expect(checkDuty(a, "2027-01-05", new Set(), 1)).toEqual([]); // Tuesday
  });
  it("H5: monthly cap", () => {
    const a = doc("a", [{ kind: "max_shifts_month", max_value: 2 }]);
    expect(checkDuty(a, "2027-01-05", new Set(), 2)).toEqual([]);
    expect(rules(checkDuty(a, "2027-01-05", new Set(), 3))).toEqual(["H5"]);
    expect(checkDuty(doc("b", [{ kind: "max_shifts_month", max_value: null }]), "2027-01-05", new Set(), 9)).toEqual([]);
  });
  it("S1 is soft", () => {
    const a = doc("a", [{ kind: "avoid_weekday", weekday: 2 }]);
    const out = checkDuty(a, "2027-01-05", new Set(), 1);
    expect(rules(out)).toEqual(["S1"]);
    expect(out[0]!.severity).toBe("soft");
    expect(checkDuty(doc("b", [{ kind: "avoid_weekday", weekday: null }]), "2027-01-05", new Set(), 1)).toEqual([]);
  });
  it("rejected constraints are ignored", () => {
    const a = doc("a", [{ kind: "clinic_day", weekday: 2, status: "rejected" }]);
    expect(checkDuty(a, "2027-01-04", new Set(), 1)).toEqual([]);
  });
});

describe("checkPlacement", () => {
  const a = doc("a", [{ kind: "max_shifts_month", max_value: 1 }]);
  it("uses the doctor's other duties, including neighbouring months", () => {
    const assignments: Assignment[] = [
      { date: "2026-12-31", doctorId: "a" },
      { date: "2027-01-10", doctorId: "b" },
    ];
    expect(rules(checkPlacement(a, "2027-01-01", assignments))).toEqual(["H2"]);
  });
  it("counts the month cap and ignores the date being replaced", () => {
    const assignments: Assignment[] = [{ date: "2027-01-05", doctorId: "a" }];
    expect(rules(checkPlacement(a, "2027-01-20", assignments))).toEqual(["H5"]);
    expect(checkPlacement(a, "2027-01-05", assignments)).toEqual([]);
  });
});

describe("checkFridayOffice", () => {
  it("flags leave, a Thursday duty and a Friday duty for the office-only doctor", () => {
    const a = doc("a", [{ kind: "pto", date_from: "2027-01-08", date_to: "2027-01-08" }]);
    expect(rules(checkFridayOffice(a, "2027-01-08", new Set(["2027-01-07"]), false))).toEqual(["H6", "H6"]);
    expect(rules(checkFridayOffice(doc("b"), "2027-01-08", new Set(["2027-01-08"]), false))).toEqual(["H6"]);
  });
  it("the Friday-duty doctor is not blocked by their own duty", () => {
    expect(checkFridayOffice(doc("b"), "2027-01-08", new Set(["2027-01-08"]), true)).toEqual([]);
  });
});

/** A valid January 2027: doctors a,b,c rotate every other day, office-only rotates among the others. */
function validJanuary() {
  const ids = ["a", "b", "c", "d"];
  const days = eachDayOfMonth("2027-01");
  const assignments: Assignment[] = days.map((date, i) => ({ date, doctorId: ids[i % 4]! }));
  const friday: FridayOfficeRow[] = [];
  days.forEach((date, i) => {
    if (new Date(date + "T00:00:00Z").getUTCDay() !== 5) return;
    const duty = ids[i % 4]!;
    const thu = ids[(i + 3) % 4]!; // yesterday's doctor, still on duty until 10:00
    const free = ids.find((x) => x !== duty && x !== thu)!;
    friday.push({ date, doctorIds: [duty, free] });
  });
  return { doctors: ids.map((i) => doc(i)), assignments, friday };
}

describe("validateSchedule", () => {
  it("accepts a clean schedule and computes stats", () => {
    const { doctors, assignments, friday } = validJanuary();
    const r = validateSchedule({ month: "2027-01", assignments, friday }, doctors);
    expect(r.violations).toEqual([]);
    expect(r.hardCount).toBe(0);
    expect(Object.values(r.stats).reduce((n, s) => n + s.duties, 0)).toBe(31);
    expect(Object.values(r.stats).reduce((n, s) => n + s.fridayOffice, 0)).toBe(10); // 5 Fridays x 2
  });

  it("H1: missing and doubled days", () => {
    const { doctors, assignments, friday } = validJanuary();
    const broken = assignments.filter((a) => a.date !== "2027-01-05");
    broken.push({ date: "2027-01-06", doctorId: "c" });
    const r = validateSchedule({ month: "2027-01", assignments: broken, friday }, doctors);
    expect(r.violations.filter((x) => x.rule === "H1").map((x) => x.date).sort()).toEqual(["2027-01-05", "2027-01-06"]);
  });

  it("flags unknown doctors", () => {
    const { doctors, assignments, friday } = validJanuary();
    const bad = assignments.map((a) => (a.date === "2027-01-02" ? { ...a, doctorId: "zzz" } : a));
    const r = validateSchedule({ month: "2027-01", assignments: bad, friday }, doctors);
    expect(r.violations.some((x) => x.rule === "X1" && x.doctorId === "zzz")).toBe(true);
  });

  it("uses neighbours for H2 across the month boundary and ignores out-of-month assignments", () => {
    const { doctors, assignments, friday } = validJanuary();
    const r = validateSchedule(
      {
        month: "2027-01",
        assignments: [...assignments, { date: "2027-02-01", doctorId: "a" }],
        friday,
        neighbors: [{ date: "2026-12-31", doctorId: "a" }],
      },
      doctors,
    );
    expect(r.violations.filter((x) => x.rule === "H2").map((x) => x.date)).toEqual(["2027-01-01"]);
  });

  it("H6: wrong size, duplicate, missing duty doctor, unknown doctor, unavailable office doctor", () => {
    const { doctors, assignments } = validJanuary();
    const dutyOn = (d: string) => assignments.find((a) => a.date === d)!.doctorId;
    const rows: FridayOfficeRow[] = [
      { date: "2027-01-01", doctorIds: [dutyOn("2027-01-01")] }, // size 1
      { date: "2027-01-08", doctorIds: [dutyOn("2027-01-08"), dutyOn("2027-01-08")] }, // duplicate
      { date: "2027-01-15", doctorIds: ["a", "b", "c", "d"].filter((x) => x !== dutyOn("2027-01-15")).slice(0, 2) }, // duty doctor missing
      { date: "2027-01-22", doctorIds: [dutyOn("2027-01-22"), "ghost"] }, // unknown
      { date: "2027-01-29", doctorIds: [dutyOn("2027-01-29"), dutyOn("2027-01-28")] }, // Thursday duty doctor
    ];
    const r = validateSchedule({ month: "2027-01", assignments, friday: rows }, doctors);
    const msgs = r.violations.filter((x) => x.rule === "H6" || x.rule === "X1").map((x) => x.message).join(" | ");
    expect(msgs).toMatch(/needs 2 doctors, found 1/);
    expect(msgs).toMatch(/listed twice/);
    expect(msgs).toMatch(/Unknown doctor in the Friday office/);
    expect(msgs).toMatch(/still on duty until 10:00/);
    expect(msgs).toMatch(/must be part of the Friday office/);
  });

  it("H6: office-only doctor who is on duty that Friday", () => {
    const { doctors, assignments } = validJanuary();
    const duty = assignments.find((a) => a.date === "2027-01-08")!.doctorId;
    const other = assignments.find((a) => a.date === "2027-01-09")!.doctorId;
    const rows: FridayOfficeRow[] = [{ date: "2027-01-08", doctorIds: [other, duty].reverse() }];
    // duty doctor present, other is the Saturday doctor: allowed. Now make the office-only doctor ALSO on Friday duty via neighbors.
    const r = validateSchedule(
      { month: "2027-01", assignments, friday: rows, neighbors: [{ date: "2027-01-08", doctorId: other }] },
      doctors,
    );
    expect(r.violations.some((x) => x.rule === "H6" && /cannot be the office-only/.test(x.message))).toBe(true);
  });

  it("reports soft violations separately", () => {
    const { doctors, assignments, friday } = validJanuary();
    doctors[0]!.constraints.push({ kind: "avoid_weekday", weekday: 4 }); // Thursday
    const r = validateSchedule({ month: "2027-01", assignments, friday }, doctors);
    expect(r.hardCount).toBe(0);
    expect(r.softCount).toBeGreaterThan(0);
  });
});

describe("deriveCompDays", () => {
  const friday: FridayOfficeRow[] = [{ date: "2027-01-08", doctorIds: ["a", "b"] }];
  it("Friday duty earns; Saturday duty earns only after Friday office hours", () => {
    const out = deriveCompDays(
      [
        { date: "2027-01-07", doctorId: "x" }, // Thursday: nothing
        { date: "2027-01-08", doctorId: "a" }, // Friday duty
        { date: "2027-01-09", doctorId: "b" }, // Saturday, worked Friday office
        { date: "2027-01-16", doctorId: "c" }, // Saturday, no Friday office
      ],
      friday,
    );
    expect(out.map((c) => `${c.doctorId}:${c.earnedFor}`)).toEqual(["a:2027-01-08", "b:2027-01-09"]);
    expect(out[0]).toMatchObject({ valid_from: "2027-01-03", valid_until: "2027-01-14" });
  });
});
