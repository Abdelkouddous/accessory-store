"""Import every model so SQLAlchemy metadata (and Alembic autogenerate) sees all tables."""
from app.modules.auth.models import AdminUser
from app.modules.catalog.models import Product
from app.modules.orders.models import Order, OrderItem
from app.modules.shipping.models import Wilaya
from app.modules.shop.models import ShopSettings

__all__ = ["AdminUser", "Order", "OrderItem", "Product", "ShopSettings", "Wilaya"]
