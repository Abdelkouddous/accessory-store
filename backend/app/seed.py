"""Seed the database. Safe to run many times.

    python -m app.seed          # wilayas, shop settings, catalog, first admin
    python -m app.seed --demo   # ...plus a few fake orders for the dashboard

Data comes from the storefront (Phone-Accessories-Store-and-Dashboard/src/data), exported to app/seed_data/.
"""
import argparse
import json
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models as _models  # noqa: F401  (register all tables)
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.modules.auth.models import AdminUser
from app.modules.catalog.models import Product
from app.modules.orders.models import Order, OrderStatus
from app.modules.orders.schemas import OrderCreate, OrderItemIn
from app.modules.orders.service import create_order
from app.modules.shipping.models import ShippingType, Wilaya
from app.modules.shop.models import ShopSettings

DATA = Path(__file__).parent / "seed_data"


def seed_wilayas(db: Session) -> int:
    rows = json.loads((DATA / "wilayas.json").read_text(encoding="utf-8"))
    for row in rows:
        w = db.get(Wilaya, row["code"]) or Wilaya(code=row["code"])
        w.name_ar, w.name_fr = row["nameAr"], row["nameFr"]
        if w.home_price is None:  # don't overwrite prices an admin has changed
            w.home_price, w.desk_price, w.available = row["homePrice"], row["deskPrice"], row["available"]
        db.add(w)
    return len(rows)


def seed_shop(db: Session) -> None:
    if db.get(ShopSettings, 1) is None:
        # The number below is a placeholder. In production WhatsApp stays off until the owner saves a real one,
        # otherwise customers would send their details to a stranger.
        production = get_settings().environment == "production"
        db.add(ShopSettings(
            id=1,
            store_name="الفخامة لإكسسوارات الهواتف",
            whatsapp_number="+213550123456",
            currency="دج",
            allow_whatsapp_order=not production,
            allow_dashboard_order=True,
        ))


def seed_products(db: Session) -> int:
    if db.scalar(select(func.count()).select_from(Product)):
        return 0  # never touch an existing catalog
    rows = json.loads((DATA / "products.json").read_text(encoding="utf-8"))
    for row in rows:
        db.add(Product(
            slug=row["id"],
            title=row["title"],
            description=row["description"],
            price=row["price"],
            compare_price=row.get("comparePrice"),
            category=row["category"],
            images=row["images"],
            features=row["features"],
            in_stock=row["inStock"],
        ))
    return len(rows)


def seed_admin(db: Session) -> bool:
    settings = get_settings()
    email = settings.admin_email.lower()
    if db.scalar(select(AdminUser).where(AdminUser.email == email)):
        return False
    db.add(AdminUser(email=email, password_hash=hash_password(settings.admin_password)))
    return True


DEMO_ORDERS = [
    # (name, phone, wilaya, commune, type, [(slug, qty)], final status, notes)
    ("ياسين بن مرادي", "0550123456", 16, "سيدي امحمد", ShippingType.home, [("prod-1", 1)], OrderStatus.pending,
     "يرجى إرسال غطاء بلون بني لجهاز آيفون 13 برو"),
    ("سعاد جلالي", "0661987654", 31, "بير الجير", ShippingType.desk, [("prod-3", 1)], OrderStatus.completed, None),
    ("عبد القادر بلحاج", "0772456123", 9, "أولاد يعيش", ShippingType.home, [("prod-2", 1)], OrderStatus.shipped,
     "مع كابل شحن Type-C للآيباد"),
    ("Amina Kaci", "0555 44 33 22", 25, "Constantine", ShippingType.home, [("prod-4", 2), ("prod-1", 1)],
     OrderStatus.cancelled, None),
]


def seed_demo_orders(db: Session) -> int:
    if db.scalar(select(func.count()).select_from(Order)):
        return 0
    for name, phone, wilaya, commune, stype, lines, final, notes in DEMO_ORDERS:
        order = create_order(db, OrderCreate(
            customer_name=name, customer_phone=phone, wilaya_code=wilaya, commune=commune,
            shipping_type=stype, items=[OrderItemIn(product_id=s, quantity=q) for s, q in lines], notes=notes,
        ))
        path = {OrderStatus.shipped: [OrderStatus.shipped],
                OrderStatus.completed: [OrderStatus.shipped, OrderStatus.completed],
                OrderStatus.cancelled: [OrderStatus.cancelled]}.get(final, [])
        for st in path:
            order.status = st
        db.commit()
    return len(DEMO_ORDERS)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--demo", action="store_true", help="also create fake demo orders")
    args = parser.parse_args()
    if args.demo and get_settings().environment == "production":
        print("ENVIRONMENT=production: demo orders skipped, a real shop must not contain fake orders")
        args.demo = False

    with SessionLocal() as db:
        n_w = seed_wilayas(db)
        seed_shop(db)
        n_p = seed_products(db)
        admin_created = seed_admin(db)
        db.commit()
        n_o = seed_demo_orders(db) if args.demo else 0
    print(f"wilayas: {n_w} upserted · products: {n_p} added · admin created: {admin_created} · demo orders: {n_o}")


if __name__ == "__main__":
    main()
