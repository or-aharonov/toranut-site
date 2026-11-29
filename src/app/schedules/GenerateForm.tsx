"use client";

import { useT } from "@/lib/i18n/client";
import { useActionState } from "react";
import { generateMonth } from "./actions";

export function GenerateForm({ defaultMonth }: { defaultMonth: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(generateMonth, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("Month")}
        <input name="month" type="month" required defaultValue={defaultMonth} className="rounded-lg border px-3 py-2" />
      </label>
      <button disabled={pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
        {pending ? t("Generating…") : t("Generate draft")}
      </button>
      {state?.error && (
        <p role="alert" className="w-full text-sm text-red-600">
          {t(state.error)}
        </p>
      )}
    </form>
  );
}
