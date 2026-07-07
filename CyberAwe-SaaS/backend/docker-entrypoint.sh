#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  npx prisma migrate deploy
fi

if [ "${SEED_DATABASE:-false}" = "true" ]; then
  npm run db:seed
fi

if [ "${SEED_ONLY:-false}" = "true" ]; then
  echo "SEED_ONLY: seed complete, exiting."
  exit 0
fi

exec npm start
