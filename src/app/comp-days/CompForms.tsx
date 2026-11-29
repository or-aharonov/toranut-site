"use client";

import { useActionState } from "react";
import { grantCompDay, spendCompDay } from "./actions";

const field = "rounded-lg border px-2 py-1.5 text-sm";

export function GrantForm({ doctors }: { doctors: { id: string; full_name: string }[] }) {
  const [state, action, pending] = useActionState(grantCompDay, undefined);
  return (
    <form action={action} className="flex max-w-md flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Doctor
        <select name="doctor_id" required className={field}>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.full_name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Friday or Saturday duty date
        <input name="earned_for" type="date" required className={field} />
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <div>
        <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
          {pending ? "Saving…" : "Grant comp day"}
        </button>
      </div>
    </form>
  );
}

export function UseForm({ id, min, max }: { id: string; min: string; max: string }) {
  const [state, action, pending] = useActionState(spendCompDay, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input name="used_on" type="date" required min={min} max={max} className={field} aria-label="Date to take the comp day" />
      <button disabled={pending} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-60">
        {pending ? "Saving…" : "Use on this date"}
      </button>
      {state?.error && (
        <span role="alert" className="text-xs text-red-600">
          {state.error}
        </span>
      )}
    </form>
  );
}
