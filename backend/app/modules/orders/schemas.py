import re
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.orders.models import OrderStatus
from app.modules.shipping.models import ShippingType

_DZ_MOBILE = re.compile(r"^0[567]\d{8}$")


def normalize_dz_phone(raw: str) -> str:
    """'+213 550 12 34 56', '00213550123456' and '0550-12-34-56' all become '0550123456'."""
    digits = re.sub(r"[\s\-.()]", "", raw)
    for prefix in ("+213", "00213", "213"):
        if digits.startswith(prefix) and len(digits) == len(prefix) + 9:
            digits = "0" + digits[len(prefix):]
            break
    if not _DZ_MOBILE.match(digits):
        raise ValueError("Enter an Algerian mobile number, e.g. 0550 12 34 56")
    return digits


class OrderItemIn(BaseModel):
    product_id: str = Field(description="Product id (UUID) or slug", examples=["prod-1"])
    quantity: int = Field(default=1, ge=1, le=20)


class OrderCreate(BaseModel):
    customer_name: str = Field(min_length=2, max_length=120, examples=["Yacine Benmeradi"])
    customer_phone: str = Field(examples=["0550 12 34 56"])
    wilaya_code: int = Field(ge=1, le=69, examples=[16])
    commune: str = Field(min_length=2, max_length=120, examples=["Sidi M'Hamed"])
    shipping_type: ShippingType = ShippingType.home
    items: list[OrderItemIn] = Field(min_length=1, max_length=20)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("customer_phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        return normalize_dz_phone(v)

    @field_validator("customer_name", "commune")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 2:
            raise ValueError("Too short")
        return v


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    product_id: uuid.UUID | None
    title: str
    unit_price: int
    quantity: int
    line_total: int
    image: str | None


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    number: str
    customer_name: str
    customer_phone: str
    wilaya_code: int
    wilaya_name: str = Field(description="e.g. '16 - الجزائر العاصمة'")
    commune: str
    shipping_type: ShippingType
    shipping_fee: int
    subtotal: int
    total_amount: int
    status: OrderStatus
    notes: str | None
    items: list[OrderItemOut]
    created_at: datetime
    updated_at: datetime


class OrderTracking(BaseModel):
    """What a customer sees when tracking an order (no phone or address)."""

    model_config = ConfigDict(from_attributes=True)

    number: str
    status: OrderStatus
    total_amount: int
    items: list[OrderItemOut]
    created_at: datetime
    updated_at: datetime


class OrderPage(BaseModel):
    items: list[OrderOut]
    total: int
    limit: int
    offset: int


class OrderStatusUpdate(BaseModel):
    status: OrderStatus


class DashboardStats(BaseModel):
    orders_by_status: dict[OrderStatus, int]
    orders_today: int
    revenue_completed: int = Field(description="Sum of total_amount for completed orders (DZD)")
    revenue_pending_cod: int = Field(description="Cash still to collect: pending + shipped orders (DZD)")
    products_total: int
    products_out_of_stock: int
