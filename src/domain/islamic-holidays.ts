// Muslim holidays, calculated from the Umm al-Qura calendar (built into Intl, no network needed).
// IMPORTANT: Israel follows local moon sighting, so real dates can differ by a day. The result is a starting
// point that the admin reviews and adjusts on the Holidays page.

import type { HolidayRow } from "./holidays";

type Spec = { month: number; days: number[]; name_en: string; name_he: string };

// Islamic months: 1 Muharram, 3 Rabi al-awwal, 10 Shawwal, 12 Dhu al-Hijjah.
const SPECS: Spec[] = [
  { month: 1, days: [1], name_en: "Islamic New Year", name_he: "ראש השנה ההיג'רי" },
  { month: 3, days: [12], name_en: "Mawlid al-Nabi", name_he: "מולד הנביא" },
  { month: 10, days: [1, 2, 3], name_en: "Eid al-Fitr", name_he: "עיד אל-פיטר" },
  { month: 12, days: [10, 11, 12, 13], name_en: "Eid al-Adha", name_he: "עיד אל-אדחא" },
];

const fmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  timeZone: "UTC",
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

function islamicParts(d: Date): { day: number; month: number } {
  let day = 0;
  let month = 0;
  for (const p of fmt.formatToParts(d)) {
    if (p.type === "day") day = Number(p.value);
    if (p.type === "month") month = Number(p.value);
  }
  return { day, month };
}

export function islamicHolidaysForYear(year: number): HolidayRow[] {
  const rows: HolidayRow[] = [];
  const start = Date.UTC(year, 0, 1, 12);
  const end = Date.UTC(year, 11, 31, 12);
  for (let t = start; t <= end; t += 86_400_000) {
    const d = new Date(t);
    const { day, month } = islamicParts(d);
    const spec = SPECS.find((s) => s.month === month && s.days.includes(day));
    if (spec) rows.push({ day: d.toISOString().slice(0, 10), name_he: spec.name_he, name_en: spec.name_en, is_eve: false });
  }
  return rows;
}
