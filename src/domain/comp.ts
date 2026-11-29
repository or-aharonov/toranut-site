// Comp-day window rules (confirmed with the owner):
//  - earned by the Friday-duty doctor, or the Saturday-duty doctor who also worked Friday office hours
//  - can be taken Sunday to Thursday only
//  - in the duty week or the following week, then it expires (never accumulates)
// Dates are plain "YYYY-MM-DD" strings; all math is done in UTC so time zones cannot shift a day.

import { FRIDAY, SATURDAY, isCompUseDay } from "./constants";
import { addDays, dayOfWeek } from "./dates";

export { addDays, dayOfWeek };

export type CompWindow = { valid_from: string; valid_until: string };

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
