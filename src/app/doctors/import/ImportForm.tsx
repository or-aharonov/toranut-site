"use client";

import { useActionState, useMemo, useState } from "react";
import { parseDoctorsCsv } from "@/domain/doctors-csv";
import { importDoctors } from "../actions";

export function ImportForm() {
  const [csv, setCsv] = useState("");
  const [state, formAction, pending] = useActionState(importDoctors, undefined);
  const result = useMemo(() => (csv ? parseDoctorsCsv(csv) : null), [csv]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setCsv(file ? await file.text() : "");
  }

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        CSV file (UTF-8, comma or semicolon separated)
        <input type="file" accept=".csv,text/csv" onChange={onFile} />
      </label>
      <input type="hidden" name="csv" value={csv} />

      <p className="text-sm" style={{ color: "var(--muted)" }}>
        Columns: <code>full_name</code>, <code>email</code> (required), <code>phone</code>,{" "}
        <code>residency_year</code>, <code>start_date</code>. Hebrew headers work too. Emails already in the
        system are skipped.
      </p>

      {result && result.issues.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-600 p-3 text-sm">
          <p className="font-medium">Problems found. Nothing will be imported until the file is fixed:</p>
          <ul className="ms-5 mt-2 list-disc">
            {result.issues.slice(0, 20).map((i, n) => (
              <li key={n}>
                Row {i.row}: {i.message}
              </li>
            ))}
          </ul>
          {result.issues.length > 20 && <p className="mt-2">…and {result.issues.length - 20} more.</p>}
        </div>
      )}

      {result && result.issues.length === 0 && (
        <div className="overflow-x-auto text-sm">
          <p className="mb-2 font-medium">{result.rows.length} doctor(s) ready to import:</p>
          <table className="w-full">
            <tbody>
              {result.rows.slice(0, 10).map((r) => (
                <tr key={r.email} className="border-b">
                  <td className="py-1 pe-3">{r.full_name}</td>
                  <td className="py-1 pe-3" dir="ltr">
                    {r.email}
                  </td>
                  <td className="py-1">{r.residency_year ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {result.rows.length > 10 && <p className="mt-1">…and {result.rows.length - 10} more.</p>}
        </div>
      )}

      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}

      <div>
        <button
          disabled={pending || !result || result.issues.length > 0}
          className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60"
        >
          {pending ? "Importing…" : "Import"}
        </button>
      </div>
    </form>
  );
}
