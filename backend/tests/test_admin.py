from datetime import datetime, timedelta, timezone

import jwt
import pytest

ADMIN = "/api/v1/admin"


def test_login_and_me(client, admin_headers):
    assert client.get("/api/v1/auth/me", headers=admin_headers).json()["email"] == "admin@example.com"


@pytest.mark.parametrize(
    "creds", [{"email": "admin@example.com", "password": "wrong"}, {"email": "nobody@example.com", "password": "x"}]
)
def test_bad_login_gives_the_same_error(client, creds):
    r = client.post("/api/v1/auth/login", json=creds)
    assert r.status_code == 401 and r.json()["detail"] == "Invalid email or password"


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer not-a-jwt"},
        {"Authorization": "Bearer " + jwt.encode({"sub": "x", "scope": "admin"}, "wrong-secret-wrong-secret-wrong-secret")},
    ],
)
def test_admin_routes_require_a_valid_token(client, headers):
    for method, path in [("get", "/orders"), ("get", "/stats"), ("post", "/products"), ("patch", "/shop")]:
        assert getattr(client, method)(ADMIN + path, headers=headers).status_code == 401


def test_expired_token_is_rejected(client, admin_headers):
    sub = jwt.decode(admin_headers["Authorization"][7:], options={"verify_signature": False})["sub"]
    past = datetime.now(timezone.utc) - timedelta(hours=1)
    token = jwt.encode({"sub": sub, "scope": "admin", "exp": past}, "test-secret-test-secret-test-secret-0")
    assert client.get(ADMIN + "/stats", headers={"Authorization": f"Bearer {token}"}).status_code == 401


NEW_PRODUCT = {
    "slug": "glass-screen-protector",
    "title": "Tempered glass screen protector",
    "price": 800,
    "compare_price": 1200,
    "category": "protection",
    "images": ["https://example.com/glass.jpg"],
    "features": ["9H hardness"],
}


def test_product_crud(client, admin_headers):
    created = client.post(ADMIN + "/products", json=NEW_PRODUCT, headers=admin_headers)
    assert created.status_code == 201, created.text
    pid = created.json()["id"]
    assert client.post(ADMIN + "/products", json=NEW_PRODUCT, headers=admin_headers).status_code == 409
    upd = client.patch(f"{ADMIN}/products/{pid}", json={"price": 700}, headers=admin_headers).json()
    assert upd["price"] == 700 and upd["compare_price"] == 1200
    assert client.delete(f"{ADMIN}/products/{pid}", headers=admin_headers).status_code == 204
    assert client.get(f"/api/v1/products/{pid}").status_code == 404


@pytest.mark.parametrize(
    "bad",
    [{"compare_price": 500}, {"price": -1}, {"slug": "Bad Slug"}, {"images": ["not-a-url"]}],
)
def test_product_validation(client, admin_headers, bad):
    assert client.post(ADMIN + "/products", json={**NEW_PRODUCT, **bad}, headers=admin_headers).status_code == 422


def test_patch_cannot_put_compare_price_below_price(client, admin_headers):
    pid = client.get("/api/v1/products/prod-1").json()["id"]  # price 2400, compare 3500
    r = client.patch(f"{ADMIN}/products/{pid}", json={"price": 4000}, headers=admin_headers)
    assert r.status_code == 422
    # The rejected change must not leak into the next request.
    assert client.patch(f"{ADMIN}/products/{pid}", json={"in_stock": False}, headers=admin_headers).status_code == 200
    assert client.get("/api/v1/products/prod-1").json()["price"] == 2400


def _order(client, order_payload):
    return client.post("/api/v1/orders", json=order_payload).json()


def test_status_lifecycle(client, admin_headers, order_payload):
    oid = _order(client, order_payload)["id"]
    url = f"{ADMIN}/orders/{oid}/status"
    assert client.patch(url, json={"status": "completed"}, headers=admin_headers).status_code == 409
    assert client.patch(url, json={"status": "shipped"}, headers=admin_headers).json()["status"] == "shipped"
    assert client.patch(url, json={"status": "completed"}, headers=admin_headers).json()["status"] == "completed"
    r = client.patch(url, json={"status": "cancelled"}, headers=admin_headers)
    assert r.status_code == 409 and "completed" in r.json()["detail"]


def test_list_orders_filters_and_search(client, admin_headers, order_payload):
    a = _order(client, order_payload)
    _order(client, {**order_payload, "customer_name": "Souad Djellali", "customer_phone": "0661987654", "wilaya_code": 31})
    client.patch(f"{ADMIN}/orders/{a['id']}/status", json={"status": "shipped"}, headers=admin_headers)
    get = lambda **p: client.get(ADMIN + "/orders", params=p, headers=admin_headers).json()  # noqa: E731
    assert get()["total"] == 2
    assert [o["number"] for o in get(status="shipped")["items"]] == [a["number"]]
    assert get(wilaya_code=31)["items"][0]["customer_name"] == "Souad Djellali"
    assert get(q="0661987")["total"] == 1 and get(q=a["number"])["total"] == 1


def test_stats(client, admin_headers, order_payload):
    a = _order(client, order_payload)  # 2400 + 350
    b = _order(client, order_payload)
    client.patch(f"{ADMIN}/orders/{a['id']}/status", json={"status": "shipped"}, headers=admin_headers)
    client.patch(f"{ADMIN}/orders/{a['id']}/status", json={"status": "completed"}, headers=admin_headers)
    client.patch(f"{ADMIN}/orders/{b['id']}/status", json={"status": "cancelled"}, headers=admin_headers)
    _order(client, order_payload)
    s = client.get(ADMIN + "/stats", headers=admin_headers).json()
    assert s["orders_by_status"] == {"pending": 1, "shipped": 0, "completed": 1, "cancelled": 1}
    assert s["revenue_completed"] == 2750 and s["revenue_pending_cod"] == 2750
    assert s["orders_today"] == 3 and s["products_total"] == 4


def test_update_shop_settings(client, admin_headers):
    r = client.patch(ADMIN + "/shop", json={"store_name": "Accessory DZ", "whatsapp_number": "+213661000000"}, headers=admin_headers)
    assert r.status_code == 200 and client.get("/api/v1/shop").json()["store_name"] == "Accessory DZ"
    assert client.patch(ADMIN + "/shop", json={"whatsapp_number": "call me"}, headers=admin_headers).status_code == 422
