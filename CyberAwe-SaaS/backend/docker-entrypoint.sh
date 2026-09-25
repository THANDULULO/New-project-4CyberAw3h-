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

if [ "${SEED_DATABASE:-false}" = "true" ]; then
  npm run db:seed
fi

if [ "${SEED_ONLY:-false}" = "true" ]; then
  echo "SEED_ONLY: seed complete, exiting."
  exit 0
fi

exec npm start
