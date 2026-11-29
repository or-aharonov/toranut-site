import { getT } from "@/lib/i18n/server";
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
  const t = await getT();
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
      title={t("Doctors ({n} active)", { n: activeCount })}
      actions={
        <>
          <Link href="/doctors/import" className="rounded-lg border px-3 py-1.5 text-sm">
            {t("Import CSV")}
          </Link>
          <Link href="/doctors/new" className="rounded-lg border px-3 py-1.5 text-sm font-medium">
            {t("Add doctor")}
          </Link>
        </>
      }
    >
      {imported !== undefined && (
        <p role="status" className="mb-4 rounded-lg border px-3 py-2 text-sm">
          {skipped && skipped !== "0"
            ? t("Imported {n} doctor(s), skipped {k} already in the system.", { n: imported, k: skipped })
            : t("Imported {n} doctor(s).", { n: imported })}
        </p>
      )}
      {doctors.length === 0 ? (
        <p style={{ color: "var(--muted)" }}>{t("No doctors yet. Add one or import a CSV.")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b text-start">
                <th className="py-2 pe-3 text-start font-medium">{t("Name")}</th>
                <th className="py-2 pe-3 text-start font-medium">{t("Email")}</th>
                <th className="py-2 pe-3 text-start font-medium">{t("Phone")}</th>
                <th className="py-2 pe-3 text-start font-medium">{t("Year")}</th>
                <th className="py-2 pe-3 text-start font-medium">{t("Signed in")}</th>
                <th className="py-2 text-start font-medium">
                  <span className="sr-only">{t("Actions")}</span>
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
                    {!d.active && <span className="ms-2 text-xs">{t("(inactive)")}</span>}
                  </td>
                  <td className="py-2 pe-3" dir="ltr">
                    {d.email}
                  </td>
                  <td className="py-2 pe-3" dir="ltr">
                    {d.phone ?? ""}
                  </td>
                  <td className="py-2 pe-3">{d.residency_year ?? ""}</td>
                  <td className="py-2 pe-3">{d.user_id ? t("Yes") : t("No")}</td>
                  <td className="py-2">
                    <form action={setDoctorActive}>
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="active" value={d.active ? "false" : "true"} />
                      <button className="rounded-lg border px-2 py-1 text-xs">
                        {d.active ? t("Deactivate") : t("Reactivate")}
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
