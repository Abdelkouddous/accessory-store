#!/bin/sh
# Apply migrations, seed reference data (idempotent), then start the API on $PORT.
set -e
alembic upgrade head
if [ "${SEED_DEMO_ORDERS:-false}" = "true" ]; then python -m app.seed --demo; else python -m app.seed; fi
# Trust X-Forwarded-For only from FORWARDED_ALLOW_IPS: with "*" any visitor could fake an address and dodge the limits.
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="${FORWARDED_ALLOW_IPS:-127.0.0.1}"
