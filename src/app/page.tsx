import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Router: sends each signed-in user to the right place. */
export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase.from("memberships").select("role").eq("user_id", user.id);
  if (!memberships || memberships.length === 0) redirect("/onboarding");
  redirect(memberships.some((m) => m.role === "admin") ? "/dashboard" : "/my");
}
