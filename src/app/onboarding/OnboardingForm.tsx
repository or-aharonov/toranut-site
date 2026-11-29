"use client";

import { useActionState } from "react";
import { createOrganization } from "./actions";

export function OnboardingForm() {
  const [state, action, pending] = useActionState(createOrganization, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="name" className="text-sm font-medium">
        Organization name
      </label>
      <input id="name" name="name" required minLength={2} className="rounded-lg border px-3 py-2" />
      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <button disabled={pending} className="rounded-lg border px-4 py-3 font-medium disabled:opacity-60">
        {pending ? "Creating…" : "Create organization"}
      </button>
    </form>
  );
}
