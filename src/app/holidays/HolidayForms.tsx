"use client";

import { useActionState } from "react";
import { addHoliday, importHolidays, importMuslimHolidays } from "./actions";

const field = "rounded-lg border px-3 py-2";

export function ImportHolidaysForm({ defaultYear }: { defaultYear: number }) {
  const [state, action, pending] = useActionState(importHolidays, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Year
        <input name="year" type="number" min={2020} max={2100} defaultValue={defaultYear} className={`${field} w-28`} />
      </label>
      <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
        {pending ? "Importing…" : "Import Israeli holidays"}
      </button>
      {state?.error && (
        <p role="alert" className="w-full text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state?.message && (
        <p role="status" className="w-full text-sm">
          {state.message}
        </p>
      )}
    </form>
  );
}

export function ImportMuslimForm({ defaultYear }: { defaultYear: number }) {
  const [state, action, pending] = useActionState(importMuslimHolidays, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Year
        <input name="year" type="number" min={2020} max={2100} defaultValue={defaultYear} className={`${field} w-28`} />
      </label>
      <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
        {pending ? "Importing…" : "Import Muslim holidays"}
      </button>
      {state?.error && (
        <p role="alert" className="w-full text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state?.message && (
        <p role="status" className="w-full text-sm">
          {state.message}
        </p>
      )}
    </form>
  );
}

export function AddHolidayForm() {
  const [state, action, pending] = useActionState(addHoliday, undefined);
  return (
    <form action={action} className="flex max-w-md flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Date
        <input name="day" type="date" required className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Name (Hebrew)
        <input name="name_he" required maxLength={120} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Name (English, optional)
        <input name="name_en" maxLength={120} className={field} />
      </label>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input name="is_eve" type="checkbox" /> This is a holiday eve
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <div>
        <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
          {pending ? "Saving…" : "Add holiday"}
        </button>
      </div>
    </form>
  );
}
