import { getT } from "@/lib/i18n/server";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { createDoctor } from "../actions";
import { DoctorForm } from "../DoctorForm";

export default async function NewDoctorPage() {
  await requireAdmin();
  const t = await getT();
  return (
    <AdminShell title={t("Add doctor")}>
      <DoctorForm action={createDoctor} submitLabel={t("Add doctor")} />
    </AdminShell>
  );
}
