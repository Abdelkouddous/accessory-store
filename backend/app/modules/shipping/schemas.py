from pydantic import BaseModel, ConfigDict, Field

from app.modules.shipping.models import ShippingType


class WilayaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: int
    name_ar: str
    name_fr: str
    home_price: int
    desk_price: int
    available: bool


class WilayaUpdate(BaseModel):
    home_price: int | None = Field(default=None, ge=0)
    desk_price: int | None = Field(default=None, ge=0)
    available: bool | None = None


class ShippingQuote(BaseModel):
    wilaya_code: int
    shipping_type: ShippingType
    fee: int = Field(description="Delivery fee in DZD")
