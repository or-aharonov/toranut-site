"use client";

import { useActionState } from "react";
import { generateMonth } from "./actions";

export function GenerateForm({ defaultMonth }: { defaultMonth: string }) {
  const [state, action, pending] = useActionState(generateMonth, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Month
        <input name="month" type="month" required defaultValue={defaultMonth} className="rounded-lg border px-3 py-2" />
      </label>
      <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
        {pending ? "Generating…" : "Generate draft"}
      </button>
      {state?.error && (
        <p role="alert" className="w-full text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
