import type { T } from "@/lib/i18n/translate";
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

export function describeConstraint(c: ConstraintRow, t: T): string {
  const wd = (i: number | null) => t(WEEKDAYS[i ?? 0] ?? "Sunday");
  switch (c.kind) {
    case "pto":
      return t("Vacation (PTO) {from} to {to}", { from: c.date_from ?? "", to: c.date_to ?? "" });
    case "day_off":
      return t("Day off {from} to {to}", { from: c.date_from ?? "", to: c.date_to ?? "" });
    case "clinic_day":
      return t("Clinic every {day} (no duty the day before)", { day: wd(c.weekday) });
    case "avoid_weekday":
      return t("Avoid duty on {day}", { day: wd(c.weekday) });
    case "max_shifts_month":
      return t("At most {n} duties per month", { n: c.max_value ?? 0 });
    case "prefer_weekend":
      return t("Prefers weekend duties");
  }
}
