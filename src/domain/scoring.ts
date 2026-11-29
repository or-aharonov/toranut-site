// Fairness scoring (0 to 100). Pure.
//
// For each load category (all duties, Friday/Saturday duties, Friday office days) we measure how far the
// distribution is from the most even one that is mathematically possible. With T duties over n doctors the
// best case is everyone at T/n, rounded, which still leaves a minimum spread; only the EXCESS over that
// minimum is penalised, so a perfectly even schedule scores 100 even when T is not divisible by n.

import type { DoctorStats } from "./rules";

export type Weights = { duties: number; weekend: number; fridayOffice: number };
export const DEFAULT_WEIGHTS: Weights = { duties: 0.5, weekend: 0.3, fridayOffice: 0.2 };

/** Sum of squared deviations from the mean, minus the smallest value achievable with whole numbers. */
export function excess(counts: readonly number[]): number {
  const n = counts.length;
  if (n === 0) return 0;
  const total = counts.reduce((a, b) => a + b, 0);
  const mean = total / n;
  const dev = counts.reduce((a, c) => a + (c - mean) ** 2, 0);
  const r = total % n;
  return Math.max(0, dev - (r * (n - r)) / n);
}

function categoryScore(counts: readonly number[]): number {
  return 100 * Math.exp(-excess(counts) / Math.max(counts.length, 1));
}

export type FairnessResult = {
  fairness: number;
  categories: { duties: number; weekend: number; fridayOffice: number };
  perDoctor: Record<string, DoctorStats>;
};

const ZERO: DoctorStats = { duties: 0, weekendDuties: 0, fridayOffice: 0 };

export function fairness(
  stats: Readonly<Record<string, DoctorStats>>,
  doctorIds: readonly string[],
  weights: Weights = DEFAULT_WEIGHTS,
): FairnessResult {
  const perDoctor: Record<string, DoctorStats> = {};
  for (const id of doctorIds) perDoctor[id] = stats[id] ?? ZERO;
  const rows = doctorIds.map((id) => perDoctor[id]!);

  const categories = {
    duties: categoryScore(rows.map((r) => r.duties)),
    weekend: categoryScore(rows.map((r) => r.weekendDuties)),
    fridayOffice: categoryScore(rows.map((r) => r.fridayOffice)),
  };
  const wSum = weights.duties + weights.weekend + weights.fridayOffice;
  const total =
    wSum === 0
      ? 100
      : (weights.duties * categories.duties + weights.weekend * categories.weekend + weights.fridayOffice * categories.fridayOffice) / wSum;

  const r1 = (x: number) => Math.round(x * 10) / 10;
  return {
    fairness: r1(total),
    categories: { duties: r1(categories.duties), weekend: r1(categories.weekend), fridayOffice: r1(categories.fridayOffice) },
    perDoctor,
  };
}
