// Schedule generator. Pure and deterministic for a given seed.
//
//  1. Construct: depth-first search with the "most constrained day first" heuristic. Candidates are tried
//     least-loaded first, so the first complete solution is already reasonably fair. Node budget bounded;
//     if it runs out, a greedy fallback still returns a complete schedule and the violations are reported.
//  2. Improve: seeded simulated annealing over reassign/swap moves, never touching locked days.
//  3. Friday office: for each Friday, the office-only doctor is the available doctor with the fewest Friday
//     office days so far (chosen independently of Saturday duty).
//
// Holidays play no role (owner decision). Comp days are not touched here; they are derived on finalize.

import { dayOfWeek, eachDayOfMonth } from "./dates";
import { FRIDAY, SATURDAY } from "./constants";
import {
  type Assignment,
  type DoctorInput,
  type FridayOfficeRow,
  type ValidationResult,
  checkDuty,
  checkFridayOffice,
  checkPlacement,
  validateSchedule,
} from "./rules";
import { DEFAULT_WEIGHTS, type FairnessResult, type Weights, excess, fairness } from "./scoring";

export type GenerateInput = {
  /** "YYYY-MM" */
  month: string;
  /** Doctors eligible this month (active ones, with their constraints). */
  doctors: readonly DoctorInput[];
  /** Duties that must stay exactly as they are (manual pins). */
  locked?: readonly Assignment[];
  /** Fixed duties just outside the month, so day-to-day rules hold across the boundary. */
  neighbors?: readonly Assignment[];
  seed?: number;
  /** Annealing steps. 0 skips the improvement phase. */
  iterations?: number;
  weights?: Weights;
};

export type GenerateResult = {
  assignments: Assignment[];
  friday: FridayOfficeRow[];
  validation: ValidationResult;
  fairness: FairnessResult;
  seed: number;
  iterations: number;
  /** True when no hard rule is broken. */
  feasible: boolean;
};

export const DEFAULT_ITERATIONS = 6000;
const NODE_BUDGET = 2_000;
const HARD = 1000;
const SOFT_COST = 20;
const PREFER_WEEKEND_BONUS = 3;

