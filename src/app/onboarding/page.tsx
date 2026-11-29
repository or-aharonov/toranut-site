import { getT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "./OnboardingForm";

export default async function OnboardingPage() {
  const t = await getT();
  const supabase = await createClient();
  const { data: memberships } = await supabase.from("memberships").select("org_id").limit(1);
  if (memberships && memberships.length > 0) redirect("/");

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-2xl font-bold">{t("Set up your department")}</h1>
      <p style={{ color: "var(--muted)" }}>
        {t("You will be the administrator. If you are a doctor, ask your administrator to add your Google email instead, then sign in again.")}
      </p>
      <OnboardingForm />
    </main>
  );
}
