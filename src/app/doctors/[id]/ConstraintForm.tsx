"use client";

import { useT } from "@/lib/i18n/client";
import { useActionState, useState } from "react";
import { WEEKDAYS } from "@/lib/labels";
import type { FormState } from "../actions";
import { addConstraint } from "./constraint-actions";

const field = "rounded-lg border px-3 py-2";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

export function ConstraintForm({
  doctorId,
  action: submit = addConstraint,
  label,
}: {
  doctorId: string;
  action?: Action;
  label?: string;
}) {
  const t = useT();
  const [kind, setKind] = useState("pto");
  const [state, action, pending] = useActionState(submit, undefined);
  const needsRange = kind === "pto" || kind === "day_off";
  const weekdays = kind === "clinic_day" ? WEEKDAYS.slice(0, 5) : WEEKDAYS;

  return (
    <form action={action} className="flex max-w-md flex-col gap-3">
      <input type="hidden" name="doctor_id" value={doctorId} />
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Type")}
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className={field}>
          <option value="pto">{t("Vacation (PTO)")}</option>
          <option value="day_off">{t("Day off")}</option>
          <option value="clinic_day">{t("Weekly clinic day")}</option>
          <option value="avoid_weekday">{t("Avoid a weekday")}</option>
          <option value="prefer_weekend">{t("Prefers weekend duties")}</option>
        </select>
      </label>

      {needsRange && (
        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
            {t("From")}
            <input name="date_from" type="date" required className={field} />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
            {t("To (optional)")}
            <input name="date_to" type="date" className={field} />
          </label>
        </div>
      )}

      {(kind === "clinic_day" || kind === "avoid_weekday") && (
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("Weekday")}
          <select name="weekday" className={field}>
            {weekdays.map((w, i) => (
              <option key={w} value={i}>
                {t(w)}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Note (optional)")}
        <input name="note" maxLength={500} className={field} />
      </label>

      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {t(state.error)}
        </p>
      )}
      {state?.message && <p role="status" className="text-sm">{t(state.message)}</p>}
      <div>
        <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
          {pending ? t("Saving…") : (label ?? t("Add constraint"))}
        </button>
      </div>
    </form>
  );
}