/** Small, fast, seedable PRNG (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isWeekendDuty(date: string): boolean {
  const d = dayOfWeek(date);
  return d === FRIDAY || d === SATURDAY;
}

function prefersWeekend(doc: DoctorInput): boolean {
  return doc.constraints.some((c) => c.kind === "prefer_weekend" && (c.status ?? "approved") === "approved");
}

export function generateSchedule(input: GenerateInput): GenerateResult {
  const seed = input.seed ?? 1;
  const iterations = input.iterations ?? DEFAULT_ITERATIONS;
  const weights = input.weights ?? DEFAULT_WEIGHTS;
  const rng = makeRng(seed);
  const doctors = [...input.doctors];
  const days = eachDayOfMonth(input.month);
  const neighbors = [...(input.neighbors ?? [])];
  const docById = new Map(doctors.map((d) => [d.id, d]));

  // Locked duties inside the month.
  const slots: (string | null)[] = days.map(() => null);
  const lockedIdx = new Set<number>();
  for (const a of input.locked ?? []) {
    const i = days.indexOf(a.date);
    if (i >= 0 && docById.has(a.doctorId)) {
      slots[i] = a.doctorId;
      lockedIdx.add(i);
    }
  }

  const toAssignments = (s: readonly (string | null)[]): Assignment[] =>
    s.flatMap((id, i) => (id ? [{ date: days[i]!, doctorId: id }] : []));

  // ---------------------------------------------------------------- 1. construct
  const placed: Assignment[] = [...neighbors, ...toAssignments(slots)];
  const load = new Map<string, number>(doctors.map((d) => [d.id, 0]));
  const weekendLoad = new Map<string, number>(doctors.map((d) => [d.id, 0]));
  const bump = (id: string, date: string, by: 1 | -1) => {
    load.set(id, (load.get(id) ?? 0) + by);
    if (isWeekendDuty(date)) weekendLoad.set(id, (weekendLoad.get(id) ?? 0) + by);
  };
  slots.forEach((id, i) => id && bump(id, days[i]!, 1));

  const hardFree = (doc: DoctorInput, date: string) => !checkPlacement(doc, date, placed).some((x) => x.severity === "hard");

  let nodes = 0;
  const dfs = (): boolean => {
    if (++nodes > NODE_BUDGET) return false;
    // Most constrained unassigned day.
    let bestDay = -1;
    let bestDomain: DoctorInput[] = [];
    for (let i = 0; i < days.length; i++) {
      if (slots[i] !== null) continue;
      const dom = doctors.filter((d) => hardFree(d, days[i]!));
      if (bestDay === -1 || dom.length < bestDomain.length) {
        bestDay = i;
        bestDomain = dom;
        if (dom.length === 0) return false;
      }
    }
    if (bestDay === -1) return true; // everything assigned

    const date = days[bestDay]!;
    const wk = isWeekendDuty(date);
    const jitter = new Map(bestDomain.map((d) => [d.id, rng()]));
    bestDomain.sort(
      (a, b) =>
        (load.get(a.id)! - load.get(b.id)!) ||
        (wk ? weekendLoad.get(a.id)! - weekendLoad.get(b.id)! : 0) ||
        (jitter.get(a.id)! - jitter.get(b.id)!),
    );
    for (const doc of bestDomain) {
      slots[bestDay] = doc.id;
      placed.push({ date, doctorId: doc.id });
      bump(doc.id, date, 1);
      if (dfs()) return true;
      bump(doc.id, date, -1);
      placed.pop();
      slots[bestDay] = null;
      if (nodes > NODE_BUDGET) return false;
    }
    return false;
  };

  if (!dfs()) {
    // Greedy fallback: always complete, least-bad doctor first; violations get reported.
    for (let i = 0; i < days.length; i++) {
      if (slots[i] !== null || doctors.length === 0) continue;
      const date = days[i]!;
      let best: DoctorInput | null = null;
      let bestKey = Infinity;
      for (const d of doctors) {
        const hard = checkPlacement(d, date, placed).filter((x) => x.severity === "hard").length;
        const key = hard * 1000 + load.get(d.id)! * 10 + rng();
        if (key < bestKey) {
          bestKey = key;
          best = d;
        }
      }
      slots[i] = best!.id;
      placed.push({ date, doctorId: best!.id });
      bump(best!.id, date, 1);
    }
  }

  // ---------------------------------------------------------------- 2. improve
  const neighborDates = new Map<string, string[]>();
  for (const n of neighbors) neighborDates.set(n.doctorId, [...(neighborDates.get(n.doctorId) ?? []), n.date]);

  const cost = (s: readonly (string | null)[]): number => {
    const dates = new Map<string, string[]>();
    s.forEach((id, i) => id && dates.set(id, [...(dates.get(id) ?? []), days[i]!]));
    let c = 0;
    const duties: number[] = [];
    const weekend: number[] = [];
    for (const doc of doctors) {
      const mine = dates.get(doc.id) ?? [];
      const all = new Set([...mine, ...(neighborDates.get(doc.id) ?? [])]);
      let wk = 0;
      for (const date of mine) {
        all.delete(date);
        for (const v of checkDuty(doc, date, all)) c += v.severity === "hard" ? HARD : SOFT_COST;
        all.add(date);
        if (isWeekendDuty(date)) {
          wk++;
          if (prefersWeekend(doc)) c -= PREFER_WEEKEND_BONUS;
        }
      }
      duties.push(mine.length);
      weekend.push(wk);
    }
    return c + 30 * weights.duties * 2 * excess(duties) + 30 * weights.weekend * 2 * excess(weekend);
  };

  const movable = days.map((_, i) => i).filter((i) => !lockedIdx.has(i));
  let current: (string | null)[] = [...slots];
  let currentCost = cost(current);
  let best = [...current];
  let bestCost = currentCost;

  if (iterations > 0 && movable.length > 0 && doctors.length > 1) {
    const t0 = 40;
    const t1 = 0.3;
    for (let it = 0; it < iterations; it++) {
      const temp = t0 * Math.pow(t1 / t0, it / iterations);
      const next = [...current];
      const i = movable[Math.floor(rng() * movable.length)]!;
      if (rng() < 0.5 || movable.length < 2) {
        next[i] = doctors[Math.floor(rng() * doctors.length)]!.id;
      } else {
        const j = movable[Math.floor(rng() * movable.length)]!;
        [next[i], next[j]] = [next[j] ?? null, next[i] ?? null];
      }
      const nextCost = cost(next);
      const delta = nextCost - currentCost;
      if (delta <= 0 || rng() < Math.exp(-delta / temp)) {
        current = next;
        currentCost = nextCost;
        if (currentCost < bestCost) {
          best = [...current];
          bestCost = currentCost;
        }
      }
    }
  }

  const assignments = toAssignments(best);

  // ---------------------------------------------------------------- 3. Friday office
  const dutyDates = new Map<string, Set<string>>();
  for (const a of [...assignments, ...neighbors]) {
    if (!dutyDates.has(a.doctorId)) dutyDates.set(a.doctorId, new Set());
    dutyDates.get(a.doctorId)!.add(a.date);
  }
  const officeCount = new Map<string, number>(doctors.map((d) => [d.id, 0]));
  const friday: FridayOfficeRow[] = [];
  const fridays = days.filter((d) => dayOfWeek(d) === FRIDAY);
  for (const f of fridays) {
    const duty = assignments.find((a) => a.date === f)?.doctorId;
    if (duty) officeCount.set(duty, (officeCount.get(duty) ?? 0) + 1);
  }
  for (const f of fridays) {
    const duty = assignments.find((a) => a.date === f)?.doctorId;
    const candidates = doctors.filter((d) => d.id !== duty && checkFridayOffice(d, f, dutyDates.get(d.id) ?? new Set(), false).length === 0);
    const jitter = new Map(candidates.map((d) => [d.id, rng()]));
    candidates.sort((a, b) => officeCount.get(a.id)! - officeCount.get(b.id)! || jitter.get(a.id)! - jitter.get(b.id)!);
    const pick = candidates[0];
    if (pick) officeCount.set(pick.id, officeCount.get(pick.id)! + 1);
    friday.push({ date: f, doctorIds: [duty, pick?.id].filter((x): x is string => !!x) });
  }

  const validation = validateSchedule({ month: input.month, assignments, friday, neighbors }, doctors);
  return {
    assignments,
    friday,
    validation,
    fairness: fairness(validation.stats, doctors.map((d) => d.id), weights),
    seed,
    iterations,
    feasible: validation.hardCount === 0,
  };
}

/** Helper for callers that need the previous/next month key. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

