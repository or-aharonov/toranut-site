# Toranut

Duty scheduling for resident doctors. Production domain: toranut.co.il.

Stack: Next.js (App Router) and TypeScript, Tailwind, Supabase (Postgres, Google login, row level security), Vercel.

## Local development

Requirements: Node 22, pnpm 10, Docker (for the local database).

```bash
pnpm install
cp .env.example .env.local        # fill in keys printed by `supabase start`
pnpm db:start                     # local Postgres, applies migrations and seed.sql
pnpm dev                          # http://localhost:3000
```

Checks: `pnpm lint && pnpm typecheck && pnpm test && pnpm db:test && pnpm build`.

`seed.sql` creates a demo organization with 20 doctors and an admin user (`admin@toranut.local`). It only runs locally.

## Layout

```
supabase/migrations   schema, row level security, auth RPCs
supabase/tests        pgTAP tests (tenant isolation, constraints)
src/domain            pure scheduling rules and solver (no framework imports)
src/app               Next.js routes
```

## Roadmap

Built in 13 segments, from scaffold to launch. Segments 0 and 1 (scaffold, database and security tests) are in this repo; next is segment 2, Google login and onboarding.
