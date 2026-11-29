"use client";

import { useT } from "@/lib/i18n/client";
import { useActionState, useMemo, useState } from "react";
import { parseDoctorsCsv } from "@/domain/doctors-csv";
import { importDoctors } from "../actions";

export function ImportForm() {
  const t = useT();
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
        {t("CSV file (UTF-8, comma or semicolon separated)")}
        <input type="file" accept=".csv,text/csv" onChange={onFile} />
      </label>
      <input type="hidden" name="csv" value={csv} />

      <p className="text-sm" style={{ color: "var(--muted)" }}>
        {t("Columns: full_name, email (required), phone, residency_year, start_date. Hebrew headers work too. Emails already in the system are skipped.")}
      </p>

      {result && result.issues.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-600 p-3 text-sm">
          <p className="font-medium">{t("Problems found. Nothing will be imported until the file is fixed:")}</p>
          <ul className="ms-5 mt-2 list-disc">
            {result.issues.slice(0, 20).map((i, n) => (
              <li key={n}>
                {t("Row {n}:", { n: i.row })} {t(i.message)}
              </li>
            ))}
          </ul>
          {result.issues.length > 20 && <p className="mt-2">{t("…and {n} more.", { n: result.issues.length - 20 })}</p>}
        </div>
      )}

      {result && result.issues.length === 0 && (
        <div className="overflow-x-auto text-sm">
          <p className="mb-2 font-medium">{t("{n} doctor(s) ready to import:", { n: result.rows.length })}</p>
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
          {result.rows.length > 10 && <p className="mt-1">{t("…and {n} more.", { n: result.rows.length - 10 })}</p>}
        </div>
      )}

      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {t(state.error)}
        </p>
      )}

      <div>
        <button
          disabled={pending || !result || result.issues.length > 0}
          className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60"
        >
          {pending ? t("Importing…") : t("Import")}
        </button>
      </div>
    </form>
  );
}
