"""Models and Alembic migrations must describe the same schema (same check as `alembic check`)."""
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext

from app.core.db import Base, engine


def test_models_match_migrations():
    with engine.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn, opts={"compare_type": True}), Base.metadata)
    assert diff == [], f"Model changes without a migration: {diff}. Run `alembic revision --autogenerate`."
