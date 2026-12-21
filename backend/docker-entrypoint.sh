#!/bin/sh
# Apply migrations, seed reference data (idempotent), then start the API on $PORT.
set -e
alembic upgrade head
if [ "${SEED_DEMO_ORDERS:-false}" = "true" ]; then python -m app.seed --demo; else python -m app.seed; fi
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="*"
