// Maps the Hebcal REST response (Israel schedule) to holiday rows. Pure: the fetch lives in the server action.

export type HolidayRow = { day: string; name_he: string; name_en: string; is_eve: boolean };

type HebcalItem = { title?: unknown; hebrew?: unknown; date?: unknown; category?: unknown };

/** Query for a Gregorian year: major, minor and modern holidays and fast days, Israel schedule. */
export function hebcalUrl(year: number): string {
  return `https://www.hebcal.com/hebcal?v=1&cfg=json&year=${year}&month=x&maj=on&mod=on&min=on&nx=off&mf=on&ss=off&i=on`;
}

export function parseHebcal(json: unknown): HolidayRow[] {
  const items = (json as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];

  const out = new Map<string, HolidayRow>();
  for (const raw of items as HebcalItem[]) {
    if (raw?.category !== "holiday") continue;
    // Timed entries (candle lighting) carry a time; all-day holidays are plain dates.
    if (typeof raw.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) continue;
    if (typeof raw.title !== "string" || raw.title === "") continue;

    const name_en = raw.title;
    const name_he = typeof raw.hebrew === "string" && raw.hebrew !== "" ? raw.hebrew : name_en;
    const is_eve = /^erev /i.test(name_en);
    out.set(`${raw.date}|${is_eve}`, { day: raw.date, name_he, name_en, is_eve });
  }
  return [...out.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}
