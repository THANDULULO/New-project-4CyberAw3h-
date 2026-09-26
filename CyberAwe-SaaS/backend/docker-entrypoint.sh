#!/bin/sh
set -e

# Migrations take a Postgres advisory lock. That fails through a pooled connection (e.g. Neon's
# "-pooler" host) and times out (Prisma P1002) if another session is busy, which used to fail the
# whole deploy. Prefer a direct connection when one is provided, and retry a few times.
run_migrations() {
  url="${MIGRATION_DATABASE_URL:-$DATABASE_URL}"
  attempt=1
  while [ "$attempt" -le 4 ]; do
    if DATABASE_URL="$url" npx prisma migrate deploy; then
      return 0
    fi
    echo "Migration attempt $attempt of 4 failed."
    attempt=$((attempt + 1))
    [ "$attempt" -le 4 ] && sleep 15
  done
  return 1
}

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  run_migrations
fi

seed_mode="${SEED_DATABASE:-false}"

if [ "$seed_mode" = "auto" ]; then
  # First run only: seed when the database has no workspaces yet. Every later
  # start skips it, so restarting the stack never overwrites data you created.
  # (Production-like environments leave SEED_DATABASE unset, which never seeds.)
  tenant_count="$(node scripts/tenant-count.mjs | sed -n 's/^TENANT_COUNT=//p')"

  if [ -z "$tenant_count" ]; then
    echo "Could not check whether the database is empty; not seeding." >&2
    exit 1
  fi

  if [ "$tenant_count" = "0" ]; then
    echo "Empty database - seeding demo data (first run only)..."
    npm run db:seed
    echo "Seeded. Sign in with workspace ID 'cyberaw3h', owner@cyberaw3h.com / CyberAw3hOwner!2026"
  else
    echo "Database already has ${tenant_count} workspace(s) - skipping seed."
  fi
elif [ "$seed_mode" = "true" ]; then
  npm run db:seed
fi

if [ "${SEED_ONLY:-false}" = "true" ]; then
  echo "SEED_ONLY: seed complete, exiting."
  exit 0
fi

exec npm start
