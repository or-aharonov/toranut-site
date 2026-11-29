"use client";

import { useT } from "@/lib/i18n/client";
import { useActionState, useMemo, useState } from "react";
import { dayOfWeek, eachDayOfMonth } from "@/domain/dates";
import { fairness } from "@/domain/scoring";
import {
  type Assignment,
  type DoctorInput,
  checkFridayOffice,
  checkPlacement,
  clinicWeekday,
  validateSchedule,
} from "@/domain/rules";
import { WEEKDAYS } from "@/lib/labels";
import { saveEdited } from "../actions";

type Props = {
  versionId: string;
  month: string;
  readOnly: boolean;
  /** Every doctor (including inactive) so old schedules validate; `selectableIds` are the ones who can be assigned. */
  doctors: DoctorInput[];
  selectableIds: string[];
  initialDuty: Record<string, string>;
  initialOffice: Record<string, string | null>;
  neighbors: Assignment[];
  holidays: { day: string; name: string; category: string }[];
};

const sel = "w-full rounded-lg border px-3 py-2 text-sm";

const HOLIDAY_TINT: Record<string, string> = {
  jewish: "bg-sky-500/15 border-sky-500",
  muslim: "bg-emerald-500/15 border-emerald-500",
  custom: "bg-violet-500/15 border-violet-500",
};

