import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Resolves the signed-in admin's organization and department. All queries still run
 * as the user, so RLS is the real gate; this just finds the ids and redirects non-admins.
 */
export async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("memberships")
    .select("org_id")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .limit(1);
  const orgId: string | undefined = memberships?.[0]?.org_id;
  if (!orgId) redirect("/");

  const { data: departments } = await supabase.from("departments").select("id").eq("org_id", orgId).limit(1);
  const departmentId: string | undefined = departments?.[0]?.id;
  if (!departmentId) throw new Error("Organization has no department");

  return { supabase, user, orgId, departmentId };
}

/** Append-only audit trail. Failures never block the user action. */
export async function audit(
  ctx: { supabase: Awaited<ReturnType<typeof createClient>>; user: { id: string }; orgId: string },
  action: string,
  entity: string,
  entityId: string | null,
  before: unknown,
  after: unknown,
) {
  await ctx.supabase.from("audit_logs").insert({
    org_id: ctx.orgId,
    actor_id: ctx.user.id,
    action,
    entity,
    entity_id: entityId,
    before: before ?? null,
    after: after ?? null,
  });
}
