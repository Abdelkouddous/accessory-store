"""Write the API contract to docs/openapi.json (committed, so API changes show up in diffs).

    cd backend && .venv/bin/python scripts/export_openapi.py          # write the snapshot
    cd backend && .venv/bin/python scripts/export_openapi.py --check  # exit 1 if the snapshot is stale
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app  # noqa: E402

# docs/ is shared by backend/ and frontend/, so it lives at the repo root.
SNAPSHOT = Path(__file__).resolve().parents[2] / "docs" / "openapi.json"


def render() -> str:
    return json.dumps(app.openapi(), indent=2, ensure_ascii=False, sort_keys=True) + "\n"


if __name__ == "__main__":
    current = render()
    if "--check" in sys.argv:
        if not SNAPSHOT.exists() or SNAPSHOT.read_text(encoding="utf-8") != current:
            print("docs/openapi.json is stale: run `cd backend && python scripts/export_openapi.py`", file=sys.stderr)
            sys.exit(1)
        print("docs/openapi.json is up to date")
    else:
        SNAPSHOT.write_text(current, encoding="utf-8")
        print(f"wrote {SNAPSHOT.relative_to(Path.cwd()) if SNAPSHOT.is_relative_to(Path.cwd()) else SNAPSHOT}")
