// Plans which doctors to notify when a schedule is finalized, and renders the email text. Pure.

import type { Assignment } from "./rules";

export type NotificationPlan = {
  doctorId: string;
  kind: "shift_assigned" | "schedule_updated";
  dedupeKey: string;
  payload: { versionId: string; monthLabel: string; dates: string[] };
};

/**
 * One notification per doctor with duties in the new final schedule. If a previous final existed,
 * only doctors whose duty dates changed (including doctors who lost all duties) hear about it.
 */
export function planFinalizeNotifications(args: {
  versionId: string;
  monthLabel: string;
  next: readonly Assignment[];
  previous: readonly Assignment[] | null;
}): NotificationPlan[] {
  const group = (as: readonly Assignment[]) => {
    const m = new Map<string, string[]>();
    for (const a of as) m.set(a.doctorId, [...(m.get(a.doctorId) ?? []), a.date]);
    for (const d of m.values()) d.sort();
    return m;
  };
  const nextBy = group(args.next);
  const prevBy = args.previous ? group(args.previous) : null;

  const ids = new Set([...nextBy.keys(), ...(prevBy?.keys() ?? [])]);
  const out: NotificationPlan[] = [];
  for (const doctorId of [...ids].sort()) {
    const dates = nextBy.get(doctorId) ?? [];
    if (prevBy) {
      const before = prevBy.get(doctorId) ?? [];
      if (before.join() === dates.join()) continue;
    } else if (dates.length === 0) continue;
    out.push({
      doctorId,
      kind: prevBy ? "schedule_updated" : "shift_assigned",
      dedupeKey: `final:${args.versionId}:${doctorId}`,
      payload: { versionId: args.versionId, monthLabel: args.monthLabel, dates },
    });
  }
  return out;
}

export type Rendered = { subject: string; text: string };
export type MailLocale = "he" | "en";

type Payload = { monthLabel?: string; dates?: string[]; from?: string; to?: string };

const COPY = {
  en: {
    first: "Your duties",
    changed: "Your duties changed",
    forMonth: (m: string) => `for ${m}`,
    thisMonth: "this month",
    none: "You have no duties this month.",
    shift: "A duty runs from 08:00 on the date until 10:00 the next day.",
    ptoSubject: "Your leave request was approved",
    pto: (f: string, t: string) => `Your leave from ${f} to ${t} was approved.`,
    generic: "You have an update.",
  },
  he: {
    first: "התורנויות שלך",
    changed: "התורנויות שלך השתנו",
    forMonth: (m: string) => `לחודש ${m}`,
    thisMonth: "החודש",
    none: "אין לך תורנויות החודש.",
    shift: "תורנות נמשכת מ-08:00 בתאריך ועד 10:00 למחרת.",
    ptoSubject: "בקשת החופשה שלך אושרה",
    pto: (f: string, t: string) => `החופשה שלך מ-${f} עד ${t} אושרה.`,
    generic: "יש לך עדכון.",
  },
} as const;

/** Plain-text email. `monthLabel` must already be in the mail's language. */
export function renderNotification(kind: string, payload: Payload, appUrl: string, locale: MailLocale = "en"): Rendered {
  const c = COPY[locale];
  const link = `\n\n${appUrl}/my`;
  switch (kind) {
    case "shift_assigned":
    case "schedule_updated": {
      const dates = payload.dates ?? [];
      const head = kind === "shift_assigned" ? c.first : c.changed;
      const list = dates.length > 0 ? dates.map((d) => `- ${d}`).join("\n") : c.none;
      return {
        subject: `${head}: ${payload.monthLabel ?? ""}`.trim(),
        text: `${head} ${c.forMonth(payload.monthLabel ?? c.thisMonth)}:\n\n${list}\n\n${c.shift}${link}`,
      };
    }
    case "pto_approved":
      return { subject: c.ptoSubject, text: `${c.pto(payload.from ?? "?", payload.to ?? "?")}${link}` };
    default:
      return { subject: "Toranut", text: `${c.generic}${link}` };
  }
}
