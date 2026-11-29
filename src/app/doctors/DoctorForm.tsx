"use client";

import { useT } from "@/lib/i18n/client";
import { useActionState } from "react";
import Link from "next/link";
import type { FormState } from "./actions";

export type DoctorDefaults = {
  id?: string;
  full_name?: string;
  email?: string;
  phone?: string | null;
  residency_year?: number | null;
  start_date?: string | null;
  notes?: string | null;
};

const field = "rounded-lg border px-3 py-2";

export function DoctorForm({
  action,
  defaults,
  submitLabel,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  defaults?: DoctorDefaults;
  submitLabel: string;
}) {
  const t = useT();
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex max-w-md flex-col gap-3">
      {defaults?.id && <input type="hidden" name="id" value={defaults.id} />}
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Full name")}
        <input name="full_name" required minLength={2} defaultValue={defaults?.full_name} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Google email (used to link their sign-in)")}
        <input name="email" type="email" required defaultValue={defaults?.email} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Phone")}
        <input name="phone" defaultValue={defaults?.phone ?? ""} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Residency year (1 to 8, informational)")}
        <input
          name="residency_year"
          type="number"
          min={1}
          max={8}
          defaultValue={defaults?.residency_year ?? ""}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Start date")}
        <input name="start_date" type="date" defaultValue={defaults?.start_date ?? ""} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Notes")}
        <textarea name="notes" rows={3} defaultValue={defaults?.notes ?? ""} className={field} />
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {t(state.error)}
        </p>
      )}
      <div className="flex gap-2">
        <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
          {pending ? t("Saving…") : submitLabel}
        </button>
        <Link href="/doctors" className="rounded-lg px-4 py-2">
          {t("Cancel")}
        </Link>
      </div>
    </form>
  );
}
