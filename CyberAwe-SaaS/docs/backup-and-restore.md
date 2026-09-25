# Backup and restore

The production database (Neon) is dumped every night at 03:00 South Africa time by
`.github/workflows/db-backup.yml`, encrypted, and kept as a workflow artifact for 30 days.
A backup that has never been restored is only a hope, so do the restore drill below once.

## One-time setup (5 minutes)

In the GitHub repository: **Settings -> Secrets and variables -> Actions -> New repository secret**.

| Secret | Value |
|---|---|
| `BACKUP_DATABASE_URL` | The Neon connection string, using the **direct** host. Take the normal `DATABASE_URL` and delete `-pooler` from the host name (`ep-xxx-pooler.c-6...` becomes `ep-xxx.c-6...`). `pg_dump` does not work reliably through the pooler. |
| `BACKUP_PASSPHRASE` | A long random passphrase. **Store a copy in your password manager.** Without it the backups cannot be opened. |

Then run it once by hand: **Actions -> Database backup -> Run workflow**. A green run with an
artifact called `cyberaw3h-db-backup-N` means it works.

## Restore drill

1. Download the artifact from the workflow run and unzip it to get `cyberaw3h-YYYYMMDD-HHMM.dump.gpg`.
2. Decrypt it:
   `gpg --output restore.dump --decrypt cyberaw3h-YYYYMMDD-HHMM.dump.gpg`
3. Create an empty target database (a new Neon branch or project) and copy its connection string.
4. Restore into it:
   `pg_restore --no-owner --no-privileges --clean --if-exists --dbname "<target url>" restore.dump`
   If you have no local PostgreSQL tools, run it through Docker instead:
   `docker run --rm -v "%cd%:/b" postgres:18 pg_restore --no-owner --no-privileges --dbname "<target url>" /b/restore.dump`
5. Point the API at it: in Render, change `DATABASE_URL` on `cyberaw3h-backend` and redeploy.
6. Sign in and check that people, campaigns and reports are there.

## What this does and does not protect

- Protects against: a deleted or corrupted database, a bad migration, an account being disabled.
- Neon also keeps a short point-in-time history of its own. Use it first for "undo the last hour".
- Backups contain personal data. They are encrypted, and the repository must stay private.
- Backups live in GitHub, the same place as the code. For anything beyond a pilot, also copy them to
  storage owned by the organisation, and keep the account that owns the database in the
  organisation's name, not a student's personal credit.

## Manual backup from your own computer

`docker run --rm postgres:18 pg_dump --format=custom --no-owner --no-privileges "<direct url>" > backup.dump`
