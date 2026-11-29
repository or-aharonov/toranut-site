"use client";

import { useActionState } from "react";
import { deleteDoctor } from "../actions";

export function DeleteDoctor({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState(deleteDoctor, undefined);
  return (
    <form action={action} className="mt-3 flex max-w-md flex-col gap-3 rounded-lg border border-red-600 p-3">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm">
        Permanently delete <b>{name}</b> and their constraints. This cannot be undone. It is refused if they appear in any saved
        schedule; deactivate them instead.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirm" /> Yes, delete {name}
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <div>
        <button disabled={pending} className="rounded-lg border border-red-600 px-3 py-1.5 text-sm text-red-600 disabled:opacity-60">
          {pending ? "Deleting…" : "Delete permanently"}
        </button>
      </div>
    </form>
  );
}
