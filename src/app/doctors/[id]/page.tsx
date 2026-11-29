import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { describeConstraint, type ConstraintRow } from "@/lib/labels";
import { updateDoctor } from "../actions";
import { DoctorForm } from "../DoctorForm";
import { DeleteDoctor } from "./DeleteDoctor";
import { ConstraintForm } from "./ConstraintForm";
import { removeConstraint, reviewConstraint } from "./constraint-actions";

export default async function EditDoctorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const { supabase } = await requireAdmin();
  const { data: doctor } = await supabase.from("doctors").select("*").eq("id", id).maybeSingle();
  if (!doctor) notFound();

  const { data } = await supabase
    .from("doctor_constraints")
    .select("id, kind, date_from, date_to, weekday, max_value, status, note")
    .eq("doctor_id", id)
    .order("created_at");
  const constraints: ConstraintRow[] = data ?? [];

  return (
    <AdminShell title={doctor.full_name}>
      <DoctorForm action={updateDoctor} defaults={doctor} submitLabel="Save changes" />

      <h2 className="mt-10 text-xl font-bold">Constraints</h2>
      {constraints.length === 0 ? (
        <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
          None yet.
        </p>
      ) : (
        <ul className="mt-3 flex max-w-xl flex-col gap-2">
          {constraints.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <span>
                {describeConstraint(c)}
                {c.note ? ` (${c.note})` : ""}
              </span>
              {c.status !== "approved" && <span className="rounded border px-1.5 text-xs">{c.status}</span>}
              <span className="ms-auto flex gap-2">
                {c.status === "pending" && (
                  <>
                    <form action={reviewConstraint}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="status" value="approved" />
                      <button className="rounded-lg border px-2 py-1 text-xs">Approve</button>
                    </form>
                    <form action={reviewConstraint}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="status" value="rejected" />
                      <button className="rounded-lg border px-2 py-1 text-xs">Reject</button>
                    </form>
                  </>
                )}
                <form action={removeConstraint}>
                  <input type="hidden" name="id" value={c.id} />
                  <button className="rounded-lg border px-2 py-1 text-xs">Remove</button>
                </form>
              </span>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-6 text-lg font-bold">Add a constraint</h3>
      <div className="mt-3">
        <ConstraintForm doctorId={id} />
      </div>

      <h2 className="mt-10 text-xl font-bold">Delete doctor</h2>
      <DeleteDoctor id={doctor.id} name={doctor.full_name} />
    </AdminShell>
  );
}
