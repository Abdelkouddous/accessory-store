"""Test setup: a real PostgreSQL test database, migrated with Alembic, one rolled-back transaction per test.

TEST_DATABASE_URL defaults to the dev database URL with `_test` appended to the database name.
"""
import os

# Must happen before the app is imported, because the engine is created at import time.
_base = os.environ.get("DATABASE_URL", "postgresql+psycopg://accessory:accessory@localhost:5432/accessory_store")
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", _base.rsplit("/", 1)[0] + "/" + _base.rsplit("/", 1)[1] + "_test")
os.environ.setdefault("ENVIRONMENT", "test")
os.environ["TELEGRAM_BOT_TOKEN"] = os.environ["TELEGRAM_CHAT_ID"] = ""  # tests never message a real chat
os.environ.setdefault("JWT_SECRET", "test-secret-test-secret-test-secret-0")
os.environ.setdefault("ADMIN_EMAIL", "admin@example.com")
os.environ.setdefault("ADMIN_PASSWORD", "correct-horse-battery")

from collections.abc import Iterator  # noqa: E402

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.db import engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.modules.auth.router import login_limiter  # noqa: E402
from app.modules.orders.router import ip_limiter, phone_limiter  # noqa: E402
from app.seed import seed_admin, seed_products, seed_shop, seed_wilayas  # noqa: E402


def _create_database_if_missing(url: str) -> None:
    u = make_url(url)
    admin = create_engine(u.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        if not conn.scalar(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": u.database}):
            conn.execute(text(f'CREATE DATABASE "{u.database}"'))
    admin.dispose()


@pytest.fixture(scope="session", autouse=True)
def database() -> Iterator[None]:
    url = get_settings().database_url
    _create_database_if_missing(url)
    cfg = Config("alembic.ini")
    cfg.attributes["database_url"] = url
    command.downgrade(cfg, "base")  # start clean, and exercise the downgrade path
    command.upgrade(cfg, "head")
    with Session(engine) as db:  # baseline data shared by all tests (committed)
        seed_wilayas(db)
        seed_shop(db)
        seed_products(db)
        seed_admin(db)
        db.commit()
    yield


@pytest.fixture(autouse=True)
def fresh_rate_limits() -> None:
    for limiter in (login_limiter, ip_limiter, phone_limiter):
        limiter.reset()


@pytest.fixture
def db() -> Iterator[Session]:
    """Each test runs inside a transaction that is rolled back afterwards; app commits become savepoints."""
    connection = engine.connect()
    outer = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()
        outer.rollback()
        connection.close()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def admin_headers(client: TestClient) -> dict[str, str]:
    r = client.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "correct-horse-battery"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def order_payload() -> dict:
    return {
        "customer_name": "Yacine Benmeradi",
        "customer_phone": "0550 12 34 56",
        "wilaya_code": 16,
        "commune": "Sidi M'Hamed",
        "shipping_type": "home",
        "items": [{"product_id": "prod-1", "quantity": 1}],
    }
