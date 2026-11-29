import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { LanguageToggle } from "./LanguageToggle";

export async function AdminShell({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = await getT();
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <header className="flex flex-wrap items-center gap-4 border-b pb-3">
        <Link href="/dashboard" className="text-lg font-bold">
          Toranut
        </Link>
        <nav className="flex gap-4 text-sm">
          <Link href="/dashboard">{t("Dashboard")}</Link>
          <Link href="/schedules">{t("Schedules")}</Link>
          <Link href="/doctors">{t("Doctors")}</Link>
          <Link href="/holidays">{t("Holidays")}</Link>
          <Link href="/comp-days">{t("Comp days")}</Link>
          <Link href="/audit">{t("Audit")}</Link>
        </nav>
        <div className="ms-auto flex gap-2">
          <LanguageToggle />
          <form action="/auth/signout" method="post">
            <button className="rounded-lg border px-3 py-1.5 text-sm">{t("Sign out")}</button>
          </form>
        </div>
      </header>
      <main className="py-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{title}</h1>
          {actions && <div className="ms-auto flex gap-2">{actions}</div>}
        </div>
        {children}
      </main>
    </div>
  );
}
