import { getLocale } from "@/lib/i18n/server";
import { getT } from "@/lib/i18n/server";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { WEEKDAYS, todayInIsrael } from "@/lib/labels";
import { dayOfWeek } from "@/domain/comp";
import { removeHoliday } from "./actions";
import { AddHolidayForm, ImportHolidaysForm, ImportMuslimForm } from "./HolidayForms";

type Holiday = { id: string; day: string; name_he: string; name_en: string | null; is_eve: boolean; org_id: string | null; category: string };

export default async function HolidaysPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year: yearParam } = await searchParams;
  const thisYear = Number(todayInIsrael().slice(0, 4));
  const parsed = Number(yearParam);
  const year = Number.isInteger(parsed) && parsed >= 2020 && parsed <= 2100 ? parsed : thisYear;

  const { supabase } = await requireAdmin();
  const t = await getT();
  const he = (await getLocale()) === "he";
  const { data } = await supabase
    .from("holidays")
    .select("id, day, name_he, name_en, is_eve, org_id, category")
    .gte("day", `${year}-01-01`)
    .lte("day", `${year}-12-31`)
    .order("day");
  const holidays: Holiday[] = data ?? [];

  return (
    <AdminShell title={t("Holidays {year}", { year })}>
      <form className="mb-6 flex items-end gap-2" method="get">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("Show year")}
          <input name="year" type="number" min={2020} max={2100} defaultValue={year} className="w-28 rounded-lg border px-3 py-2" />
        </label>
        <button className="rounded-lg border px-3 py-2 text-sm">{t("Show")}</button>
      </form>

      {holidays.length === 0 ? (
        <p className="mb-6 text-sm" style={{ color: "var(--muted)" }}>
          {t("No holidays for {year}. Import them below.", { year })}
        </p>
      ) : (
        <ul className="mb-8 flex max-w-xl flex-col gap-1">
          {holidays.map((h) => (
            <li key={h.id} className="flex items-center gap-3 border-b py-1.5 text-sm">
              <span className="w-28 shrink-0" dir="ltr">
                {h.day} {t(WEEKDAYS[dayOfWeek(h.day)]!.slice(0, 3))}
              </span>
              <span>
                {he ? h.name_he : (h.name_en ?? h.name_he)}
                {he && h.name_en && h.name_en !== h.name_he ? ` · ${h.name_en}` : ""}
                {h.is_eve && !/^erev /i.test(h.name_en ?? "") && !h.name_he.startsWith("ערב") ? ` ${t("(eve)")}` : ""}
              </span>
              {h.category === "muslim" && <span className="rounded border px-1.5 text-xs">{t("Muslim")}</span>}
              {h.org_id && (
                <form action={removeHoliday} className="ms-auto">
                  <input type="hidden" name="id" value={h.id} />
                  <button className="rounded-lg border px-2 py-1 text-xs">{t("Remove")}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      <h2 className="text-lg font-bold">{t("Import from Hebcal")}</h2>
      <p className="mb-3 mt-1 text-sm" style={{ color: "var(--muted)" }}>
        {t("Major, minor and modern Israeli holidays and fast days. Existing entries are kept.")}
      </p>
      <ImportHolidaysForm defaultYear={year} />

      <h2 className="mt-10 text-lg font-bold">{t("Muslim holidays")}</h2>
      <p className="mb-3 mt-1 max-w-xl text-sm" style={{ color: "var(--muted)" }}>
        {t("Eid al-Fitr, Eid al-Adha, Islamic New Year and Mawlid, calculated from the Umm al-Qura calendar. Real dates follow moon sighting and can differ by a day, so check them against the official announcement and remove or add days here.")}
      </p>
      <ImportMuslimForm defaultYear={year} />

      <h2 className="mt-10 text-lg font-bold">{t("Add manually")}</h2>
      <div className="mt-3">
        <AddHolidayForm />
      </div>
    </AdminShell>
  );
}
