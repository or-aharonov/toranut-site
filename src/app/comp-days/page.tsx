import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { todayInIsrael } from "@/lib/labels";
import { compDisplayState } from "@/domain/comp";
import { GrantForm, UseForm } from "./CompForms";

type Comp = {
  id: string;
  doctor_id: string;
  earned_for: string;
  valid_from: string;
  valid_until: string;
  state: "earned" | "used" | "void";
  used_on: string | null;
};

export default async function CompDaysPage() {
  const { supabase } = await requireAdmin();
  const today = todayInIsrael();

  const [{ data: compData }, { data: docData }] = await Promise.all([
    supabase
      .from("comp_days")
      .select("id, doctor_id, earned_for, valid_from, valid_until, state, used_on")
      .order("earned_for", { ascending: false })
      .limit(200),
    supabase.from("doctors").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  const comps: Comp[] = compData ?? [];
  const doctors: { id: string; full_name: string }[] = docData ?? [];
  const names = new Map(doctors.map((d) => [d.id, d.full_name]));

  return (
    <AdminShell title="Comp days">
      <p className="mb-4 max-w-xl text-sm" style={{ color: "var(--muted)" }}>
        Earned by a Friday duty, or a Saturday duty after Friday office hours. Taken Sunday to Thursday in the duty week or
        the following week, then they expire. They never accumulate, and the generator never spends them for you.
      </p>

      {comps.length === 0 ? (
        <p className="mb-8 text-sm" style={{ color: "var(--muted)" }}>
          No comp days yet. They appear when a schedule is finalized, or add one below.
        </p>
      ) : (
        <div className="mb-8 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-2 pe-3 text-start font-medium">Doctor</th>
                <th className="py-2 pe-3 text-start font-medium">Earned for</th>
                <th className="py-2 pe-3 text-start font-medium">Valid</th>
                <th className="py-2 pe-3 text-start font-medium">Status</th>
                <th className="py-2 text-start font-medium">Use</th>
              </tr>
            </thead>
            <tbody>
              {comps.map((c) => {
                const st = compDisplayState(c, today);
                return (
                  <tr key={c.id} className={`border-b align-top ${st === "expired" || st === "void" ? "opacity-60" : ""}`}>
                    <td className="py-2 pe-3">{names.get(c.doctor_id) ?? "Inactive doctor"}</td>
                    <td className="py-2 pe-3" dir="ltr">
                      {c.earned_for}
                    </td>
                    <td className="py-2 pe-3" dir="ltr">
                      {c.valid_from} to {c.valid_until}
                    </td>
                    <td className="py-2 pe-3">{st === "used" ? `Used ${c.used_on}` : st}</td>
                    <td className="py-2">{st === "open" && <UseForm id={c.id} min={c.valid_from} max={c.valid_until} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="text-lg font-bold">Grant a comp day manually</h2>
      <p className="mb-3 mt-1 text-sm" style={{ color: "var(--muted)" }}>
        For duties worked before the system was in use.
      </p>
      {doctors.length > 0 ? <GrantForm doctors={doctors} /> : <p className="text-sm">Add doctors first.</p>}
    </AdminShell>
  );
}
