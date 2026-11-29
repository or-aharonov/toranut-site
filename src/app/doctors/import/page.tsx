import { getT } from "@/lib/i18n/server";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { ImportForm } from "./ImportForm";

export default async function ImportPage() {
  await requireAdmin();
  const t = await getT();
  return (
    <AdminShell title={t("Import doctors")}>
      <ImportForm />
    </AdminShell>
  );
}
