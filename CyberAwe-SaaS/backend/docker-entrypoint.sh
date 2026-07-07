#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  npx prisma migrate deploy
fi

if [ "${SEED_DATABASE:-false}" = "true" ]; then
  # Start the server in the background so the startup probe passes
  # while the seed (which is large) runs afterwards
  npm start &

  # Wait up to 2 minutes for the API to be ready before seeding
  i=0
  while [ $i -lt 60 ]; do
    if wget -q -O /dev/null http://localhost:4000/api/health/ready 2>/dev/null; then
      break
    fi
    sleep 2
    i=$((i + 1))
  done

  echo "Server ready — running database seed..."
  npm run db:seed && echo "Seed complete." || echo "Seed failed (non-fatal, server continues)"

  # Keep the container alive — wait on the backgrounded server
  wait
else
  exec npm start
fi
