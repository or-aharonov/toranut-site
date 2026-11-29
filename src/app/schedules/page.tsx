import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { todayInIsrael } from "@/lib/labels";
import { shiftMonth } from "@/domain/solver";
import { GenerateForm } from "./GenerateForm";

type Version = {
  id: string;
  label: string;
  status: string;
  month: string;
  version_no: number;
  created_at: string;
  score: { fairness?: number; hardViolations?: number } | null;
};

export default async function SchedulesPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("schedule_versions")
    .select("id, label, status, month, version_no, created_at, score")
    .order("month", { ascending: false })
    .order("version_no", { ascending: false })
    .limit(100);
  const versions: Version[] = data ?? [];
  const nextMonth = shiftMonth(todayInIsrael().slice(0, 7), 1);

  return (
    <AdminShell title="Schedules">
      <GenerateForm defaultMonth={nextMonth} />
      {versions.length === 0 ? (
        <p className="mt-6 text-sm" style={{ color: "var(--muted)" }}>
          No schedules yet. Pick a month and generate a draft.
        </p>
      ) : (
        <ul className="mt-6 flex max-w-xl flex-col gap-2">
          {versions.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm">
              <Link href={`/schedules/${v.id}`} className="font-medium underline-offset-2 hover:underline">
                {v.label}
              </Link>
              <span className="rounded border px-1.5 text-xs">{v.status}</span>
              <span className="ms-auto" style={{ color: "var(--muted)" }}>
                fairness {v.score?.fairness ?? "?"}
                {v.score?.hardViolations ? ` · ${v.score.hardViolations} rule problem(s)` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
