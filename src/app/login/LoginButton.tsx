"use client";

import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function LoginButton() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        onClick={signIn}
        disabled={busy}
        className="rounded-lg border px-4 py-3 text-base font-medium disabled:opacity-60"
      >
        {busy ? t("Redirecting…") : t("Continue with Google")}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
