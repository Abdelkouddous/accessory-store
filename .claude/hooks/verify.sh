#!/usr/bin/env bash
# Stop hook: before Claude finishes, run the test suite if app, migration or test files changed.
# Exit 2 blocks finishing and shows stderr to Claude; exit 0 lets it finish.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}" || exit 0

input="$(cat)"
# Don't loop: if Claude is already continuing because of this hook, let it stop.
if printf '%s' "$input" | grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi

# Only run when backend files changed (uncommitted or new). Frontend checks run in CI.
if ! git status --porcelain -- backend/app backend/alembic backend/alembic.ini backend/tests backend/scripts backend/requirements.txt docs/openapi.json | grep -q .; then
  exit 0
fi

cd backend || exit 0   # alembic.ini, .env and the venv live here
PY=.venv/bin/python
[ -x "$PY" ] || PY=python3

# No database, no tests: say so but don't block (the developer may be offline or Docker stopped).
if ! "$PY" - <<'PYEOF' 2>/dev/null
import os, psycopg
url = os.environ.get("DATABASE_URL", "postgresql://accessory:accessory@localhost:5432/accessory_store")
psycopg.connect(url.replace("postgresql+psycopg://", "postgresql://"), connect_timeout=2).close()
PYEOF
then
  echo '{"systemMessage": "verify hook: Postgres is not reachable, tests were NOT run. Start it with `make db` from the repo root."}'
  exit 0
fi

if ! out="$("$PY" -m pytest -q -x --no-header -p no:cacheprovider 2>&1)"; then
  {
    echo "Tests fail after your changes. Fix them before finishing (do not weaken tests):"
    printf '%s\n' "$out" | tail -40
  } >&2
  exit 2
fi
exit 0
