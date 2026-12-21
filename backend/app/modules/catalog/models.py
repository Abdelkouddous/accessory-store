import uuid

from sqlalchemy import Boolean, CheckConstraint, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, TimestampMixin


class Product(Base, TimestampMixin):
    """A product in the catalog. Prices are whole Algerian dinars (DZD), as shown in the store."""

    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("price >= 0", name="price_non_negative"),
        CheckConstraint("compare_price IS NULL OR compare_price > price", name="compare_price_above_price"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(120), unique=True)
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text, default="")
    price: Mapped[int] = mapped_column(Integer)
    compare_price: Mapped[int | None] = mapped_column(Integer)
    category: Mapped[str] = mapped_column(String(60), index=True)
    images: Mapped[list[str]] = mapped_column(JSONB, default=list)
    features: Mapped[list[str]] = mapped_column(JSONB, default=list)
    in_stock: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
