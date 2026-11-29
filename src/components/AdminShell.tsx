import Link from "next/link";

export function AdminShell({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <header className="flex flex-wrap items-center gap-4 border-b pb-3">
        <Link href="/dashboard" className="text-lg font-bold">
          Toranut
        </Link>
        <nav className="flex gap-4 text-sm">
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/schedules">Schedules</Link>
          <Link href="/doctors">Doctors</Link>
          <Link href="/holidays">Holidays</Link>
          <Link href="/comp-days">Comp days</Link>
          <Link href="/audit">Audit</Link>
        </nav>
        <form action="/auth/signout" method="post" className="ms-auto">
          <button className="rounded-lg border px-3 py-1.5 text-sm">Sign out</button>
        </form>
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
