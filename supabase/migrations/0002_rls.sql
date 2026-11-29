-- Row level security: tenant isolation lives in the database, not in app code.

grant usage on schema app to authenticated;

create function app.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m
                 where m.org_id = p_org and m.user_id = (select auth.uid()));
$$;

create function app.is_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m
                 where m.org_id = p_org and m.user_id = (select auth.uid()) and m.role = 'admin');
$$;

revoke execute on function app.is_member(uuid), app.is_admin(uuid) from public, anon;
grant  execute on function app.is_member(uuid), app.is_admin(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'organizations', 'departments', 'profiles', 'memberships', 'doctors',
    'doctor_constraints', 'holidays', 'schedule_versions', 'shifts', 'friday_office',
    'comp_days', 'notifications', 'audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- organizations / departments / memberships / profiles
create policy org_read   on organizations for select using (app.is_member(id));
create policy org_update on organizations for update using (app.is_admin(id)) with check (app.is_admin(id));
create policy dep_read   on departments   for select using (app.is_member(org_id));
create policy dep_admin  on departments   for all    using (app.is_admin(org_id)) with check (app.is_admin(org_id));
create policy mem_read   on memberships   for select using (user_id = (select auth.uid()) or app.is_admin(org_id));
create policy mem_admin  on memberships   for all    using (app.is_admin(org_id)) with check (app.is_admin(org_id));
create policy prof_self  on profiles      for select using (id = (select auth.uid()));

-- doctors: admin full; a doctor sees their own row. Colleagues' names come from the view below.
create policy doc_admin on doctors for all using (app.is_admin(org_id)) with check (app.is_admin(org_id));
create policy doc_self  on doctors for select using (user_id = (select auth.uid()));

create view public.doctor_directory as
  select d.id, d.org_id, d.full_name
  from public.doctors d
  where app.is_member(d.org_id);

-- constraints: admin full; a doctor reads their own and may INSERT their own as pending only
create policy con_admin on doctor_constraints for all using (app.is_admin(org_id)) with check (app.is_admin(org_id));
create policy con_self_read on doctor_constraints for select using (
  doctor_id in (select id from public.doctors where user_id = (select auth.uid())));
create policy con_self_ins on doctor_constraints for insert with check (
  status = 'pending'
  and doctor_id in (select id from public.doctors where user_id = (select auth.uid())));

create policy hol_read  on holidays for select using (org_id is null or app.is_member(org_id));
create policy hol_admin on holidays for all using (org_id is not null and app.is_admin(org_id))
                                         with check (org_id is not null and app.is_admin(org_id));

-- schedules: admin full; doctors see FINAL versions only
create policy ver_admin on schedule_versions for all using (app.is_admin(org_id)) with check (app.is_admin(org_id));
create policy ver_final on schedule_versions for select using (status = 'final' and app.is_member(org_id));

create policy shf_admin on shifts for all using (app.is_admin(org_id)) with check (app.is_admin(org_id));
create policy shf_final on shifts for select using (
  app.is_member(org_id)
  and exists (select 1 from public.schedule_versions v where v.id = version_id and v.status = 'final'));

create policy fro_admin on friday_office for all using (app.is_admin(org_id)) with check (app.is_admin(org_id));
create policy fro_final on friday_office for select using (
  app.is_member(org_id)
  and exists (select 1 from public.schedule_versions v where v.id = version_id and v.status = 'final'));

create policy comp_admin on comp_days for all using (app.is_admin(org_id)) with check (app.is_admin(org_id));
create policy comp_self  on comp_days for select using (
  doctor_id in (select id from public.doctors where user_id = (select auth.uid())));

create policy ntf_admin on notifications for select using (app.is_admin(org_id));   -- writes: service role only
create policy aud_read  on audit_logs    for select using (app.is_admin(org_id));
create policy aud_ins   on audit_logs    for insert with check (app.is_admin(org_id));
revoke update, delete on audit_logs from anon, authenticated;                       -- append-only

-- Doctors may never write anything except pending constraint requests.
-- (Doctor writes are blocked by the absence of any non-admin write policy elsewhere.)
grant select on public.doctor_directory to authenticated;
