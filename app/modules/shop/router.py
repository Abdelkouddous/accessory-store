from fastapi import APIRouter

from app.modules.auth.deps import AdminDep, DbDep
from app.modules.shop.models import ShopSettings
from app.modules.shop.schemas import ShopSettingsOut, ShopSettingsUpdate
from app.modules.shop.service import get_shop_settings

router = APIRouter(tags=["Shop"])
admin_router = APIRouter(prefix="/admin", tags=["Admin · Shop settings"])


@router.get("/shop", response_model=ShopSettingsOut, summary="Public store settings")
def read_shop(db: DbDep) -> ShopSettings:
    return get_shop_settings(db)


@admin_router.patch("/shop", response_model=ShopSettingsOut, summary="Update store settings")
def update_shop(body: ShopSettingsUpdate, db: DbDep, _: AdminDep) -> ShopSettings:
    settings = get_shop_settings(db)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(settings, field, value)
    db.commit()
    db.refresh(settings)
    return settings
