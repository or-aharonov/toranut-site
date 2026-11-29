import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client. Bypasses RLS, so it is used ONLY for the notification outbox
 * (enqueue after an admin action was authorized, and dispatch). Never for request data.
 */
export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
