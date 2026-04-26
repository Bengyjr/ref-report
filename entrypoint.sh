#!/bin/sh
# Seed data files into the persistent volume on first boot
if [ ! -f /app/data/referees.json ]; then
  echo "[entrypoint] seeding referees.json into volume..."
  cp /app/data-seed/referees.json /app/data/referees.json
fi

if [ ! -f /app/data/discipline.json ]; then
  echo "[entrypoint] seeding discipline.json into volume..."
  cp /app/data-seed/discipline.json /app/data/discipline.json
fi

echo "[entrypoint] starting server..."
exec node server.js
