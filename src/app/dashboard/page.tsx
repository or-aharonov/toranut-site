import { getLocale } from "@/lib/i18n/server";
import { getT } from "@/lib/i18n/server";
import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { todayInIsrael } from "@/lib/labels";
import { addDays } from "@/domain/dates";
import { shiftMonth } from "@/domain/solver";
import { MONTHS } from "@/lib/schedule-data";

const card = "rounded-lg border p-4";


export default async function DashboardPage() {
  const { supabase, orgId } = await requireAdmin();
  const t = await getT();
  const he = (await getLocale()) === "he";
  const today = todayInIsrael();
  const thisMonth = today.slice(0, 7);
  const months = [thisMonth, shiftMonth(thisMonth, 1)];
  const weekAhead = addDays(today, 14);

  const [{ data: org }, doctors, pending, versions, comps, hols] = await Promise.all([
    supabase.from("organizations").select("name").eq("id", orgId).single(),
    supabase.from("doctors").select("id", { count: "exact", head: true }).eq("active", true),
    supabase.from("doctor_constraints").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase
      .from("schedule_versions")
      .select("id, month, status, version_no, label")
      .in("month", months.map((m) => `${m}-01`))
      .in("status", ["draft", "final"])
      .order("version_no", { ascending: false }),
    supabase.from("comp_days").select("id", { count: "exact", head: true }).eq("state", "earned").gte("valid_until", today),
    supabase.from("holidays").select("day, name_he, name_en, category, is_eve").gte("day", today).lte("day", weekAhead).order("day"),
  ]);

  const vs = (versions.data ?? []) as { id: string; month: string; status: string; version_no: number; label: string }[];
  const finalFor = (m: string) => vs.find((v) => v.month.startsWith(m) && v.status === "final");
  const draftFor = (m: string) => vs.find((v) => v.month.startsWith(m) && v.status === "draft");

  // Who is on duty today and tomorrow, from FINAL schedules only.
  const finalIds = months.map(finalFor).filter(Boolean).map((v) => v!.id);
  const duty = new Map<string, string>();
  if (finalIds.length > 0) {
    const { data: sh } = await supabase
      .from("shifts")
      .select("shift_date, doctor_id")
      .in("version_id", finalIds)
      .in("shift_date", [today, addDays(today, 1)]);
    const rows = (sh ?? []) as { shift_date: string; doctor_id: string }[];
    if (rows.length > 0) {
      const { data: docs } = await supabase.from("doctors").select("id, full_name").in("id", rows.map((r) => r.doctor_id));
      const nm = new Map(((docs ?? []) as { id: string; full_name: string }[]).map((d) => [d.id, d.full_name]));
      for (const r of rows) duty.set(r.shift_date, nm.get(r.doctor_id) ?? "?");
    }
  }

  return (
    <AdminShell title={org?.name ?? t("Dashboard")}>
      <div className="grid gap-3 sm:grid-cols-2">
        <section className={card}>
          <h2 className="mb-2 font-bold">{t("On duty")}</h2>
          <p className="text-sm">{t("Today:")} {duty.get(today) ?? t("no final schedule")}</p>
          <p className="text-sm">{t("Tomorrow:")} {duty.get(addDays(today, 1)) ?? t("no final schedule")}</p>
        </section>

        <section className={card}>
          <h2 className="mb-2 font-bold">{t("Schedules")}</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {months.map((m) => {
              const f = finalFor(m);
              const d = draftFor(m);
              return (
                <li key={m}>
                  {t(MONTHS[Number(m.slice(5)) - 1]!)} {m.slice(0, 4)}:{" "}
                  {f ? (
                    <Link href={`/schedules/${f.id}`} className="underline">{t("final")}</Link>
                  ) : d ? (
                    <Link href={`/schedules/${d.id}`} className="underline">{t("draft only, not finalized")}</Link>
                  ) : (
                    <Link href="/schedules" className="underline">{t("not generated yet")}</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className={card}>
          <h2 className="mb-2 font-bold">{t("Needs attention")}</h2>
          <ul className="flex flex-col gap-1 text-sm">
            <li>
              <Link href="/doctors" className="underline">{t("{n} pending request(s)", { n: pending.count ?? 0 })}</Link>
            </li>
            <li>
              <Link href="/comp-days" className="underline">{t("{n} open comp day(s)", { n: comps.count ?? 0 })}</Link>
            </li>
            <li>
              <Link href="/doctors" className="underline">{t("{n} active doctor(s)", { n: doctors.count ?? 0 })}</Link>
            </li>
          </ul>
        </section>

        <section className={card}>
          <h2 className="mb-2 font-bold">{t("Next 14 days: holidays")}</h2>
          {(hols.data ?? []).length === 0 ? (
            <p className="text-sm" style={{ color: "var(--muted)" }}>{t("None listed.")} <Link href="/holidays" className="underline">{t("Import holidays")}</Link></p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {(hols.data as { day: string; name_he: string; name_en: string | null }[]).map((h, i) => (
                <li key={`${h.day}${i}`}>
                  <span dir="ltr">{h.day}</span> {he ? h.name_he : (h.name_en ?? h.name_he)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
