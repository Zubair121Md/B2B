#!/bin/sh
set -e

echo "Running database migrations..."
if [ -n "$DIRECT_URL" ]; then
  DATABASE_URL="$DIRECT_URL" npx prisma migrate deploy
else
  npx prisma migrate deploy
fi

echo "Starting API..."
exec node dist/index.js
