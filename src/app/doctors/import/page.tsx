import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { ImportForm } from "./ImportForm";

export default async function ImportPage() {
  await requireAdmin();
  return (
    <AdminShell title="Import doctors">
      <ImportForm />
    </AdminShell>
  );
}
