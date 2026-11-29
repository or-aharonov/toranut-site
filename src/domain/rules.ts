// Scheduling rules. Pure functions shared by the browser (live drag-and-drop checks) and the server (authoritative).
//
// Hard rules (a schedule with any of these is invalid):
//  H1 exactly one doctor on duty every day
//  H2 no duties on consecutive days
//  H3 not on leave (PTO / day off) on the day the duty starts
//  H4 not on leave on the day the duty ends (shift runs 08:00 to 10:00 next day)
//  H5 at most the doctor's own monthly cap of duties
//  H6 Friday office rota: 2 doctors (Friday-duty doctor + one office-only), both available
//  H7 no duty the day before the doctor's weekly clinic day
// Soft (counted, never blocking):
//  S1 duty on a weekday the doctor asked to avoid

import { addDays, dayOfWeek, eachDayOfMonth } from "./dates";
import { compWindow, earnsCompDay } from "./comp";
import { FRIDAY, SATURDAY } from "./constants";

export type ConstraintKind = "pto" | "day_off" | "avoid_weekday" | "prefer_weekend" | "max_shifts_month" | "clinic_day";

export type Constraint = {
  kind: ConstraintKind;
  status?: "pending" | "approved" | "rejected";
  date_from?: string | null;
  date_to?: string | null;
  weekday?: number | null;
  max_value?: number | null;
};

export type DoctorInput = { id: string; name: string; constraints: Constraint[] };
export type Assignment = { date: string; doctorId: string };
export type FridayOfficeRow = { date: string; doctorIds: string[] };

export type RuleId = "H1" | "H2" | "H3" | "H4" | "H5" | "H6" | "H7" | "S1" | "X1";
export type Violation = {
  rule: RuleId;
  severity: "hard" | "soft";
  date: string;
  doctorId: string | null;
  message: string;
};

const SOFT: ReadonlySet<RuleId> = new Set(["S1"]);

function v(rule: RuleId, date: string, doctorId: string | null, message: string): Violation {
  return { rule, severity: SOFT.has(rule) ? "soft" : "hard", date, doctorId, message };
}

/** Only approved constraints count. A missing status means approved (admin-created). */
function active(doc: DoctorInput, ...kinds: ConstraintKind[]): Constraint[] {
  return doc.constraints.filter((c) => (c.status ?? "approved") === "approved" && kinds.includes(c.kind));
}

export function isOnLeave(doc: DoctorInput, date: string): boolean {
  return active(doc, "pto", "day_off").some((c) => !!c.date_from && !!c.date_to && c.date_from <= date && date <= c.date_to);
}

export function clinicWeekday(doc: DoctorInput): number | null {
  return active(doc, "clinic_day")[0]?.weekday ?? null;
}

/**
 * Violations caused by putting `doc` on duty on `date`.
 * @param others   the doctor's other duty dates (any month), used for the consecutive-days rule
 * @param monthCount the doctor's duties in this date's month INCLUDING this one
 */
export function checkDuty(doc: DoctorInput, date: string, others: ReadonlySet<string>, monthCount: number): Violation[] {
  const out: Violation[] = [];
  const next = addDays(date, 1);
  const prev = addDays(date, -1);

  if (others.has(prev) || others.has(next)) {
    out.push(v("H2", date, doc.id, `${doc.name} would be on duty on consecutive days.`));
  }
  if (isOnLeave(doc, date)) out.push(v("H3", date, doc.id, `${doc.name} is on leave on ${date}.`));
  if (isOnLeave(doc, next)) out.push(v("H4", date, doc.id, `${doc.name} is on leave on ${next}, when this duty ends.`));

  const clinic = clinicWeekday(doc);
  if (clinic !== null && dayOfWeek(next) === clinic) {
    out.push(v("H7", date, doc.id, `${doc.name} has clinic the next day.`));
  }

  for (const c of active(doc, "max_shifts_month")) {
    if (c.max_value != null && monthCount > c.max_value) {
      out.push(v("H5", date, doc.id, `${doc.name} would exceed ${c.max_value} duties this month.`));
    }
  }
  for (const c of active(doc, "avoid_weekday")) {
    if (c.weekday != null && dayOfWeek(date) === c.weekday) {
      out.push(v("S1", date, doc.id, `${doc.name} asked to avoid this weekday.`));
    }
  }
  return out;
}

/**
 * Live check for one placement (drag-and-drop, solver): would `doc` on `date` break anything,
 * given the other assignments (in this month and the neighbouring ones)?
 */
export function checkPlacement(doc: DoctorInput, date: string, assignments: readonly Assignment[]): Violation[] {
  const mine = assignments.filter((a) => a.doctorId === doc.id && a.date !== date);
  const others = new Set(mine.map((a) => a.date));
  const month = date.slice(0, 7);
  const monthCount = mine.filter((a) => a.date.startsWith(month)).length + 1;
  return checkDuty(doc, date, others, monthCount);
}

/** H6 for one office doctor on one Friday. `dutyDates` are that doctor's duty dates. */
export function checkFridayOffice(doc: DoctorInput, friday: string, dutyDates: ReadonlySet<string>, isDutyDoctor: boolean): Violation[] {
  const out: Violation[] = [];
  if (isOnLeave(doc, friday)) out.push(v("H6", friday, doc.id, `${doc.name} is on leave on this Friday.`));
  if (!isDutyDoctor && dutyDates.has(addDays(friday, -1))) {
    out.push(v("H6", friday, doc.id, `${doc.name} is still on duty until 10:00 this Friday.`));
  }
  if (!isDutyDoctor && dutyDates.has(friday)) {
    out.push(v("H6", friday, doc.id, `${doc.name} is on duty this Friday and cannot be the office-only doctor.`));
  }
  return out;
}

