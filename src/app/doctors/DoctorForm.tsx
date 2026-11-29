"use client";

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
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex max-w-md flex-col gap-3">
      {defaults?.id && <input type="hidden" name="id" value={defaults.id} />}
      <label className="flex flex-col gap-1 text-sm font-medium">
        Full name
        <input name="full_name" required minLength={2} defaultValue={defaults?.full_name} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Google email (used to link their sign-in)
        <input name="email" type="email" required defaultValue={defaults?.email} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Phone
        <input name="phone" defaultValue={defaults?.phone ?? ""} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Residency year (1 to 8, informational)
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
        Start date
        <input name="start_date" type="date" defaultValue={defaults?.start_date ?? ""} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Notes
        <textarea name="notes" rows={3} defaultValue={defaults?.notes ?? ""} className={field} />
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
          {pending ? "Saving…" : submitLabel}
        </button>
        <Link href="/doctors" className="rounded-lg px-4 py-2">
          Cancel
        </Link>
      </div>
    </form>
  );
}
