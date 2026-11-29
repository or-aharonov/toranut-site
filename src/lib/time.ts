const IL = "Asia/Jerusalem";

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: IL,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function localString(d: Date): string {
  const p = Object.fromEntries(parts.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** The UTC instant of a wall-clock time in Israel ("2027-01-05", "08:00"), DST-aware. */
export function israelLocalToUtc(date: string, hhmm: string): Date {
  const target = `${date}T${hhmm}`;
  for (const offsetHours of [2, 3]) {
    const candidate = new Date(Date.parse(`${target}:00Z`) - offsetHours * 3_600_000);
    if (localString(candidate) === target) return candidate;
  }
  throw new Error(`Cannot resolve ${target} in ${IL}`);
}

/** A duty starts at 08:00 and always lasts exactly 26 elapsed hours (enforced by the database too). */
export function shiftWindow(date: string): { starts_at: string; ends_at: string } {
  const start = israelLocalToUtc(date, "08:00");
  return { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 26 * 3_600_000).toISOString() };
}
