def test_health(client):
    assert client.get("/health").json() == {"status": "ok", "database": "ok"}


def test_scalar_docs_and_openapi(client):
    r = client.get("/docs")
    assert r.status_code == 200 and "@scalar/api-reference" in r.text
    spec = client.get("/openapi.json").json()
    assert spec["paths"]["/api/v1/admin/orders"]["get"]["security"] == [{"HTTPBearer": []}]
    assert "security" not in spec["paths"]["/api/v1/products"]["get"]


def test_list_products_with_filters(client):
    body = client.get("/api/v1/products").json()
    assert body["total"] == 4 and len(body["items"]) == 4
    assert client.get("/api/v1/products", params={"category": "chargers"}).json()["total"] == 1
    assert client.get("/api/v1/products", params={"q": "MagSafe"}).json()["total"] >= 1
    page = client.get("/api/v1/products", params={"limit": 1, "offset": 1}).json()
    assert len(page["items"]) == 1 and page["offset"] == 1


def test_get_product_by_slug_and_id(client):
    by_slug = client.get("/api/v1/products/prod-1").json()
    by_id = client.get(f"/api/v1/products/{by_slug['id']}").json()
    assert by_slug == by_id
    assert client.get("/api/v1/products/nope").status_code == 404


def test_categories(client):
    assert client.get("/api/v1/categories").json() == ["cases", "chargers", "headphones", "protection"]


def test_wilayas_and_quote(client):
    wilayas = client.get("/api/v1/shipping/wilayas").json()
    assert len(wilayas) == 58 and wilayas[15]["name_fr"] == "Alger"
    q = client.get("/api/v1/shipping/quote", params={"wilaya_code": 16, "shipping_type": "desk"}).json()
    assert q == {"wilaya_code": 16, "shipping_type": "desk", "fee": 200}
    assert client.get("/api/v1/shipping/quote", params={"wilaya_code": 59}).status_code == 422


def test_unavailable_wilaya_is_hidden_and_unquotable(client, admin_headers):
    r = client.patch("/api/v1/admin/shipping/wilayas/11", json={"available": False}, headers=admin_headers)
    assert r.status_code == 200 and r.json()["available"] is False
    codes = [w["code"] for w in client.get("/api/v1/shipping/wilayas").json()]
    assert 11 not in codes and len(codes) == 57
    assert len(client.get("/api/v1/shipping/wilayas", params={"available_only": False}).json()) == 58
    assert client.get("/api/v1/shipping/quote", params={"wilaya_code": 11}).status_code == 422


def test_public_shop_settings(client):
    shop = client.get("/api/v1/shop").json()
    assert shop["currency"] == "دج" and shop["allow_dashboard_order"] is True
    assert "pin" not in str(shop).lower()
