"""Accessory Store API: catalog, 69-wilaya delivery pricing and cash-on-delivery orders."""
from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from scalar_fastapi import get_scalar_api_reference
from sqlalchemy import text

from app import models as _models  # noqa: F401  (register all tables)
from app.core.config import get_settings
from app.core.db import engine
from app.modules.auth.router import router as auth_router
from app.modules.catalog.router import admin_router as catalog_admin
from app.modules.catalog.router import router as catalog_router
from app.modules.orders.router import admin_router as orders_admin
from app.modules.orders.router import router as orders_router
from app.modules.shipping.router import admin_router as shipping_admin
from app.modules.shipping.router import router as shipping_router
from app.modules.shop.router import admin_router as shop_admin
from app.modules.shop.router import router as shop_router

settings = get_settings()
settings.check_production_safety()

DESCRIPTION = """
Backend for an Algerian phone-accessories store: products, delivery prices for the 69 wilayas,
and **cash-on-delivery orders** with a small admin API for the dashboard.

**Try it here.** Public endpoints work straight away. For the *Admin* endpoints, call
`POST /api/v1/auth/login`, copy `access_token`, and paste it in the **Bearer** auth field.

All amounts are whole Algerian dinars (DZD).
"""

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description=DESCRIPTION,
    docs_url=None,   # Scalar replaces Swagger UI
    redoc_url=None,
    openapi_tags=[
        {"name": "Catalog", "description": "Products and categories (public)"},
        {"name": "Shipping", "description": "Wilayas and delivery fees (public)"},
        {"name": "Orders", "description": "Place and track orders (public)"},
        {"name": "Shop", "description": "Public store settings"},
        {"name": "Auth", "description": "Admin login"},
        {"name": "Admin · Orders", "description": "Order management and dashboard stats"},
        {"name": "Admin · Products", "description": "Catalog management"},
        {"name": "Admin · Shipping", "description": "Delivery prices per wilaya"},
        {"name": "Admin · Shop settings", "description": "Store settings"},
        {"name": "System", "description": "Health check"},
    ],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,  # bearer tokens, no cookies
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

api = APIRouter(prefix="/api/v1")
for r in (
    catalog_router, shipping_router, orders_router, shop_router, auth_router,
    orders_admin, catalog_admin, shipping_admin, shop_admin,
):
    api.include_router(r)
app.include_router(api)


@app.get("/health/live", include_in_schema=False)
def live() -> dict[str, str]:
    """For the host's frequent checks: no database query, or a serverless database could never sleep (ADR-0006)."""
    return {"status": "ok"}


@app.get("/health", tags=["System"], summary="Liveness and database check")
def health() -> JSONResponse:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001 - any DB failure means "not ready"
        return JSONResponse({"status": "degraded", "database": "unreachable"}, status_code=503)
    return JSONResponse({"status": "ok", "database": "ok"})


@app.get("/docs", include_in_schema=False)
def scalar_docs() -> HTMLResponse:
    return get_scalar_api_reference(
        openapi_url=app.openapi_url,
        title=f"{settings.app_name} — API reference",
        persist_auth=True,
        default_open_all_tags=False,
        telemetry=False,
    )


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse("/docs")
