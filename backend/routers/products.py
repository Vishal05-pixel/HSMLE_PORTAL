from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, desc, asc

from backend.database import get_db
from backend.models import Product, Category, CategoryGroup
from backend.schemas import ProductDetail, ProductCard, CategorySchema, CategoryGroupSchema, CompareRequest

router = APIRouter(prefix="/api/products", tags=["Products"])

@router.get("/groups", response_model=List[CategoryGroupSchema])
def get_category_groups(db: Session = Depends(get_db)):
    groups = db.query(CategoryGroup).all()
    # Format categories for each group
    result = []
    for g in groups:
        cats = db.query(Category).filter(Category.parent_group_slug == g.slug).all()
        result.append({
            "id": g.id,
            "slug": g.slug,
            "name": g.name,
            "description": g.description,
            "categories": [
                {
                    "id": c.id,
                    "slug": c.slug,
                    "name": c.name,
                    "parent_group_slug": c.parent_group_slug,
                    "product_count": c.product_count
                }
                for c in cats
            ]
        })
    return result

@router.get("/categories", response_model=List[CategorySchema])
def get_categories(db: Session = Depends(get_db)):
    return db.query(Category).order_by(Category.name.asc()).all()

@router.get("", response_model=dict)
def get_products(
    q: Optional[str] = Query(None, max_length=120),
    category: Optional[str] = Query(None, max_length=120),
    group: Optional[str] = Query(None, max_length=120),
    featured: Optional[bool] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=100),
    sort: Optional[str] = Query("name_asc", max_length=30),
    db: Session = Depends(get_db)
):
    query = db.query(Product).filter(Product.is_active == True)

    if q:
        search = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Product.name.ilike(search),
                Product.model_number.ilike(search),
                Product.short_description.ilike(search),
                Product.category_slug.ilike(search)
            )
        )

    if category:
        query = query.filter(Product.category_slug == category)
    elif group:
        # filter all categories in group
        cats = db.query(Category.slug).filter(Category.parent_group_slug == group).all()
        cat_slugs = [c[0] for c in cats]
        query = query.filter(Product.category_slug.in_(cat_slugs))

    if featured is not None:
        query = query.filter(Product.is_featured == featured)

    # Sorting
    if sort == "name_desc":
        query = query.order_by(Product.name.desc())
    elif sort == "model":
        query = query.order_by(Product.model_number.asc())
    elif sort == "newest":
        query = query.order_by(Product.id.desc())
    else: # name_asc default
        query = query.order_by(Product.name.asc())

    total = query.count()
    offset = (page - 1) * limit
    products = query.offset(offset).limit(limit).all()

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "total_pages": (total + limit - 1) // limit if total > 0 else 1,
        "items": [
            {
                "id": p.id,
                "slug": p.slug,
                "name": p.name,
                "model_number": p.model_number,
                "category_slug": p.category_slug,
                "short_description": p.short_description,
                "specs": p.specs or [],
                "images": p.images or [],
                "price": p.price,
                "price_unit": p.price_unit,
                "price_approved": p.price_approved,
                "is_featured": p.is_featured
            }
            for p in products
        ]
    }

@router.get("/featured", response_model=List[ProductCard])
def get_featured_products(limit: int = Query(8, ge=1, le=24), db: Session = Depends(get_db)):
    products = db.query(Product).filter(Product.is_featured == True, Product.is_active == True).limit(limit).all()
    # If fewer than limit, backfill with top active products
    if len(products) < limit:
        needed = limit - len(products)
        already_ids = [p.id for p in products]
        extra = db.query(Product).filter(
            Product.is_active == True,
            ~Product.id.in_(already_ids)
        ).limit(needed).all()
        products.extend(extra)
    return products

@router.get("/{slug}")
def get_product_detail(slug: str, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.slug == slug, Product.is_active == True).first()
    if not product:
        raise HTTPException(status_code=404, detail=f"Product '{slug}' not found")

    # Get category name
    cat = db.query(Category).filter(Category.slug == product.category_slug).first()
    cat_name = cat.name if cat else product.category_slug
    cat_parent = cat.parent_group_slug if cat else None

    # Related products in same category
    related = db.query(Product).filter(
        Product.category_slug == product.category_slug,
        Product.id != product.id,
        Product.is_active == True
    ).limit(4).all()

    return {
        "id": product.id,
        "slug": product.slug,
        "name": product.name,
        "model_number": product.model_number,
        "category_slug": product.category_slug,
        "category_name": cat_name,
        "category_group": cat_parent,
        "short_description": product.short_description,
        "description_html": product.description_html,
        "specs": product.specs or [],
        "images": product.images or [],
        "brochures": product.brochures or [],
        "videos": product.videos or [],
        "price": product.price,
        "price_unit": product.price_unit,
        "price_approved": product.price_approved,
        "moq": product.moq,
        "source_urls": product.source_urls or [],
        "verification_status": product.verification_status,
        "is_featured": product.is_featured,
        "related": [
            {
                "id": r.id,
                "slug": r.slug,
                "name": r.name,
                "model_number": r.model_number,
                "category_slug": r.category_slug,
                "short_description": r.short_description,
                "images": r.images or [],
                "price": r.price,
                "price_unit": r.price_unit
            }
            for r in related
        ]
    }

@router.post("/compare")
def compare_products(body: CompareRequest, db: Session = Depends(get_db)):
    if not body.slugs or len(body.slugs) < 2:
        raise HTTPException(status_code=400, detail="Provide at least 2 product slugs to compare")
    if len(body.slugs) > 4:
        raise HTTPException(status_code=400, detail="Maximum 4 products can be compared simultaneously")

    products = db.query(Product).filter(Product.slug.in_(body.slugs), Product.is_active == True).all()
    if not products:
        raise HTTPException(status_code=404, detail="No matching products found")

    # Collect all unique spec labels
    all_spec_labels = []
    for p in products:
        if p.specs:
            for s in p.specs:
                lbl = s.get("label", "").strip()
                if lbl and lbl not in all_spec_labels:
                    all_spec_labels.append(lbl)

    return {
        "products": [
            {
                "id": p.id,
                "slug": p.slug,
                "name": p.name,
                "model_number": p.model_number,
                "category_slug": p.category_slug,
                "images": p.images or [],
                "price": p.price,
                "price_unit": p.price_unit,
                "specs_map": {s.get("label"): s.get("value") for s in (p.specs or [])}
            }
            for p in products
        ],
        "spec_labels": all_spec_labels
    }
