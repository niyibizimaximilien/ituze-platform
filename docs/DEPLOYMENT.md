# Deployment

Ituze runs as one Next.js app on Vercel, with its database and file storage on
Supabase (project `pdftdeilxyajmfdcyhec`, Paris region). Every pull request
gets a Vercel preview; merging to `main` deploys production.

## 1. Settings (Vercel → Project → Settings → Environment Variables)

| Setting | Value | Needed for |
| --- | --- | --- |
| `DATABASE_URL` | Supabase connection string, **session pooler** (port 5432) | Everything |
| `APP_URL` | The public address, e.g. `https://ituze.vercel.app` | Links in invitations, password resets, tenant account links |
| `SECURE_COOKIES` | `true` | Sign-in cookies only sent over https |
| `SUPABASE_URL` | `https://pdftdeilxyajmfdcyhec.supabase.co` | Photos and documents (Vercel can't keep files) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → service_role | Same; server only, never shown to browsers |
| `STORAGE_BUCKET` | `ituze-files` (default) | Same |
| `MAIL_PROVIDER` | `brevo` or `resend` (optional) | Sending emails; without it links are shared by WhatsApp/SMS/copy |
| `MAIL_FROM` | `Ituze <you@yourcompany.rw>` | Sender address |
| `BREVO_API_KEY` / `RESEND_API_KEY` | From the provider | The chosen provider |

Check them from any machine with the same settings in `.env`:

```bash
npm run deploy:check
```

It lists what's missing (names only, never values) and whether every database
migration has been applied.

## 2. Database migrations

Migrations live in `prisma/migrations` and are applied in order, once:

```bash
DATABASE_URL="<supabase session pooler url>" npm run db:deploy
```

Run it **before** merging a pull request that adds a migration, so the new
code never runs against an older database. Migrations so far:

1. `20261216213229_init`: all tables
2. `20261216213232_constraints`: lease overlap, money, date and audit rules
3. `20261217093013_foreign_key_indexes`: 31 indexes (Phase 6); adds indexes only, changes no data

Never run `npm run db:seed` against production. With `NODE_ENV=production`
it refuses unless `ALLOW_SAMPLE_SEED=true`, and sample data is always in its own organization
flagged `isSample`.

## 3. After each deploy

1. Open `https://<your site>/api/health`. It should answer `"status": "ok"`,
   `"database": "ok"`, and the number of migrations applied. A `503` with a
   `config` list names the settings to fix.
2. Sign in, open the dashboard, and record a test payment in a test
   organization if the release touched money.
3. Run `npm run db:check` against production (read-only). Any `FAIL` line
   means records break a business rule. Stop and look before going on.

`/api/health` is safe to point an uptime monitor at (e.g. UptimeRobot or
Better Stack, every 5 minutes); it shows no data or secrets.

## 4. Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on `main`: lint,
type check, unit and integration tests against Postgres 16, production build,
browser tests on desktop and phone, then database validation. The report and
screenshots of every screen are kept as a downloadable artifact for 14 days.
Merge only when it is green.

## 5. Backups and recovery

**What Supabase keeps:** Pro, Team and Enterprise projects get automatic daily
backups (7, 14 and up to 30 days), with point-in-time recovery as a paid
add-on. The Free plan has no automatic backups, and no plan's database backup
includes the photo and document files in Storage
([Supabase docs](https://supabase.com/docs/guides/platform/backups)).

**Second copy (any plan):** `.github/workflows/backup.yml` dumps the database
every night at 02:30 Kigali time, encrypts it with AES-256, and keeps 30 days
of copies as workflow artifacts. It does nothing until two repository secrets
exist (GitHub → Settings → Secrets and variables → Actions):

- `BACKUP_DATABASE_URL`: the same session-pooler connection string
- `BACKUP_PASSPHRASE`: a long random passphrase. **Keep a copy offline**; without it the backups can't be opened.

The repository is public, so backups only ever leave the runner encrypted.

**Restoring** (tested 17 Dec 2026 against a copy of the sample data: all
records back, overlap constraint intact, `db:check` clean):

```bash
gpg --batch --passphrase "<passphrase>" -d ituze-YYYYMMDD-HHMM.dump.gpg > ituze.dump
# Into an empty database. The lease-overlap rule needs this extension first:
psql "<target url>" -c "CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;"
pg_restore --no-owner --no-privileges -d "<target url>" ituze.dump   # "schema public already exists" is harmless
DATABASE_URL="<target url>" npm run db:check
DATABASE_URL="<target url>" npm run deploy:check
```

Restore into a **new** Supabase project or branch first, check it, then point
`DATABASE_URL` at it, rather than overwriting the live database.

**Files:** photos and documents live in the private `ituze-files` bucket.
Download it from Supabase → Storage now and then (or with the Supabase CLI)
if those files must survive an accidental deletion.

## 6. Rolling back

- **Code:** Vercel → Deployments → pick the last good one → *Promote to
  Production*. Takes seconds and doesn't touch data.
- **Database:** migrations here only add things, so older code keeps working
  on a newer database; a rollback of code never needs a database rollback.
  Restore from a backup only for lost or damaged data.

## 7. Security checklist for go-live

- [ ] `SECURE_COOKIES=true` and `APP_URL` is https (`deploy:check` passes)
- [ ] `SUPABASE_SERVICE_ROLE_KEY` exists only in Vercel, never in the repository
- [ ] Supabase → Authentication is unused (the app has its own sign-in); its public API reads nothing because row-level security is on with no policies
- [ ] The first real admin account uses a strong password; the sample `demo@ituze.rw` organization is not used for real records
- [ ] Backup secrets set and the first nightly backup has run
- [ ] Uptime monitor on `/api/health`
