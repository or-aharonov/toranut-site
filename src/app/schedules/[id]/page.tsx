import { getLocale } from "@/lib/i18n/server";
import { INTL_TAG } from "@/lib/i18n/translate";
import { getT } from "@/lib/i18n/server";
import { ensureJewishHolidays } from "@/lib/holidays-sync";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { versionLabel, loadDoctors, loadNeighbors } from "@/lib/schedule-data";
import { dayOfWeek, eachDayOfMonth } from "@/domain/dates";
import { regenerateKeepingPins } from "../actions";
import { DeleteVersion } from "./DeleteVersion";
import { FinalizeButton } from "./FinalizeButton";
import { restoreVersion } from "../lifecycle";
import Link from "next/link";
import { ScheduleEditor } from "./ScheduleEditor";

type Score = {
  hardViolations?: number;
  perDoctor?: Record<string, { duties: number; weekendDuties: number; fridayOffice: number }>;
};

export default async function ScheduleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const ctx = await requireAdmin();
  const { supabase } = ctx;
  const { data: version } = await supabase.from("schedule_versions").select("*").eq("id", id).maybeSingle();
  if (!version) notFound();
  const month = String(version.month).slice(0, 7);
  const days = eachDayOfMonth(month);
  await ensureJewishHolidays(ctx, month);

  const [{ data: shifts }, { data: office }, { data: hol }, doctors, neighbors] = await Promise.all([
    supabase.from("shifts").select("shift_date, doctor_id, locked").eq("version_id", id),
    supabase.from("friday_office").select("office_date, doctor_id").eq("version_id", id),
    supabase.from("holidays").select("day, name_he, name_en, category").gte("day", `${month}-01`).lte("day", days.at(-1)!),
    loadDoctors(ctx),
    loadNeighbors(ctx, month),
  ]);

  const initialDuty: Record<string, string> = {};
  let pinned = 0;
  for (const s of (shifts ?? []) as { shift_date: string; doctor_id: string; locked: boolean }[]) {
    initialDuty[s.shift_date] = s.doctor_id;
    if (s.locked) pinned++;
  }
  const initialOffice: Record<string, string | null> = {};
  for (const date of days.filter((d) => dayOfWeek(d) === 5)) {
    const rows = ((office ?? []) as { office_date: string; doctor_id: string }[]).filter((o) => o.office_date === date);
    initialOffice[date] = rows.find((o) => o.doctor_id !== initialDuty[date])?.doctor_id ?? null;
  }

  const { data: siblings } = await supabase
    .from("schedule_versions")
    .select("id, label, status, version_no, created_at, parent_id, score")
    .eq("month", version.month)
    .order("version_no", { ascending: false });
  const history = (siblings ?? []) as { id: string; label: string; status: string; version_no: number; created_at: string; parent_id: string | null; score: Score | null }[];
  const finalId = history.find((h) => h.status === "final")?.id;
  const score: Score = version.score ?? {};
  const t = await getT();
  const locale = await getLocale();
  const he = locale === "he";
  const lbl = (v: { version_no: number }) => versionLabel(month, v.version_no, t);
  const names = new Map(doctors.all.map((d) => [d.id, d.name]));

  return (
    <AdminShell
      title={lbl(version)}
      actions={
        <>
          <form action={regenerateKeepingPins}>
            <input type="hidden" name="id" value={id} />
            <button className="rounded-lg border px-3 py-1.5 text-sm">{t("Regenerate, keep {n} pinned", { n: pinned })}</button>
          </form>
          {version.status !== "draft" && (
            <form action={restoreVersion}>
              <input type="hidden" name="id" value={id} />
              <button className="rounded-lg border px-3 py-1.5 text-sm">{t("Restore as new draft")}</button>
            </form>
          )}
          {version.status === "draft" && <FinalizeButton id={id} blocked={(score.hardViolations ?? 0) > 0} />}
        </>
      }
    >
      <p className="mb-3 text-sm" style={{ color: "var(--muted)" }}>
        {t("Status:")} <b>{t(version.status)}</b>
        {version.status === "final" ? ` (${t("the official schedule for this month")})` : ""}
        {version.status === "draft" && finalId ? ` (${t("a final version already exists; finalizing this replaces it, the old one is archived")})` : ""}. {t("Every save or regenerate creates a new version; this one is never changed.")}
      </p>
      <ScheduleEditor
        versionId={id}
        month={month}
        readOnly={false}
        doctors={doctors.inputs}
        selectableIds={doctors.active.map((d) => d.id)}
        initialDuty={initialDuty}
        initialOffice={initialOffice}
        neighbors={neighbors}
        holidays={((hol ?? []) as { day: string; name_he: string; name_en: string | null; category: string }[]).map((h) => ({ day: h.day, name: he ? h.name_he : (h.name_en ?? h.name_he), category: h.category }))}
      />

      <h2 className="mt-8 text-lg font-bold">{t("Version history")}</h2>
      <ul className="mt-2 flex max-w-xl flex-col gap-1 text-sm">
        {history.map((h) => (
          <li key={h.id} className="flex flex-wrap items-center gap-3 rounded border px-2 py-1">
            {h.id === id ? <b>{lbl(h)} ({t("this")})</b> : <Link href={`/schedules/${h.id}`} className="underline-offset-2 hover:underline">{lbl(h)}</Link>}
            <span className="rounded border px-1.5 text-xs">{t(h.status)}</span>
            <span style={{ color: "var(--muted)" }}>{new Date(h.created_at).toLocaleString(INTL_TAG[locale], { timeZone: "Asia/Jerusalem" })}</span>
            {h.id !== id && (
              <Link href={`/schedules/${id}/compare?to=${h.id}`} className="ms-auto text-xs underline-offset-2 hover:underline">
                {t("Compare with this")}
              </Link>
            )}
          </li>
        ))}
      </ul>

      {score.perDoctor && (
        <>
          <h2 className="mt-8 text-lg font-bold">{t("Load per doctor (as saved)")}</h2>
          <table className="mt-2 w-full max-w-md text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-1 pe-3 text-start font-medium">{t("Doctor")}</th>
                <th className="py-1 pe-3 text-start font-medium">{t("Duties")}</th>
                <th className="py-1 pe-3 text-start font-medium">{t("Fri/Sat")}</th>
                <th className="py-1 text-start font-medium">{t("Fri office")}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(score.perDoctor).map(([did, s]) => (
                <tr key={did} className="border-b">
                  <td className="py-1 pe-3">{names.get(did) ?? did}</td>
                  <td className="py-1 pe-3">{s.duties}</td>
                  <td className="py-1 pe-3">{s.weekendDuties}</td>
                  <td className="py-1">{s.fridayOffice}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2 className="mt-10 text-lg font-bold">{t("Delete this version")}</h2>
      {version.status === "final" ? (
        <p className="mt-2 max-w-md text-sm" style={{ color: "var(--muted)" }}>
          {t("The final schedule cannot be deleted. Finalize another version of this month first; this one is then archived and can be deleted.")}
        </p>
      ) : (
        <DeleteVersion id={id} label={lbl(version)} />
      )}
    </AdminShell>
  );
}
