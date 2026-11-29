import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: orgs } = await supabase.from("organizations").select("name").limit(1);
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{orgs?.[0]?.name ?? "Dashboard"}</h1>
        <form action="/auth/signout" method="post">
          <button className="rounded-lg border px-3 py-1.5 text-sm">Sign out</button>
        </form>
      </div>
      <p className="mt-4" style={{ color: "var(--muted)" }}>
        Admin dashboard. Doctor management arrives in segment 3.
      </p>
    </main>
  );
}
