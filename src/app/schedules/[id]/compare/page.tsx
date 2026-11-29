import { getT } from "@/lib/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminShell } from "@/components/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { loadDoctors, loadVersionSchedule, versionLabel } from "@/lib/schedule-data";
import { diffSchedules } from "@/domain/diff";
import { dayOfWeek } from "@/domain/dates";
import { WEEKDAYS } from "@/lib/labels";

export default async function ComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ to?: string }>;
}) {
  const { id } = await params;
  const { to } = await searchParams;
  const a = z.string().uuid().safeParse(id);
  const b = z.string().uuid().safeParse(to);
  if (!a.success || !b.success) notFound();

  const ctx = await requireAdmin();
  const t = await getT();
  const { data: vs } = await ctx.supabase.from("schedule_versions").select("id, label, month, version_no").in("id", [a.data, b.data]);
  const va = vs?.find((v: { id: string }) => v.id === a.data);
  const vb = vs?.find((v: { id: string }) => v.id === b.data);
  if (!va || !vb) notFound();
  if (va.month !== vb.month) notFound();

  const [sa, sb, doctors] = await Promise.all([loadVersionSchedule(ctx, va.id), loadVersionSchedule(ctx, vb.id), loadDoctors(ctx)]);
  const names = new Map(doctors.all.map((d) => [d.id, d.name]));
  const nm = (x: string | null) => (x ? (names.get(x) ?? "?") : t("nobody"));
  const month = String(va.month).slice(0, 7);
  const la = versionLabel(month, va.version_no, t);
  const lb = versionLabel(month, vb.version_no, t);
  const diff = diffSchedules(sa, sb);

  return (
    <AdminShell title={t("{a} vs {b}", { a: la, b: lb })}>
      <p className="mb-4 text-sm">
        <Link href={`/schedules/${va.id}`} className="underline-offset-2 hover:underline">
          {t("Back to {label}", { label: la })}
        </Link>
        {" · "}
        {diff.length === 0 ? t("Identical.") : t("{n} day(s) differ.", { n: diff.length })}
      </p>
      {diff.length > 0 && (
        <table className="w-full max-w-2xl text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-1 pe-3 text-start font-medium">{t("Date")}</th>
              <th className="py-1 pe-3 text-start font-medium">{la}</th>
              <th className="py-1 text-start font-medium">{lb}</th>
            </tr>
          </thead>
          <tbody>
            {diff.map((d) => (
              <tr key={d.date} className="border-b align-top">
                <td className="py-1 pe-3" dir="ltr">
                  {d.date} {t((WEEKDAYS[dayOfWeek(d.date)] ?? "Sunday").slice(0, 3))}
                </td>
                <td className="py-1 pe-3">
                  {d.duty && <div>{t("Duty:")} {nm(d.duty.from)}</div>}
                  {d.office && <div>{t("Office:")} {d.office.from.map(nm).join(", ") || t("none")}</div>}
                </td>
                <td className="py-1">
                  {d.duty && <div>{t("Duty:")} {nm(d.duty.to)}</div>}
                  {d.office && <div>{t("Office:")} {d.office.to.map(nm).join(", ") || t("none")}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </AdminShell>
  );
}
