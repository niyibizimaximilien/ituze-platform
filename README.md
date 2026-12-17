# Ituze Real Estate

Property and rental management for landlords, property managers and their teams:
properties, units, tenants, leases, rent collection, arrears, maintenance,
expenses, reports, notifications and staff permissions, in one system.

One responsive web app. On a phone it follows the mobile mockups (navy header,
curved light panel, coloured bottom bar) and can be installed to the home
screen; on a laptop it follows the desktop mockups (navy sidebar, data tables).

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript |
| Styling | Tailwind CSS 4 with design tokens taken from the mockups (`src/app/globals.css`) |
| Database | PostgreSQL (Supabase in production) via Prisma 7 |
| Auth | Own email + password auth: argon2id hashes, DB-backed sessions in httpOnly cookies, role-based permissions |
| Validation | Zod on every server action |
| Charts | Recharts |
| Tests | Vitest: unit tests for rent rules, integration tests against a real Postgres |

## Getting started

```bash
cp .env.example .env          # set DATABASE_URL
npm install
npm run db:deploy             # apply migrations
npm run db:seed               # optional: sample organization (flagged isSample)
npm run dev
```

Sample sign-in after seeding: `demo@ituze.rw` / `Demo2026!` (owner). Staff
samples: `claudine@demo.ituze.rw` (property manager), `eric@demo.ituze.rw`
(finance), `patrick@demo.ituze.rw` (maintenance), same password.

Tests need a separate database (default `postgresql://ituze:ituze@localhost:5432/ituze_test`,
override with `TEST_DATABASE_URL`):

```bash
npm test
```

Browser tests (desktop + phone, every screen, security, a full journey) need a
build and a second throwaway database (default `ituze_e2e`, override with
`E2E_DATABASE_URL`):

```bash
npm run build && npm run test:e2e
```

| Script | What it does |
| --- | --- |
| `npm run test:all` | lint, types, unit + integration, build, browser tests |
| `npm run db:check` | read-only validation of the data against 19 business rules |
| `npm run deploy:check` | missing production settings and unapplied migrations |

See `docs/TESTING.md` (test plan and latest results) and `docs/DEPLOYMENT.md`
(going live, backups, recovery, rollback).

## Project layout

```
prisma/
  schema.prisma            all entities (organizations → audit log)
  migrations/              SQL migrations, incl. constraints Prisma can't express
  seed.ts                  sample data, isolated in one isSample organization
src/
  app/(auth)/              welcome, sign in, register, forgot/reset password, invite, verify email
  app/(app)/               signed-in screens; each page checks permissions on the server
  components/ui/           design-system pieces (buttons, fields, badges, stat rows/cards, tabs)
  components/layout/       Screen frame (mobile S-curve header / desktop title), sidebar, top bar, bottom bar
  server/auth/             sessions, permission catalogue, actor context
  server/domain/           pure business rules (rent schedules, allocation, statuses)
  server/services/         business logic used by pages and actions
tests/                     unit + integration tests
docs/                      architecture notes, design coverage
```

## Security model

- Every business row carries `organizationId`; services always filter by the
  signed-in actor's organization, and staff can be limited to assigned properties.
- Permissions are checked in the service layer, not only in the UI.
- Passwords: argon2id. Sessions: random 256-bit token in an httpOnly cookie, only
  its SHA-256 stored; 7-day sliding expiry; all sessions end on password reset.
- 5 failed sign-ins lock an account for 15 minutes.
- Database rules: no overlapping live leases on a unit (exclusion constraint),
  positive amounts, valid date ranges, unique transaction references,
  append-only audit log.
- On Supabase, row-level security is on for every table with no policies, so the
  public REST API can't read Ituze data; the app connects directly to Postgres.

See `docs/ARCHITECTURE.md` and `docs/DESIGN-COVERAGE.md`.

## File storage

Photos are kept private and served through `/files/...` only to signed-in
members of the same organization. By default they are saved in `./storage`
on the machine running the app. To use Supabase Storage instead, create a
private bucket (default name `ituze-files`) and set `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY` and optionally `STORAGE_BUCKET` in `.env`.
On Vercel these are required: its disk doesn't keep files, so without them
uploads are refused with a clear message instead of being lost.

## Email

Set `MAIL_PROVIDER` to `brevo` (with `BREVO_API_KEY`) or `resend` (with
`RESEND_API_KEY`), and `MAIL_FROM` to the sender, e.g.
`Ituze <rent@yourcompany.rw>`. Brevo accepts a single verified sender
address; Resend needs a verified domain. Without a provider, development
prints emails to the server log and production shows the links to share by
WhatsApp or SMS. A failed email never undoes the action that sent it.

## Going live on Vercel

Environment variables: `DATABASE_URL`, `APP_URL` (the site's public address,
used in every emailed or shared link), `SECURE_COOKIES=true`, `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, and the email variables above.
