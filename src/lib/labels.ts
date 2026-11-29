export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** Today's date (YYYY-MM-DD) in the department's time zone. */
export function todayInIsrael(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
}

export type ConstraintRow = {
  id: string;
  kind: "pto" | "day_off" | "avoid_weekday" | "prefer_weekend" | "max_shifts_month" | "clinic_day";
  date_from: string | null;
  date_to: string | null;
  weekday: number | null;
  max_value: number | null;
  status: "pending" | "approved" | "rejected";
  note: string | null;
};

export function describeConstraint(c: ConstraintRow): string {
  switch (c.kind) {
    case "pto":
      return `Vacation (PTO) ${c.date_from} to ${c.date_to}`;
    case "day_off":
      return `Day off ${c.date_from} to ${c.date_to}`;
    case "clinic_day":
      return `Clinic every ${WEEKDAYS[c.weekday ?? 0]} (no duty the day before)`;
    case "avoid_weekday":
      return `Avoid duty on ${WEEKDAYS[c.weekday ?? 0]}`;
    case "max_shifts_month":
      return `At most ${c.max_value} duties per month`;
    case "prefer_weekend":
      return "Prefers weekend duties";
  }
}
