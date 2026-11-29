"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { enqueue, dispatchPending } from "@/lib/notify";
import { audit, requireAdmin } from "@/lib/admin";
import type { FormState } from "../actions";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.");
const kinds = z.enum(["pto", "day_off", "clinic_day", "avoid_weekday", "prefer_weekend"]);

/** One row per doctor for these kinds: adding again replaces the old value. */
const SINGLETON = new Set(["clinic_day", "prefer_weekend"]);

function str(form: FormData, key: string): string | undefined {
  const v = form.get(key);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

export async function addConstraint(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const doctorId = uuid.safeParse(str(form, "doctor_id"));
  const kind = kinds.safeParse(str(form, "kind"));
  if (!doctorId.success || !kind.success) return { error: "Choose a constraint type." };

  const row: Record<string, unknown> = {
    org_id: ctx.orgId,
    doctor_id: doctorId.data,
    kind: kind.data,
    status: "approved",
    note: str(form, "note")?.slice(0, 500) ?? null,
    created_by: ctx.user.id,
  };

  switch (kind.data) {
    case "pto":
    case "day_off": {
      const from = isoDate.safeParse(str(form, "date_from"));
      const to = isoDate.safeParse(str(form, "date_to") ?? str(form, "date_from"));
      if (!from.success || !to.success) return { error: "Enter a valid date range." };
      if (to.data < from.data) return { error: "The end date is before the start date." };
      row.date_from = from.data;
      row.date_to = to.data;
      break;
    }
    case "clinic_day": {
      const wd = /^[0-4]$/.exec(str(form, "weekday") ?? "");
      if (!wd) return { error: "Clinic day must be Sunday to Thursday." };
      row.weekday = Number(wd[0]);
      break;
    }
    case "avoid_weekday": {
      const wd = /^[0-6]$/.exec(str(form, "weekday") ?? "");
      if (!wd) return { error: "Choose a weekday." };
      row.weekday = Number(wd[0]);
      break;
    }
    case "prefer_weekend":
      break;
  }

  if (SINGLETON.has(kind.data)) {
    await ctx.supabase.from("doctor_constraints").delete().eq("doctor_id", doctorId.data).eq("kind", kind.data);
  }
  const { data, error } = await ctx.supabase.from("doctor_constraints").insert(row).select("id").single();
  if (error) return { error: "Could not save the constraint." };

  await audit(ctx, "constraint.create", "doctor_constraint", data.id, null, row);
  revalidatePath(`/doctors/${doctorId.data}`);
  return undefined;
}

export async function removeConstraint(form: FormData): Promise<void> {
  const ctx = await requireAdmin();
  const id = uuid.safeParse(str(form, "id"));
  if (!id.success) return;
  const { data: before } = await ctx.supabase.from("doctor_constraints").select("*").eq("id", id.data).maybeSingle();
  if (!before) return;
  const { error } = await ctx.supabase.from("doctor_constraints").delete().eq("id", id.data);
  if (error) return;
  await audit(ctx, "constraint.delete", "doctor_constraint", id.data, before, null);
  revalidatePath(`/doctors/${before.doctor_id}`);
}

export async function reviewConstraint(form: FormData): Promise<void> {
  const ctx = await requireAdmin();
  const id = uuid.safeParse(str(form, "id"));
  const status = z.enum(["approved", "rejected"]).safeParse(str(form, "status"));
  if (!id.success || !status.success) return;
  const { data, error } = await ctx.supabase
    .from("doctor_constraints")
    .update({ status: status.data })
    .eq("id", id.data)
    .select("doctor_id, kind, date_from, date_to")
    .maybeSingle();
  if (error || !data) return;
  if (status.data === "approved" && SINGLETON.has(data.kind)) {
    // One clinic day / weekend preference per doctor: the newly approved one replaces older approved ones.
    await ctx.supabase.from("doctor_constraints").delete().eq("doctor_id", data.doctor_id).eq("kind", data.kind).eq("status", "approved").neq("id", id.data);
  }
  if (status.data === "approved" && (data.kind === "pto" || data.kind === "day_off")) {
    await enqueue([
      {
        orgId: ctx.orgId,
        doctorId: data.doctor_id,
        kind: "pto_approved",
        dedupeKey: `pto:${id.data}`,
        payload: { from: data.date_from, to: data.date_to },
      },
    ]);
    await dispatchPending(10);
  }
  await audit(ctx, `constraint.${status.data}`, "doctor_constraint", id.data, null, { status: status.data });
  revalidatePath(`/doctors/${data.doctor_id}`);
}