export type Schedule = {
  /** "YYYY-MM" */
  month: string;
  assignments: readonly Assignment[];
  friday: readonly FridayOfficeRow[];
  /** Fixed duties outside the month (previous month's end, next month's start), used for H2 only. */
  neighbors?: readonly Assignment[];
};

export type DoctorStats = { duties: number; weekendDuties: number; fridayOffice: number };

export type ValidationResult = {
  violations: Violation[];
  hardCount: number;
  softCount: number;
  stats: Record<string, DoctorStats>;
};

export function validateSchedule(schedule: Schedule, doctors: readonly DoctorInput[]): ValidationResult {
  const violations: Violation[] = [];
  const docs = new Map(doctors.map((d) => [d.id, d]));
  const { month } = schedule;
  const all = [...schedule.assignments, ...(schedule.neighbors ?? [])];

  const dutyDatesByDoctor = new Map<string, Set<string>>();
  for (const a of all) {
    if (!dutyDatesByDoctor.has(a.doctorId)) dutyDatesByDoctor.set(a.doctorId, new Set());
    dutyDatesByDoctor.get(a.doctorId)!.add(a.date);
  }

  const stats: Record<string, DoctorStats> = {};
  const stat = (id: string): DoctorStats => (stats[id] ??= { duties: 0, weekendDuties: 0, fridayOffice: 0 });

  // H1: every day of the month has exactly one doctor.
  const byDate = new Map<string, Assignment[]>();
  for (const a of schedule.assignments) {
    if (!a.date.startsWith(month)) continue;
    byDate.set(a.date, [...(byDate.get(a.date) ?? []), a]);
  }
  const days = eachDayOfMonth(month);
  for (const date of days) {
    const list = byDate.get(date) ?? [];
    if (list.length === 0) violations.push(v("H1", date, null, `No doctor on duty on ${date}.`));
    if (list.length > 1) violations.push(v("H1", date, null, `${list.length} doctors on duty on ${date}; exactly one is allowed.`));
  }

  // Per-duty rules.
  const monthCounts = new Map<string, number>();
  for (const a of schedule.assignments) {
    if (a.date.startsWith(month)) monthCounts.set(a.doctorId, (monthCounts.get(a.doctorId) ?? 0) + 1);
  }
  for (const a of schedule.assignments) {
    if (!a.date.startsWith(month)) continue;
    const doc = docs.get(a.doctorId);
    if (!doc) {
      violations.push(v("X1", a.date, a.doctorId, "Unknown doctor."));
      continue;
    }
    const others = new Set(dutyDatesByDoctor.get(doc.id) ?? []);
    others.delete(a.date);
    violations.push(...checkDuty(doc, a.date, others, monthCounts.get(doc.id) ?? 1));

    const s = stat(doc.id);
    s.duties++;
    const dow = dayOfWeek(a.date);
    if (dow === FRIDAY || dow === SATURDAY) s.weekendDuties++;
  }

  // H6: Friday office rota.
  for (const date of days) {
    if (dayOfWeek(date) !== FRIDAY) continue;
    const dutyDoctor = byDate.get(date)?.[0]?.doctorId;
    const row = schedule.friday.find((f) => f.date === date);
    const ids = row?.doctorIds ?? [];

    if (new Set(ids).size !== ids.length) violations.push(v("H6", date, null, "The same doctor is listed twice in the Friday office."));
    if (ids.length !== 2) {
      violations.push(v("H6", date, null, `Friday office needs 2 doctors, found ${ids.length}.`));
    }
    if (dutyDoctor && !ids.includes(dutyDoctor)) {
      violations.push(v("H6", date, dutyDoctor, "The Friday-duty doctor must be part of the Friday office."));
    }
    for (const id of new Set(ids)) {
      const doc = docs.get(id);
      if (!doc) {
        violations.push(v("X1", date, id, "Unknown doctor in the Friday office."));
        continue;
      }
      stat(id).fridayOffice++;
      violations.push(...checkFridayOffice(doc, date, dutyDatesByDoctor.get(id) ?? new Set(), id === dutyDoctor));
    }
  }

  const hardCount = violations.filter((x) => x.severity === "hard").length;
  return { violations, hardCount, softCount: violations.length - hardCount, stats };
}

export type EarnedComp = { doctorId: string; earnedFor: string; valid_from: string; valid_until: string };

/**
 * Comp days earned by a schedule: the Friday-duty doctor, or the Saturday-duty doctor
 * who also worked that Friday's office hours. Pure derivation; nothing is ever spent here.
 */
export function deriveCompDays(assignments: readonly Assignment[], friday: readonly FridayOfficeRow[]): EarnedComp[] {
  const out: EarnedComp[] = [];
  for (const a of assignments) {
    if (!earnsCompDay(a.date)) continue;
    let earns = false;
    if (dayOfWeek(a.date) === FRIDAY) {
      earns = true;
    } else {
      const fri = addDays(a.date, -1);
      earns = friday.some((f) => f.date === fri && f.doctorIds.includes(a.doctorId));
    }
    if (earns) out.push({ doctorId: a.doctorId, earnedFor: a.date, ...compWindow(a.date) });
  }
  return out.sort((x, y) => (x.earnedFor < y.earnedFor ? -1 : x.earnedFor > y.earnedFor ? 1 : 0));
}
