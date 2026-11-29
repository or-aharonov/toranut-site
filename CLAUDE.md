# Toranut: guidance for AI-assisted work in this repo

Doctor duty scheduling for resident doctors. Next.js (App Router) + Supabase (Postgres, Auth, RLS) on Vercel.

## Rules that must not be broken

- `src/domain` is pure TypeScript: no imports from next, react or supabase. The same rule functions run in the browser (live drag-and-drop checks) and on the server (authoritative).
- Tenant isolation lives in Postgres RLS. Every tenant table has `org_id`; child tables use composite foreign keys `(id, org_id)`. Never bypass RLS from request handlers; the service-role key is only for notification dispatch.
- Schema changes are new files in `supabase/migrations/` (never edit an applied migration). Every new table gets RLS enabled, an explicit `grant` to `authenticated` (hosted Supabase no longer auto-grants; without it every query fails with permission denied) and a pgTAP test in `supabase/tests/`.
- Use Tailwind logical classes (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`), never `ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`: the UI must work in Hebrew RTL.
- UI text goes through `t()` (`src/lib/i18n`): the English text is the key, Hebrew lives in `src/lib/i18n/he.ts`, Hebrew is the default locale. Server components use `await getT()`, client components `useT()`. A test fails when a literal `t("...")` key has no Hebrew entry. Server actions and the pure domain return English strings; the client translates them (placeholder keys match the formatted text), so never put locale logic in `src/domain`.
- Schedules are immutable snapshots. Regenerate, restore and finalize create new versions or flip status; they never rewrite history.

## Business rules (confirmed with the owner)

- One doctor on duty per day. Shift = 08:00 to 10:00 next day (26h); on call from 16:00 Sun to Thu, 13:00 Fri, 08:00 Sat. Office hours: Sun to Thu 08:00 to 16:00, Fri 08:00 to 13:00.
- No duties on consecutive days. A day off or PTO on the day a shift ends blocks that shift.
- Clinic day (optional, weekly, set by the doctor, Sun to Thu): no duty the day before it. The clinic day itself is info only.
- Friday office rota: 2 doctors per Friday (Friday-duty doctor plus one office-only doctor), chosen independently of Saturday duty.
- Comp day: earned by the Friday-duty doctor, or by the Saturday-duty doctor who also worked Friday office hours. Taken Sun to Thu in the duty week or the following week, then it expires. Never accumulates. Never auto-spent by the generator.
- Residents only: seniority plays no role in scheduling.
- Holidays (Jewish and Muslim) are informational: shown on the calendar, never used for priority or fairness weighting in the generator.

## Commands

`pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm db:start`, `pnpm db:reset`, `pnpm db:test` (needs Docker).
