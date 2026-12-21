from pydantic import BaseModel, ConfigDict, Field

INTL_PHONE = r"^\+?[0-9]{8,15}$"


class ShopSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    store_name: str
    whatsapp_number: str
    currency: str
    allow_whatsapp_order: bool
    allow_dashboard_order: bool = Field(description="When false, POST /orders is closed (orders go through WhatsApp only)")


class ShopSettingsUpdate(BaseModel):
    store_name: str | None = Field(default=None, min_length=2, max_length=120)
    whatsapp_number: str | None = Field(default=None, pattern=INTL_PHONE, examples=["+213550123456"])
    currency: str | None = Field(default=None, min_length=1, max_length=10)
    allow_whatsapp_order: bool | None = None
    allow_dashboard_order: bool | None = None
