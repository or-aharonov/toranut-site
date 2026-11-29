// Pure domain module: never import from next, react or supabase here.

/** A duty shift always lasts exactly this many elapsed hours (08:00 to 10:00 next day). */
export const SHIFT_HOURS = 26;

/** Days of week as returned by Date#getDay and Postgres extract(dow): 0 = Sunday. */
export const SUNDAY = 0;
export const THURSDAY = 4;
export const FRIDAY = 5;
export const SATURDAY = 6;

/** Israeli weekend: Friday and Saturday. */
export const WEEKEND_DAYS: readonly number[] = [FRIDAY, SATURDAY];

/** Comp days can only be taken on working days, Sunday to Thursday. */
export const COMP_USE_DAYS: readonly number[] = [0, 1, 2, 3, 4];

export function isWeekend(dayOfWeek: number): boolean {
  return WEEKEND_DAYS.includes(dayOfWeek);
}

export function isCompUseDay(dayOfWeek: number): boolean {
  return COMP_USE_DAYS.includes(dayOfWeek);
}
