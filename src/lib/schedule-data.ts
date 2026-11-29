import type { T } from "@/lib/i18n/translate";
import type { requireAdmin } from "@/lib/admin";
import { shiftWindow } from "@/lib/time";
import { eachDayOfMonth } from "@/domain/dates";
import { shiftMonth } from "@/domain/solver";
import type { FairnessResult } from "@/domain/scoring";
import type { Assignment, Constraint, DoctorInput, FridayOfficeRow, ValidationResult } from "@/domain/rules";

export type Ctx = Awaited<ReturnType<typeof requireAdmin>>;

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Doctors with their APPROVED constraints. `all` includes inactive doctors so old schedules still show names. */
export async function loadDoctors(ctx: Ctx) {
  const { data: rows } = await ctx.supabase.from("doctors").select("id, full_name, active");
  const { data: cons } = await ctx.supabase
    .from("doctor_constraints")
    .select("doctor_id, kind, date_from, date_to, weekday, max_value, status")
    .eq("status", "approved");
  const byDoctor = new Map<string, Constraint[]>();
  for (const c of cons ?? []) byDoctor.set(c.doctor_id, [...(byDoctor.get(c.doctor_id) ?? []), c as Constraint]);

  const all: { id: string; name: string; active: boolean }[] = (rows ?? []).map((d: { id: string; full_name: string; active: boolean }) => ({
    id: d.id,
    name: d.full_name,
    active: d.active,
  }));
  const inputs: DoctorInput[] = all.map((d) => ({ id: d.id, name: d.name, constraints: byDoctor.get(d.id) ?? [] }));
  return { all, inputs, active: inputs.filter((d) => all.find((a) => a.id === d.id)?.active) };
}

/** Duties just outside the month from FINAL schedules, so day-to-day rules hold across the boundary. */
export async function loadNeighbors(ctx: Ctx, month: string): Promise<Assignment[]> {
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const edgeDays = [eachDayOfMonth(prev).at(-1)!, `${next}-01`];
  const { data: finals } = await ctx.supabase
    .from("schedule_versions")
    .select("id")
    .in("month", [`${prev}-01`, `${next}-01`])
    .eq("status", "final");
  if (!finals || finals.length === 0) return [];
  const { data: edge } = await ctx.supabase
    .from("shifts")
    .select("shift_date, doctor_id")
    .in("version_id", finals.map((f: { id: string }) => f.id))
    .in("shift_date", edgeDays);
  return (edge ?? []).map((s: { shift_date: string; doctor_id: string }) => ({ date: s.shift_date, doctorId: s.doctor_id }));
}

export type SaveArgs = {
  month: string;
  assignments: readonly Assignment[];
  friday: readonly FridayOfficeRow[];
  validation: ValidationResult;
  fairness: FairnessResult;
  params: Record<string, unknown>;
  parentId?: string;
  /** Dates pinned by the admin: stored as source 'manual', locked, and kept by "regenerate keeping pins". */
  pinned?: ReadonlySet<string>;
};

/** Writes a NEW draft version (history is never rewritten). Rolls back the half-written draft on failure. */
export async function saveVersion(ctx: Ctx, a: SaveArgs): Promise<{ id: string } | { error: string }> {
  const { data: last } = await ctx.supabase
    .from("schedule_versions")
    .select("version_no")
    .eq("department_id", ctx.departmentId)
    .eq("month", `${a.month}-01`)
    .order("version_no", { ascending: false })
    .limit(1);
  const versionNo = (last?.[0]?.version_no ?? 0) + 1;
  const [y, m] = a.month.split("-").map(Number) as [number, number];

  const { data: version, error } = await ctx.supabase
    .from("schedule_versions")
    .insert({
      org_id: ctx.orgId,
      department_id: ctx.departmentId,
      month: `${a.month}-01`,
      version_no: versionNo,
      label: `${MONTHS[m - 1]} ${y} v${versionNo}`,
      status: "draft",
      score: {
        fairness: a.fairness.fairness,
        categories: a.fairness.categories,
        hardViolations: a.validation.hardCount,
        softViolations: a.validation.softCount,
        perDoctor: a.fairness.perDoctor,
        violations: a.validation.violations.slice(0, 100),
      },
      params: a.params,
      parent_id: a.parentId ?? null,
      created_by: ctx.user.id,
    })
    .select("id")
    .single();
  if (error) return { error: "Could not save the schedule." };

  const pinned = a.pinned ?? new Set<string>();
  const shiftRows = a.assignments.map((s) => ({
    org_id: ctx.orgId,
    version_id: version.id,
    shift_date: s.date,
    doctor_id: s.doctorId,
    source: pinned.has(s.date) ? "manual" : "auto",
    locked: pinned.has(s.date),
    ...shiftWindow(s.date),
  }));
  const officeRows = a.friday.flatMap((f) =>
    f.doctorIds.map((doctorId) => ({ org_id: ctx.orgId, version_id: version.id, office_date: f.date, doctor_id: doctorId })),
  );

  const s1 = await ctx.supabase.from("shifts").insert(shiftRows);
  const s2 = s1.error ? s1 : officeRows.length > 0 ? await ctx.supabase.from("friday_office").insert(officeRows) : s1;
  if (s2.error) {
    await ctx.supabase.from("schedule_versions").delete().eq("id", version.id);
    return { error: "Could not save the schedule's duties. Nothing was kept." };
  }
  return { id: version.id };
}

/** A saved version's duties and Friday office rows, in domain shape. */
export async function loadVersionSchedule(ctx: Ctx, versionId: string): Promise<{ assignments: Assignment[]; friday: FridayOfficeRow[] }> {
  const [{ data: shifts }, { data: office }] = await Promise.all([
    ctx.supabase.from("shifts").select("shift_date, doctor_id").eq("version_id", versionId),
    ctx.supabase.from("friday_office").select("office_date, doctor_id").eq("version_id", versionId),
  ]);
  const assignments = ((shifts ?? []) as { shift_date: string; doctor_id: string }[]).map((s) => ({ date: s.shift_date, doctorId: s.doctor_id }));
  const byDate = new Map<string, string[]>();
  for (const o of (office ?? []) as { office_date: string; doctor_id: string }[]) {
    byDate.set(o.office_date, [...(byDate.get(o.office_date) ?? []), o.doctor_id]);
  }
  return { assignments, friday: [...byDate.entries()].map(([date, doctorIds]) => ({ date, doctorIds })) };
}

/** "January 2027 v2" in the active language. The stored English label is never shown directly. */
export function versionLabel(month: string, versionNo: number, t: T): string {
  return `${t(MONTHS[Number(month.slice(5, 7)) - 1] ?? "")} ${month.slice(0, 4)} v${versionNo}`;
}
