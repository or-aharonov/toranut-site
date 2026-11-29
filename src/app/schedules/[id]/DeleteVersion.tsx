"use client";

import { useT } from "@/lib/i18n/client";
import { useActionState } from "react";
import { deleteVersion } from "../lifecycle";

export function DeleteVersion({ id, label }: { id: string; label: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(deleteVersion, undefined);
  return (
    <form action={action} className="mt-3 flex max-w-md flex-col gap-3 rounded-lg border border-red-600 p-3">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm">
        {t("Permanently delete {label} with all its duties. This cannot be undone.", { label })}
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirm" /> {t("Yes, delete {label}", { label })}
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {t(state.error)}
        </p>
      )}
      <div>
        <button disabled={pending} className="rounded-lg border border-red-600 px-3 py-1.5 text-sm text-red-600 disabled:opacity-60">
          {pending ? t("Deleting…") : t("Delete permanently")}
        </button>
      </div>
    </form>
  );
}
