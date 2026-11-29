// Day-by-day comparison of two schedule versions. Pure.

import type { Assignment, FridayOfficeRow } from "./rules";

export type DayDiff = {
  date: string;
  duty: { from: string | null; to: string | null } | null;       // doctor ids; null = changed side has nobody
  office: { from: string[]; to: string[] } | null;                // Friday office doctors
};

type Side = { assignments: readonly Assignment[]; friday: readonly FridayOfficeRow[] };

export function diffSchedules(a: Side, b: Side): DayDiff[] {
  const dutyA = new Map(a.assignments.map((x) => [x.date, x.doctorId]));
  const dutyB = new Map(b.assignments.map((x) => [x.date, x.doctorId]));
  const offA = new Map(a.friday.map((x) => [x.date, [...x.doctorIds].sort()]));
  const offB = new Map(b.friday.map((x) => [x.date, [...x.doctorIds].sort()]));
  const dates = [...new Set([...dutyA.keys(), ...dutyB.keys(), ...offA.keys(), ...offB.keys()])].sort();

  const out: DayDiff[] = [];
  for (const date of dates) {
    const from = dutyA.get(date) ?? null;
    const to = dutyB.get(date) ?? null;
    const oa = offA.get(date) ?? [];
    const ob = offB.get(date) ?? [];
    const duty = from !== to ? { from, to } : null;
    const office = oa.join() !== ob.join() ? { from: oa, to: ob } : null;
    if (duty || office) out.push({ date, duty, office });
  }
  return out;
}
