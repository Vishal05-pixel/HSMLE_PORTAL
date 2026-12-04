import csv
import io
import time
from collections import deque
from threading import Lock
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Header, Request, Response, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, or_

from pydantic import BaseModel
from backend.database import get_db
from backend.models import AdminUser, RFQSubmission, RFQItem, Customer, NotificationRecord, Product, Category
from backend.schemas import (
    AdminLoginRequest, AdminLoginResponse,
    RFQStatusUpdate, ProductUpdate
)
from backend.auth import verify_password, create_access_token, verify_access_token
from backend.services.notification_service import retry_notification, retry_sms_notification, retry_whatsapp_notification

router = APIRouter(prefix="/api/admin", tags=["Admin Operations"])

_LOGIN_WINDOW_SECONDS = 300
_LOGIN_MAX_ATTEMPTS = 8
_LOGIN_ATTEMPTS: dict[str, deque[float]] = {}
_LOGIN_ATTEMPTS_LOCK = Lock()


def _login_key(request: Request, username: str) -> str:
    client_host = request.client.host if request.client else "unknown"
    return f"{client_host}:{username.strip().lower()}"


def _login_retry_after(key: str) -> int | None:
    now = time.monotonic()
    with _LOGIN_ATTEMPTS_LOCK:
        attempts = _LOGIN_ATTEMPTS.get(key)
        if not attempts:
            return None
        while attempts and now - attempts[0] >= _LOGIN_WINDOW_SECONDS:
            attempts.popleft()
        if not attempts:
            _LOGIN_ATTEMPTS.pop(key, None)
            return None
        if len(attempts) < _LOGIN_MAX_ATTEMPTS:
            return None
        return max(1, int(_LOGIN_WINDOW_SECONDS - (now - attempts[0])))


def _record_failed_login(key: str) -> None:
    now = time.monotonic()
    with _LOGIN_ATTEMPTS_LOCK:
        attempts = _LOGIN_ATTEMPTS.setdefault(key, deque())
        while attempts and now - attempts[0] >= _LOGIN_WINDOW_SECONDS:
            attempts.popleft()
        attempts.append(now)


def _clear_login_failures(key: str) -> None:
    with _LOGIN_ATTEMPTS_LOCK:
        _LOGIN_ATTEMPTS.pop(key, None)

def get_current_admin(authorization: Optional[str] = Header(None), db: Session = Depends(get_db)) -> AdminUser:
    parts = (authorization or "").split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(status_code=401, detail="Missing or invalid authentication token")
    token = parts[1]
    payload = verify_access_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Token expired or invalid signature")
    
    user = db.query(AdminUser).filter(AdminUser.username == payload.get("sub"), AdminUser.is_active == True).first()
    if not user:
        raise HTTPException(status_code=401, detail="Admin account not found or inactive")
    return user

@router.post("/login", response_model=AdminLoginResponse)
def admin_login(request: Request, body: AdminLoginRequest, db: Session = Depends(get_db)):
    key = _login_key(request, body.username)
    retry_after = _login_retry_after(key)
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many login attempts. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )

    user = db.query(AdminUser).filter(AdminUser.username == body.username.strip()).first()
    if not user or not verify_password(user.password_hash, body.password):
        _record_failed_login(key)
        raise HTTPException(status_code=401, detail="Invalid username or password")
    
    _clear_login_failures(key)
    token = create_access_token({"sub": user.username, "role": user.role})
    return {
        "token": token,
        "username": user.username,
        "full_name": user.full_name or user.username,
        "role": user.role
    }

@router.get("/me")
def get_me(admin: AdminUser = Depends(get_current_admin)):
    return {
        "username": admin.username,
        "full_name": admin.full_name,
        "role": admin.role
    }

