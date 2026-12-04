import json
import os
import sys
from pathlib import Path

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.database import engine, Base, SessionLocal
from backend.models import (
    CategoryGroup, Category, Product, AdminUser,
    Customer, RFQSubmission, RFQItem, NotificationRecord
)
from backend.auth import hash_password
from backend.config import settings

def seed_database():
    print("Creating and upgrading database schema...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # 1. Admin user
        admin = db.query(AdminUser).filter(AdminUser.username == settings.ADMIN_DEFAULT_USER).first()
        if not admin:
            if not settings.ADMIN_DEFAULT_PASS:
                raise RuntimeError(
                    "ADMIN_DEFAULT_PASS must be configured before creating the initial administrator."
                )
            admin = AdminUser(
                username=settings.ADMIN_DEFAULT_USER,
                password_hash=hash_password(settings.ADMIN_DEFAULT_PASS),
                full_name="HSMLE System Administrator",
                role="admin",
                is_active=True
            )
            db.add(admin)
            print(f"Created default admin user: {settings.ADMIN_DEFAULT_USER}")

        # 2. Check catalogue.json
        catalogue_path = Path(__file__).resolve().parent.parent / "data" / "catalogue.json"
        if not catalogue_path.exists():
            print(f"Error: {catalogue_path} not found!")
            return

        with open(catalogue_path, "r", encoding="utf-8") as f:
            cat_data = json.load(f)

        # 3. Seed Groups
        groups_data = cat_data.get("groups", [])
        for g in groups_data:
            existing = db.query(CategoryGroup).filter(CategoryGroup.slug == g["slug"]).first()
            if not existing:
                grp = CategoryGroup(
                    slug=g["slug"],
                    name=g["name"],
                    description=g.get("description", "")
                )
                db.add(grp)
        db.commit()
        print(f"Synced {len(groups_data)} category groups.")

        # 4. Seed Categories
        categories_data = cat_data.get("categories", [])
        has_surface = any(c["slug"] == "surface-finish-testers" for c in categories_data)
        if not has_surface:
            categories_data.append({
                "slug": "surface-finish-testers",
                "name": "Surface Roughness & Finish Testers",
                "parent": "measuring-instruments",
                "product_count": 1
            })

        for c in categories_data:
            existing = db.query(Category).filter(Category.slug == c["slug"]).first()
            if not existing:
                cat = Category(
                    slug=c["slug"],
                    name=c["name"],
                    parent_group_slug=c.get("parent"),
                    product_count=c.get("product_count", 0)
                )
                db.add(cat)
            else:
                existing.name = c["name"]
                existing.parent_group_slug = c.get("parent")
                existing.product_count = c.get("product_count", 0)
        db.commit()
        print(f"Synced {len(categories_data)} categories.")

        # 5. Seed Products
        products_data = cat_data.get("products", [])
        featured_slugs = [
            "abrasive-cutting-machine",
            "double-disc-polishing-machine",
            "manual-automatic-turret-micro-vickers-hardness-tester",
            "salt-spray-chamber-108-liter",
            "rockwell-hardness-tester-2",
            "profile-projector",
            "metallurgical-microscopes",
            "hsp-6-spectro-polishing-machine"
        ]

        count_added = 0
        count_updated = 0
        for p in products_data:
            slug = p["slug"]
            is_active = p.get("is_active", True)
            is_feat = bool(p.get("is_featured", slug in featured_slugs)) and is_active
            
            cat_slug = p.get("category") or p.get("category_slug")
            if not cat_slug:
                p_name_lower = p.get("name", "").lower()
                if "surface finish" in p_name_lower or "roughness" in p_name_lower:
                    cat_slug = "surface-finish-testers"
                else:
                    cat_slug = "hardness-tester-accessories"

            existing = db.query(Product).filter(Product.slug == slug).first()
            if not existing:
                prod = Product(
                    slug=slug,
                    name=p.get("name", "Industrial Machine"),
                    model_number=p.get("model_number"),
                    category_slug=cat_slug,
                    short_description=p.get("short_description"),
                    description_html=p.get("description_html"),
                    specs=p.get("specs", []),
                    images=p.get("images", []),
                    brochures=p.get("brochures", []),
                    videos=p.get("videos", []),
                    price=p.get("price"),
                    price_unit=p.get("price_unit", "Piece"),
                    price_approved=p.get("price_approved", False),
                    moq=p.get("moq"),
                    source_urls=p.get("source_urls", []),
                    verification_status=p.get("verification_status", "source_verified"),
                    is_featured=is_feat,
                    is_active=is_active
                )
                db.add(prod)
                count_added += 1
            else:
                existing.name = p.get("name", existing.name)
                existing.model_number = p.get("model_number", existing.model_number)
                existing.category_slug = cat_slug
                existing.short_description = p.get("short_description", existing.short_description)
                existing.description_html = p.get("description_html", existing.description_html)
                existing.specs = p.get("specs", existing.specs)
                existing.images = p.get("images", existing.images)
                existing.brochures = p.get("brochures", existing.brochures)
                existing.videos = p.get("videos", existing.videos)
                existing.price = p.get("price", existing.price)
                existing.is_active = is_active
                existing.is_featured = is_feat
                count_updated += 1

        db.commit()
        print(f"Synced {count_added} new products and updated {count_updated} products.")

        # Update actual category product counts
        for c in db.query(Category).all():
            actual_cnt = db.query(Product).filter(Product.category_slug == c.slug, Product.is_active == True).count()
            c.product_count = actual_cnt
        db.commit()

        # 6. Seed Sample Customers & RFQ Submissions
        if db.query(RFQSubmission).count() == 0:
            # Customer 1
            c1 = Customer(
                full_name="Rajesh Sharma",
                company_name="AutoForge Components Pvt Ltd",
                business_email="r.sharma@autoforge.in",
                mobile_number="+91-9811234567"
            )
            db.add(c1)
            db.flush()

            rfq1 = RFQSubmission(
                enquiry_reference="HSM-RFQ-2026-1001",
                customer_id=c1.id,
                delivery_city="Pune",
                delivery_state="Maharashtra",
                technical_requirements="Require quotation for Micro Vickers Hardness Tester with auto-turret and digital display for testing case depth on automotive transmission gears.",
                consent_record=True,
                status="Under Review",
                priority="High",
                assigned_to="Sales Metrology Division",
                internal_notes="Customer has immediate requirement for NABL accredited calibration report. Follow up scheduled."
            )
            db.add(rfq1)
            db.flush()

            prod1 = db.query(Product).filter(Product.slug == "manual-automatic-turret-micro-vickers-hardness-tester").first()
            item1 = RFQItem(
                rfq_id=rfq1.id,
                product_id=prod1.id if prod1 else None,
                product_slug="manual-automatic-turret-micro-vickers-hardness-tester",
                product_name="Manual-Automatic Turret Micro Vickers Hardness Tester",
                model_or_variant="MHV-1000",
                quantity=1,
                item_requirements="Load range 10g to 1kg, motorized turret, CCD software"
            )
            db.add(item1)

            notif1 = NotificationRecord(
                rfq_id=rfq1.id,
                channel="email",
                recipient="info@hsmleindia.com",
                status="sent",
                provider_message_id="smtp-init-1001"
            )
            db.add(notif1)

            # Customer 2
            c2 = Customer(
                full_name="Dr. Sunita Patel",
                company_name="National Defense Materials Lab",
                business_email="sunita.patel@ndml.res.in",
                mobile_number="+91-9876543210"
            )
            db.add(c2)
            db.flush()

            rfq2 = RFQSubmission(
                enquiry_reference="HSM-RFQ-2026-1002",
                customer_id=c2.id,
                delivery_city="Bengaluru",
                delivery_state="Karnataka",
                technical_requirements="Requesting technical specification sheet and commercial quote for ASTM B117 compliant Salt Spray Chamber (270L) and Double Disc Polishing Machine.",
                consent_record=True,
                status="Quotation Sent",
                priority="Urgent",
                assigned_to="Corrosion & Sample Prep Team",
                internal_notes="Quotation ref HSM/2026/Q-419 sent via email. Awaiting tender review meeting."
            )
            db.add(rfq2)
            db.flush()

            prod2_a = db.query(Product).filter(Product.slug == "salt-spray-chamber-108-liter").first()
            prod2_b = db.query(Product).filter(Product.slug == "double-disc-polishing-machine").first()

            item2_a = RFQItem(
                rfq_id=rfq2.id,
                product_id=prod2_a.id if prod2_a else None,
                product_slug="salt-spray-chamber-108-liter",
                product_name="Salt Spray Chamber 270 liter",
                model_or_variant="SSC-270",
                quantity=1,
                item_requirements="Digital PID controller, 270L capacity, corrosion resistant FRP"
            )
            item2_b = RFQItem(
                rfq_id=rfq2.id,
                product_id=prod2_b.id if prod2_b else None,
                product_slug="double-disc-polishing-machine",
                product_name="Double Disc Polishing Machine",
                model_or_variant="DDP-200",
                quantity=2,
                item_requirements="Variable speed 50-1000 RPM, independent motors"
            )
            db.add(item2_a)
            db.add(item2_b)

            notif2 = NotificationRecord(
                rfq_id=rfq2.id,
                channel="email",
                recipient="info@hsmleindia.com",
                status="sent",
                provider_message_id="smtp-init-1002"
            )
            db.add(notif2)

            db.commit()
            print("Created initial sample customers, RFQs, items, and notification records.")

        print("Database schema upgrade and seeding completed successfully.")

    except Exception as e:
        db.rollback()
        print(f"Error during seeding: {e}")
        raise
    finally:
        db.close()


def sync_catalogue_products() -> dict:
    """
    Non-destructive startup catalogue synchronization from data/catalogue.json.
    Upserts CategoryGroup, Category, and Product records ONLY — never modifies
    Customer, RFQSubmission, RFQItem, NotificationRecord, or AdminUser tables.
    """
    catalogue_path = Path(__file__).resolve().parent.parent / "data" / "catalogue.json"
    if not catalogue_path.exists():
        return {"synced": False, "reason": "catalogue.json not found"}

    with open(catalogue_path, "r", encoding="utf-8") as f:
        cat_data = json.load(f)

    featured_slugs = {
        "abrasive-cutting-machine",
        "double-disc-polishing-machine",
        "manual-automatic-turret-micro-vickers-hardness-tester",
        "salt-spray-chamber-108-liter",
        "rockwell-hardness-tester-2",
        "profile-projector",
        "metallurgical-microscopes",
        "hsp-6-spectro-polishing-machine",
    }

    db = SessionLocal()
    try:
        for g in cat_data.get("groups", []):
            existing_grp = db.query(CategoryGroup).filter(CategoryGroup.slug == g["slug"]).first()
            if not existing_grp:
                db.add(CategoryGroup(slug=g["slug"], name=g["name"], description=g.get("description", "")))

        for c in cat_data.get("categories", []):
            existing_cat = db.query(Category).filter(Category.slug == c["slug"]).first()
            if not existing_cat:
                db.add(Category(slug=c["slug"], name=c["name"], parent_group_slug=c.get("parent"), product_count=c.get("product_count", 0)))
            else:
                existing_cat.name = c["name"]
                existing_cat.parent_group_slug = c.get("parent")
        db.commit()

        added = 0
        updated = 0
        for p in cat_data.get("products", []):
            slug = p["slug"]
            is_active = p.get("is_active", True)
            is_feat = bool(p.get("is_featured", slug in featured_slugs)) and is_active
            cat_slug = p.get("category") or p.get("category_slug") or "hardness-tester-accessories"
            existing = db.query(Product).filter(Product.slug == slug).first()
            if not existing:
                db.add(Product(
                    slug=slug,
                    name=p.get("name", "Industrial Machine"),
                    model_number=p.get("model_number"),
                    category_slug=cat_slug,
                    short_description=p.get("short_description"),
                    description_html=p.get("description_html"),
                    specs=p.get("specs", []),
                    images=p.get("images", []),
                    brochures=p.get("brochures", []),
                    videos=p.get("videos", []),
                    price=p.get("price"),
                    price_unit=p.get("price_unit", "Piece"),
                    price_approved=p.get("price_approved", False),
                    moq=p.get("moq"),
                    source_urls=p.get("source_urls", []),
                    verification_status=p.get("verification_status", "source_verified"),
                    is_featured=is_feat,
                    is_active=is_active,
                ))
                added += 1
            else:
                existing.name = p.get("name", existing.name)
                existing.model_number = p.get("model_number", existing.model_number)
                existing.category_slug = cat_slug
                existing.short_description = p.get("short_description", existing.short_description)
                existing.description_html = p.get("description_html", existing.description_html)
                existing.specs = p.get("specs", existing.specs)
                existing.images = p.get("images", existing.images)
                existing.brochures = p.get("brochures", existing.brochures)
                existing.videos = p.get("videos", existing.videos)
                existing.is_active = is_active
                existing.is_featured = is_feat
                updated += 1
        db.commit()

        for c in db.query(Category).all():
            c.product_count = db.query(Product).filter(Product.category_slug == c.slug, Product.is_active == True).count()
        db.commit()
        return {"synced": True, "added": added, "updated": updated}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

if __name__ == "__main__":
    seed_database()
