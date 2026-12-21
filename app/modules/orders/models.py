import enum
import uuid

from sqlalchemy import CheckConstraint, Enum, ForeignKey, Integer, SmallInteger, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, TimestampMixin
from app.modules.shipping.models import ShippingType


class OrderStatus(str, enum.Enum):
    pending = "pending"
    shipped = "shipped"
    completed = "completed"
    cancelled = "cancelled"


class Order(Base, TimestampMixin):
    """A cash-on-delivery order. Amounts are whole DZD, computed by the server."""

    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint("total_amount = subtotal + shipping_fee", name="total_is_sum"),
        CheckConstraint("subtotal >= 0 AND shipping_fee >= 0", name="amounts_non_negative"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    number: Mapped[str] = mapped_column(String(20), unique=True)  # unique constraint uq_orders_number
    customer_name: Mapped[str] = mapped_column(String(120))
    customer_phone: Mapped[str] = mapped_column(String(10), index=True)
    wilaya_code: Mapped[int] = mapped_column(SmallInteger, ForeignKey("wilayas.code"), index=True)
    commune: Mapped[str] = mapped_column(String(120))
    shipping_type: Mapped[ShippingType] = mapped_column(Enum(ShippingType, name="shipping_type"))
    shipping_fee: Mapped[int] = mapped_column(Integer)
    subtotal: Mapped[int] = mapped_column(Integer)
    total_amount: Mapped[int] = mapped_column(Integer)
    status: Mapped[OrderStatus] = mapped_column(
        Enum(OrderStatus, name="order_status"), default=OrderStatus.pending, index=True
    )
    notes: Mapped[str | None] = mapped_column(Text)

    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", lazy="selectin", order_by="OrderItem.position"
    )
    wilaya = relationship("Wilaya", lazy="joined")


class OrderItem(Base):
    """A line of an order. Title and unit price are copied at order time, so later catalog edits don't change history."""

    __tablename__ = "order_items"
    __table_args__ = (
        CheckConstraint("quantity BETWEEN 1 AND 20", name="quantity_range"),
        CheckConstraint("unit_price >= 0", name="unit_price_non_negative"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    order_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"))
    position: Mapped[int] = mapped_column(SmallInteger, default=0)
    title: Mapped[str] = mapped_column(String(255))
    unit_price: Mapped[int] = mapped_column(Integer)
    quantity: Mapped[int] = mapped_column(SmallInteger)
    image: Mapped[str | None] = mapped_column(String(1000))

    order: Mapped[Order] = relationship(back_populates="items")

    @property
    def line_total(self) -> int:
        return self.unit_price * self.quantity
