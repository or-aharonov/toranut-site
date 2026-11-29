"use server";

import { getT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ name: z.string().trim().min(2).max(120) });

export async function createOrganization(_prev: { error?: string } | undefined, form: FormData) {
  const t = await getT();
  const parsed = schema.safeParse({ name: form.get("name") });
  if (!parsed.success) return { error: t("Enter a department or hospital name (2+ characters).") };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_organization", { p_name: parsed.data.name });
  if (error) return { error: t("Could not create the organization.") };
  redirect("/dashboard");
}
