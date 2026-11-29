"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, requireAdmin } from "@/lib/admin";
import { hebcalUrl, parseHebcal, type HolidayRow } from "@/domain/holidays";
import { islamicHolidaysForYear } from "@/domain/islamic-holidays";
import type { FormState } from "../doctors/actions";

function str(form: FormData, key: string): string | undefined {
  const v = form.get(key);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

export async function importHolidays(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const year = Number(str(form, "year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return { error: "Enter a year between 2020 and 2100." };

  let json: unknown;
  try {
    const res = await fetch(hebcalUrl(year), { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return { error: `Hebcal answered with an error (${res.status}). Try again later.` };
    json = await res.json();
  } catch {
    return { error: "Could not reach Hebcal. Try again later." };
  }

  return saveHolidays(ctx, year, "jewish", parseHebcal(json));
}

export async function importMuslimHolidays(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const year = Number(str(form, "year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return { error: "Enter a year between 2020 and 2100." };
  return saveHolidays(ctx, year, "muslim", islamicHolidaysForYear(year));
}

async function saveHolidays(
  ctx: Awaited<ReturnType<typeof requireAdmin>>,
  year: number,
  category: "jewish" | "muslim",
  rows: HolidayRow[],
): Promise<FormState> {
  if (rows.length === 0) return { error: "No holidays found for that year." };

  const { data: existing } = await ctx.supabase
    .from("holidays")
    .select("day, is_eve")
    .gte("day", `${year}-01-01`)
    .lte("day", `${year}-12-31`)
    .eq("org_id", ctx.orgId);
  const have = new Set<string>((existing ?? []).map((h: { day: string; is_eve: boolean }) => `${h.day}|${h.is_eve}`));
  const fresh = rows.filter((r) => !have.has(`${r.day}|${r.is_eve}`));

  if (fresh.length > 0) {
    const { error } = await ctx.supabase.from("holidays").insert(fresh.map((r) => ({ ...r, org_id: ctx.orgId, category })));
    if (error) return { error: "Could not save the holidays." };
  }
  await audit(ctx, `holiday.import.${category}`, "holiday", null, null, { year, added: fresh.length });
  revalidatePath("/holidays");
  return { message: `Added ${fresh.length} holiday(s) for ${year}; ${rows.length - fresh.length} already existed.` };
}

export async function addHoliday(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await requireAdmin();
  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(str(form, "day"));
  const name_he = str(form, "name_he");
  if (!day.success || !name_he) return { error: "Enter a date and a Hebrew name." };

  const { error } = await ctx.supabase.from("holidays").insert({
    org_id: ctx.orgId,
    day: day.data,
    name_he: name_he.slice(0, 120),
    name_en: str(form, "name_en")?.slice(0, 120) ?? null,
    is_eve: form.get("is_eve") === "on",
    category: "custom",
  });
  if (error) return { error: error.code === "23505" ? "That holiday already exists." : "Could not save the holiday." };

  await audit(ctx, "holiday.create", "holiday", null, null, { day: day.data, name_he });
  revalidatePath("/holidays");
  return undefined;
}

export async function removeHoliday(form: FormData): Promise<void> {
  const ctx = await requireAdmin();
  const id = z.string().uuid().safeParse(str(form, "id"));
  if (!id.success) return;
  const { error } = await ctx.supabase.from("holidays").delete().eq("id", id.data).eq("org_id", ctx.orgId);
  if (error) return;
  await audit(ctx, "holiday.delete", "holiday", id.data, null, null);
  revalidatePath("/holidays");
}
