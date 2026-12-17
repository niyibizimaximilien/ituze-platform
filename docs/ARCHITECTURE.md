# Architecture

## Request flow

```
Browser ──► proxy.ts (optimistic: no cookie → /login)
        ──► Server Component page ── requireActor(permission) ──► services ──► Prisma ──► Postgres
        ──► Server Action (form)   ── actorOrThrow + zod     ──► services ──► Prisma ──► Postgres
```

- `server/auth/current.ts` reads the session cookie, validates it against the
  `Session` table and builds an `ActorContext` (user, organization, role,
  permissions, property scope). It is cached per request.
- Services (`server/services/*`) receive the `ActorContext`, call
  `assertCan(...)`, and always filter by `organizationId` (and by assigned
  properties for scoped staff). Pages never query Prisma directly.
- Pure rules live in `server/domain/*` (rent schedules, payment allocation,
  status derivation) so they're unit-tested without a database.

## Data model highlights

- **Leases** never overwrite history: renewals create a new lease linked by
  `renewedFromId`, terminations set status + date. A Postgres exclusion
  constraint stops two live (`PENDING_APPROVAL`/`ACTIVE`) leases overlapping on
  one unit, which also covers two staff assigning the same unit at once.
- **Rent** is modelled as obligations (`RentSchedule`, one per billing period)
  and money received (`Payment`), joined by `PaymentAllocation`. Outstanding
  balance = due obligations minus allocations from `COMPLETED` payments only;
  a submitted payment stays `PENDING` until verified. Reversals and refunds
  give the money back to the rent periods it covered and void the receipt;
  the payment and its allocations stay on record, and nothing is deleted.
- **Duplicate payments** are blocked by a unique `(organization, method,
  transactionRef)` and a per-submit `idempotencyKey`.
- **Maintenance** keeps an assignment history and a status timeline; completed
  work can create a linked expense.
- **Audit log** is append-only (database trigger).
- **References** (PRP-0001, PAY-000123, RCPT-000042, MR-2841) come from an
  atomic per-organization counter.

## Supabase

Production uses Supabase Postgres. Migrations are standard Prisma SQL and can
be applied with `prisma migrate deploy` using the Supabase connection string.
Row-level security is enabled on all tables with no policies and the `anon` /
`authenticated` roles are revoked, so Supabase's auto-generated REST API
exposes nothing; the app connects as the database owner from the server only.
File uploads (photos, leases, receipts) go to a private Supabase Storage
bucket and are served only through `/files/...` after a permission check.

## Operations

- `GET /api/health`: database reachable, migrations applied, missing settings (names only).
- `npm run db:check`: 19 read-only business-rule checks over the data (`src/server/integrity-checks.ts`).
- `npm run deploy:check`: settings and pending migrations before a deploy.
- See `docs/TESTING.md` and `docs/DEPLOYMENT.md`.

## Time zone

Africa/Kigali (UTC+2, no DST). Month boundaries for dashboards and reports are
computed in Kigali time (`lib/dates.ts`). Lease and billing dates are calendar
dates (`@db.Date`).
