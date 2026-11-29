"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, requireAdmin } from "@/lib/admin";
import { checkCompUse, compWindow, earnsCompDay } from "@/domain/comp";
import type { FormState } from "../doctors/actions";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function str(form: FormData, key: string): string | undefined {
  const v = form.get(key);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

/** Manual grant, e.g. for duties worked before the system was in use. The generator creates these automatically later. */
export async function grantCompDay(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const doctorId = uuid.safeParse(str(form, "doctor_id"));
  const dutyDate = isoDate.safeParse(str(form, "earned_for"));
  if (!doctorId.success || !dutyDate.success) return { error: "Choose a doctor and the Friday or Saturday duty date." };
  if (!earnsCompDay(dutyDate.data)) return { error: "Only a Friday or Saturday duty earns a comp day." };

  const w = compWindow(dutyDate.data);
  const { data, error } = await ctx.supabase
    .from("comp_days")
    .insert({ org_id: ctx.orgId, doctor_id: doctorId.data, earned_for: dutyDate.data, ...w })
    .select("id")
    .single();
  if (error) return { error: error.code === "23505" ? "This doctor already has a comp day for that duty." : "Could not save the comp day." };

  await audit(ctx, "comp.grant", "comp_day", data.id, null, { doctor_id: doctorId.data, earned_for: dutyDate.data, ...w });
  revalidatePath("/comp-days");
  return undefined;
}

export async function spendCompDay(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const id = uuid.safeParse(str(form, "id"));
  const useDate = isoDate.safeParse(str(form, "used_on"));
  if (!id.success || !useDate.success) return { error: "Pick a date." };

  const { data: comp } = await ctx.supabase
    .from("comp_days")
    .select("id, state, valid_from, valid_until")
    .eq("id", id.data)
    .maybeSingle();
  if (!comp) return { error: "Unknown comp day." };
  if (comp.state !== "earned") return { error: "This comp day is not available." };

  const check = checkCompUse({ valid_from: comp.valid_from, valid_until: comp.valid_until }, useDate.data);
  if (!check.ok) return { error: check.reason };

  const { error } = await ctx.supabase.from("comp_days").update({ state: "used", used_on: useDate.data }).eq("id", id.data);
  if (error) return { error: "Could not save." };

  await audit(ctx, "comp.use", "comp_day", id.data, null, { used_on: useDate.data });
  revalidatePath("/comp-days");
  return undefined;
}
