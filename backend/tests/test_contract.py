"""The committed OpenAPI snapshot must match the app, so every API change is visible and reviewed."""
import json
from pathlib import Path

from app.main import app

SNAPSHOT = Path(__file__).resolve().parents[2] / "docs" / "openapi.json"  # repo-root docs/


def test_openapi_snapshot_is_up_to_date():
    current = json.dumps(app.openapi(), indent=2, ensure_ascii=False, sort_keys=True) + "\n"
    assert SNAPSHOT.exists(), "Run: cd backend && python scripts/export_openapi.py"
    assert SNAPSHOT.read_text(encoding="utf-8") == current, (
        "API changed but docs/openapi.json wasn't updated. Run `cd backend && python scripts/export_openapi.py`, "
        "review the diff for breaking changes, and commit it."
    )


def test_every_admin_route_requires_a_bearer_token():
    for path, ops in app.openapi()["paths"].items():
        if path.startswith("/api/v1/admin") or path == "/api/v1/auth/me":
            for method, op in ops.items():
                assert op.get("security") == [{"HTTPBearer": []}], f"{method.upper()} {path} is not protected"
