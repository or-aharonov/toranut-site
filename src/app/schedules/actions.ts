"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/admin";
import { shiftWindow } from "@/lib/time";
import { eachDayOfMonth } from "@/domain/dates";
import { generateSchedule, shiftMonth, DEFAULT_ITERATIONS } from "@/domain/solver";
import type { Assignment, Constraint, DoctorInput } from "@/domain/rules";
import type { FormState } from "../doctors/actions";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export async function generateMonth(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const month = String(form.get("month") ?? "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { error: "Choose a month." };

  const { data: docRows, error: docErr } = await ctx.supabase.from("doctors").select("id, full_name").eq("active", true);
  if (docErr) return { error: "Could not read doctors." };
  if (!docRows || docRows.length < 3) return { error: "Add at least 3 active doctors first." };

  const { data: conRows } = await ctx.supabase
    .from("doctor_constraints")
    .select("doctor_id, kind, date_from, date_to, weekday, max_value, status")
    .eq("status", "approved");
  const byDoctor = new Map<string, Constraint[]>();
  for (const c of conRows ?? []) {
    byDoctor.set(c.doctor_id, [...(byDoctor.get(c.doctor_id) ?? []), c as Constraint]);
  }
  const doctors: DoctorInput[] = docRows.map((d: { id: string; full_name: string }) => ({
    id: d.id,
    name: d.full_name,
    constraints: byDoctor.get(d.id) ?? [],
  }));

  // Duties just outside the month from FINAL schedules, so the day-to-day rules hold across the boundary.
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const edgeDays = [eachDayOfMonth(prev).at(-1)!, `${next}-01`];
  const { data: finals } = await ctx.supabase
    .from("schedule_versions")
    .select("id")
    .in("month", [`${prev}-01`, `${next}-01`])
    .eq("status", "final");
  let neighbors: Assignment[] = [];
  if (finals && finals.length > 0) {
    const { data: edge } = await ctx.supabase
      .from("shifts")
      .select("shift_date, doctor_id")
      .in("version_id", finals.map((f: { id: string }) => f.id))
      .in("shift_date", edgeDays);
    neighbors = (edge ?? []).map((s: { shift_date: string; doctor_id: string }) => ({ date: s.shift_date, doctorId: s.doctor_id }));
  }

  const seed = Math.floor(Math.random() * 2_000_000_000);
  const result = generateSchedule({ month, doctors, neighbors, seed, iterations: DEFAULT_ITERATIONS });

  const { data: last } = await ctx.supabase
    .from("schedule_versions")
    .select("version_no")
    .eq("department_id", ctx.departmentId)
    .eq("month", `${month}-01`)
    .order("version_no", { ascending: false })
    .limit(1);
  const versionNo = (last?.[0]?.version_no ?? 0) + 1;
  const [y, m] = month.split("-").map(Number) as [number, number];

  const { data: version, error: verErr } = await ctx.supabase
    .from("schedule_versions")
    .insert({
      org_id: ctx.orgId,
      department_id: ctx.departmentId,
      month: `${month}-01`,
      version_no: versionNo,
      label: `${MONTHS[m - 1]} ${y} v${versionNo}`,
      status: "draft",
      score: {
        fairness: result.fairness.fairness,
        categories: result.fairness.categories,
        hardViolations: result.validation.hardCount,
        softViolations: result.validation.softCount,
        perDoctor: result.fairness.perDoctor,
        violations: result.validation.violations.slice(0, 100),
      },
      params: { seed, iterations: result.iterations },
      created_by: ctx.user.id,
    })
    .select("id")
    .single();
  if (verErr) return { error: "Could not save the schedule." };

  const shiftRows = result.assignments.map((a) => ({
    org_id: ctx.orgId,
    version_id: version.id,
    shift_date: a.date,
    doctor_id: a.doctorId,
    source: "auto",
    ...shiftWindow(a.date),
  }));
  const officeRows = result.friday.flatMap((f) =>
    f.doctorIds.map((doctorId) => ({ org_id: ctx.orgId, version_id: version.id, office_date: f.date, doctor_id: doctorId })),
  );

  const s1 = await ctx.supabase.from("shifts").insert(shiftRows);
  const s2 = s1.error ? s1 : officeRows.length > 0 ? await ctx.supabase.from("friday_office").insert(officeRows) : s1;
  if (s2.error) {
    // Roll back the half-written draft we just created (children cascade).
    await ctx.supabase.from("schedule_versions").delete().eq("id", version.id);
    return { error: "Could not save the schedule's duties. Nothing was kept." };
  }

  await audit(ctx, "version.generate", "schedule_version", version.id, null, { month, seed, fairness: result.fairness.fairness });
  revalidatePath("/schedules");
  redirect(`/schedules/${version.id}`);
}

