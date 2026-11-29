import { ensureJewishHolidays } from "@/lib/holidays-sync";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { loadDoctors, loadNeighbors } from "@/lib/schedule-data";
import { dayOfWeek, eachDayOfMonth } from "@/domain/dates";
import { regenerateKeepingPins } from "../actions";
import { ScheduleEditor } from "./ScheduleEditor";

type Score = {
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
    supabase.from("holidays").select("day, name_he, category").gte("day", `${month}-01`).lte("day", days.at(-1)!),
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

  const score: Score = version.score ?? {};
  const names = new Map(doctors.all.map((d) => [d.id, d.name]));

  return (
    <AdminShell
      title={version.label}
      actions={
        <form action={regenerateKeepingPins}>
          <input type="hidden" name="id" value={id} />
          <button className="rounded-lg border px-3 py-1.5 text-sm">Regenerate, keep {pinned} pinned</button>
        </form>
      }
    >
      <p className="mb-3 text-sm" style={{ color: "var(--muted)" }}>
        Status: {version.status}. Every save or regenerate creates a new version; this one is never changed.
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
        holidays={((hol ?? []) as { day: string; name_he: string; category: string }[]).map((h) => ({ day: h.day, name: h.name_he, category: h.category }))}
      />

      {score.perDoctor && (
        <>
          <h2 className="mt-8 text-lg font-bold">Load per doctor (as saved)</h2>
          <table className="mt-2 w-full max-w-md text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-1 pe-3 text-start font-medium">Doctor</th>
                <th className="py-1 pe-3 text-start font-medium">Duties</th>
                <th className="py-1 pe-3 text-start font-medium">Fri/Sat</th>
                <th className="py-1 text-start font-medium">Fri office</th>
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
    </AdminShell>
  );
}
