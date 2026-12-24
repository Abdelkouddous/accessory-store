"""Rate limits, Telegram alerts and production seeding (ADR-0005)."""
import io
import json
import urllib.error

import pytest
from fastapi import HTTPException, Request
from sqlalchemy import delete, func, select

from app import seed
from app.core.config import get_settings
from app.core.ratelimit import RateLimiter, client_key
from app.modules.auth.router import login_limiter
from app.modules.orders import notifications
from app.modules.orders.models import Order
from app.modules.orders.router import ip_limiter, phone_limiter
from app.modules.shop.models import ShopSettings

ORDERS, LOGIN = "/api/v1/orders", "/api/v1/auth/login"
GOOD = {"email": "admin@example.com", "password": "correct-horse-battery"}
BAD = {**GOOD, "password": "wrong"}


# --- limiter -------------------------------------------------------------------------------------
def test_window_slides_and_keys_are_independent():
    now = [0.0]
    limiter = RateLimiter(2, 60, clock=lambda: now[0])
    limiter.hit("a")
    now[0] = 30
    limiter.hit("a")
    with pytest.raises(HTTPException) as exc:
        limiter.hit("a")
    assert exc.value.status_code == 429 and exc.value.headers["Retry-After"] == "30"
    limiter.hit("b")
    now[0] = 60  # the first hit has expired, the second hasn't
    limiter.hit("a")
    with pytest.raises(HTTPException):
        limiter.hit("a")


@pytest.mark.parametrize(
    "host, key",
    [("41.100.1.2", "41.100.1.2"), ("2001:db8:1:2:aaaa::1", "2001:db8:1:2::/64"), ("testclient", "testclient")],
)
def test_client_key(host, key):
    assert client_key(Request({"type": "http", "client": (host, 1), "headers": []})) == key


# --- login ---------------------------------------------------------------------------------------
def test_login_is_blocked_after_too_many_failures_even_with_the_right_password(client):
    for _ in range(login_limiter.limit):
        assert client.post(LOGIN, json=BAD).status_code == 401
    r = client.post(LOGIN, json=GOOD)
    assert r.status_code == 429 and int(r.headers["Retry-After"]) > 0


def test_successful_login_clears_the_failures(client):
    for _ in range(3):
        for _ in range(login_limiter.limit - 1):
            assert client.post(LOGIN, json=BAD).status_code == 401
        assert client.post(LOGIN, json=GOOD).status_code == 200


# --- orders --------------------------------------------------------------------------------------
def test_orders_are_limited_per_phone(client, db, order_payload):
    for _ in range(phone_limiter.limit):
        assert client.post(ORDERS, json=order_payload).status_code == 201
    before = db.scalar(select(func.count()).select_from(Order))
    # The same number written differently is still the same customer.
    r = client.post(ORDERS, json={**order_payload, "customer_phone": "+213550123456"})
    assert r.status_code == 429 and int(r.headers["Retry-After"]) > 0
    assert db.scalar(select(func.count()).select_from(Order)) == before
    assert client.post(ORDERS, json={**order_payload, "customer_phone": "0661000000"}).status_code == 201


def test_orders_are_limited_per_address(client, order_payload):
    for i in range(ip_limiter.limit):
        assert client.post(ORDERS, json={**order_payload, "customer_phone": f"06610000{i:02d}"}).status_code == 201
    assert client.post(ORDERS, json={**order_payload, "customer_phone": "0770000000"}).status_code == 429


def test_refused_orders_do_not_use_up_the_limit(client, order_payload):
    unknown = {**order_payload, "items": [{"product_id": "nope", "quantity": 1}]}
    for _ in range(ip_limiter.limit + 1):
        assert client.post(ORDERS, json=unknown).status_code == 422
    assert client.post(ORDERS, json=order_payload).status_code == 201


# --- Telegram ------------------------------------------------------------------------------------
@pytest.fixture
def telegram(monkeypatch):
    monkeypatch.setattr(get_settings(), "telegram_bot_token", "SECRET-TOKEN")
    monkeypatch.setattr(get_settings(), "telegram_chat_id", "42")
    sent = []

    def fake_urlopen(request, timeout):
        sent.append((request.full_url, json.loads(request.data)))
        return io.BytesIO(b"{}")

    monkeypatch.setattr(notifications.urllib.request, "urlopen", fake_urlopen)
    return sent


def test_new_order_sends_one_alert_with_the_server_total(client, telegram, order_payload):
    order = client.post(ORDERS, json={**order_payload, "notes": "<b>appelez</b> avant"}).json()
    [(url, body)] = telegram
    assert url == "https://api.telegram.org/botSECRET-TOKEN/sendMessage"
    assert body["chat_id"] == "42" and "parse_mode" not in body
    total = f"{order['total_amount']:,}".replace(",", " ")
    for part in (order["number"], total, "0550123456", "Sidi M'Hamed", "<b>appelez</b> avant"):
        assert part in body["text"]


def test_refused_order_sends_no_alert(client, telegram, order_payload):
    assert client.post(ORDERS, json={**order_payload, "items": []}).status_code == 422
    assert telegram == []


def test_no_alert_without_configuration(client, monkeypatch, order_payload):
    monkeypatch.setattr(notifications.urllib.request, "urlopen", lambda *a, **k: pytest.fail("called Telegram"))
    assert client.post(ORDERS, json=order_payload).status_code == 201


@pytest.mark.parametrize(
    "error",
    [urllib.error.URLError("down"), TimeoutError(), urllib.error.HTTPError("https://x/botSECRET-TOKEN", 401, "no", {}, None)],
)
def test_telegram_failure_never_breaks_an_order_or_leaks(client, telegram, monkeypatch, caplog, order_payload, error):
    def boom(*_a, **_k):
        raise error

    monkeypatch.setattr(notifications.logger, "disabled", False)  # Alembic's logging setup in conftest turns it off
    monkeypatch.setattr(notifications.urllib.request, "urlopen", boom)
    assert client.post(ORDERS, json=order_payload).status_code == 201
    assert "Telegram alert" in caplog.text
    assert "SECRET-TOKEN" not in caplog.text and "0550123456" not in caplog.text


# --- production seed -----------------------------------------------------------------------------
@pytest.mark.parametrize("environment, whatsapp", [("production", False), ("development", True)])
def test_whatsapp_starts_off_in_production(db, monkeypatch, environment, whatsapp):
    monkeypatch.setattr(get_settings(), "environment", environment)
    db.execute(delete(ShopSettings))
    db.expire_all()
    seed.seed_shop(db)
    db.flush()
    assert db.get(ShopSettings, 1).allow_whatsapp_order is whatsapp


def test_production_never_gets_demo_orders(monkeypatch, capsys):
    monkeypatch.setattr(get_settings(), "environment", "production")
    monkeypatch.setattr(seed, "seed_demo_orders", lambda _db: pytest.fail("demo orders created"))
    monkeypatch.setattr("sys.argv", ["seed", "--demo"])
    seed.main()
    assert "demo orders skipped" in capsys.readouterr().out


# --- health --------------------------------------------------------------------------------------
def test_live_check_never_touches_the_database(client, monkeypatch):
    monkeypatch.setattr("app.main.engine.connect", lambda: pytest.fail("queried the database"), raising=False)
    r = client.get("/health/live")
    assert r.status_code == 200 and r.json() == {"status": "ok"}
