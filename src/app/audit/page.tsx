import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";

type Row = { id: number; actor_id: string | null; action: string; entity: string; entity_id: string | null; after: unknown; created_at: string };

export default async function AuditPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from("audit_logs")
    .select("id, actor_id, action, entity, entity_id, after, created_at")
    .order("id", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as Row[];

  return (
    <AdminShell title="Audit log">
      <p className="mb-3 text-sm" style={{ color: "var(--muted)" }}>
        Append-only. Showing the latest {rows.length} entries.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-1 pe-3 text-start font-medium">When (Israel)</th>
              <th className="py-1 pe-3 text-start font-medium">Action</th>
              <th className="py-1 text-start font-medium">Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b align-top">
                <td className="whitespace-nowrap py-1 pe-3" dir="ltr">
                  {new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Asia/Jerusalem" })}
                </td>
                <td className="py-1 pe-3">{r.action}</td>
                <td className="py-1 break-all text-xs" dir="ltr">
                  {r.after ? JSON.stringify(r.after) : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
