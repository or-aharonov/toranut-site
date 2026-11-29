import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";

export default async function DashboardPage() {
  const { supabase, orgId } = await requireAdmin();
  const { data: org } = await supabase.from("organizations").select("name").eq("id", orgId).single();
  const { count } = await supabase
    .from("doctors")
    .select("id", { count: "exact", head: true })
    .eq("active", true);

  return (
    <AdminShell title={org?.name ?? "Dashboard"}>
      <p>
        <Link href="/doctors" className="underline">
          {count ?? 0} active doctor(s)
        </Link>
      </p>
      <p className="mt-4" style={{ color: "var(--muted)" }}>
        Constraints arrive in segment 4, the schedule generator in segment 6.
      </p>
    </AdminShell>
  );
}
