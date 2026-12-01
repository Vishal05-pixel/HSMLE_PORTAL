import re
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.orm import Session
from backend.database import get_db
from backend.models import Product
from backend.services.document_service import get_approved_brochure, get_brochure_registry

router = APIRouter(prefix="/api/documents", tags=["Documents"])


def _build_brochure_filename(product: Product) -> str:
    """Build a clean, browser-safe PDF filename including product name and model number."""
    base = (product.name or product.slug or "HSMLE-Product").strip()
    if product.model_number and product.model_number.lower() not in base.lower():
        base = f"{base}-{product.model_number.strip()}"
    safe = re.sub(r"[^A-Za-z0-9._-]+", "-", base).strip("-")
    return f"HSMLE-{safe}-Brochure.pdf"


@router.get("/brochure-registry")
def get_public_brochure_registry():
    """
    Returns the centralized public brochure registry.
    Only exposes public download information for FINAL_APPROVED products.
    """
    reg = get_brochure_registry()
    public_items = []
    for mid, item in reg.items():
        if item.get("is_approved"):
            public_items.append({
                "machine_id": item["machine_id"],
                "product_name": item["product_name"],
                "slug": item["slug"],
                "model": item["model"],
                "category": item["category"],
                "is_approved": True,
                "public_url": item["public_url"],
                "api_download_url": item["api_download_url"],
                "filename": item["canonical_filename"],
                "filesize_bytes": item["filesize_bytes"],
                "pages": item["pdf_pages"]
            })
    return {
        "status": "success",
        "total_approved": len(public_items),
        "brochures": public_items
    }


@router.get("/brochure/{identifier}")
def download_product_brochure(
    identifier: str,
    download: bool = Query(False, description="Set true to force file download via Content-Disposition: attachment"),
    db: Session = Depends(get_db),
):
    """
    Serves verified, canonical 2-page A4 PDF brochures for approved HSMLE machinery.
    Accepts either machine ID (e.g. '8') or product slug (e.g. 'hcm-150-abrasive-cutting-machine').
    Strictly enforces visibility rules: Unapproved products return 404.
    """
    # 1. Lookup product by ID or Slug
    product = None
    if identifier.isdigit():
        product = db.query(Product).filter(Product.id == int(identifier), Product.is_active == True).first()
    if not product:
        product = db.query(Product).filter(Product.slug == identifier, Product.is_active == True).first()
        
    if not product:
        raise HTTPException(status_code=404, detail=f"Product '{identifier}' not found in catalogue")

    # 2. Get verified approved brochure
    pdf_path = get_approved_brochure(product)
    if not pdf_path or not pdf_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Technical brochure is not publicly available for machine ID {product.id} ({product.name})."
        )

    filename = _build_brochure_filename(product)
    disposition = "attachment" if download else "inline"
    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename=filename,
        headers={
            "Content-Disposition": f'{disposition}; filename="{filename}"',
            "Cache-Control": "public, max-age=3600",
            "X-Machine-ID": str(product.id),
            "X-Machine-Model": str(product.model_number or "")
        }
    )