@router.get("/stats")
def get_dashboard_stats(admin: AdminUser = Depends(get_current_admin), db: Session = Depends(get_db)):
    total_enquiries = db.query(RFQSubmission).count()
    new_enquiries = db.query(RFQSubmission).filter(RFQSubmission.status == "New").count()
    in_review = db.query(RFQSubmission).filter(RFQSubmission.status.in_(["Under Review", "Contacted", "Quotation Sent", "Negotiation"])).count()
    converted = db.query(RFQSubmission).filter(RFQSubmission.status == "Converted").count()
    closed = db.query(RFQSubmission).filter(RFQSubmission.status == "Closed").count()
    high_priority = db.query(RFQSubmission).filter(RFQSubmission.priority.in_(["High", "Urgent"])).count()
    
    total_customers = db.query(Customer).count()
    total_products = db.query(Product).count()
    active_products = db.query(Product).filter(Product.is_active == True).count()
    total_categories = db.query(Category).count()

    # Top requested items
    top_items = (
        db.query(RFQItem.product_name, func.count(RFQItem.id).label("req_count"))
        .group_by(RFQItem.product_name)
        .order_by(desc("req_count"))
        .limit(5)
        .all()
    )

    # Notification counts
    notif_counts = db.query(NotificationRecord.status, func.count(NotificationRecord.id)).group_by(NotificationRecord.status).all()

    return {
        "total_enquiries": total_enquiries,
        "new_enquiries": new_enquiries,
        "in_review_enquiries": in_review,
        "converted_enquiries": converted,
        "closed_enquiries": closed,
        "high_priority": high_priority,
        "total_customers": total_customers,
        "total_products": total_products,
        "active_products": active_products,
        "total_categories": total_categories,
        "top_requested_products": [{"name": t[0], "count": t[1]} for t in top_items],
        "notifications_summary": {st: cnt for st, cnt in notif_counts}
    }

@router.get("/enquiries")
def list_enquiries(
    status: Optional[str] = None,
    priority: Optional[str] = None,
    q: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    query = db.query(RFQSubmission).join(Customer)

    if status and status != "All":
        query = query.filter(RFQSubmission.status == status)
    if priority and priority != "All":
        query = query.filter(RFQSubmission.priority == priority)
    if q:
        search = f"%{q.strip()}%"
        query = query.filter(
            or_(
                RFQSubmission.enquiry_reference.ilike(search),
                Customer.full_name.ilike(search),
                Customer.company_name.ilike(search),
                Customer.business_email.ilike(search),
                Customer.mobile_number.ilike(search),
                RFQSubmission.delivery_city.ilike(search)
            )
        )

    total = query.count()
    offset = (page - 1) * limit
    rfqs = query.order_by(RFQSubmission.created_at.desc()).offset(offset).limit(limit).all()

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "items": [
            {
                "id": r.id,
                "rfq_number": r.enquiry_reference,
                "enquiry_reference": r.enquiry_reference,
                "customer": {
                    "id": r.customer.id,
                    "full_name": r.customer.full_name,
                    "company_name": r.customer.company_name,
                    "business_email": r.customer.business_email,
                    "mobile_number": r.customer.mobile_number,
                },
                "customer_name": r.customer.full_name,
                "company_name": r.customer.company_name,
                "email": r.customer.business_email,
                "phone": r.customer.mobile_number,
                "city": r.delivery_city,
                "state": r.delivery_state,
                "application_notes": r.technical_requirements,
                "status": r.status,
                "priority": r.priority,
                "assigned_to": r.assigned_to,
                "internal_notes": r.internal_notes,
                "created_at": r.created_at.isoformat(),
                "items": [
                    {
                        "id": it.id,
                        "product_id": it.product_id,
                        "product_slug": it.product_slug,
                        "product_name": it.product_name,
                        "model_number": it.model_or_variant,
                        "quantity": it.quantity,
                        "target_specs": it.item_requirements
                    }
                    for it in r.items
                ],
                "notifications": [
                    {
                        "id": n.id,
                        "channel": n.channel,
                        "recipient": n.recipient,
                        "status": n.status,
                        "provider_message_id": n.provider_message_id,
                        "error": n.error_summary,
                        "created_at": n.created_at.isoformat() if n.created_at else None,
                        "sent_at": n.sent_at.isoformat() if n.sent_at else None
                    }
                    for n in r.notifications
                ]
            }
            for r in rfqs
        ]
    }

