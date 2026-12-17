# Testing

Phase 6 of the brief: functional, security, performance, responsive and
database testing. Everything here runs with one command per layer and in CI
on every pull request (`.github/workflows/ci.yml`).

| Layer | Command | What it proves |
| --- | --- | --- |
| Lint + types | `npm run lint`, `npm run typecheck` | No type errors, no unsafe patterns |
| Unit | `npm test` (tests/unit) | Rent schedules, allocation, status rules, permissions, email/storage/deploy settings |
| Integration | `npm test` (tests/integration) | Every service against a real Postgres: business rules, permissions, organization isolation, database constraints, database validation |
| Browser (end to end) | `npm run test:e2e` | The built app in Chromium on a desktop (1440×900) and a phone (iPhone 13): every screen, security, a full user journey, load times |
| Database validation | `npm run db:check` | 21 read-only rules over the live data (runs after every browser test run too) |
| Deployment settings | `npm run deploy:check` | Required settings present, all migrations applied |

`npm run test:all` runs everything in order.

## Setting up

Unit and integration tests need a throwaway Postgres database
(default `postgresql://ituze:ituze@localhost:5432/ituze_test`, override with
`TEST_DATABASE_URL`). Migrations are applied automatically and tables are
emptied between test files.

Browser tests need a second throwaway database (default `ituze_e2e`, override
with `E2E_DATABASE_URL`) and a production build:

```bash
npm run build
E2E_DATABASE_URL=postgresql://ituze:ituze@localhost:5432/ituze_e2e npm run test:e2e
```

The browser run wipes that database, applies migrations, loads the sample
organization (`prisma/seed.ts`) plus a second unrelated organization
("Rival Estates", `tests/e2e/prepare.ts`), signs in as each role once, and
starts `next start` on port 3100. It refuses to run against a database whose
name doesn't contain "test" or "e2e", so it can't wipe real data. The HTML
report lands in `playwright-report/`, and screenshots of every screen in
`test-results/screens/<desktop|phone>/`.

## Functional testing

- **Services (tests/integration):** properties, units, tenants, leases
  (create, approve, renew, terminate, overlap refusal), payments (partial,
  multi-period, pending → verified, rejected, reversed, duplicates),
  arrears and follow-ups, maintenance (statuses, assignment, technician
  limits, expense booking), expenses (approval, voiding), reports, messages,
  notifications, team and roles, tenant portal, auth (lockout, reset,
  invitations, deactivation).
- **The whole journey in a browser (tests/e2e/journey.spec.ts)**, on desktop and
  phone: a new owner signs up → adds a property → adds a unit → registers a
  tenant on it (creating the lease and occupying the unit) → records rent →
  opens the receipt → logs a repair → records an expense → sees the money on
  the dashboard, reports and search → downloads Excel, PDF and CSV exports →
  is stopped from recording the same mobile-money transaction twice.

## Security testing

`tests/e2e/security.spec.ts` attacks the running app; the integration tests
check the same rules one layer down.

- Signed-out visitors are sent to sign in from every private page, export and file.
- **Another organization's records:** with a second organization's real ids,
  every detail, edit, renew, receipt, message, team and role page refuses, and
  nothing of theirs shows in search or lists; forms prefilled from a link
  ignore foreign ids; files under another organization's folder and path
  traversal (`..`) are refused.
- **Roles:** a technician can't reach payments, reports, team, roles or creation
  forms outside maintenance, and can't download exports; finance can't
  invite, change roles or add properties and sees organization and payment
  settings read-only; a property manager can't create roles.
- **Tenants:** kept out of every staff page; can open only their own payments,
  receipts and repairs; can't download exports.
- **HTTP:** `X-Frame-Options: DENY`, `nosniff`, referrer policy, a
  Content-Security-Policy (`frame-ancestors 'none'; base-uri 'self';
  form-action 'self'; object-src 'none'`), HSTS, and no `X-Powered-By`.
  The session cookie is `HttpOnly` and `SameSite`; a forged session cookie gets
  nothing; a wrong password gives the same answer for real and unknown accounts.
- `/api/health` shows no data and no setting values.
- Not-found pages give the same answer whether a record doesn't exist or
  belongs to someone else, so ids can't be probed.

**Dependency audit (`npm audit --omit=dev`, 17 Dec 2026):** 11 findings, all
inside two packages' own dependencies, and none reachable by users:
`exceljs` (its zip *reader* `unzipper` and `archiver`/`glob`/`uuid`: Ituze only
writes workbooks, never opens uploaded ones) and the `prisma` command-line tool
(`effect`, used only when running migrations). The only "fixes" npm offers are
downgrades to much older majors, so they are left as they are and should be
re-checked when new versions ship.

**Supabase security advisor (17 Dec 2026):** only the informational "RLS
enabled, no policy" on every table. That is deliberate: it keeps Supabase's
public REST API from reading any Ituze data, because the app connects directly
to Postgres from the server.

## Performance testing

- Every screen's load time (until the loading placeholder is replaced by real
  content) is recorded on both devices in `test-results/timings-*.json`, and
  eight main screens must load in under 3 seconds (`E2E_PAGE_BUDGET_MS`).
- Latest local run (production build, local Postgres, 70 screens each):
  desktop median 88 ms, 95th percentile 438 ms, slowest the dashboard at
  665 ms on a cold start; phone median 71 ms, 95th percentile 141 ms.
  The live site adds the round trips to Supabase in Paris, so expect more
  there; the dashboard already runs its queries in parallel and streams its
  panels.
- Supabase's performance advisor found 31 foreign keys without an index.
  Migration `20261217093013_foreign_key_indexes` adds them all (it only adds
  indexes; no data changes). It keeps joins and deletes fast as the
  portfolio grows.

## Responsive testing

Every one of the 70 screens (staff, tenant portal, sign-in) is opened at
1440×900 and as an iPhone 13. Each must load without errors and must not be
wider than the screen. The desktop must show the sidebar with content
spreading past 900 px (never the phone layout centred), and the phone must
show the bottom bar.

## Database validation

`src/server/integrity-checks.ts` holds 21 read-only rules. Each returns the
rows that break it:

- nothing points across organizations (leases, units, payments, expenses, repairs, roles)
- payment allocations never exceed the payment and always match the lease
- each rent period's paid amount equals the completed payments allocated to it,
  and its status matches (paid vs due/overdue)
- pending, failed and cancelled payments have no allocations; every completed
  payment has a valid receipt and no other payment does
- a unit with a current active lease is never shown as available
- no negative or zero money amounts
- every organization keeps an active admin
- row-level security is on for every table

Two rules are warnings rather than errors: a unit marked occupied without an
active lease, and an active lease past its end date (the tenant may not have
moved out yet).

The integration test `db-validation.test.ts` builds two busy organizations
(partial, multi-period, rejected and reversed payments, renewals, early
move-outs, repairs with expenses), checks they pass, and then breaks the data
on purpose to prove each kind of rule catches it. The browser run checks the
database again at the end. On 17 Dec 2026 the live Supabase database passed
all 21 rules.

## Adding tests

- A new service rule goes in `tests/integration/<module>.test.ts` next to the
  others, using `registerOwner` + `buildActorContext` for an actor.
- A new screen goes in the route list in `tests/e2e/screens.spec.ts`; if it
  shows a record, add the record id to `tests/e2e/prepare.ts` and add the
  rival organization's version to `security.spec.ts`.
