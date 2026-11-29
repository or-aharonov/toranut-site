import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { updateDoctor } from "../actions";
import { DoctorForm } from "../DoctorForm";

export default async function EditDoctorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const { supabase } = await requireAdmin();
  const { data: doctor } = await supabase.from("doctors").select("*").eq("id", id).maybeSingle();
  if (!doctor) notFound();

  return (
    <AdminShell title={doctor.full_name}>
      <DoctorForm action={updateDoctor} defaults={doctor} submitLabel="Save changes" />
    </AdminShell>
  );
}
