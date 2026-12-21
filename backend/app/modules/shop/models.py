from sqlalchemy import Boolean, CheckConstraint, SmallInteger, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, TimestampMixin


class ShopSettings(Base, TimestampMixin):
    """Store-wide settings. Exactly one row (id = 1)."""

    __tablename__ = "shop_settings"
    __table_args__ = (CheckConstraint("id = 1", name="single_row"),)

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    store_name: Mapped[str] = mapped_column(String(120))
    whatsapp_number: Mapped[str] = mapped_column(String(20))
    currency: Mapped[str] = mapped_column(String(10), default="دج")
    allow_whatsapp_order: Mapped[bool] = mapped_column(Boolean, default=True)
    allow_dashboard_order: Mapped[bool] = mapped_column(Boolean, default=True)
