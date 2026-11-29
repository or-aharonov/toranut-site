-- Toranut core schema. Every tenant table carries org_id; child tables use
-- composite foreign keys (id, org_id) so a row can never point at another org.

create extension if not exists btree_gist;
create extension if not exists citext;
create schema if not exists app;

create type member_role       as enum ('admin', 'doctor');
create type constraint_kind   as enum ('pto', 'day_off', 'avoid_weekday', 'prefer_weekend', 'max_shifts_month', 'clinic_day');
create type constraint_status as enum ('pending', 'approved', 'rejected');
create type version_status    as enum ('draft', 'final', 'archived');
create type shift_source      as enum ('auto', 'manual');
create type comp_state        as enum ('earned', 'used', 'void');
create type outbox_status     as enum ('queued', 'sent', 'failed');

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Asia/Jerusalem',
  locale text not null default 'he',
  settings jsonb not null default '{
    "shift_start": "08:00",
    "recovery_days": 1,
    "slots_per_day": 1,
    "spill_counts_as_work": true,
    "duty_start": {"sun_thu": "16:00", "fri": "13:00", "sat": "08:00"},
    "office_hours": {"sun_thu": ["08:00", "16:00"], "fri": ["08:00", "13:00"]},
    "comp_window_weeks": 1,
    "comp_use_weekdays": [0, 1, 2, 3, 4]
  }',
  created_at timestamptz not null default now()
);

create table departments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations on delete cascade,
  name text not null,
  unique (org_id, name),
  unique (id, org_id)
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  email citext not null,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table memberships (
  org_id uuid not null references organizations on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  role member_role not null,
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on memberships (user_id);

create table doctors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations on delete cascade,
  department_id uuid not null,
  user_id uuid references profiles on delete set null,
  full_name text not null,
  email citext not null,
  phone text,
  active boolean not null default true,
  start_date date,
  residency_year smallint check (residency_year between 1 and 8),   -- informational, never used by the solver
  notes text,
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, email),
  unique (id, org_id),
  foreign key (department_id, org_id) references departments (id, org_id)
);
create index on doctors (user_id);
create index on doctors (org_id, active);

create table doctor_constraints (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  doctor_id uuid not null,
  kind constraint_kind not null,
  date_from date,
  date_to date,
  weekday smallint check (weekday between 0 and 6),   -- 0 = Sunday
  max_value smallint,
  status constraint_status not null default 'approved',
  note text,
  created_by uuid references profiles,
  created_at timestamptz not null default now(),
  foreign key (doctor_id, org_id) references doctors (id, org_id) on delete cascade,
  check (
    (kind in ('pto', 'day_off') and date_from is not null and date_to is not null and date_to >= date_from)
    or (kind in ('avoid_weekday', 'clinic_day') and weekday is not null)
    or (kind = 'prefer_weekend')
    or (kind = 'max_shifts_month' and max_value > 0)
  )
);
create index on doctor_constraints (org_id, doctor_id, date_from);

create table holidays (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references organizations on delete cascade,   -- null = global
  day date not null,
  name_he text not null,
  name_en text,
  is_eve boolean not null default false
);
create unique index holidays_uq on holidays
  (coalesce(org_id, '00000000-0000-0000-0000-000000000000'::uuid), day, is_eve);

create table schedule_versions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations on delete cascade,
  department_id uuid not null,
  month date not null check (extract(day from month) = 1),
  version_no int not null,
  label text not null,                        -- 'January 2027 v2', 'Final'
  status version_status not null default 'draft',
  score jsonb,                                -- {fairness, hardViolations, softViolations, perDoctor}
  params jsonb,                               -- {seed, weights, timeBudgetMs}
  parent_id uuid references schedule_versions,
  created_by uuid references profiles,
  created_at timestamptz not null default now(),
  unique (org_id, department_id, month, version_no),
  unique (id, org_id),
  foreign key (department_id, org_id) references departments (id, org_id)
);
create unique index one_final_per_month
  on schedule_versions (org_id, department_id, month) where status = 'final';

create table shifts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  version_id uuid not null,
  shift_date date not null,
  slot smallint not null default 1,
  doctor_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  locked boolean not null default false,
  source shift_source not null default 'auto',
  created_at timestamptz not null default now(),
  foreign key (version_id, org_id) references schedule_versions (id, org_id) on delete cascade,
  foreign key (doctor_id, org_id) references doctors (id, org_id),
  check (ends_at = starts_at + interval '26 hours'),
  unique (version_id, shift_date, slot),
  exclude using gist (version_id with =, doctor_id with =,
                      tstzrange(starts_at, ends_at) with &&)
);
create index on shifts (org_id, shift_date);
create index on shifts (version_id, doctor_id);

-- Two office doctors per Friday (08:00-13:00): the Friday-duty doctor plus an
-- office-only doctor. App rule: at most 2 rows per (version, Friday).
create table friday_office (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  version_id uuid not null,
  office_date date not null check (extract(dow from office_date) = 5),
  doctor_id uuid not null,
  foreign key (version_id, org_id) references schedule_versions (id, org_id) on delete cascade,
  foreign key (doctor_id, org_id) references doctors (id, org_id),
  unique (version_id, office_date, doctor_id)
);

-- Comp days do not accumulate: each one belongs to a specific duty, can be taken
-- Sun-Thu in the duty week or the following week, then expires (derived: unused
-- and valid_until < today).
create table comp_days (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  doctor_id uuid not null,
  earned_for date not null,                   -- the Friday / Saturday duty date
  version_id uuid references schedule_versions,
  valid_from date not null,                   -- Sunday of the duty week
  valid_until date not null,                  -- Thursday of the following week
  state comp_state not null default 'earned',
  used_on date,
  created_at timestamptz not null default now(),
  foreign key (doctor_id, org_id) references doctors (id, org_id),
  check ((state = 'used') = (used_on is not null)
         and (used_on is null or used_on between valid_from and valid_until)
         and extract(dow from used_on) between 0 and 4)
);
create unique index comp_one_per_shift
  on comp_days (org_id, doctor_id, earned_for) where state <> 'void';

create table notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations on delete cascade,
  doctor_id uuid,
  kind text not null check (kind in ('shift_assigned', 'schedule_updated', 'pto_approved')),
  payload jsonb not null,
  dedupe_key text not null,
  status outbox_status not null default 'queued',
  attempts smallint not null default 0,
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, dedupe_key)
);

create table audit_logs (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  actor_id uuid,
  action text not null,                       -- 'shift.assign', 'version.finalize', ...
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index on audit_logs (org_id, created_at desc);
