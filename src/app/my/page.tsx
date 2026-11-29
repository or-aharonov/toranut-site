import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { todayInIsrael, describeConstraint, WEEKDAYS, type ConstraintRow } from "@/lib/labels";
import { compDisplayState } from "@/domain/comp";
import { dayOfWeek } from "@/domain/dates";
import { ConstraintForm } from "../doctors/[id]/ConstraintForm";
import { requestConstraint } from "./actions";

type Shift = { shift_date: string; doctor_id: string };

export default async function MyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: mine } = await supabase.from("doctors").select("id, full_name").eq("user_id", user.id).eq("active", true);
  const me = (mine ?? []) as { id: string; full_name: string }[];
  const today = todayInIsrael();

  const header = (
    <header className="flex items-center gap-4 border-b pb-3">
      <span className="text-lg font-bold">Toranut</span>
      <form action="/auth/signout" method="post" className="ms-auto">
        <button className="rounded-lg border px-3 py-1.5 text-sm">Sign out</button>
      </form>
    </header>
  );

  if (me.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        {header}
        <h1 className="mt-6 text-2xl font-bold">My duties</h1>
        <p className="mt-4">
          No doctor profile is linked to this Google account ({user.email}). Ask the administrator to add you with this exact email.
        </p>
      </div>
    );
  }
  const doctor = me[0]!;
  const ids = me.map((d) => d.id);

  const [{ data: shifts }, { data: office }, { data: comps }, { data: cons }] = await Promise.all([
    supabase.from("shifts").select("shift_date, doctor_id").in("doctor_id", ids).gte("shift_date", today).order("shift_date").limit(60),
    supabase.from("friday_office").select("office_date, doctor_id").in("doctor_id", ids).gte("office_date", today).order("office_date").limit(20),
    supabase.from("comp_days").select("id, earned_for, valid_from, valid_until, state, used_on").in("doctor_id", ids).order("earned_for", { ascending: false }).limit(20),
    supabase.from("doctor_constraints").select("*").in("doctor_id", ids).order("created_at", { ascending: false }).limit(50),
  ]);

  const day = (d: string) => `${d} ${WEEKDAYS[dayOfWeek(d)]}`;
  const dutyDates = new Set(((shifts ?? []) as Shift[]).map((s) => s.shift_date));
  const officeOnly = ((office ?? []) as { office_date: string }[]).filter((o) => !dutyDates.has(o.office_date));
  const compRows = ((comps ?? []) as { id: string; earned_for: string; valid_from: string; valid_until: string; state: "earned" | "used" | "void"; used_on: string | null }[])
    .map((c) => ({ ...c, display: compDisplayState(c, today) }))
    .filter((c) => c.display !== "void");

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      {header}
      <h1 className="mt-6 text-2xl font-bold">{doctor.full_name}</h1>
      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Only finalized schedules appear here. A duty runs from 08:00 on the date until 10:00 the next day.
      </p>

      <h2 className="mt-6 text-lg font-bold">Upcoming duties</h2>
      {dutyDates.size === 0 ? (
        <p className="mt-1 text-sm">None scheduled yet.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {[...dutyDates].sort().map((d) => (
            <li key={d} dir="ltr" className="text-start">{day(d)}</li>
          ))}
        </ul>
      )}

      {officeOnly.length > 0 && (
        <>
          <h2 className="mt-6 text-lg font-bold">Friday office (08:00 to 13:00)</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {officeOnly.map((o) => (
              <li key={o.office_date} dir="ltr" className="text-start">{day(o.office_date)}</li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-6 text-lg font-bold">Comp days</h2>
      {compRows.length === 0 ? (
        <p className="mt-1 text-sm">None.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {compRows.map((c) => (
            <li key={c.id} dir="ltr" className="text-start">
              For {day(c.earned_for)}: {c.display}
              {c.display === "open" ? `, take Sun to Thu until ${c.valid_until}` : ""}
              {c.display === "used" ? ` on ${c.used_on}` : ""}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-6 text-lg font-bold">My requests and constraints</h2>
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {((cons ?? []) as ConstraintRow[]).map((c) => (
          <li key={c.id}>
            {describeConstraint(c)} <span className="rounded border px-1.5 text-xs">{c.status}</span>
          </li>
        ))}
        {(cons ?? []).length === 0 && <li>None.</li>}
      </ul>

      <h2 className="mt-6 text-lg font-bold">Send a request</h2>
      <p className="mb-2 text-sm" style={{ color: "var(--muted)" }}>Requests need the administrator&apos;s approval before the scheduler takes them into account.</p>
      <ConstraintForm doctorId={doctor.id} action={requestConstraint} label="Send request" />
    </div>
  );
}
