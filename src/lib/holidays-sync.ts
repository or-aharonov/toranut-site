import { hebcalUrl, parseHebcal } from "@/domain/holidays";
import type { Ctx } from "./schedule-data";

/**
 * Makes sure the Jewish holidays for the month's year exist. Best effort: any failure is swallowed,
 * the calendar simply shows no holidays. Only runs when the org has no Jewish holidays that year,
 * so manual edits and removals are never overwritten on later visits.
 */
export async function ensureJewishHolidays(ctx: Ctx, month: string): Promise<void> {
  const year = Number(month.slice(0, 4));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return;
  try {
    const { data: existing } = await ctx.supabase
      .from("holidays")
      .select("day, is_eve, category")
      .eq("org_id", ctx.orgId)
      .gte("day", `${year}-01-01`)
      .lte("day", `${year}-12-31`);
    const rows0 = (existing ?? []) as { day: string; is_eve: boolean; category: string }[];
    if (rows0.some((h) => h.category === "jewish")) return;
    const have = new Set(rows0.map((h) => `${h.day}|${h.is_eve}`));

    const res = await fetch(hebcalUrl(year), { cache: "no-store", signal: AbortSignal.timeout(5_000) });
    if (!res.ok) return;
    const fresh = parseHebcal(await res.json()).filter((r) => !have.has(`${r.day}|${r.is_eve}`));
    if (fresh.length === 0) return;
    await ctx.supabase.from("holidays").insert(fresh.map((r) => ({ ...r, org_id: ctx.orgId, category: "jewish" })));
  } catch {
    /* informational data only */
  }
}