@router.patch("/enquiries/{enquiry_id}")
def update_enquiry_status(
    enquiry_id: int,
    body: RFQStatusUpdate,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    rfq = db.query(RFQSubmission).filter(RFQSubmission.id == enquiry_id).first()
    if not rfq:
        raise HTTPException(status_code=404, detail="Quotation enquiry record not found")

    if body.status is not None:
        rfq.status = body.status
    if body.priority is not None:
        rfq.priority = body.priority
    if body.assigned_to is not None:
        rfq.assigned_to = body.assigned_to
    if body.internal_notes is not None:
        rfq.internal_notes = body.internal_notes

    db.commit()
    db.refresh(rfq)

    return {
        "success": True,
        "id": rfq.id,
        "enquiry_reference": rfq.enquiry_reference,
        "status": rfq.status,
        "priority": rfq.priority,
        "assigned_to": rfq.assigned_to,
        "internal_notes": rfq.internal_notes
    }

class RetryEmailRequest(BaseModel):
    target: str = "customer"

@router.post("/enquiries/{enquiry_id}/retry-email")
def retry_enquiry_email(
    enquiry_id: int,
    body: RetryEmailRequest = RetryEmailRequest(target="customer"),
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """
    Authenticated staff action to retry customer acknowledgement or sales alert email.
    Uses existing notification records and prevents duplicate sends if status is already 'sent'.
    """
    try:
        result = retry_notification(rfq_id=enquiry_id, target=body.target, db=db)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Retry email execution error: {str(e)}")

@router.post("/enquiries/{enquiry_id}/retry-sms")
def retry_enquiry_sms(
    enquiry_id: int,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """
    Authenticated staff action to retry SMS notification for a customer enquiry.
    Prevents duplicate sends if SMS is already 'sent'.
    """
    try:
        result = retry_sms_notification(rfq_id=enquiry_id, db=db)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Retry SMS execution error: {str(e)}")

@router.post("/enquiries/{enquiry_id}/retry-whatsapp")
def retry_enquiry_whatsapp(
    enquiry_id: int,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """
    Authenticated staff action to retry Meta WhatsApp notification for a customer enquiry.
    Prevents duplicate sends if WhatsApp is already 'accepted', 'delivered', or 'read'.
    """
    try:
        result = retry_whatsapp_notification(rfq_id=enquiry_id, db=db)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Retry WhatsApp execution error: {str(e)}")

def sanitize_csv_cell(value: any) -> str:
    """
    Prevents CSV Formula Injection (CWE-1236 / OWASP guidance).
    Neutralizes values beginning with '=', '+', '-', '@', tab ('\\t'),
    carriage return ('\\r'), newline ('\\n'), or '%' by prepending a single quote (').
    Leading whitespace is inspected so formulas disguised as '  =SUM(...)' are caught.
    """
    if value is None:
        return ""
    s = str(value)
    stripped = s.lstrip(" ")
    if stripped and stripped[0] in ('=', '+', '-', '@', '\t', '\r', '\n', '%'):
        return f"'{s}"
    return s

@router.get("/export-enquiries")
def export_enquiries_csv(
    mode: str = Query("itemized", description="Export mode: 'itemized' (default) or 'summary'"),
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """
    Secure CSV export for authorized staff.
    Protected strictly by bearer token authentication.
    Applies formula injection protection to all user-controlled text cells.
    Defaults to itemized rows preserving all individual product models, quantities, and item-level specifications.
    """
    rfqs = db.query(RFQSubmission).join(Customer).order_by(RFQSubmission.created_at.desc()).all()
    output = io.StringIO()
    writer = csv.writer(output)

    if mode == "summary":
        writer.writerow([
            "RFQ Reference", "Submission Date", "Customer Name", "Company", "Email", "Phone",
            "Delivery City", "Delivery State", "Status", "Priority", "Assigned To",
            "Total Items", "Machinery Inquired (Detailed)", "Overall Technical Requirements", "Internal Staff Notes"
        ])

        for r in rfqs:
            item_parts = []
            for idx, it in enumerate(r.items, 1):
                desc_part = f"[{idx}] {it.product_name}"
                if it.model_or_variant:
                    desc_part += f" (Model: {it.model_or_variant})"
                desc_part += f" - Qty: {it.quantity}"
                if it.item_requirements:
                    desc_part += f" - Reqs: {it.item_requirements}"
                item_parts.append(desc_part)
            machinery_inquired = " | ".join(item_parts) if item_parts else "None specified"

            row = [
                sanitize_csv_cell(r.enquiry_reference),
                sanitize_csv_cell(r.created_at.strftime("%Y-%m-%d %H:%M")),
                sanitize_csv_cell(r.customer.full_name),
                sanitize_csv_cell(r.customer.company_name or ""),
                sanitize_csv_cell(r.customer.business_email),
                sanitize_csv_cell(r.customer.mobile_number),
                sanitize_csv_cell(r.delivery_city or ""),
                sanitize_csv_cell(r.delivery_state or ""),
                sanitize_csv_cell(r.status),
                sanitize_csv_cell(r.priority),
                sanitize_csv_cell(r.assigned_to or ""),
                sanitize_csv_cell(len(r.items)),
                sanitize_csv_cell(machinery_inquired),
                sanitize_csv_cell(r.technical_requirements or ""),
                sanitize_csv_cell(r.internal_notes or "")
            ]
            writer.writerow(row)

    else:
        # Default: itemized mode (1 row per product item, preserving complete details)
        writer.writerow([
            "RFQ Reference", "Submission Date", "Customer Name", "Company", "Email", "Phone",
            "Delivery City", "Delivery State", "Status", "Priority", "Assigned To",
            "Item #", "Product Name", "Model / Variant", "Quantity",
            "Item Technical Requirements", "Overall Technical Requirements", "Internal Staff Notes"
        ])

        for r in rfqs:
            base_info = [
                sanitize_csv_cell(r.enquiry_reference),
                sanitize_csv_cell(r.created_at.strftime("%Y-%m-%d %H:%M")),
                sanitize_csv_cell(r.customer.full_name),
                sanitize_csv_cell(r.customer.company_name or ""),
                sanitize_csv_cell(r.customer.business_email),
                sanitize_csv_cell(r.customer.mobile_number),
                sanitize_csv_cell(r.delivery_city or ""),
                sanitize_csv_cell(r.delivery_state or ""),
                sanitize_csv_cell(r.status),
                sanitize_csv_cell(r.priority),
                sanitize_csv_cell(r.assigned_to or "")
            ]
            overall_reqs = sanitize_csv_cell(r.technical_requirements or "")
            internal_notes = sanitize_csv_cell(r.internal_notes or "")

            if r.items:
                for idx, it in enumerate(r.items, 1):
                    item_row = base_info + [
                        sanitize_csv_cell(f"{idx} of {len(r.items)}"),
                        sanitize_csv_cell(it.product_name),
                        sanitize_csv_cell(it.model_or_variant or ""),
                        sanitize_csv_cell(it.quantity),
                        sanitize_csv_cell(it.item_requirements or ""),
                        overall_reqs,
                        internal_notes
                    ]
                    writer.writerow(item_row)
            else:
                # Enquiry with no specific items attached
                empty_item_row = base_info + [
                    "", "", "", "", "",
                    overall_reqs,
                    internal_notes
                ]
                writer.writerow(empty_item_row)

    csv_data = output.getvalue()
    filename = f"hsmle_rfq_{mode}_export.csv"
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@router.post("/backup-db")
def trigger_database_backup(
    admin: AdminUser = Depends(get_current_admin)
):
    """
    Executes a safe SQLite hot backup using sqlite3.backup().
    Strictly restricted to admin role.
    """
    if admin.role != "admin":
        raise HTTPException(status_code=403, detail="Super-admin privilege required for database backup")
    
    try:
        from backend.config import settings
        from scripts.backup_db import perform_hot_backup
        db_path = settings.sqlite_db_path
        if db_path is None:
            raise HTTPException(
                status_code=400,
                detail="Manual SQLite hot backup is only applicable to file-based SQLite databases. Managed PostgreSQL (Neon) backups are handled via Point-in-Time Recovery (PITR)."
            )
        res = perform_hot_backup(source_db_path=db_path, backup_dir=settings.backup_dir)
        return {
            "success": True,
            "message": "SQLite hot backup completed successfully",
            "filename": res["filename"],
            "size_bytes": res["size_bytes"],
            "timestamp": res["timestamp"],
            "integrity": res["integrity"]
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Database backup failed: {str(exc)}")

@router.get("/backups")
def get_backups_list(
    admin: AdminUser = Depends(get_current_admin)
):
    """
    Lists available verified database backups with size and creation timestamps.
    Strictly restricted to admin role.
    """
    if admin.role != "admin":
        raise HTTPException(status_code=403, detail="Super-admin privilege required to inspect backups")
    
    from backend.config import settings
    if settings.sqlite_db_path is None:
        return {
            "total": 0,
            "backups": [],
            "storage_mode": "managed_postgresql",
            "message": "Backups are managed automatically via Neon PostgreSQL Point-in-Time Recovery (PITR)."
        }
    from scripts.backup_db import list_backups
    backups = list_backups(backup_dir=settings.backup_dir)
    return {
        "total": len(backups),
        "backups": backups
    }


@router.patch("/products/{product_id}")
def update_product(
    product_id: int,
    body: ProductUpdate,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")

    if body.name is not None:
        prod.name = body.name
    if body.model_number is not None:
        prod.model_number = body.model_number
    if body.category_slug is not None:
        prod.category_slug = body.category_slug
    if body.short_description is not None:
        prod.short_description = body.short_description
    if body.price is not None:
        prod.price = body.price
    if body.price_approved is not None:
        prod.price_approved = body.price_approved
    if body.is_featured is not None:
        prod.is_featured = body.is_featured
    if body.is_active is not None:
        prod.is_active = body.is_active
    if body.specs is not None:
        prod.specs = [s.dict() for s in body.specs]

    db.commit()
    db.refresh(prod)
    return {"success": True, "id": prod.id, "name": prod.name, "is_featured": prod.is_featured}
