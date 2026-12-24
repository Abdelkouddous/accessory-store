import uuid
from datetime import datetime, time, timezone
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request, status
from sqlalchemy import func, or_, select

from app.core.config import get_settings
from app.core.ratelimit import RateLimiter, client_key
from app.modules.auth.deps import AdminDep, DbDep
from app.modules.catalog.models import Product
from app.modules.orders import notifications, service
from app.modules.orders.models import Order, OrderStatus
from app.modules.orders.schemas import (
    DashboardStats,
    OrderCreate,
    OrderOut,
    OrderPage,
    OrderStatusUpdate,
    OrderTracking,
    normalize_dz_phone,
)

router = APIRouter(prefix="/orders", tags=["Orders"])
admin_router = APIRouter(prefix="/admin", tags=["Admin · Orders"])
ip_limiter = RateLimiter(get_settings().orders_per_ip_per_10_min, 10 * 60)
phone_limiter = RateLimiter(get_settings().orders_per_phone_per_hour, 60 * 60)


@router.post(
    "",
    response_model=OrderOut,
    status_code=status.HTTP_201_CREATED,
    summary="Place an order (cash on delivery)",
    responses={429: {"description": "Too many orders from this address or phone; see Retry-After"}},
)
def place_order(body: OrderCreate, request: Request, background: BackgroundTasks, db: DbDep) -> OrderOut:
    """Prices and the delivery fee are calculated by the server from the catalog and the wilaya table.

    The client only sends product ids, quantities, the customer's details and the delivery choice.
    """
    ip = client_key(request)
    ip_limiter.hit(ip)
    try:
        phone_limiter.hit(body.customer_phone)
        try:
            order = service.to_out(service.create_order(db, body))
        except Exception:
            phone_limiter.undo(body.customer_phone)
            raise
    except Exception:
        ip_limiter.undo(ip)  # only orders that were really created count
        raise
    background.add_task(notifications.notify_new_order, order)
    return order


@router.get("/track/{number}", response_model=OrderTracking, summary="Track an order")
def track_order(
    number: str,
    db: DbDep,
    phone: Annotated[str, Query(description="The phone number used for the order")],
) -> Order:
    """Customers see the status of their order by giving its number and their phone number."""
    try:
        normalized = normalize_dz_phone(phone)
    except ValueError:
        normalized = None
    order = db.scalar(select(Order).where(Order.number == number.upper()))
    # Same 404 whether the number or the phone is wrong, so orders can't be enumerated.
    if order is None or order.customer_phone != normalized:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return order


@admin_router.get("/orders", response_model=OrderPage, summary="List orders")
def list_orders(
    db: DbDep,
    _: AdminDep,
    status_: Annotated[OrderStatus | None, Query(alias="status")] = None,
    wilaya_code: Annotated[int | None, Query(ge=1, le=69)] = None,
    q: Annotated[str | None, Query(max_length=100, description="Order number, customer name or phone")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> OrderPage:
    stmt = select(Order)
    if status_:
        stmt = stmt.where(Order.status == status_)
    if wilaya_code:
        stmt = stmt.where(Order.wilaya_code == wilaya_code)
    if q:
        pattern = f"%{q}%"
        stmt = stmt.where(
            or_(Order.number.ilike(pattern), Order.customer_name.ilike(pattern), Order.customer_phone.like(pattern))
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    orders = db.scalars(stmt.order_by(Order.created_at.desc(), Order.id).limit(limit).offset(offset)).all()
    return OrderPage(items=[service.to_out(o) for o in orders], total=total, limit=limit, offset=offset)


def _get_order(db: DbDep, order_id: uuid.UUID) -> Order:
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return order


@admin_router.get("/orders/{order_id}", response_model=OrderOut, summary="Get an order")
def get_order(order_id: uuid.UUID, db: DbDep, _: AdminDep) -> OrderOut:
    return service.to_out(_get_order(db, order_id))


@admin_router.patch("/orders/{order_id}/status", response_model=OrderOut, summary="Change an order's status")
def update_status(order_id: uuid.UUID, body: OrderStatusUpdate, db: DbDep, _: AdminDep) -> OrderOut:
    """Allowed: pending → shipped | cancelled, shipped → completed | cancelled. Completed and cancelled are final."""
    return service.to_out(service.change_status(db, _get_order(db, order_id), body.status))


@admin_router.get("/stats", response_model=DashboardStats, summary="Dashboard numbers")
def stats(db: DbDep, _: AdminDep) -> DashboardStats:
    by_status = {s: 0 for s in OrderStatus}
    for st, count in db.execute(select(Order.status, func.count()).group_by(Order.status)):
        by_status[st] = count
    start_of_day = datetime.combine(datetime.now(timezone.utc).date(), time.min, tzinfo=timezone.utc)

    def total_for(*statuses: OrderStatus) -> int:
        return db.scalar(select(func.coalesce(func.sum(Order.total_amount), 0)).where(Order.status.in_(statuses))) or 0

    return DashboardStats(
        orders_by_status=by_status,
        orders_today=db.scalar(select(func.count()).where(Order.created_at >= start_of_day)) or 0,
        revenue_completed=total_for(OrderStatus.completed),
        revenue_pending_cod=total_for(OrderStatus.pending, OrderStatus.shipped),
        products_total=db.scalar(select(func.count()).select_from(Product)) or 0,
        products_out_of_stock=db.scalar(select(func.count()).where(Product.in_stock.is_(False))) or 0,
    )
