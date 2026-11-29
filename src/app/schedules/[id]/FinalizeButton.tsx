"use client";

import { useActionState } from "react";
import { finalizeVersion } from "../lifecycle";

export function FinalizeButton({ id, blocked }: { id: string; blocked: boolean }) {
  const [state, action, pending] = useActionState(finalizeVersion, undefined);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <button
        disabled={pending}
        title={blocked ? "This draft has rule problems; finalizing will be refused." : undefined}
        className="rounded-lg border bg-black px-3 py-1.5 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {pending ? "Finalizing…" : "Finalize"}
      </button>
      {state?.error && (
        <p role="alert" className="max-w-xs text-xs text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
