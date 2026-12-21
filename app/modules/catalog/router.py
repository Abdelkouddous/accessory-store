import uuid
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError

from app.modules.auth.deps import AdminDep, DbDep
from app.modules.catalog.models import Product
from app.modules.catalog.schemas import ProductCreate, ProductOut, ProductPage, ProductUpdate

router = APIRouter(tags=["Catalog"])
admin_router = APIRouter(prefix="/admin/products", tags=["Admin · Products"])


def _get_product(db: DbDep, id_or_slug: str) -> Product:
    try:
        product = db.get(Product, uuid.UUID(id_or_slug))
    except ValueError:
        product = db.scalar(select(Product).where(Product.slug == id_or_slug))
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found")
    return product


@router.get("/products", response_model=ProductPage, summary="List products")
def list_products(
    db: DbDep,
    category: str | None = None,
    in_stock: bool | None = None,
    q: Annotated[str | None, Query(max_length=100, description="Search in title and description")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ProductPage:
    stmt = select(Product)
    if category:
        stmt = stmt.where(Product.category == category)
    if in_stock is not None:
        stmt = stmt.where(Product.in_stock == in_stock)
    if q:
        pattern = f"%{q}%"
        stmt = stmt.where(or_(Product.title.ilike(pattern), Product.description.ilike(pattern)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = db.scalars(stmt.order_by(Product.created_at.desc(), Product.id).limit(limit).offset(offset)).all()
    return ProductPage(items=items, total=total, limit=limit, offset=offset)


@router.get("/categories", response_model=list[str], summary="List categories in use")
def list_categories(db: DbDep) -> list[str]:
    return list(db.scalars(select(Product.category).distinct().order_by(Product.category)))


@router.get("/products/{id_or_slug}", response_model=ProductOut, summary="Get a product by id or slug")
def get_product(id_or_slug: str, db: DbDep) -> Product:
    return _get_product(db, id_or_slug)


@admin_router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED, summary="Create a product")
def create_product(body: ProductCreate, db: DbDep, _: AdminDep) -> Product:
    product = Product(**body.model_dump(mode="json"))
    db.add(product)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "A product with this slug already exists") from None
    db.refresh(product)
    return product


@admin_router.patch("/{product_id}", response_model=ProductOut, summary="Update a product")
def update_product(product_id: uuid.UUID, body: ProductUpdate, db: DbDep, _: AdminDep) -> Product:
    product = _get_product(db, str(product_id))
    changes = body.model_dump(mode="json", exclude_unset=True)
    # Validate the merged result before touching the row, so a rejected PATCH leaves nothing half-applied.
    price = changes.get("price", product.price)
    compare_price = changes.get("compare_price", product.compare_price)
    if compare_price is not None and compare_price <= price:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "compare_price must be greater than price")
    for field, value in changes.items():
        setattr(product, field, value)
    db.commit()
    db.refresh(product)
    return product


@admin_router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a product")
def delete_product(product_id: uuid.UUID, db: DbDep, _: AdminDep) -> Response:
    """Past orders keep their own copy of the title and price, so deleting is safe."""
    product = _get_product(db, str(product_id))
    db.delete(product)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
