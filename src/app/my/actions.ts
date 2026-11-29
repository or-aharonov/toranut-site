"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "../doctors/actions";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.");
const kinds = z.enum(["pto", "day_off", "clinic_day", "avoid_weekday", "prefer_weekend"]);

function str(form: FormData, key: string): string | undefined {
  const v = form.get(key);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

/** A doctor's own request. Always stored as PENDING; RLS enforces that and that it is their own row. */
export async function requestConstraint(_prev: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };

  const { data: me } = await supabase.from("doctors").select("id, org_id").eq("user_id", user.id).eq("active", true).limit(1);
  const doctor = me?.[0] as { id: string; org_id: string } | undefined;
  if (!doctor) return { error: "No doctor profile is linked to your account." };

  const kind = kinds.safeParse(str(form, "kind"));
  if (!kind.success) return { error: "Choose a request type." };

  const row: Record<string, unknown> = {
    org_id: doctor.org_id,
    doctor_id: doctor.id,
    kind: kind.data,
    status: "pending",
    note: str(form, "note")?.slice(0, 500) ?? null,
    created_by: user.id,
  };
  if (kind.data === "pto" || kind.data === "day_off") {
    const from = isoDate.safeParse(str(form, "date_from"));
    const to = isoDate.safeParse(str(form, "date_to") ?? str(form, "date_from"));
    if (!from.success || !to.success) return { error: "Enter a valid date range." };
    if (to.data < from.data) return { error: "The end date is before the start date." };
    row.date_from = from.data;
    row.date_to = to.data;
  } else if (kind.data === "clinic_day" || kind.data === "avoid_weekday") {
    const max = kind.data === "clinic_day" ? 4 : 6;
    const wd = Number(str(form, "weekday"));
    if (!Number.isInteger(wd) || wd < 0 || wd > max) return { error: kind.data === "clinic_day" ? "Clinic day must be Sunday to Thursday." : "Choose a weekday." };
    row.weekday = wd;
  }

  const { error } = await supabase.from("doctor_constraints").insert(row);
  if (error) return { error: "Could not send the request." };
  revalidatePath("/my");
  return { message: "Request sent. The administrator will review it." };
}
