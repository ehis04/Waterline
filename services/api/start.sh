#!/usr/bin/env sh
# Container entrypoint: migrate, optionally load the synthetic pack, then serve.
set -eu

alembic -c services/api/alembic.ini upgrade head

if [ "${SEED_SYNTHETIC:-false}" = "true" ]; then
  (cd services/api && python -m app.db.seed)
fi

exec uvicorn app.main:app --app-dir services/api --host 0.0.0.0 --port "${PORT:-8000}" \
  --proxy-headers --forwarded-allow-ips "*"
