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

# Only run when relevant files changed (uncommitted or new).
if ! git status --porcelain -- app alembic tests scripts requirements.txt | grep -q .; then
  exit 0
fi

PY=.venv/bin/python
[ -x "$PY" ] || PY=python3

# No database, no tests: say so but don't block (the developer may be offline or Docker stopped).
if ! "$PY" - <<'PYEOF' 2>/dev/null
import os, psycopg
url = os.environ.get("DATABASE_URL", "postgresql://accessory:accessory@localhost:5432/accessory_store")
psycopg.connect(url.replace("postgresql+psycopg://", "postgresql://"), connect_timeout=2).close()
PYEOF
then
  echo '{"systemMessage": "verify hook: Postgres is not reachable, tests were NOT run. Start it with `make db`."}'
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
