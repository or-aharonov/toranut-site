"use client";

import { useT } from "@/lib/i18n/client";
import { useActionState } from "react";
import { addHoliday, importHolidays, importMuslimHolidays } from "./actions";

const field = "rounded-lg border px-3 py-2";

export function ImportHolidaysForm({ defaultYear }: { defaultYear: number }) {
  const t = useT();
  const [state, action, pending] = useActionState(importHolidays, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Year")}
        <input name="year" type="number" min={2020} max={2100} defaultValue={defaultYear} className={`${field} w-28`} />
      </label>
      <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
        {pending ? t("Importing…") : t("Import Israeli holidays")}
      </button>
      {state?.error && (
        <p role="alert" className="w-full text-sm text-red-600">
          {t(state.error)}
        </p>
      )}
      {state?.message && (
        <p role="status" className="w-full text-sm">
          {t(state.message)}
        </p>
      )}
    </form>
  );
}

export function ImportMuslimForm({ defaultYear }: { defaultYear: number }) {
  const t = useT();
  const [state, action, pending] = useActionState(importMuslimHolidays, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Year")}
        <input name="year" type="number" min={2020} max={2100} defaultValue={defaultYear} className={`${field} w-28`} />
      </label>
      <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
        {pending ? t("Importing…") : t("Import Muslim holidays")}
      </button>
      {state?.error && (
        <p role="alert" className="w-full text-sm text-red-600">
          {t(state.error)}
        </p>
      )}
      {state?.message && (
        <p role="status" className="w-full text-sm">
          {t(state.message)}
        </p>
      )}
    </form>
  );
}

export function AddHolidayForm() {
  const t = useT();
  const [state, action, pending] = useActionState(addHoliday, undefined);
  return (
    <form action={action} className="flex max-w-md flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Date")}
        <input name="day" type="date" required className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Name (Hebrew)")}
        <input name="name_he" required maxLength={120} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Name (English, optional)")}
        <input name="name_en" maxLength={120} className={field} />
      </label>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input name="is_eve" type="checkbox" /> {t("This is a holiday eve")}
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {t(state.error)}
        </p>
      )}
      <div>
        <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
          {pending ? t("Saving…") : t("Add holiday")}
        </button>
      </div>
    </form>
  );
}
