from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.modules.shop.models import ShopSettings


def get_shop_settings(db: Session) -> ShopSettings:
    settings = db.get(ShopSettings, 1)
    if settings is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Shop is not configured yet (run the seed)")
    return settings
