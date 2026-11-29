-- Auth plumbing: profile on signup, organization bootstrap, doctor linking by email.

create function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

-- A new Google account is NOT auto-admin: it must explicitly create an organization.
create function public.create_organization(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'organization name required'; end if;

  insert into public.organizations (name) values (trim(p_name)) returning id into v_org;
  insert into public.departments (org_id, name) values (v_org, 'Main');
  insert into public.memberships (org_id, user_id, role) values (v_org, auth.uid(), 'admin');
  return v_org;
end $$;

-- Links the logged-in Google account to active doctor rows with the same VERIFIED email
-- and adds a 'doctor' membership. Returns the number of doctor rows linked.
create function public.claim_doctor_profiles() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if auth.uid() is null
     or not coalesce((auth.jwt()->'user_metadata'->>'email_verified')::boolean, false)
  then
    return 0;
  end if;

  with linked as (
    update public.doctors d
       set user_id = auth.uid()
     where d.user_id is null
       and d.active
       -- text functions only: this function runs with an empty search_path, where citext's operators are not visible
       and lower(d.email::text) = lower(auth.jwt()->>'email')
    returning d.org_id),
  added as (
    insert into public.memberships (org_id, user_id, role)
    select distinct org_id, auth.uid(), 'doctor'::public.member_role from linked
    on conflict do nothing)
  select count(*) into n from linked;

  return n;
end $$;

revoke execute on function public.create_organization(text), public.claim_doctor_profiles() from public, anon;
grant  execute on function public.create_organization(text), public.claim_doctor_profiles() to authenticated;
