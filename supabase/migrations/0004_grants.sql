-- Newer Supabase projects no longer auto-grant table privileges to the API roles, so
-- without this every request as a signed-in user fails with "permission denied".
-- Privileges are the coarse gate; the RLS policies from 0002 are the real access control.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tighten what the blanket grant above gives away.
revoke update, delete on public.audit_logs from authenticated;                   -- append-only
revoke insert, update, delete on public.notifications from authenticated;        -- written by the service role only
revoke insert, update, delete on public.doctor_directory from authenticated;     -- read-only view (runs as owner)
