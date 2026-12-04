import random
import string
import datetime
import logging
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Customer, RFQSubmission, RFQItem, Product
from backend.schemas import RFQCreate, RFQResponse
from backend.services.notification_service import send_rfq_notifications

router = APIRouter(prefix="/api/enquiries", tags=["Enquiries & RFQs"])
logger = logging.getLogger("hsmle.enquiries")

def generate_enquiry_reference() -> str:
    year = datetime.datetime.utcnow().year
    suffix = "".join(random.choices(string.digits, k=4))
    return f"HSM-RFQ-{year}-{suffix}"

@router.post("", response_model=dict)
def submit_rfq(payload: RFQCreate, db: Session = Depends(get_db)):
    """
    Submits a multi-product RFQ:
    1. Validates inputs & customer consent.
    2. Resolves product details server-side from catalogue.
    3. Identifies or creates customer record (deduplication by email).
    4. Creates RFQSubmission and RFQItems in a single transaction.
    5. Dispatches multi-channel notifications (Email, WhatsApp, SMS) and logs outcomes.
    """
    if not payload.items or len(payload.items) == 0:
        raise HTTPException(status_code=400, detail="Quotation request must contain at least one machine.")

    try:
        # Step A: Customer Deduplication & Resolution
        clean_email = payload.email.strip().lower()
        clean_phone = payload.phone.strip()
        clean_name = payload.customer_name.strip()
        clean_company = payload.company_name.strip() if payload.company_name else None

        customer = db.query(Customer).filter(Customer.business_email == clean_email).first()
        if not customer:
            customer = Customer(
                full_name=clean_name,
                company_name=clean_company,
                business_email=clean_email,
                mobile_number=clean_phone
            )
            db.add(customer)
            db.flush() # obtain customer.id
        else:
            # Update customer's latest contact information
            customer.full_name = clean_name
            if clean_company:
                customer.company_name = clean_company
            customer.mobile_number = clean_phone
            customer.updated_at = datetime.datetime.utcnow()

        # Step B: Generate unique Enquiry Reference
        enquiry_ref = None
        for _ in range(10):
            candidate = generate_enquiry_reference()
            if not db.query(RFQSubmission).filter(RFQSubmission.enquiry_reference == candidate).first():
                enquiry_ref = candidate
                break
        if not enquiry_ref:
            enquiry_ref = f"HSM-RFQ-{int(datetime.datetime.utcnow().timestamp())}"

        # Step C: Create RFQSubmission
        rfq = RFQSubmission(
            enquiry_reference=enquiry_ref,
            customer_id=customer.id,
            delivery_city=payload.city.strip() if payload.city else None,
            delivery_state=payload.state.strip() if payload.state else None,
            technical_requirements=payload.application_notes.strip() if payload.application_notes else None,
            consent_record=payload.consent,
            whatsapp_consent=bool(payload.whatsapp_consent),
            status="New",
            priority="Normal",
            assigned_to="Sales Metrology Desk",
            internal_notes="Quotation request submitted via official portal."
        )
        db.add(rfq)
        db.flush() # obtain rfq.id

        # Step D: Resolve Products Server-Side & Save RFQItems
        saved_items_summary = []
        for it in payload.items:
            resolved_product = None
            if it.product_slug:
                resolved_product = db.query(Product).filter(Product.slug == it.product_slug).first()
            elif it.product_id:
                resolved_product = db.query(Product).filter(Product.id == it.product_id).first()

            # Server-side resolution takes precedence over frontend untrusted names
            p_name = resolved_product.name if resolved_product else (it.product_name or "Industrial Testing Machine")
            p_model = resolved_product.model_number if (resolved_product and resolved_product.model_number) else it.model_number
            p_id = resolved_product.id if resolved_product else None
            p_slug = resolved_product.slug if resolved_product else it.product_slug

            rfq_item = RFQItem(
                rfq_id=rfq.id,
                product_id=p_id,
                product_slug=p_slug,
                product_name=p_name,
                model_or_variant=p_model,
                quantity=max(1, it.quantity),
                item_requirements=it.target_specs
            )
            db.add(rfq_item)
            saved_items_summary.append({
                "product_name": p_name,
                "model": p_model,
                "quantity": rfq_item.quantity
            })

        # Commit transactional persistence
        db.commit()
        db.refresh(rfq)

    except Exception:
        db.rollback()
        logger.exception("Failed to persist quotation request")
        raise HTTPException(status_code=500, detail="Failed to persist quotation request. Please try again.")

    # Step E: Trigger Multi-Channel Notifications (safe, will not rollback RFQ if external notification fails)
    notification_records = send_rfq_notifications(rfq=rfq, db=db)

    return {
        "success": True,
        "rfq_number": rfq.enquiry_reference,
        "enquiry_reference": rfq.enquiry_reference,
        "message": f"Your quotation request has been officially recorded under Reference ID {rfq.enquiry_reference}. Our technical sales engineer will contact you shortly.",
        "customer": {
            "full_name": customer.full_name,
            "company_name": customer.company_name,
            "email": customer.business_email,
            "phone": customer.mobile_number
        },
        "items_count": len(saved_items_summary),
        "items": saved_items_summary,
        "notifications": [
            {
                "channel": n.channel,
                "status": n.status,
                "recipient": n.recipient
            }
            for n in notification_records
        ],
        "created_at": rfq.created_at.isoformat()
    }

@router.get("/{enquiry_reference}")
def get_rfq_by_reference(enquiry_reference: str, db: Session = Depends(get_db)):
    rfq = db.query(RFQSubmission).filter(RFQSubmission.enquiry_reference == enquiry_reference).first()
    if not rfq:
        raise HTTPException(status_code=404, detail="Quotation reference not found")

    return {
        "enquiry_reference": rfq.enquiry_reference,
        "customer": {
            "full_name": rfq.customer.full_name,
            "company_name": rfq.customer.company_name,
            "email": rfq.customer.business_email,
            "phone": rfq.customer.mobile_number,
        },
        "delivery_city": rfq.delivery_city,
        "delivery_state": rfq.delivery_state,
        "status": rfq.status,
        "priority": rfq.priority,
        "created_at": rfq.created_at.isoformat(),
        "items": [
            {
                "product_name": it.product_name,
                "model_number": it.model_or_variant,
                "quantity": it.quantity,
                "item_requirements": it.item_requirements
            }
            for it in rfq.items
        ]
    }
