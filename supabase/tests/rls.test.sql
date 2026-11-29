-- pgTAP: tenant isolation, role rules and data-integrity constraints.
-- Run with `supabase test db` (needs Docker) after `supabase start`.

begin;
select plan(46);

-- ---------------------------------------------------------------- fixtures
-- Users: A = admin of org A, B = admin of org B, D and E = doctors of org A.
insert into auth.users (id, aud, role, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'a@org-a.test',  '{"full_name":"Admin A"}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'b@org-b.test',  '{"full_name":"Admin B"}'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'dr.d@org-a.test', '{"full_name":"Dr D"}'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'dr.e@org-a.test', '{"full_name":"Dr E"}');

-- ------------------------------------------------- A creates org A (via RPC)
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"a@org-a.test","user_metadata":{"email_verified":true}}', true);
set local role authenticated;

select set_config('t.org_a', public.create_organization('Org A')::text, true);

select is((select count(*)::int from public.memberships
            where org_id = current_setting('t.org_a')::uuid and role = 'admin'),
          1, 'creating an org makes the creator its admin');

select lives_ok($q$
  insert into public.doctors (org_id, department_id, full_name, email) values
    (current_setting('t.org_a')::uuid, (select id from public.departments where org_id = current_setting('t.org_a')::uuid), 'Dr D', 'dr.d@org-a.test'),
    (current_setting('t.org_a')::uuid, (select id from public.departments where org_id = current_setting('t.org_a')::uuid), 'Dr E', 'dr.e@org-a.test')
$q$, 'admin can add doctors to their own org');

-- ------------------------------------------------- B creates org B (via RPC)
reset role;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","email":"b@org-b.test","user_metadata":{"email_verified":true}}', true);
set local role authenticated;

select set_config('t.org_b', public.create_organization('Org B')::text, true);

select lives_ok($q$
  insert into public.doctors (org_id, department_id, full_name, email) values
    (current_setting('t.org_b')::uuid, (select id from public.departments where org_id = current_setting('t.org_b')::uuid), 'Dr X', 'dr.x@org-b.test')
$q$, 'admin B can add a doctor to org B');

-- ------------------------------------------------------- isolation: A vs B
reset role;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"a@org-a.test","user_metadata":{"email_verified":true}}', true);
set local role authenticated;

select is((select count(*)::int from public.organizations where id = current_setting('t.org_b')::uuid),
          0, 'A cannot see org B');
select is((select count(*)::int from public.doctors where org_id = current_setting('t.org_b')::uuid),
          0, 'A cannot see doctors of org B');
select is((select count(*)::int from public.departments where org_id = current_setting('t.org_b')::uuid),
          0, 'A cannot see departments of org B');
select is((select count(*)::int from public.memberships where org_id = current_setting('t.org_b')::uuid),
          0, 'A cannot see memberships of org B');

select throws_ok($q$
  insert into public.doctors (org_id, department_id, full_name, email)
  values (current_setting('t.org_b')::uuid, gen_random_uuid(), 'Intruder', 'intruder@x.test')
$q$, '42501', null, 'A cannot insert a doctor into org B');

select lives_ok($q$update public.doctors set full_name = 'hacked' where org_id = current_setting('t.org_b')::uuid$q$,
                'A updating org B rows is a silent no-op');
select lives_ok($q$delete from public.doctors where org_id = current_setting('t.org_b')::uuid$q$,
                'A deleting org B rows is a silent no-op');

select throws_ok($q$
  insert into public.memberships (org_id, user_id, role)
  values (current_setting('t.org_b')::uuid, 'aaaaaaaa-0000-0000-0000-000000000001', 'admin')
$q$, '42501', null, 'A cannot make themselves admin of org B');

reset role;
select is((select full_name from public.doctors where org_id = current_setting('t.org_b')::uuid),
          'Dr X', 'org B doctor is untouched after A tried to update and delete it');

-- ------------------------------------------- schedule fixtures (superuser)
select set_config('t.dept_a', (select id::text from public.departments where org_id = current_setting('t.org_a')::uuid), true);
select set_config('t.doc_d', (select id::text from public.doctors where email = 'dr.d@org-a.test'), true);
select set_config('t.doc_e', (select id::text from public.doctors where email = 'dr.e@org-a.test'), true);

insert into public.schedule_versions (id, org_id, department_id, month, version_no, label, status)
values ('bbbbbbbb-0000-0000-0000-000000000001', current_setting('t.org_a')::uuid, current_setting('t.dept_a')::uuid,
        '2027-01-01', 1, 'January 2027 v1', 'draft');

