"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { enqueue, dispatchPending } from "@/lib/notify";
import { planFinalizeNotifications } from "@/domain/notifications";
import { MONTHS } from "@/lib/schedule-data";
import { audit, requireAdmin } from "@/lib/admin";
import { loadDoctors, loadNeighbors, loadVersionSchedule, saveVersion } from "@/lib/schedule-data";
import { eachDayOfMonth } from "@/domain/dates";
import { deriveCompDays, validateSchedule } from "@/domain/rules";
import { fairness } from "@/domain/scoring";
import type { FormState } from "../doctors/actions";

const uuid = z.string().uuid();

/**
 * Draft -> final. Re-validates on the server and refuses when any hard rule is broken.
 * The previous final for the month is archived (never deleted). Comp days are created for
 * Friday/Saturday duties; comp days already spent are left alone, unspent ones from the
 * replaced final that are no longer earned are voided.
 */
export async function finalizeVersion(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { error: "Bad request." };

  const { data: v } = await ctx.supabase.from("schedule_versions").select("id, month, status, label").eq("id", id.data).maybeSingle();
  if (!v) return { error: "Unknown schedule." };
  if (v.status !== "draft") return { error: "Only a draft can be finalized." };
  const month = String(v.month).slice(0, 7);

  const sched = await loadVersionSchedule(ctx, v.id);
  const { inputs } = await loadDoctors(ctx);
  const neighbors = await loadNeighbors(ctx, month);
  const validation = validateSchedule({ month, assignments: sched.assignments, friday: sched.friday, neighbors }, inputs);
  if (validation.hardCount > 0) {
    return { error: `${validation.hardCount} rule problem(s) must be fixed before finalizing. Edit the draft and save it as a new version.` };
  }

  let previous: { date: string; doctorId: string }[] | null = null;
  const { data: oldFinal } = await ctx.supabase
    .from("schedule_versions")
    .select("id")
    .eq("month", v.month)
    .eq("department_id", ctx.departmentId)
    .eq("status", "final")
    .maybeSingle();

  if (oldFinal) {
    previous = (await loadVersionSchedule(ctx, oldFinal.id)).assignments;
    const { error } = await ctx.supabase.from("schedule_versions").update({ status: "archived" }).eq("id", oldFinal.id);
    if (error) return { error: "Could not archive the current final schedule." };
  }
  const { error: flipErr } = await ctx.supabase.from("schedule_versions").update({ status: "final" }).eq("id", v.id).eq("status", "draft");
  if (flipErr) {
    if (oldFinal) await ctx.supabase.from("schedule_versions").update({ status: "final" }).eq("id", oldFinal.id);
    return { error: "Could not finalize. Nothing was changed." };
  }

  // Comp days.
  const earned = deriveCompDays(sched.assignments, sched.friday);
  const key = (d: string, e: string) => `${d}|${e}`;
  const earnedKeys = new Set(earned.map((e) => key(e.doctorId, e.earnedFor)));
  const first = `${month}-01`;
  const { data: existing } = await ctx.supabase
    .from("comp_days")
    .select("id, doctor_id, earned_for, state")
    .gte("earned_for", first)
    .lte("earned_for", eachDayOfMonth(month).at(-1)!)
    .neq("state", "void");
  const rows = (existing ?? []) as { id: string; doctor_id: string; earned_for: string; state: string }[];
  const have = new Set(rows.map((r) => key(r.doctor_id, r.earned_for)));

  const stale = rows.filter((r) => r.state === "earned" && !earnedKeys.has(key(r.doctor_id, r.earned_for))).map((r) => r.id);
  if (stale.length > 0) await ctx.supabase.from("comp_days").update({ state: "void" }).in("id", stale);

  const fresh = earned.filter((e) => !have.has(key(e.doctorId, e.earnedFor)));
  if (fresh.length > 0) {
    await ctx.supabase.from("comp_days").insert(
      fresh.map((e) => ({
        org_id: ctx.orgId,
        doctor_id: e.doctorId,
        earned_for: e.earnedFor,
        valid_from: e.valid_from,
        valid_until: e.valid_until,
        version_id: v.id,
      })),
    );
  }

  const monthLabel = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
  const plan = planFinalizeNotifications({ versionId: v.id, monthLabel, next: sched.assignments, previous });
  await enqueue(plan.map((p) => ({ orgId: ctx.orgId, doctorId: p.doctorId, kind: p.kind, dedupeKey: p.dedupeKey, payload: p.payload })));
  await dispatchPending(50);

  await audit(ctx, "version.finalize", "schedule_version", v.id, { replaced: oldFinal?.id ?? null }, {
    month,
    comp_created: fresh.length,
    comp_voided: stale.length,
    notified: plan.length,
  });
  revalidatePath("/schedules");
  revalidatePath("/comp-days");
  redirect(`/schedules/${v.id}`);
}

/** Restore = copy an older version's duties into a NEW draft. The old version is untouched. */
export async function restoreVersion(form: FormData): Promise<void> {
  const ctx = await requireAdmin();
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  const { data: v } = await ctx.supabase.from("schedule_versions").select("id, month").eq("id", id.data).maybeSingle();
  if (!v) return;
  const month = String(v.month).slice(0, 7);

  const sched = await loadVersionSchedule(ctx, v.id);
  const { inputs, active } = await loadDoctors(ctx);
  const neighbors = await loadNeighbors(ctx, month);
  const validation = validateSchedule({ month, assignments: sched.assignments, friday: sched.friday, neighbors }, inputs);
  const fair = fairness(validation.stats, active.map((d) => d.id));

  const { data: pins } = await ctx.supabase.from("shifts").select("shift_date").eq("version_id", v.id).eq("locked", true);
  const saved = await saveVersion(ctx, {
    month,
    assignments: sched.assignments,
    friday: sched.friday,
    validation,
    fairness: fair,
    params: { restoredFrom: v.id },
    parentId: v.id,
    pinned: new Set((pins ?? []).map((p: { shift_date: string }) => p.shift_date)),
  });
  if ("error" in saved) return;

  await audit(ctx, "version.restore", "schedule_version", saved.id, null, { from: v.id });
  revalidatePath("/schedules");
  redirect(`/schedules/${saved.id}`);
}

/**
 * Permanently deletes a draft or archived version with its duties. The FINAL version cannot be deleted:
 * replace it by finalizing another version (the old one is then archived and can be deleted).
 * Children that point at it as parent keep existing; comp days keep existing without the link.
 */
export async function deleteVersion(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { error: "Bad request." };
  if (form.get("confirm") !== "on") return { error: "Tick the box to confirm." };

  const { data: v } = await ctx.supabase.from("schedule_versions").select("id, label, status, month, version_no").eq("id", id.data).maybeSingle();
  if (!v) return { error: "Unknown schedule." };
  if (v.status === "final") return { error: "The final schedule cannot be deleted. Finalize another version first; this one is then archived and can be deleted." };

  await ctx.supabase.from("schedule_versions").update({ parent_id: null }).eq("parent_id", v.id);
  await ctx.supabase.from("comp_days").update({ version_id: null }).eq("version_id", v.id);
  const { error } = await ctx.supabase.from("schedule_versions").delete().eq("id", v.id);
  if (error) return { error: "Could not delete the schedule." };

  await audit(ctx, "version.delete", "schedule_version", v.id, v, null);
  revalidatePath("/schedules");
  redirect("/schedules");
}
