from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query, status
from sqlalchemy import select

from app.modules.auth.deps import AdminDep, DbDep
from app.modules.shipping.models import ShippingType, Wilaya
from app.modules.shipping.schemas import ShippingQuote, WilayaOut, WilayaUpdate

router = APIRouter(prefix="/shipping", tags=["Shipping"])
admin_router = APIRouter(prefix="/admin/shipping", tags=["Admin · Shipping"])

WilayaCode = Annotated[int, Path(ge=1, le=69, description="Wilaya code, 1–69")]


def get_wilaya_or_404(db: DbDep, code: int) -> Wilaya:
    wilaya = db.get(Wilaya, code)
    if wilaya is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Wilaya not found")
    return wilaya


@router.get("/wilayas", response_model=list[WilayaOut], summary="List wilayas and delivery prices")
def list_wilayas(db: DbDep, available_only: bool = True) -> list[Wilaya]:
    stmt = select(Wilaya).order_by(Wilaya.code)
    if available_only:
        stmt = stmt.where(Wilaya.available.is_(True))
    return list(db.scalars(stmt))


@router.get("/quote", response_model=ShippingQuote, summary="Delivery fee for a wilaya")
def quote(
    db: DbDep,
    wilaya_code: Annotated[int, Query(ge=1, le=69)],
    shipping_type: ShippingType = ShippingType.home,
) -> ShippingQuote:
    wilaya = get_wilaya_or_404(db, wilaya_code)
    if not wilaya.available:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Delivery is not available to this wilaya")
    return ShippingQuote(wilaya_code=wilaya_code, shipping_type=shipping_type, fee=wilaya.price_for(shipping_type))


@admin_router.patch("/wilayas/{code}", response_model=WilayaOut, summary="Update a wilaya's prices or availability")
def update_wilaya(code: WilayaCode, body: WilayaUpdate, db: DbDep, _: AdminDep) -> Wilaya:
    wilaya = get_wilaya_or_404(db, code)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(wilaya, field, value)
    db.commit()
    db.refresh(wilaya)
    return wilaya
