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
    assert len(wilayas) == 69 and wilayas[15]["name_fr"] == "Alger"
    q = client.get("/api/v1/shipping/quote", params={"wilaya_code": 16, "shipping_type": "desk"}).json()
    assert q == {"wilaya_code": 16, "shipping_type": "desk", "fee": 200}
    assert client.get("/api/v1/shipping/quote", params={"wilaya_code": 70}).status_code == 422


def test_unavailable_wilaya_is_hidden_and_unquotable(client, admin_headers):
    r = client.patch("/api/v1/admin/shipping/wilayas/11", json={"available": False}, headers=admin_headers)
    assert r.status_code == 200 and r.json()["available"] is False
    codes = [w["code"] for w in client.get("/api/v1/shipping/wilayas").json()]
    assert 11 not in codes and len(codes) == 68
    assert len(client.get("/api/v1/shipping/wilayas", params={"available_only": False}).json()) == 69
    assert client.get("/api/v1/shipping/quote", params={"wilaya_code": 11}).status_code == 422


def test_public_shop_settings(client):
    shop = client.get("/api/v1/shop").json()
    assert shop["currency"] == "دج" and shop["allow_dashboard_order"] is True
    assert "pin" not in str(shop).lower()


def test_wilayas_use_the_official_numbering(client):
    wilayas = client.get("/api/v1/shipping/wilayas").json()
    names = {w["code"]: w["name_fr"] for w in wilayas}
    assert sorted(names) == list(range(1, 70))
    assert len(set(names.values())) == 69 and len({w["name_ar"] for w in wilayas}) == 69  # no duplicates
    assert (names[49], names[55], names[57], names[58]) == ("Timimoun", "Touggourt", "El M'Ghair", "El Meniaa")
    assert (names[59], names[68], names[69]) == ("Aflou", "Bou Saâda", "El Abiodh Sidi Cheikh")


def test_order_to_a_new_wilaya(client, order_payload):
    r = client.post("/api/v1/orders", json={**order_payload, "wilaya_code": 69})
    assert r.status_code == 201 and r.json()["wilaya_name"] == "69 - الأبيض سيدي الشيخ"
    assert client.post("/api/v1/orders", json={**order_payload, "wilaya_code": 70}).status_code == 422
