import uuid
from datetime import datetime
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator

SLUG_PATTERN = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"


class ProductBase(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: str = Field(default="", max_length=5000)
    price: int = Field(ge=0, description="Price in DZD", examples=[2400])
    compare_price: int | None = Field(default=None, ge=0, description="Old price shown crossed out (DZD)")
    category: str = Field(min_length=2, max_length=60, examples=["cases"])
    images: list[HttpUrl] = Field(default_factory=list, max_length=10)
    features: list[str] = Field(default_factory=list, max_length=20)
    in_stock: bool = True

    @model_validator(mode="after")
    def _compare_price_above_price(self) -> Self:
        if self.compare_price is not None and self.compare_price <= self.price:
            raise ValueError("compare_price must be greater than price")
        return self


class ProductCreate(ProductBase):
    slug: str = Field(min_length=2, max_length=120, pattern=SLUG_PATTERN, examples=["leather-case-magsafe"])


class ProductUpdate(BaseModel):
    """Partial update: send only the fields that change."""

    title: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    price: int | None = Field(default=None, ge=0)
    compare_price: int | None = Field(default=None, ge=0)
    category: str | None = Field(default=None, min_length=2, max_length=60)
    images: list[HttpUrl] | None = Field(default=None, max_length=10)
    features: list[str] | None = Field(default=None, max_length=20)
    in_stock: bool | None = None


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    title: str
    description: str
    price: int
    compare_price: int | None
    category: str
    images: list[str]
    features: list[str]
    in_stock: bool
    created_at: datetime
    updated_at: datetime


class ProductPage(BaseModel):
    items: list[ProductOut]
    total: int
    limit: int
    offset: int
