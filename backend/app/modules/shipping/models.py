import enum

from sqlalchemy import Boolean, CheckConstraint, Integer, SmallInteger, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, TimestampMixin


class ShippingType(str, enum.Enum):
    home = "home"   # delivered to the customer's door
    desk = "desk"   # picked up at the carrier's office ("stop desk")


class Wilaya(Base, TimestampMixin):
    """One of Algeria's 69 wilayas, with its delivery prices in DZD."""

    __tablename__ = "wilayas"
    __table_args__ = (
        CheckConstraint("code BETWEEN 1 AND 69", name="code_range"),
        CheckConstraint("home_price >= 0 AND desk_price >= 0", name="prices_non_negative"),
    )

    code: Mapped[int] = mapped_column(SmallInteger, primary_key=True, autoincrement=False)
    name_ar: Mapped[str] = mapped_column(String(80))
    name_fr: Mapped[str] = mapped_column(String(80))
    home_price: Mapped[int] = mapped_column(Integer)
    desk_price: Mapped[int] = mapped_column(Integer)
    available: Mapped[bool] = mapped_column(Boolean, default=True)

    def price_for(self, shipping_type: ShippingType) -> int:
        return self.home_price if shipping_type is ShippingType.home else self.desk_price
