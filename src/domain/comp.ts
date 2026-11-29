// Comp-day window rules (confirmed with the owner):
//  - earned by the Friday-duty doctor, or the Saturday-duty doctor who also worked Friday office hours
//  - can be taken Sunday to Thursday only
//  - in the duty week or the following week, then it expires (never accumulates)
// Dates are plain "YYYY-MM-DD" strings; all math is done in UTC so time zones cannot shift a day.

import { FRIDAY, SATURDAY, isCompUseDay } from "./constants";

export type CompWindow = { valid_from: string; valid_until: string };

const DAY_MS = 86_400_000;

function toUtc(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function dayOfWeek(iso: string): number {
  return toUtc(iso).getUTCDay();
}

export function addDays(iso: string, days: number): string {
  return toIso(new Date(toUtc(iso).getTime() + days * DAY_MS));
}

/** Only Friday and Saturday duties earn a comp day. */
export function earnsCompDay(dutyDate: string): boolean {
  const dow = dayOfWeek(dutyDate);
  return dow === FRIDAY || dow === SATURDAY;
}

/** Sunday of the duty week to Thursday of the following week. Weeks run Sunday to Saturday. */
export function compWindow(dutyDate: string): CompWindow {
  const sunday = addDays(dutyDate, -dayOfWeek(dutyDate));
  return { valid_from: sunday, valid_until: addDays(sunday, 11) };
}

export type CompUseCheck = { ok: true } | { ok: false; reason: string };

export function checkCompUse(window: CompWindow, useDate: string): CompUseCheck {
  if (!isCompUseDay(dayOfWeek(useDate))) return { ok: false, reason: "A comp day can only be taken Sunday to Thursday." };
  if (useDate < window.valid_from) return { ok: false, reason: `Too early: valid from ${window.valid_from}.` };
  if (useDate > window.valid_until) return { ok: false, reason: `Expired: valid until ${window.valid_until}.` };
  return { ok: true };
}

export type CompDisplayState = "open" | "used" | "expired" | "void";

/** Expiry is derived, never stored: an unused comp day past its window is expired. */
export function compDisplayState(
  c: { state: "earned" | "used" | "void"; valid_until: string },
  today: string,
): CompDisplayState {
  if (c.state === "used") return "used";
  if (c.state === "void") return "void";
  return c.valid_until < today ? "expired" : "open";
}
