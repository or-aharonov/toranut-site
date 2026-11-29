"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, requireAdmin } from "@/lib/admin";
import { parseDoctorsCsv } from "@/domain/doctors-csv";

export type FormState = { error?: string; message?: string } | undefined;

const MAX_CSV_CHARS = 200_000;

function str(form: FormData, key: string): string | undefined {
  const v = form.get(key);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

const doctorSchema = z.object({
  full_name: z.string().min(2, "Name must be at least 2 characters.").max(120),
  email: z.string().toLowerCase().email("Enter a valid email.").max(200),
  phone: z.string().max(40).optional(),
  residency_year: z.string().regex(/^[1-8]$/, "Residency year must be 1 to 8.").optional(),
  start_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be a valid date.")
    .optional(),
  notes: z.string().max(1000).optional(),
});

function readDoctor(form: FormData) {
  const parsed = doctorSchema.safeParse({
    full_name: str(form, "full_name"),
    email: str(form, "email"),
    phone: str(form, "phone"),
    residency_year: str(form, "residency_year"),
    start_date: str(form, "start_date"),
    notes: str(form, "notes"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." } as const;
  const d = parsed.data;
  return {
    value: {
      full_name: d.full_name,
      email: d.email,
      phone: d.phone ?? null,
      residency_year: d.residency_year ? Number(d.residency_year) : null,
      start_date: d.start_date ?? null,
      notes: d.notes ?? null,
    },
  } as const;
}

const DUPLICATE = "A doctor with this email already exists.";

export async function createDoctor(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const r = readDoctor(form);
  if ("error" in r) return { error: r.error };

  const { data, error } = await ctx.supabase
    .from("doctors")
    .insert({ ...r.value, org_id: ctx.orgId, department_id: ctx.departmentId })
    .select("id")
    .single();
  if (error) return { error: error.code === "23505" ? DUPLICATE : "Could not save the doctor." };

  await audit(ctx, "doctor.create", "doctor", data.id, null, r.value);
  revalidatePath("/doctors");
  redirect("/doctors");
}

export async function updateDoctor(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const id = str(form, "id");
  if (!id || !z.string().uuid().safeParse(id).success) return { error: "Unknown doctor." };
  const r = readDoctor(form);
  if ("error" in r) return { error: r.error };

  const { data: before } = await ctx.supabase.from("doctors").select("*").eq("id", id).single();
  const { error } = await ctx.supabase.from("doctors").update(r.value).eq("id", id);
  if (error) return { error: error.code === "23505" ? DUPLICATE : "Could not save the doctor." };

  await audit(ctx, "doctor.update", "doctor", id, before, r.value);
  revalidatePath("/doctors");
  redirect("/doctors");
}

/** Doctors are never deleted: shifts and history reference them. Deactivate instead. */
export async function setDoctorActive(form: FormData): Promise<void> {
  const ctx = await requireAdmin();
  const id = str(form, "id");
  if (!id || !z.string().uuid().safeParse(id).success) return;
  const active = str(form, "active") === "true";

  const { error } = await ctx.supabase
    .from("doctors")
    .update({ active, deactivated_at: active ? null : new Date().toISOString() })
    .eq("id", id);
  if (error) return;

  await audit(ctx, active ? "doctor.activate" : "doctor.deactivate", "doctor", id, null, { active });
  revalidatePath("/doctors");
}

export async function importDoctors(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const csv = form.get("csv");
  if (typeof csv !== "string" || csv.trim() === "") return { error: "Choose a CSV file first." };
  if (csv.length > MAX_CSV_CHARS) return { error: "File is too large." };

  // The browser showed a preview using the same parser, but only this run counts.
  const { rows, issues } = parseDoctorsCsv(csv);
  if (issues.length > 0) return { error: `Fix ${issues.length} problem(s) in the file and try again.` };

  const { data: existing, error: readError } = await ctx.supabase.from("doctors").select("email");
  if (readError) return { error: "Could not read existing doctors." };
  const taken = new Set<string>((existing ?? []).map((d: { email: string }) => d.email.toLowerCase()));
  const fresh = rows.filter((r) => !taken.has(r.email));
  const skipped = rows.length - fresh.length;

  if (fresh.length > 0) {
    const { error } = await ctx.supabase
      .from("doctors")
      .insert(fresh.map((r) => ({ ...r, org_id: ctx.orgId, department_id: ctx.departmentId })));
    if (error) return { error: error.code === "23505" ? DUPLICATE : "Import failed. Nothing was saved." };
  }

  await audit(ctx, "doctor.import", "doctor", null, null, { added: fresh.length, skipped });
  revalidatePath("/doctors");
  redirect(`/doctors?imported=${fresh.length}&skipped=${skipped}`);
}

/**
 * Permanent delete. Only allowed for a doctor with no schedule history: saved schedules are
 * immutable snapshots, so a doctor who appears in any version (draft, final or archived) or
 * has comp days can only be deactivated.
 */
export async function deleteDoctor(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const id = str(form, "id");
  if (!id || !z.string().uuid().safeParse(id).success) return { error: "Unknown doctor." };
  if (form.get("confirm") !== "on") return { error: "Tick the box to confirm." };

  const { data: doctor } = await ctx.supabase.from("doctors").select("*").eq("id", id).maybeSingle();
  if (!doctor) return { error: "Unknown doctor." };

  const count = async (table: string) => {
    const { count: n } = await ctx.supabase.from(table).select("id", { count: "exact", head: true }).eq("doctor_id", id);
    return n ?? 0;
  };
  const [shifts, office, comps] = await Promise.all([count("shifts"), count("friday_office"), count("comp_days")]);
  if (shifts + office + comps > 0) {
    return {
      error: `Cannot delete: ${doctor.full_name} appears in saved schedules (${shifts} duties, ${office} Friday office, ${comps} comp days). Schedules are never rewritten, so deactivate instead.`,
    };
  }

  const { error } = await ctx.supabase.from("doctors").delete().eq("id", id);
  if (error) return { error: "Could not delete the doctor." };

  await audit(ctx, "doctor.delete", "doctor", id, doctor, null);
  revalidatePath("/doctors");
  redirect("/doctors");
}