insert into public.shifts (org_id, version_id, shift_date, doctor_id, starts_at, ends_at)
values (current_setting('t.org_a')::uuid, 'bbbbbbbb-0000-0000-0000-000000000001', '2027-01-01',
        current_setting('t.doc_d')::uuid, '2027-01-01 08:00+02', '2027-01-01 08:00+02'::timestamptz + interval '26 hours');

-- ------------------------------------------------------- doctor D flows
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000003","email":"dr.d@org-a.test","user_metadata":{"email_verified":true}}', true);
set local role authenticated;

select is(public.claim_doctor_profiles(), 1, 'doctor D is linked by verified email');
select is((select count(*)::int from public.memberships
            where user_id = 'aaaaaaaa-0000-0000-0000-000000000003' and role = 'doctor'),
          1, 'doctor D gets a doctor membership');
select is((select count(*)::int from public.doctors), 1, 'doctor D sees only their own doctor row');
select is((select count(*)::int from public.schedule_versions), 0, 'doctor D cannot see a draft version');
select is((select count(*)::int from public.shifts), 0, 'doctor D cannot see draft shifts');

select throws_ok($q$
  insert into public.doctor_constraints (org_id, doctor_id, kind, date_from, date_to, status)
  values (current_setting('t.org_a')::uuid, current_setting('t.doc_d')::uuid, 'day_off', '2027-01-14', '2027-01-14', 'approved')
$q$, '42501', null, 'doctor cannot self-approve a constraint');

select lives_ok($q$
  insert into public.doctor_constraints (org_id, doctor_id, kind, date_from, date_to, status)
  values (current_setting('t.org_a')::uuid, current_setting('t.doc_d')::uuid, 'day_off', '2027-01-14', '2027-01-14', 'pending')
$q$, 'doctor can submit a pending day-off request');

select lives_ok($q$
  insert into public.doctor_constraints (org_id, doctor_id, kind, weekday, status)
  values (current_setting('t.org_a')::uuid, current_setting('t.doc_d')::uuid, 'clinic_day', 4, 'pending')
$q$, 'doctor can submit a weekly clinic day');

select throws_ok($q$
  insert into public.doctor_constraints (org_id, doctor_id, kind, date_from, date_to, status)
  values (current_setting('t.org_a')::uuid, current_setting('t.doc_e')::uuid, 'day_off', '2027-01-15', '2027-01-15', 'pending')
$q$, '42501', null, 'doctor cannot submit a request for a colleague');

select throws_ok($q$
  insert into public.shifts (org_id, version_id, shift_date, doctor_id, starts_at, ends_at)
  values (current_setting('t.org_a')::uuid, 'bbbbbbbb-0000-0000-0000-000000000001', '2027-01-03',
          current_setting('t.doc_d')::uuid, '2027-01-03 08:00+02', '2027-01-04 10:00+02')
$q$, '42501', null, 'doctor cannot write shifts');

select is((select count(*)::int from public.doctor_directory), 2, 'doctor sees colleagues by name in own org only');

-- finalize the version (admin action, done as superuser here)
reset role;
update public.schedule_versions set status = 'final' where id = 'bbbbbbbb-0000-0000-0000-000000000001';

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000003","email":"dr.d@org-a.test","user_metadata":{"email_verified":true}}', true);
set local role authenticated;

select is((select count(*)::int from public.schedule_versions), 1, 'doctor D sees the final version');
select is((select count(*)::int from public.shifts), 1, 'doctor D sees final shifts');

-- ------------------------------------------- unverified email is never linked
reset role;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000004","email":"dr.e@org-a.test","user_metadata":{"email_verified":false}}', true);
set local role authenticated;
select is(public.claim_doctor_profiles(), 0, 'unverified email is not linked to a doctor');

-- ------------------------------------------------ anonymous cannot bootstrap
reset role;
set local role anon;
select throws_ok($q$select public.create_organization('Anon org')$q$, '42501', null,
                 'anonymous users cannot create an organization');

-- ------------------------------------------------------- audit is append-only
reset role;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","email":"a@org-a.test","user_metadata":{"email_verified":true}}', true);
set local role authenticated;

select lives_ok($q$
  insert into public.audit_logs (org_id, actor_id, action, entity)
  values (current_setting('t.org_a')::uuid, 'aaaaaaaa-0000-0000-0000-000000000001', 'test.insert', 'test')
$q$, 'admin can append to the audit log');
select throws_ok($q$update public.audit_logs set action = 'tampered'$q$, '42501', null, 'audit log cannot be updated');
select throws_ok($q$delete from public.audit_logs$q$, '42501', null, 'audit log cannot be deleted');

-- ------------------------------------------------- integrity constraints
reset role;

