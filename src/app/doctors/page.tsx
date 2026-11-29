import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { setDoctorActive } from "./actions";

type Doctor = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  residency_year: number | null;
  active: boolean;
  user_id: string | null;
};

export default async function DoctorsPage({
  searchParams,
}: {
  searchParams: Promise<{ imported?: string; skipped?: string }>;
}) {
  const { imported, skipped } = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("doctors")
    .select("id, full_name, email, phone, residency_year, active, user_id")
    .order("active", { ascending: false })
    .order("full_name");
  const doctors: Doctor[] = data ?? [];
  const activeCount = doctors.filter((d) => d.active).length;

  return (
    <AdminShell
      title={`Doctors (${activeCount} active)`}
      actions={
        <>
          <Link href="/doctors/import" className="rounded-lg border px-3 py-1.5 text-sm">
            Import CSV
          </Link>
          <Link href="/doctors/new" className="rounded-lg border px-3 py-1.5 text-sm font-medium">
            Add doctor
          </Link>
        </>
      }
    >
      {imported !== undefined && (
        <p role="status" className="mb-4 rounded-lg border px-3 py-2 text-sm">
          Imported {imported} doctor(s){skipped && skipped !== "0" ? `, skipped ${skipped} already in the system` : ""}.
        </p>
      )}
      {doctors.length === 0 ? (
        <p style={{ color: "var(--muted)" }}>No doctors yet. Add one or import a CSV.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b text-start">
                <th className="py-2 pe-3 text-start font-medium">Name</th>
                <th className="py-2 pe-3 text-start font-medium">Email</th>
                <th className="py-2 pe-3 text-start font-medium">Phone</th>
                <th className="py-2 pe-3 text-start font-medium">Year</th>
                <th className="py-2 pe-3 text-start font-medium">Signed in</th>
                <th className="py-2 text-start font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {doctors.map((d) => (
                <tr key={d.id} className={`border-b ${d.active ? "" : "opacity-60"}`}>
                  <td className="py-2 pe-3">
                    <Link href={`/doctors/${d.id}`} className="font-medium underline-offset-2 hover:underline">
                      {d.full_name}
                    </Link>
                    {!d.active && <span className="ms-2 text-xs">(inactive)</span>}
                  </td>
                  <td className="py-2 pe-3" dir="ltr">
                    {d.email}
                  </td>
                  <td className="py-2 pe-3" dir="ltr">
                    {d.phone ?? ""}
                  </td>
                  <td className="py-2 pe-3">{d.residency_year ?? ""}</td>
                  <td className="py-2 pe-3">{d.user_id ? "Yes" : "No"}</td>
                  <td className="py-2">
                    <form action={setDoctorActive}>
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="active" value={d.active ? "false" : "true"} />
                      <button className="rounded-lg border px-2 py-1 text-xs">
                        {d.active ? "Deactivate" : "Reactivate"}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}
