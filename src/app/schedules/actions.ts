"use server";

import { ensureJewishHolidays } from "@/lib/holidays-sync";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, requireAdmin } from "@/lib/admin";
import { loadDoctors, loadNeighbors, saveVersion } from "@/lib/schedule-data";
import { dayOfWeek, eachDayOfMonth } from "@/domain/dates";
import { DEFAULT_ITERATIONS, generateSchedule } from "@/domain/solver";
import { fairness } from "@/domain/scoring";
import { validateSchedule, type Assignment } from "@/domain/rules";
import type { FormState } from "../doctors/actions";

const monthRe = /^\d{4}-(0[1-9]|1[0-2])$/;
const uuid = z.string().uuid();

export async function generateMonth(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const month = String(form.get("month") ?? "");
  if (!monthRe.test(month)) return { error: "Choose a month." };

  const { active } = await loadDoctors(ctx);
  if (active.length < 3) return { error: "Add at least 3 active doctors first." };

  await ensureJewishHolidays(ctx, month);
  const neighbors = await loadNeighbors(ctx, month);
  const seed = Math.floor(Math.random() * 2_000_000_000);
  const r = generateSchedule({ month, doctors: active, neighbors, seed, iterations: DEFAULT_ITERATIONS });

  const saved = await saveVersion(ctx, {
    month,
    assignments: r.assignments,
    friday: r.friday,
    validation: r.validation,
    fairness: r.fairness,
    params: { seed, iterations: r.iterations },
  });
  if ("error" in saved) return { error: saved.error };

  await audit(ctx, "version.generate", "schedule_version", saved.id, null, { month, seed, fairness: r.fairness.fairness });
  revalidatePath("/schedules");
  redirect(`/schedules/${saved.id}`);
}

/** New version from a parent: same month, parent's pinned duties stay exactly where they are. */
export async function regenerateKeepingPins(form: FormData): Promise<void> {
  const ctx = await requireAdmin();
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;

  const { data: parent } = await ctx.supabase.from("schedule_versions").select("id, month").eq("id", id.data).maybeSingle();
  if (!parent) return;
  const month = String(parent.month).slice(0, 7);
  const { data: pins } = await ctx.supabase.from("shifts").select("shift_date, doctor_id").eq("version_id", id.data).eq("locked", true);
  const locked: Assignment[] = (pins ?? []).map((p: { shift_date: string; doctor_id: string }) => ({ date: p.shift_date, doctorId: p.doctor_id }));

  const { active } = await loadDoctors(ctx);
  if (active.length < 3) return;
  const neighbors = await loadNeighbors(ctx, month);
  const seed = Math.floor(Math.random() * 2_000_000_000);
  const r = generateSchedule({ month, doctors: active, locked, neighbors, seed, iterations: DEFAULT_ITERATIONS });

  const saved = await saveVersion(ctx, {
    month,
    assignments: r.assignments,
    friday: r.friday,
    validation: r.validation,
    fairness: r.fairness,
    params: { seed, iterations: r.iterations, regeneratedFrom: id.data, pins: locked.length },
    parentId: id.data,
    pinned: new Set(locked.map((l) => l.date)),
  });
  if ("error" in saved) return;

  await audit(ctx, "version.regenerate", "schedule_version", saved.id, null, { from: id.data, pins: locked.length });
  revalidatePath("/schedules");
  redirect(`/schedules/${saved.id}`);
}

const payloadSchema = z.object({
  parentId: z.string().uuid(),
  assignments: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), doctorId: z.string().uuid() })).max(31),
  officeOnly: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), doctorId: z.string().uuid().nullable() })).max(6),
});

/** Saves the admin's manual edits as a NEW draft version. The server re-validates everything. */
export async function saveEdited(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("payload") ?? ""));
  } catch {
    return { error: "Bad request." };
  }
  const p = payloadSchema.safeParse(raw);
  if (!p.success) return { error: "Bad request." };

  const { data: parent } = await ctx.supabase.from("schedule_versions").select("id, month, status").eq("id", p.data.parentId).maybeSingle();
  if (!parent) return { error: "Unknown schedule." };
  const month = String(parent.month).slice(0, 7);

  const days = new Set(eachDayOfMonth(month));
  if (p.data.assignments.some((a) => !days.has(a.date))) return { error: "A duty is outside this month." };

  const { inputs, active } = await loadDoctors(ctx);
  const activeIds = new Set(active.map((d) => d.id));
  if (p.data.assignments.some((a) => !activeIds.has(a.doctorId))) return { error: "Only active doctors can be assigned." };

  const dutyByDate = new Map(p.data.assignments.map((a) => [a.date, a.doctorId]));
  const officeOnly = new Map(p.data.officeOnly.map((o) => [o.date, o.doctorId]));
  const friday = eachDayOfMonth(month)
    .filter((d) => dayOfWeek(d) === 5)
    .map((date) => ({
      date,
      doctorIds: [dutyByDate.get(date), officeOnly.get(date)].filter((x): x is string => !!x),
    }));

  const neighbors = await loadNeighbors(ctx, month);
  const validation = validateSchedule({ month, assignments: p.data.assignments, friday, neighbors }, inputs);
  const fair = fairness(validation.stats, active.map((d) => d.id));

  // Pins: everything that differs from the parent, plus whatever the parent already pinned.
  const { data: parentShifts } = await ctx.supabase.from("shifts").select("shift_date, doctor_id, locked").eq("version_id", parent.id);
  const before = new Map<string, { doctor_id: string; locked: boolean }>(
    (parentShifts ?? []).map((s: { shift_date: string; doctor_id: string; locked: boolean }) => [s.shift_date, s]),
  );
  const pinned = new Set<string>();
  for (const a of p.data.assignments) {
    const b = before.get(a.date);
    if (!b || b.doctor_id !== a.doctorId || b.locked) pinned.add(a.date);
  }

  const saved = await saveVersion(ctx, {
    month,
    assignments: p.data.assignments,
    friday,
    validation,
    fairness: fair,
    params: { editedFrom: parent.id },
    parentId: parent.id,
    pinned,
  });
  if ("error" in saved) return { error: saved.error };

  await audit(ctx, "version.edit", "schedule_version", saved.id, null, { from: parent.id, changed: pinned.size });
  revalidatePath("/schedules");
  redirect(`/schedules/${saved.id}`);
}