select throws_ok($q$
  insert into public.shifts (org_id, version_id, shift_date, doctor_id, starts_at, ends_at)
  values (current_setting('t.org_a')::uuid, 'bbbbbbbb-0000-0000-0000-000000000001', '2027-01-06',
          current_setting('t.doc_e')::uuid, '2027-01-06 08:00+02', '2027-01-07 09:00+02')
$q$, '23514', null, 'a shift must be exactly 26 hours');

select throws_ok($q$
  insert into public.shifts (org_id, version_id, shift_date, doctor_id, starts_at, ends_at)
  values (current_setting('t.org_a')::uuid, 'bbbbbbbb-0000-0000-0000-000000000001', '2027-01-02',
          current_setting('t.doc_d')::uuid, '2027-01-02 08:00+02', '2027-01-02 08:00+02'::timestamptz + interval '26 hours')
$q$, '23P01', null, 'the same doctor cannot hold overlapping shifts');

select throws_ok($q$
  insert into public.shifts (org_id, version_id, shift_date, doctor_id, starts_at, ends_at)
  values (current_setting('t.org_a')::uuid, 'bbbbbbbb-0000-0000-0000-000000000001', '2027-01-01',
          current_setting('t.doc_e')::uuid, '2027-01-01 08:00+02', '2027-01-01 08:00+02'::timestamptz + interval '26 hours')
$q$, '23505', null, 'only one doctor per day and slot');

select throws_ok($q$
  insert into public.shifts (org_id, version_id, shift_date, doctor_id, starts_at, ends_at)
  values (current_setting('t.org_b')::uuid, 'bbbbbbbb-0000-0000-0000-000000000001', '2027-01-09',
          current_setting('t.doc_e')::uuid, '2027-01-09 08:00+02', '2027-01-09 08:00+02'::timestamptz + interval '26 hours')
$q$, '23503', null, 'a shift cannot point at another org''s version');

select throws_ok($q$
  insert into public.schedule_versions (org_id, department_id, month, version_no, label, status)
  values (current_setting('t.org_a')::uuid, current_setting('t.dept_a')::uuid, '2027-01-01', 2, 'January 2027 Final', 'final')
$q$, '23505', null, 'only one final version per department and month');

select throws_ok($q$delete from public.doctors where id = current_setting('t.doc_d')::uuid$q$,
                 '23503', null, 'a doctor with assignments cannot be deleted');

select throws_ok($q$
  insert into public.friday_office (org_id, version_id, office_date, doctor_id)
  values (current_setting('t.org_a')::uuid, 'bbbbbbbb-0000-0000-0000-000000000001', '2027-01-02', current_setting('t.doc_e')::uuid)
$q$, '23514', null, 'Friday office rows must be on a Friday');

select throws_ok($q$
  insert into public.comp_days (org_id, doctor_id, earned_for, valid_from, valid_until, state, used_on)
  values (current_setting('t.org_a')::uuid, current_setting('t.doc_d')::uuid, '2027-01-01', '2027-01-03', '2027-01-09', 'used', '2027-01-08')
$q$, '23514', null, 'a comp day cannot be used on a Friday');

select throws_ok($q$
  insert into public.comp_days (org_id, doctor_id, earned_for, valid_from, valid_until, state, used_on)
  values (current_setting('t.org_a')::uuid, current_setting('t.doc_d')::uuid, '2027-01-01', '2027-01-03', '2027-01-07', 'used', '2027-01-10')
$q$, '23514', null, 'a comp day cannot be used after it expires');

select lives_ok($q$
  insert into public.comp_days (org_id, doctor_id, earned_for, valid_from, valid_until, state, used_on)
  values (current_setting('t.org_a')::uuid, current_setting('t.doc_d')::uuid, '2027-01-01', '2027-01-03', '2027-01-07', 'used', '2027-01-05')
$q$, 'a comp day can be used Sun-Thu inside its window');

-- ---------------------------------------------------------------- table privileges (0004)
select ok(has_table_privilege('authenticated', 'public.memberships', 'select'),
          'authenticated can read tables (RLS then filters rows)');
select ok(not has_table_privilege('authenticated', 'public.audit_logs', 'update'),
          'authenticated cannot update audit_logs');
select ok(not has_table_privilege('authenticated', 'public.notifications', 'insert'),
          'authenticated cannot write notifications');
select ok(not has_table_privilege('authenticated', 'public.doctor_directory', 'insert'),
          'authenticated cannot write through doctor_directory');

-- ---------------------------------------------------------------- holiday category (0005)
select lives_ok($$insert into public.holidays (day, name_he, category) values ('2027-03-09', 'עיד אל-פיטר', 'muslim')$$,
                'a muslim holiday can be stored');
select throws_ok($$insert into public.holidays (day, name_he, category) values ('2027-03-10', 'x', 'martian')$$,
                 '23514', null, 'unknown holiday categories are rejected');

select * from finish();
rollback;
