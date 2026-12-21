"""Order rules: server-side pricing, order numbers and the status state machine."""
import secrets
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modules.catalog.models import Product
from app.modules.orders.models import Order, OrderItem, OrderStatus
from app.modules.orders.schemas import OrderCreate, OrderOut
from app.modules.shipping.models import Wilaya
from app.modules.shop.service import get_shop_settings

# Which status can follow which. Completed and cancelled are final.
ALLOWED_TRANSITIONS: dict[OrderStatus, set[OrderStatus]] = {
    OrderStatus.pending: {OrderStatus.shipped, OrderStatus.cancelled},
    OrderStatus.shipped: {OrderStatus.completed, OrderStatus.cancelled},
    OrderStatus.completed: set(),
    OrderStatus.cancelled: set(),
}

# Crockford-style alphabet without look-alikes (no 0/O, 1/I/L), easy to read over the phone.
_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"


def new_order_number(now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    return f"ORD-{now:%y%m%d}-" + "".join(secrets.choice(_ALPHABET) for _ in range(5))


def _resolve_product(db: Session, ref: str) -> Product | None:
    try:
        return db.get(Product, uuid.UUID(ref))
    except ValueError:
        return db.scalar(select(Product).where(Product.slug == ref))


def create_order(db: Session, data: OrderCreate) -> Order:
    if not get_shop_settings(db).allow_dashboard_order:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Online ordering is closed; please order via WhatsApp")

    wilaya = db.get(Wilaya, data.wilaya_code)
    if wilaya is None or not wilaya.available:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Delivery is not available to this wilaya")

    # Merge duplicate lines, keep the order they were sent in.
    quantities: dict[uuid.UUID, int] = {}
    products: dict[uuid.UUID, Product] = {}
    for line in data.items:
        product = _resolve_product(db, line.product_id)
        if product is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Unknown product: {line.product_id}")
        if not product.in_stock:
            raise HTTPException(status.HTTP_409_CONFLICT, f"Out of stock: {product.title}")
        products[product.id] = product
        quantities[product.id] = quantities.get(product.id, 0) + line.quantity
    if any(q > 20 for q in quantities.values()):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "At most 20 units per product")

    lines = [
        {
            "product_id": pid,
            "position": i,
            "title": products[pid].title,
            "unit_price": products[pid].price,  # price from the database, never from the client
            "quantity": qty,
            "image": products[pid].images[0] if products[pid].images else None,
        }
        for i, (pid, qty) in enumerate(quantities.items())
    ]
    subtotal = sum(line["unit_price"] * line["quantity"] for line in lines)
    shipping_fee = wilaya.price_for(data.shipping_type)

    for _attempt in range(5):  # order numbers are random; retry on the rare collision
        order = Order(
            number=new_order_number(),
            customer_name=data.customer_name,
            customer_phone=data.customer_phone,
            wilaya_code=wilaya.code,
            commune=data.commune,
            shipping_type=data.shipping_type,
            shipping_fee=shipping_fee,
            subtotal=subtotal,
            total_amount=subtotal + shipping_fee,
            status=OrderStatus.pending,
            notes=data.notes,
            items=[OrderItem(**line) for line in lines],
        )
        db.add(order)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            if "uq_orders_number" not in str(exc.orig):
                raise
            continue
        db.refresh(order)
        return order
    raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Could not allocate an order number, try again")


def change_status(db: Session, order: Order, new_status: OrderStatus) -> Order:
    if new_status == order.status:
        return order
    if new_status not in ALLOWED_TRANSITIONS[order.status]:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Cannot change an order from '{order.status.value}' to '{new_status.value}'",
        )
    order.status = new_status
    db.commit()
    db.refresh(order)
    return order


def to_out(order: Order) -> OrderOut:
    return OrderOut.model_validate(
        {
            **{f: getattr(order, f) for f in OrderOut.model_fields if f not in ("wilaya_name", "items")},
            "wilaya_name": f"{order.wilaya.code:02d} - {order.wilaya.name_ar}",
            "items": order.items,
        }
    )