export function ScheduleEditor(p: Props) {
  const t = useT();
  const [duty, setDuty] = useState<Record<string, string>>(p.initialDuty);
  const [office, setOffice] = useState<Record<string, string | null>>(p.initialOffice);
  const [selected, setSelected] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<string | null>(null);
  const [state, action, pending] = useActionState(saveEdited, undefined);

  const names = useMemo(() => new Map(p.doctors.map((d) => [d.id, d.name])), [p.doctors]);
  const byId = useMemo(() => new Map(p.doctors.map((d) => [d.id, d])), [p.doctors]);
  const days = useMemo(() => eachDayOfMonth(p.month), [p.month]);
  const fridays = useMemo(() => days.filter((d) => dayOfWeek(d) === 5), [days]);

  const assignments: Assignment[] = useMemo(() => days.flatMap((d) => (duty[d] ? [{ date: d, doctorId: duty[d]! }] : [])), [days, duty]);
  const friday = useMemo(
    () => fridays.map((date) => ({ date, doctorIds: [duty[date], office[date]].filter((x): x is string => !!x) })),
    [fridays, duty, office],
  );

  const validation = useMemo(
    () => validateSchedule({ month: p.month, assignments, friday, neighbors: p.neighbors }, p.doctors),
    [p.month, assignments, friday, p.neighbors, p.doctors],
  );
  const score = useMemo(() => fairness(validation.stats, p.selectableIds), [validation, p.selectableIds]);

  const byDate = useMemo(() => {
    const m = new Map<string, typeof validation.violations>();
    for (const v of validation.violations) m.set(v.date, [...(m.get(v.date) ?? []), v]);
    return m;
  }, [validation]);

  const holidayBy = useMemo(() => new Map(p.holidays.map((h) => [h.day, h])), [p.holidays]);
  const clinicsBy = useMemo(() => {
    const m = new Map<number, string[]>();
    for (const d of p.doctors) {
      if (!p.selectableIds.includes(d.id)) continue;
      const w = clinicWeekday(d);
      if (w !== null) m.set(w, [...(m.get(w) ?? []), d.name]);
    }
    return m;
  }, [p.doctors, p.selectableIds]);

  const changed = JSON.stringify([duty, office]) !== JSON.stringify([p.initialDuty, p.initialOffice]);
  const editable = !p.readOnly;

  function swap(from: string, to: string) {
    if (!editable || from === to || !duty[from]) return;
    setDuty((cur) => {
      const next = { ...cur };
      const a = cur[from]!;
      const b = cur[to];
      next[to] = a;
      if (b) next[from] = b;
      else delete next[from];
      return next;
    });
  }

  function setDoctor(date: string, id: string) {
    setDuty((cur) => {
      const next = { ...cur };
      if (id) next[date] = id;
      else delete next[date];
      return next;
    });
  }

  const payload = JSON.stringify({
    parentId: p.versionId,
    assignments,
    officeOnly: fridays.map((date) => ({ date, doctorId: office[date] ?? null })),
  });

  // Day-of-week header, then blank cells before the 1st.
  const lead = dayOfWeek(days[0]!);
  const hardNow = validation.hardCount;

  const optionsFor = (date: string) => {
    const others = [...assignments, ...p.neighbors];
    return p.doctors
      .filter((d) => p.selectableIds.includes(d.id))
      .map((d) => {
        const vs = checkPlacement(d, date, others);
        return { d, hard: vs.filter((x) => x.severity === "hard").length, soft: vs.filter((x) => x.severity === "soft").length };
      })
      .sort((a, b) => a.hard - b.hard || a.soft - b.soft || a.d.name.localeCompare(b.d.name));
  };

  const officeOptionsFor = (date: string) => {
    const dutyDoctor = duty[date];
    return p.doctors
      .filter((d) => p.selectableIds.includes(d.id) && d.id !== dutyDoctor)
      .map((d) => {
        const dates = new Set([...assignments, ...p.neighbors].filter((a) => a.doctorId === d.id).map((a) => a.date));
        return { d, hard: checkFridayOffice(d, date, dates, false).length };
      })
      .sort((a, b) => a.hard - b.hard || a.d.name.localeCompare(b.d.name));
  };

  return (
    <div>
      <p className="mb-3 text-sm">
        {t("Fairness")} <b>{score.fairness}</b>/100 · {t("Rule problems")}{" "}
        <b className={hardNow > 0 ? "text-red-600" : ""}>{hardNow}</b> · {t("Preferences missed")} <b>{validation.softCount}</b>
        {editable ? ` · ${t("Drag a duty onto another day to swap, or click a day to change it.")}` : ""}
      </p>

      <p className="mb-2 flex flex-wrap gap-3 text-[11px]">
        <span className="rounded border border-sky-500 bg-sky-500/15 px-1.5">✡ {t("Jewish holiday")}</span>
        <span className="rounded border border-emerald-500 bg-emerald-500/15 px-1.5">☪ {t("Muslim holiday")}</span>
        <span className="rounded border border-violet-500 bg-violet-500/15 px-1.5">★ {t("Custom")}</span>
        <span className="opacity-70">{t("Holidays are informational and do not affect the schedule.")}</span>
      </p>

      <div className="overflow-x-auto">
        <div className="grid min-w-[560px] grid-cols-7 gap-1 text-xs">
          {WEEKDAYS.map((w) => (
            <div key={w} className="px-1 pb-1 font-medium">
              {t(w.slice(0, 3))}
            </div>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <div key={`b${i}`} />
          ))}
          {days.map((date) => {
            const dow = dayOfWeek(date);
            const vs = byDate.get(date) ?? [];
            const hard = vs.some((v) => v.severity === "hard");
            const soft = !hard && vs.length > 0;
            const id = duty[date];
            const h = holidayBy.get(date);
            const clinics = dow <= 4 ? clinicsBy.get(dow) : undefined;
            const off = dow === 5 ? friday.find((f) => f.date === date)?.doctorIds : undefined;
            return (
              <div
                key={date}
                role="button"
                tabIndex={0}
                aria-label={`${date}, ${id ? names.get(id) : t("no doctor")}${vs.length ? `, ${t("{n} problem(s)", { n: vs.length })}` : ""}`}
                onClick={() => setSelected(date)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSelected(date)}
                onDragOver={(e) => editable && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = dragFrom ?? e.dataTransfer.getData("text/plain");
                  setDragFrom(null);
                  if (from) swap(from, date);
                }}
                className={`flex min-h-24 cursor-pointer flex-col gap-0.5 rounded-lg border p-1.5 ${
                  h ? HOLIDAY_TINT[h.category] ?? HOLIDAY_TINT.custom : dow === 5 || dow === 6 ? "bg-black/5 dark:bg-white/5" : ""
                } ${hard ? "border-red-600 ring-1 ring-red-600" : soft ? "border-amber-500" : ""} ${
                  selected === date ? "outline outline-2 outline-offset-1" : ""
                }`}
              >
                <span className="font-medium" dir="ltr">
                  {Number(date.slice(8))}
                </span>
                {h && (
                  <span className="truncate text-[11px] font-semibold" title={h.name}>
                    {h.category === "muslim" ? "☪ " : h.category === "jewish" ? "✡ " : "★ "}
                    {h.name}
                  </span>
                )}
                {id && (
                  <span
                    draggable={editable}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", date);
                      setDragFrom(date);
                    }}
                    className="truncate rounded bg-black/10 px-1 py-0.5 text-[11px] font-medium dark:bg-white/15"
                  >
                    {names.get(id) ?? "?"}
                  </span>
                )}
                {off && off.length > 0 && (
                  <span className="truncate text-[10px]" title={t("Friday office")}>
                    {t("Office:")} {off.map((x) => names.get(x) ?? "?").join(", ")}
                  </span>
                )}
                {clinics && (
                  <span className="truncate text-[10px] opacity-70" title={t("Clinic today: {names}", { names: clinics.join(", ") })}>
                    {t("Clinic:")} {clinics.length}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="mt-4 max-w-md rounded-lg border p-3">
          <div className="mb-2 flex items-center gap-2">
            <b dir="ltr">
              {selected} {t(WEEKDAYS[dayOfWeek(selected)]!)}
            </b>
            <button onClick={() => setSelected(null)} className="ms-auto rounded-lg border px-2 py-1 text-xs">
              {t("Close")}
            </button>
          </div>
          {holidayBy.get(selected) && <p className="mb-2 text-xs">{holidayBy.get(selected)!.name}</p>}
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("On duty")}
            <select disabled={!editable} value={duty[selected] ?? ""} onChange={(e) => setDoctor(selected, e.target.value)} className={sel}>
              <option value="">{t("— nobody —")}</option>
              {optionsFor(selected).map(({ d, hard, soft }) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {hard ? ` (${t("breaks {n} rule(s)", { n: hard })})` : soft ? ` (${t("not preferred")})` : ""}
                </option>
              ))}
              {duty[selected] && !p.selectableIds.includes(duty[selected]!) && (
                <option value={duty[selected]}>{names.get(duty[selected]!)} {t("(inactive)")}</option>
              )}
            </select>
          </label>
          {dayOfWeek(selected) === 5 && (
            <label className="mt-3 flex flex-col gap-1 text-sm font-medium">
              {t("Friday office, second doctor")}
              <select
                disabled={!editable}
                value={office[selected] ?? ""}
                onChange={(e) => setOffice((cur) => ({ ...cur, [selected]: e.target.value || null }))}
                className={sel}
              >
                <option value="">{t("— nobody —")}</option>
                {officeOptionsFor(selected).map(({ d, hard }) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {hard ? ` (${t("not available")})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(byDate.get(selected) ?? []).length > 0 && (
            <ul className="mt-3 list-disc ps-5 text-xs">
              {(byDate.get(selected) ?? []).map((v, i) => (
                <li key={i} className={v.severity === "hard" ? "text-red-600" : ""}>
                  {t(v.message)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {validation.violations.length > 0 && (
        <details className="mt-4 max-w-2xl text-sm" open={hardNow > 0}>
          <summary className="cursor-pointer font-medium">{t("All problems ({n})", { n: validation.violations.length })}</summary>
          <ul className="mt-2 list-disc ps-5">
            {validation.violations.map((v, i) => (
              <li key={i} className={v.severity === "hard" ? "text-red-600" : ""}>
                {v.date}: {t(v.message)}
              </li>
            ))}
          </ul>
        </details>
      )}

      {editable && (
        <form action={action} className="mt-6 flex flex-wrap items-center gap-3">
          <input type="hidden" name="payload" value={payload} />
          <button disabled={!changed || pending} className="rounded-lg border px-4 py-2 font-medium disabled:opacity-60">
            {pending ? t("Saving…") : t("Save as new version")}
          </button>
          <button
            type="button"
            disabled={!changed}
            onClick={() => {
              setDuty(p.initialDuty);
              setOffice(p.initialOffice);
            }}
            className="rounded-lg border px-4 py-2 disabled:opacity-60"
          >
            {t("Discard changes")}
          </button>
          {hardNow > 0 && changed && <span className="text-sm text-red-600">{t("Saving with rule problems is allowed, finalizing is not.")}</span>}
          {state?.error && (
            <p role="alert" className="w-full text-sm text-red-600">
              {t(state.error)}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
