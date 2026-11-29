-- Local development seed: one demo organization with 20 resident doctors and an admin.
-- Runs after migrations on `supabase db reset`. Never applied to staging or production.

insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated',
        'admin@toranut.local', '{"full_name": "Demo Admin", "email_verified": true}', now(), now());
-- trigger app.handle_new_user() creates the matching profile

insert into organizations (id, name) values ('00000000-0000-0000-0000-00000000000a', 'Demo Department');
insert into departments (id, org_id, name)
values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000a', 'Internal Medicine A');
insert into memberships (org_id, user_id, role)
values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'admin');

insert into doctors (org_id, department_id, full_name, email, residency_year)
select '00000000-0000-0000-0000-00000000000a',
       '00000000-0000-0000-0000-0000000000d1',
       n.name,
       lower(n.name) || '@example.com',
       1 + (n.i % 6)
from (values
  (1, 'Cohen'), (2, 'Levi'), (3, 'Katz'), (4, 'Mizrahi'), (5, 'Peretz'),
  (6, 'Biton'), (7, 'Avraham'), (8, 'Friedman'), (9, 'Dahan'), (10, 'Azulay'),
  (11, 'Malka'), (12, 'Segal'), (13, 'Amar'), (14, 'Golan'), (15, 'Shapira'),
  (16, 'Ben-David'), (17, 'Oren'), (18, 'Haim'), (19, 'Navon'), (20, 'Tal')
) as n(i, name);

-- Israeli holidays are imported by the app (segment 4), not seeded here.
