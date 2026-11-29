import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { WEEKDAYS } from "@/lib/labels";
import { dayOfWeek, eachDayOfMonth } from "@/domain/dates";

type Score = {
  fairness?: number;
  categories?: { duties: number; weekend: number; fridayOffice: number };
  hardViolations?: number;
  softViolations?: number;
  violations?: { rule: string; severity: string; date: string; message: string }[];
  perDoctor?: Record<string, { duties: number; weekendDuties: number; fridayOffice: number }>;
};

export default async function ScheduleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const { supabase } = await requireAdmin();
  const { data: version } = await supabase.from("schedule_versions").select("*").eq("id", id).maybeSingle();
  if (!version) notFound();

  const [{ data: shifts }, { data: office }, { data: docs }] = await Promise.all([
    supabase.from("shifts").select("shift_date, doctor_id").eq("version_id", id),
    supabase.from("friday_office").select("office_date, doctor_id").eq("version_id", id),
    supabase.from("doctors").select("id, full_name"),
  ]);
  const names = new Map<string, string>((docs ?? []).map((d: { id: string; full_name: string }) => [d.id, d.full_name]));
  const dutyBy = new Map<string, string>((shifts ?? []).map((s: { shift_date: string; doctor_id: string }) => [s.shift_date, s.doctor_id]));
  const officeBy = new Map<string, string[]>();
  for (const o of (office ?? []) as { office_date: string; doctor_id: string }[]) {
    officeBy.set(o.office_date, [...(officeBy.get(o.office_date) ?? []), o.doctor_id]);
  }

  const score: Score = version.score ?? {};
  const month = String(version.month).slice(0, 7);
  const days = eachDayOfMonth(month);
  const problems = score.violations ?? [];

  return (
    <AdminShell title={version.label}>
      <p className="mb-4 text-sm">
        Status: <b>{version.status}</b> · Fairness <b>{score.fairness ?? "?"}</b>/100 · Rule problems <b>{score.hardViolations ?? 0}</b> ·
        Soft preferences missed <b>{score.softViolations ?? 0}</b>
      </p>

      {problems.length > 0 && (
        <ul className="mb-6 max-w-2xl list-disc ps-5 text-sm">
          {problems.map((p, i) => (
            <li key={i} className={p.severity === "hard" ? "text-red-600" : ""}>
              {p.date}: {p.message}
            </li>
          ))}
        </ul>
      )}

      <div className="overflow-x-auto">
        <table className="w-full max-w-2xl text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2 pe-3 text-start font-medium">Date</th>
              <th className="py-2 pe-3 text-start font-medium">On duty</th>
              <th className="py-2 text-start font-medium">Friday office</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => {
              const dow = dayOfWeek(d);
              return (
                <tr key={d} className={`border-b ${dow === 5 || dow === 6 ? "bg-black/5 dark:bg-white/5" : ""}`}>
                  <td className="py-1.5 pe-3" dir="ltr">
                    {d.slice(8)} {WEEKDAYS[dow]!.slice(0, 3)}
                  </td>
                  <td className="py-1.5 pe-3">{names.get(dutyBy.get(d) ?? "") ?? "—"}</td>
                  <td className="py-1.5">{(officeBy.get(d) ?? []).map((x) => names.get(x) ?? "?").join(", ")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {score.perDoctor && (
        <>
          <h2 className="mt-8 text-lg font-bold">Load per doctor</h2>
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
