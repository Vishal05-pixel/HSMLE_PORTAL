import os, json
from pathlib import Path
from typing import Optional

from backend.config import settings, company_config
from backend.models import Product

BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Path to authoritative approved brochure directory and registry
APPROVED_BROCHURES_DIR = BASE_DIR / "HSMLE_FINAL_APPROVED_BROCHURE_DELIVERY" / "01_FINAL_APPROVED_BROCHURES"
FALLBACK_PUBLIC_DIR = BASE_DIR / "frontend" / "public" / "brochures"
REGISTRY_PATH = BASE_DIR / "backend" / "data" / "approved_brochures_registry.json"

_registry_cache: Optional[dict] = None

def get_brochure_registry() -> dict:
    """Load and cache the centralized brochure registry."""
    global _registry_cache
    if _registry_cache is None:
        if REGISTRY_PATH.exists():
            with open(REGISTRY_PATH, "r", encoding="utf-8") as f:
                _registry_cache = json.load(f)
        else:
            _registry_cache = {}
    return _registry_cache


def get_approved_brochure(product: Product) -> Optional[Path]:
    """
    Returns path to the verified, approved canonical PDF brochure for an eligible product.
    Strictly follows HSMLE Visibility Rules:
    - Only returns a PDF if the product is FINAL_APPROVED.
    - If status is MODEL_CONFIRMATION_REQUIRED, IMAGE_CONFIRMATION_REQUIRED,
      MISSING_BROCHURE, or PENDING_QA, returns None.
    """
    registry = get_brochure_registry()
    
    # 1. Look up by product.id (stored as string keys in json)
    entry = registry.get(str(product.id))
    
    # Fallback lookup by slug if id not found
    if not entry:
        for mid, data in registry.items():
            if data.get("slug") == product.slug:
                entry = data
                break
                
    if not entry or not entry.get("is_approved"):
        return None

    canonical_filename = entry.get("canonical_filename")
    if not canonical_filename:
        return None

    # Check authoritative locations
    search_paths = [
        APPROVED_BROCHURES_DIR / canonical_filename,
        FALLBACK_PUBLIC_DIR / canonical_filename,
        settings.DOCUMENTS_DIR / canonical_filename
    ]

    for p in search_paths:
        if p.exists() and p.stat().st_size > 1000:
            return p

    return None


def get_or_generate_brochure(product: Product) -> Optional[Path]:
    """
    Backwards-compatible wrapper that retrieves the approved brochure.
    Does NOT generate unapproved or placeholder brochures for unverified machines.
    """
    return get_approved_brochure(product)
