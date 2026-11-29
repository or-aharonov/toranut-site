import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { createDoctor } from "../actions";
import { DoctorForm } from "../DoctorForm";

export default async function NewDoctorPage() {
  await requireAdmin();
  return (
    <AdminShell title="Add doctor">
      <DoctorForm action={createDoctor} submitLabel="Add doctor" />
    </AdminShell>
  );
}
