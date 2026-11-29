"use client";

import { useActionState, useState } from "react";
import { WEEKDAYS } from "@/lib/labels";
import { addConstraint } from "./constraint-actions";

const field = "rounded-lg border px-3 py-2";

export function ConstraintForm({ doctorId }: { doctorId: string }) {
  const [kind, setKind] = useState("pto");
  const [state, action, pending] = useActionState(addConstraint, undefined);
  const needsRange = kind === "pto" || kind === "day_off";
  const weekdays = kind === "clinic_day" ? WEEKDAYS.slice(0, 5) : WEEKDAYS;

  return (
    <form action={action} className="flex max-w-md flex-col gap-3">
      <input type="hidden" name="doctor_id" value={doctorId} />
      <label className="flex flex-col gap-1 text-sm font-medium">
        Type
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className={field}>
          <option value="pto">Vacation (PTO)</option>
          <option value="day_off">Day off</option>
          <option value="clinic_day">Weekly clinic day</option>
          <option value="avoid_weekday">Avoid a weekday</option>
          <option value="max_shifts_month">Max duties per month</option>
          <option value="prefer_weekend">Prefers weekend duties</option>
        </select>
      </label>

      {needsRange && (
        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
            From
            <input name="date_from" type="date" required className={field} />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
            To (optional)
            <input name="date_to" type="date" className={field} />
          </label>
        </div>
      )}

      {(kind === "clinic_day" || kind === "avoid_weekday") && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          Weekday
          <select name="weekday" className={field}>
            {weekdays.map((w, i) => (
              <option key={w} value={i}>
                {w}
              </option>
            ))}
          </select>
        </label>
      )}

      {kind === "max_shifts_month" && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          Maximum duties
          <input name="max_value" type="number" min={1} max={31} required className={field} />
        </label>
      )}

      <label className="flex flex-col gap-1 text-sm font-medium">
        Note (optional)
        <input name="note" maxLength={500} className={field} />
      </label>

      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <div>
        <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
          {pending ? "Saving…" : "Add constraint"}
        </button>
      </div>
    </form>
  );
}
