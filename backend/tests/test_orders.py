import re

import pytest


def place(client, payload, **changes):
    return client.post("/api/v1/orders", json={**payload, **changes})


def test_server_computes_prices_and_ignores_client_amounts(client, order_payload):
    r = place(client, order_payload, total_amount=1, price=1,
              items=[{"product_id": "prod-2", "quantity": 2, "unit_price": 1}])
    assert r.status_code == 201, r.text
    o = r.json()
    assert o["items"][0]["unit_price"] == 3200 and o["items"][0]["line_total"] == 6400
    assert (o["subtotal"], o["shipping_fee"], o["total_amount"]) == (6400, 350, 6750)  # Alger home = 350
    assert o["status"] == "pending" and o["wilaya_name"] == "16 - الجزائر العاصمة"
    assert re.fullmatch(r"ORD-\d{6}-[2-9A-HJKMNP-Z]{5}", o["number"])


def test_desk_delivery_uses_desk_price(client, order_payload):
    assert place(client, order_payload, shipping_type="desk").json()["shipping_fee"] == 200


def test_duplicate_lines_are_merged(client, order_payload):
    o = place(client, order_payload, items=[{"product_id": "prod-1", "quantity": 1},
                                            {"product_id": "prod-1", "quantity": 2}]).json()
    assert [(i["title"][:6], i["quantity"]) for i in o["items"]] == [(o["items"][0]["title"][:6], 3)]


@pytest.mark.parametrize("raw", ["0550123456", "0550 12 34 56", "+213550123456", "00213 550 12 34 56", "0550-12-34-56"])
def test_phone_formats_are_normalized(client, order_payload, raw):
    assert place(client, order_payload, customer_phone=raw).json()["customer_phone"] == "0550123456"


@pytest.mark.parametrize("raw", ["12345", "0450123456", "05501234567", "+33612345678", "phone"])
def test_invalid_phones_are_rejected(client, order_payload, raw):
    assert place(client, order_payload, customer_phone=raw).status_code == 422


@pytest.mark.parametrize(
    ("changes", "code"),
    [
        ({"items": []}, 422),
        ({"items": [{"product_id": "does-not-exist"}]}, 422),
        ({"items": [{"product_id": "prod-1", "quantity": 0}]}, 422),
        ({"items": [{"product_id": "prod-1", "quantity": 15}, {"product_id": "prod-1", "quantity": 6}]}, 422),
        ({"wilaya_code": 0}, 422),
        ({"customer_name": " a "}, 422),
    ],
)
def test_invalid_orders(client, order_payload, changes, code):
    assert place(client, order_payload, **changes).status_code == code


def test_out_of_stock_product_cannot_be_ordered(client, order_payload, admin_headers):
    pid = client.get("/api/v1/products/prod-1").json()["id"]
    client.patch(f"/api/v1/admin/products/{pid}", json={"in_stock": False}, headers=admin_headers)
    r = place(client, order_payload)
    assert r.status_code == 409 and "Out of stock" in r.json()["detail"]


def test_closed_online_ordering(client, order_payload, admin_headers):
    client.patch("/api/v1/admin/shop", json={"allow_dashboard_order": False}, headers=admin_headers)
    assert place(client, order_payload).status_code == 403


def test_tracking_needs_the_right_phone(client, order_payload):
    number = place(client, order_payload).json()["number"]
    ok = client.get(f"/api/v1/orders/track/{number}", params={"phone": "+213 550 12 34 56"})
    assert ok.status_code == 200 and ok.json()["status"] == "pending"
    assert "customer_phone" not in ok.json() and "commune" not in ok.json()
    assert client.get(f"/api/v1/orders/track/{number}", params={"phone": "0661000000"}).status_code == 404
    assert client.get("/api/v1/orders/track/ORD-000000-AAAAA", params={"phone": "0550123456"}).status_code == 404


def test_order_history_survives_product_changes_and_deletion(client, order_payload, admin_headers):
    order = place(client, order_payload).json()
    pid = order["items"][0]["product_id"]
    client.patch(f"/api/v1/admin/products/{pid}", json={"price": 3000}, headers=admin_headers)
    assert client.delete(f"/api/v1/admin/products/{pid}", headers=admin_headers).status_code == 204
    kept = client.get(f"/api/v1/admin/orders/{order['id']}", headers=admin_headers).json()
    assert kept["items"][0]["unit_price"] == 2400 and kept["items"][0]["product_id"] is None
    assert kept["items"][0]["title"] == order["items"][0]["title"]
