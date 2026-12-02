import datetime
import smtplib
import urllib.request
import urllib.error
import json
import logging
import html
import re
import base64
from pathlib import Path
from typing import Optional
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.application import MIMEApplication
from email.utils import formataddr
from sqlalchemy.orm import Session

from backend.config import settings, company_config, BASE_DIR
from backend.models import RFQSubmission, NotificationRecord

logger = logging.getLogger("notifications")

_AUDIT_V2_CACHE: Optional[tuple[dict[int, dict], dict[str, dict]]] = None


def _get_audit_v2_records() -> tuple[dict[int, dict], dict[str, dict]]:
    """
    Loads and caches the verified brochure-to-product mapping from reports/brochure_matching_audit_v2.json.
    Returns (by_id, by_slug) lookup dictionaries.
    """
    global _AUDIT_V2_CACHE
    if _AUDIT_V2_CACHE is not None:
        return _AUDIT_V2_CACHE

    by_id: dict[int, dict] = {}
    by_slug: dict[str, dict] = {}
    audit_path = BASE_DIR / "reports" / "brochure_matching_audit_v2.json"
    if not audit_path.exists():
        alt_path = Path("reports/brochure_matching_audit_v2.json")
        if alt_path.exists():
            audit_path = alt_path

    if audit_path.exists():
        try:
            with open(audit_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            records = data.get("records", [])
            for r in records:
                db_id = r.get("db_id")
                db_slug = r.get("db_slug")
                if db_id is not None:
                    by_id[int(db_id)] = r
                if db_slug:
                    by_slug[str(db_slug).strip().lower()] = r
            logger.info(f"Loaded {len(records)} verified brochure mappings from {audit_path}")
        except Exception as e:
            logger.error(f"Error loading brochure matching audit v2 from {audit_path}: {e}")
    else:
        logger.warning(f"Brochure matching audit v2 file not found at {audit_path}")

    _AUDIT_V2_CACHE = (by_id, by_slug)
    return _AUDIT_V2_CACHE


def _build_safe_attachment_filename(product_name: str, model_number: Optional[str] = None) -> str:
    """
    Builds a clean, browser- and client-safe PDF filename for email attachments.
    Format: HSMLE-{MachineName}-{Model}-Brochure.pdf
    """
    base = (product_name or "Machine").strip()
    if model_number and model_number.strip().lower() not in base.lower():
        base = f"{base}-{model_number.strip()}"
    safe = re.sub(r"[^A-Za-z0-9._-]+", "-", base).strip("-")
    if len(safe) > 80:
        safe = safe[:80].rstrip("-")
    return f"HSMLE-{safe}-Brochure.pdf"


def _resolve_rfq_brochures(
    rfq: RFQSubmission,
    db: Session,
    max_bytes: int = 15 * 1024 * 1024
) -> tuple[list[dict], list[dict]]:
    """
    Identifies and retrieves verified machine brochure PDFs for products included in an RFQ.
    Uses reports/brochure_matching_audit_v2.json as the single source of truth.
    Deduplicates products so that repeated line items attach the PDF only once.
    Enforces a cumulative attachment size limit of 15MB, generating fallback links for overflow.
    Returns (attachments, fallback_links).
    """
    if not rfq.items:
        return [], []

    by_id, by_slug = _get_audit_v2_records()
    if not by_id and not by_slug:
        return [], []

    seen_product_ids = set()
    seen_slugs = set()
    attachments: list[dict] = []
    fallback_links: list[dict] = []
    current_total_bytes = 0

    for item in rfq.items:
        prod_id = item.product_id
        prod_slug = (item.product_slug or "").strip().lower()

        # Deduplication check: do not process the same product multiple times
        if prod_id and prod_id in seen_product_ids:
            continue
        if prod_slug and prod_slug in seen_slugs:
            continue

        if prod_id:
            seen_product_ids.add(prod_id)
        if prod_slug:
            seen_slugs.add(prod_slug)

        # 1. Match against verified audit v2 mapping (product ID first, fallback to slug)
        record = None
        if prod_id and prod_id in by_id:
            record = by_id[prod_id]
        elif prod_slug and prod_slug in by_slug:
            record = by_slug[prod_slug]

        if not record:
            # Machine does not have a corresponding brochure in the 96 verified brochures; skip safely
            continue

        # 2. Locate PDF file on disk
        target_slug = record.get("db_slug") or prod_slug
        pdf_filename = record.get("pdf_filename", "")

        candidate_paths = [
            settings.DOCUMENTS_DIR / f"{target_slug}.pdf",
            BASE_DIR / "frontend" / "public" / "brochures" / f"{target_slug}-brochure.pdf",
            BASE_DIR / "product-research" / "MACHINE_AUTHENTIC_INFO" / "brochure_pdf" / pdf_filename,
        ]

        found_path: Optional[Path] = None
        for p in candidate_paths:
            if p and p.exists() and p.is_file() and p.stat().st_size > 500:
                found_path = p
                break

        if not found_path:
            logger.warning(f"Brochure PDF for '{target_slug}' ({record.get('db_name')}) not found on disk.")
            continue

        # 3. Read and validate PDF magic bytes
        try:
            pdf_bytes = found_path.read_bytes()
            if not pdf_bytes.startswith(b"%PDF-"):
                logger.warning(f"File {found_path} does not start with valid PDF magic bytes. Skipping attachment.")
                continue
        except Exception as e:
            logger.error(f"Error reading brochure file {found_path}: {e}")
            continue

        file_size = len(pdf_bytes)
        display_name = record.get("db_name") or item.product_name or "Machine"
        display_model = record.get("db_model") or item.model_or_variant or ""
        attachment_filename = _build_safe_attachment_filename(display_name, display_model)

        # 4. Enforce 15 MB cumulative size limit
        if current_total_bytes + file_size <= max_bytes:
            attachments.append({
                "filename": attachment_filename,
                "data": pdf_bytes,
                "product_name": display_name,
                "model": display_model,
                "slug": target_slug,
                "size": file_size
            })
            current_total_bytes += file_size
            logger.info(f"Attached brochure '{attachment_filename}' ({file_size} bytes) for product '{target_slug}'")
        else:
            # Overflow fallback link
            base_domain = company_config.PRIMARY_DOMAIN.rstrip("/")
            download_url = f"{base_domain}/brochures/{target_slug}-brochure.pdf"
            fallback_links.append({
                "product_name": display_name,
                "model": display_model,
                "slug": target_slug,
                "url": download_url,
                "size_mb": round(file_size / (1024 * 1024), 2)
            })
            logger.warning(f"Brochure '{attachment_filename}' ({file_size} bytes) exceeded 15MB limit. Added fallback download link.")

    return attachments, fallback_links


def send_rfq_notifications(rfq: RFQSubmission, db: Session) -> list[NotificationRecord]:
    """
    Dispatches notifications across Email, WhatsApp, and SMS channels.
    Persists delivery records in NotificationRecord table.
    Ensures that any external notification error is safely trapped without disrupting RFQ persistence.
    """
    records = []

    # 1. AUTOMATIC CUSTOMER ACKNOWLEDGEMENT EMAIL (Primary Automated Dispatch)
    if rfq.customer and rfq.customer.business_email:
        try:
            cust_attachments, fallback_links = [], []
            try:
                cust_attachments, fallback_links = _resolve_rfq_brochures(rfq=rfq, db=db)
            except Exception as be:
                logger.error(f"Error resolving RFQ brochures: {be}")

            cust_record = _handle_email_dispatch(
                rfq=rfq,
                recipient=rfq.customer.business_email,
                is_sales_alert=False,
                db=db,
                attachments=cust_attachments,
                fallback_links=fallback_links
            )
            records.append(cust_record)
        except Exception as e:
            logger.error(f"Error handling customer acknowledgement email for {rfq.customer.business_email}: {e}")

    # 2. INTERNAL SALES DESK NOTIFICATION EMAIL
    try:
        sales_recipient = settings.RFQ_NOTIFICATION_EMAIL or company_config.SALES_EMAIL or company_config.OFFICIAL_EMAIL
        sales_record = _handle_email_dispatch(
            rfq=rfq,
            recipient=sales_recipient,
            is_sales_alert=True,
            db=db
        )
        records.append(sales_record)
    except Exception as e:
        logger.error(f"Error handling sales desk email notification: {e}")

    # 2. WHATSAPP NOTIFICATION
    try:
        wa_record = _handle_whatsapp_dispatch(rfq=rfq, db=db)
        records.append(wa_record)
    except Exception as e:
        logger.error(f"Error handling WhatsApp notification: {e}")

    # 3. SMS NOTIFICATION
    try:
        sms_record = _handle_sms_dispatch(rfq=rfq, db=db)
        records.append(sms_record)
    except Exception as e:
        logger.error(f"Error handling SMS notification: {e}")

    db.commit()
    return records


def _record_email_result(
    db: Session,
    existing_record: Optional[NotificationRecord],
    rfq_id: int,
    channel: str,
    recipient: str,
    status: str,
    provider_message_id: Optional[str],
    error_summary: Optional[str],
    created_at: datetime.datetime,
    sent_at: Optional[datetime.datetime]
) -> NotificationRecord:
    """
    Saves or updates a NotificationRecord in place.
    If an existing record is provided, it updates its status and details without inserting duplicate rows.
    """
    if existing_record:
        existing_record.status = status
        existing_record.provider_message_id = provider_message_id
        existing_record.error_summary = error_summary
        if sent_at is not None:
            existing_record.sent_at = sent_at
        return existing_record
    else:
        rec = NotificationRecord(
            rfq_id=rfq_id,
            channel=channel,
            recipient=recipient,
            status=status,
            provider_message_id=provider_message_id,
            error_summary=error_summary,
            created_at=created_at,
            sent_at=sent_at
        )
        db.add(rec)
        return rec


def _handle_email_dispatch(
    rfq: RFQSubmission,
    recipient: str,
    is_sales_alert: bool,
    db: Session,
    existing_record: Optional[NotificationRecord] = None,
    attachments: Optional[list[dict]] = None,
    fallback_links: Optional[list[dict]] = None
) -> NotificationRecord:
    now = datetime.datetime.utcnow()
    channel = "email"

    # Find existing record if not explicitly passed
    if existing_record is None:
        existing_record = db.query(NotificationRecord).filter(
            NotificationRecord.rfq_id == rfq.id,
            NotificationRecord.channel == channel,
            NotificationRecord.recipient == recipient
        ).order_by(NotificationRecord.id.desc()).first()

    # Avoid duplicate delivery if request is retried and email has already been sent
    if existing_record and existing_record.status == "sent":
        logger.info(f"Email already successfully sent to {recipient} for RFQ {rfq.enquiry_reference}. Skipping duplicate.")
        return existing_record

    # Extract customer and machinery information
    customer_name = (rfq.customer.full_name or "Valued Client") if rfq.customer else "Valued Client"
    company_name = (rfq.customer.company_name or "Independent Purchaser") if (rfq.customer and rfq.customer.company_name) else "Independent Purchaser"
    phone_number = (rfq.customer.mobile_number or "Not provided") if rfq.customer else "Not provided"
    delivery_city = rfq.delivery_city or "Not specified"
    delivery_state = rfq.delivery_state or ""
    tech_notes = rfq.technical_requirements or "Standard factory specifications"

    # Plain-text items summary
    items_plain = "\n".join([
        f"  • {item.product_name} (Qty: {item.quantity})" + (f" [Model: {item.model_or_variant}]" if item.model_or_variant else "") + (f"\n    Target specs: {item.item_requirements}" if item.item_requirements else "")
        for item in rfq.items
    ])

    # HTML-escaped content to prevent injection
    esc_customer = html.escape(customer_name)
    esc_company = html.escape(company_name)
    esc_phone = html.escape(phone_number)
    esc_city = html.escape(delivery_city)
    esc_state = html.escape(delivery_state)
    esc_notes = html.escape(tech_notes)
    esc_ref = html.escape(rfq.enquiry_reference)

    # HTML table rows for requested items
    items_html_rows = "".join([
        f"""
        <tr style="border-bottom: 1px solid #E5E5E5;">
          <td style="padding: 10px 12px; font-weight: 600; color: #171717;">
            {html.escape(item.product_name)}
            {f'<div style="font-size: 11px; color: #525252; font-weight: normal; margin-top: 2px;">Model: {html.escape(item.model_or_variant)}</div>' if item.model_or_variant else ''}
            {f'<div style="font-size: 11px; color: #737373; font-style: italic; margin-top: 2px;">Specs: {html.escape(item.item_requirements)}</div>' if item.item_requirements else ''}
          </td>
          <td style="padding: 10px 12px; text-align: center; font-weight: 600; color: #171717;">
            {item.quantity}
          </td>
        </tr>
        """
        for item in rfq.items
    ])

    if is_sales_alert:
        subject = f"[New RFQ] {rfq.enquiry_reference} - {customer_name} ({company_name})"
        
        body_text = f"""
NEW COMMERCIAL QUOTATION REQUEST RECEIVED
==========================================
Reference ID : {rfq.enquiry_reference}
Customer     : {customer_name}
Company      : {company_name}
Email        : {recipient}
Phone        : {phone_number}
Delivery City: {delivery_city}, {delivery_state}
Received At  : {now.strftime('%Y-%m-%d %H:%M:%S UTC')}

MACHINERY INQUIRED:
{items_plain}

TECHNICAL REQUIREMENTS / APPLICATION:
{tech_notes}

View lead in Staff Admin: http://127.0.0.1:5173/admin
        """.strip()

        body_html = f"""
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin: 0; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F5F5F5; color: #171717;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 640px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E5E5E5; border-radius: 6px; overflow: hidden;">
    <tr>
      <td style="background-color: #171717; padding: 18px 24px; color: #FFFFFF;">
        <h1 style="margin: 0; font-size: 16px; font-weight: 700; letter-spacing: 0.5px;">HSMLE INDIA</h1>
        <p style="margin: 3px 0 0; font-size: 11px; color: #A3A3A3; text-transform: uppercase;">New Quotation Enquiry Alert &bull; {company_config.LEGAL_STATUS}</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 24px;">
        <div style="background-color: #F5F5F5; border-left: 4px solid #171717; padding: 12px 16px; margin-bottom: 20px;">
          <div style="font-size: 11px; color: #525252; text-transform: uppercase; font-weight: bold;">Enquiry Reference</div>
          <div style="font-size: 18px; font-weight: 800; font-family: monospace; color: #171717;">{esc_ref}</div>
        </div>

        <table width="100%" style="font-size: 13px; margin-bottom: 20px;" cellpadding="6" cellspacing="0">
          <tr><td width="28%" style="color: #525252; font-weight: 600;">Customer Name:</td><td style="color: #171717;">{esc_customer}</td></tr>
          <tr><td style="color: #525252; font-weight: 600;">Company:</td><td style="color: #171717;">{esc_company}</td></tr>
          <tr><td style="color: #525252; font-weight: 600;">Email:</td><td style="color: #171717;"><a href="mailto:{html.escape(recipient)}">{html.escape(recipient)}</a></td></tr>
          <tr><td style="color: #525252; font-weight: 600;">Phone:</td><td style="color: #171717;"><a href="tel:{esc_phone}">{esc_phone}</a></td></tr>
          <tr><td style="color: #525252; font-weight: 600;">Destination:</td><td style="color: #171717;">{esc_city}, {esc_state}</td></tr>
        </table>

        <h3 style="font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #E5E5E5; padding-bottom: 6px; margin: 20px 0 10px;">Requested Machinery</h3>
        <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 13px; border: 1px solid #E5E5E5; border-radius: 4px; margin-bottom: 20px;">
          <thead>
            <tr style="background-color: #F5F5F5; border-bottom: 1px solid #E5E5E5; font-size: 11px; text-transform: uppercase;">
              <th style="padding: 8px 12px; text-align: left; color: #525252;">Instrument</th>
              <th style="padding: 8px 12px; text-align: center; width: 60px; color: #525252;">Qty</th>
            </tr>
          </thead>
          <tbody>{items_html_rows}</tbody>
        </table>

        <div style="font-size: 12px; color: #525252; margin-bottom: 20px;">
          <strong>Technical / Application Notes:</strong>
          <p style="margin: 4px 0 0; background: #FAFAFA; border: 1px solid #E5E5E5; padding: 10px; border-radius: 4px; color: #171717;">{esc_notes}</p>
        </div>

        <div style="text-align: center; padding-top: 10px;">
          <a href="http://127.0.0.1:5173/admin" style="display: inline-block; background-color: #171717; color: #FFFFFF; font-size: 12px; font-weight: 600; text-decoration: none; padding: 10px 20px; border-radius: 4px;">Open Staff Portal</a>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>
        """.strip()

    else:
        # Customer Thank-You Acknowledgement Email
        subject = "RFQ Received – HSMLE INDIA Corporation"

        # Dynamic customer or company display name with safe fallback
        if rfq.customer:
            c_full = (rfq.customer.full_name or "").strip()
            c_comp = (rfq.customer.company_name or "").strip()
            if c_full and c_comp:
                customer_or_company_name = f"{c_full} ({c_comp})"
            elif c_full:
                customer_or_company_name = c_full
            elif c_comp:
                customer_or_company_name = c_comp
            else:
                customer_or_company_name = "Valued Customer"
        else:
            customer_or_company_name = "Valued Customer"

        esc_display_name = html.escape(customer_or_company_name)

        brochure_sentence = "Please find attached the brochure(s) for the machine(s) included in your enquiry."
        brochures_text_block = ""
        brochures_html_block = ""

        if attachments:
            brochures_text_block = f"\n\n{brochure_sentence}"
            brochures_html_block = f"""
        <p style="font-size: 13px; color: #171717; font-weight: 500; margin: 0 0 20px; line-height: 1.6;">
          {brochure_sentence}
        </p>
            """.strip()

        if fallback_links:
            fallback_items_text = "\n".join([
                f"  • {item['product_name']}" + (f" ({item['model']})" if item['model'] else "") + f": {item['url']} ({item['size_mb']} MB)"
                for item in fallback_links
            ])
            fallback_text = (
                "\n\nDue to attachment size limits, the following brochure(s) can be downloaded directly:\n"
                + fallback_items_text
            )
            brochures_text_block += fallback_text

            fallback_items_html = "".join([
                f"""<li style="margin-bottom: 6px;">
                  <strong>{html.escape(item['product_name'])}</strong>{f" ({html.escape(item['model'])})" if item['model'] else ''}:
                  <a href="{html.escape(item['url'])}" style="color: #171717; text-decoration: underline;">Download PDF ({item['size_mb']} MB)</a>
                </li>"""
                for item in fallback_links
            ])
            fallback_html = f"""
        <div style="background-color: #FAFAFA; border: 1px solid #E5E5E5; padding: 12px 16px; margin-bottom: 20px; border-radius: 4px; font-size: 12px; color: #525252;">
          <div style="font-weight: 600; color: #171717; margin-bottom: 6px;">Additional Machine Documentation:</div>
          <p style="margin: 0 0 8px;">Due to email attachment size constraints, additional brochures are available for immediate download:</p>
          <ul style="margin: 0; padding-left: 18px; color: #171717;">
            {fallback_items_html}
          </ul>
        </div>
            """.strip()
            if brochures_html_block:
                brochures_html_block += f"\n{fallback_html}"
            else:
                brochures_html_block = fallback_html

        body_text = f"""Hello {customer_or_company_name},

Thank you for contacting HSMLE INDIA Corporation. We have received your quotation request.

Reference: {rfq.enquiry_reference}

Our technical sales team will review your requirements and contact you regarding the quotation.{brochures_text_block}

Regards,
HSMLE INDIA Corporation""".strip()

        body_html = f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>RFQ Received – HSMLE INDIA Corporation</title>
</head>
<body style="margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F5F5F5; color: #171717; line-height: 1.5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 620px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E5E5E5; border-radius: 6px; overflow: hidden;">
    
    <!-- Header -->
    <tr>
      <td style="background-color: #171717; padding: 22px 28px; text-align: left; color: #FFFFFF;">
        <div style="font-size: 18px; font-weight: 800; letter-spacing: 0.5px;">HSMLE INDIA</div>
        <div style="font-size: 11px; color: #A3A3A3; letter-spacing: 0.3px; margin-top: 3px;">MATERIAL TESTING &amp; METALLOGRAPHY EQUIPMENT</div>
      </td>
    </tr>

    <!-- Certification Sub-banner -->
    <tr>
      <td style="background-color: #FAFAFA; border-bottom: 1px solid #E5E5E5; padding: 8px 28px; font-size: 11px; color: #525252; font-weight: 600;">
        <span>✓ {company_config.LEGAL_STATUS}</span>
        <span style="float: right; color: #737373;">GSTIN: {company_config.GSTIN}</span>
      </td>
    </tr>

    <!-- Body -->
    <tr>
      <td style="padding: 28px;">
        <p style="font-size: 14px; color: #171717; margin: 0 0 16px;">
          Hello <strong>{esc_display_name}</strong>,
        </p>

        <p style="font-size: 13px; color: #525252; margin: 0 0 18px; line-height: 1.6;">
          Thank you for contacting HSMLE INDIA Corporation. We have received your quotation request.
        </p>

        <!-- Reference Callout -->
        <div style="background-color: #F5F5F5; border: 1px solid #E5E5E5; border-left: 4px solid #171717; padding: 14px 18px; margin-bottom: 20px; border-radius: 4px;">
          <div style="font-size: 11px; text-transform: uppercase; font-weight: 700; color: #525252; letter-spacing: 0.5px;">Reference</div>
          <div style="font-size: 20px; font-weight: 800; font-family: 'Courier New', Courier, monospace; color: #171717; margin-top: 4px;">{esc_ref}</div>
          <div style="font-size: 11px; color: #737373; margin-top: 4px;">Please quote this reference ID for all correspondence regarding this request.</div>
        </div>

        <p style="font-size: 13px; color: #525252; margin: 0 0 20px; line-height: 1.6;">
          Our technical sales team will review your requirements and contact you regarding the quotation.
        </p>

        {brochures_html_block}

        <!-- Inquired Machinery -->
        <h3 style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #171717; margin: 0 0 8px;">Requested Instruments</h3>
        <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 12px; border: 1px solid #E5E5E5; border-radius: 4px; margin-bottom: 24px; border-collapse: collapse;">
          <thead>
            <tr style="background-color: #F5F5F5; font-size: 11px; text-transform: uppercase; color: #525252; border-bottom: 1px solid #E5E5E5;">
              <th style="padding: 10px 12px; text-align: left;">Equipment / Model</th>
              <th style="padding: 10px 12px; text-align: center; width: 60px;">Qty</th>
            </tr>
          </thead>
          <tbody>
            {items_html_rows}
          </tbody>
        </table>

        <!-- Contact & Works Details -->
        <div style="border-top: 1px solid #E5E5E5; padding-top: 18px; font-size: 12px; color: #525252;">
          <p style="margin: 0; color: #171717;">Regards,<br><strong>HSMLE INDIA Corporation</strong></p>
          <p style="margin: 4px 0 14px; font-size: 11px; color: #737373;">{company_config.LEGAL_STATUS} &bull; GSTIN: {company_config.GSTIN}</p>
          
          <table width="100%" style="font-size: 12px; color: #525252;" cellpadding="2" cellspacing="0">
            <tr><td width="30%" style="font-weight: 600;">Direct Helpline:</td><td><a href="tel:{company_config.PRIMARY_PHONE}" style="color: #171717; font-weight: 700; text-decoration: none;">{company_config.PRIMARY_PHONE}</a></td></tr>
            <tr><td style="font-weight: 600;">Office Landline:</td><td>{company_config.LANDLINE_PHONE}</td></tr>
            <tr><td style="font-weight: 600;">Sales Desk Email:</td><td><a href="mailto:{company_config.SALES_EMAIL}" style="color: #171717; text-decoration: underline;">{company_config.SALES_EMAIL}</a></td></tr>
            <tr><td style="font-weight: 600;">Works &amp; Factory:</td><td>{company_config.FACTORY_ADDRESS}</td></tr>
            <tr><td style="font-weight: 600;">Registered Office:</td><td>{company_config.OFFICE_ADDRESS}</td></tr>
          </table>
        </div>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="background-color: #F5F5F5; border-top: 1px solid #E5E5E5; padding: 14px 28px; text-align: center; font-size: 11px; color: #737373;">
        <div>&copy; {company_config.FOUNDED_YEAR}&ndash;{now.year} {company_config.COMPANY_NAME}. All rights reserved.</div>
        <div style="margin-top: 3px;">Official Portal: <a href="{company_config.PRIMARY_DOMAIN}" style="color: #171717; text-decoration: underline;">{company_config.PRIMARY_DOMAIN}</a></div>
      </td>
    </tr>
  </table>
</body>
</html>
        """.strip()

    # Route dispatch to configured provider (Google Apps Script, Brevo, SendGrid, or SMTP)
    provider = settings.EMAIL_PROVIDER.lower()

    if provider in ("google_apps_script", "gas", "mailapp"):
        return _dispatch_google_apps_script(
            rfq=rfq,
            recipient=recipient,
            customer_name=customer_name,
            is_sales_alert=is_sales_alert,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    elif provider == "brevo":
        return _dispatch_brevo(
            rfq=rfq,
            recipient=recipient,
            customer_name=customer_name,
            is_sales_alert=is_sales_alert,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    elif provider == "sendgrid":
        return _dispatch_sendgrid(
            rfq=rfq,
            recipient=recipient,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    elif provider == "smtp":
        return _dispatch_smtp(
            rfq=rfq,
            recipient=recipient,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    # Automatic fallback: if credentials are configured for any active provider, use it immediately
    elif settings.GOOGLE_APPS_SCRIPT_URL and settings.GOOGLE_APPS_SCRIPT_SECRET:
        return _dispatch_google_apps_script(
            rfq=rfq,
            recipient=recipient,
            customer_name=customer_name,
            is_sales_alert=is_sales_alert,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    elif settings.BREVO_API_KEY:
        return _dispatch_brevo(
            rfq=rfq,
            recipient=recipient,
            customer_name=customer_name,
            is_sales_alert=is_sales_alert,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    elif settings.SENDGRID_API_KEY:
        return _dispatch_sendgrid(
            rfq=rfq,
            recipient=recipient,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    elif settings.SMTP_ENABLED and settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
        return _dispatch_smtp(
            rfq=rfq,
            recipient=recipient,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    elif provider == "brevo":
        return _dispatch_brevo(
            rfq=rfq,
            recipient=recipient,
            customer_name=customer_name,
            is_sales_alert=is_sales_alert,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    elif provider == "sendgrid":
        return _dispatch_sendgrid(
            rfq=rfq,
            recipient=recipient,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    elif provider == "smtp":
        return _dispatch_smtp(
            rfq=rfq,
            recipient=recipient,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )
    else:
        # Default configured provider (Google Apps Script) awaiting credentials
        return _dispatch_google_apps_script(
            rfq=rfq,
            recipient=recipient,
            customer_name=customer_name,
            is_sales_alert=is_sales_alert,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            db=db,
            now=now,
            existing_record=existing_record,
            attachments=attachments
        )


def _dispatch_google_apps_script(
    rfq: RFQSubmission,
    recipient: str,
    customer_name: str,
    is_sales_alert: bool,
    subject: str,
    body_text: str,
    body_html: str,
    db: Session,
    now: datetime.datetime,
    existing_record: Optional[NotificationRecord] = None,
    attachments: Optional[list[dict]] = None
) -> NotificationRecord:
    """
    Dispatches customer acknowledgement or sales notification using Google Apps Script MailApp.
    Ensures that temporary Google service interruptions never roll back or delete saved RFQ data.
    """
    channel = "email"

    url = (settings.GOOGLE_APPS_SCRIPT_URL or "").strip()
    secret = (settings.GOOGLE_APPS_SCRIPT_SECRET or "").strip()

    if secret.startswith("http://") or secret.startswith("https://"):
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="failed",
            provider_message_id=None,
            error_summary="Configuration Error: GOOGLE_APPS_SCRIPT_SECRET is set to an HTTP/HTTPS URL. A 64-character hexadecimal shared secret is expected, not a Web App or project URL.",
            created_at=now,
            sent_at=None
        )

    if not url or not secret or "YOUR_DEPLOYMENT_ID" in url or "YOUR_LONG_RANDOM" in secret:
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="awaiting_credentials",
            provider_message_id=None,
            error_summary="GOOGLE_APPS_SCRIPT_URL or GOOGLE_APPS_SCRIPT_SECRET is not configured with active credentials in .env.",
            created_at=now,
            sent_at=None
        )

    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "HSMLE-Portal-Backend/2.0",
        "X-Shared-Secret": secret,
    }

    idempotency_key = f"rfq-{rfq.enquiry_reference}-{'sales' if is_sales_alert else 'cust'}"

    payload = {
        "shared_secret": secret,
        "secret": secret,
        "HSMLE_SHARED_SECRET": secret,
        "to": recipient,
        "recipient": recipient,
        "customer_name": customer_name,
        "customerName": customer_name,
        "rfq_reference": rfq.enquiry_reference,
        "reference": rfq.enquiry_reference,
        "subject": subject,
        "body": body_text,
        "body_text": body_text,
        "html_body": body_html,
        "body_html": body_html,
        "idempotency_key": idempotency_key,
        "idempotencyKey": idempotency_key,
        "reply_to": company_config.SALES_EMAIL,
        "replyTo": company_config.SALES_EMAIL,
        "sender_name": settings.EMAIL_FROM_NAME,
        "senderName": settings.EMAIL_FROM_NAME,
    }

    if attachments:
        gas_attachments = []
        for att in attachments:
            gas_attachments.append({
                "filename": att["filename"],
                "mimeType": "application/pdf",
                "base64": base64.b64encode(att["data"]).decode("utf-8")
            })
        payload["attachments"] = gas_attachments

    safe_url = url.split("?")[0]
    is_url_valid = settings.is_gas_url_valid
    is_sec_len_valid = settings.is_gas_secret_length_valid
    logger.info(
        f"[GAS-DIAGNOSTIC] URL Valid: {is_url_valid} | "
        f"Secret Configured: {bool(secret)} | Secret Length Valid: {is_sec_len_valid} | "
        f"Target Endpoint: {safe_url} | Recipient: {recipient}"
    )

    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=20) as response:
            status_code = response.status
            final_url = response.geturl().split("?")[0]
            redirect_occurred = (final_url != safe_url)
            content_type = response.headers.get("Content-Type", "unknown")
            body_bytes = response.read()
            body_str = body_bytes.decode("utf-8", errors="ignore").strip()

            msg_id = f"gas-{int(now.timestamp())}-{rfq.enquiry_reference}"
            res_json = {}
            json_parsed = False
            try:
                res_json = json.loads(body_str)
                msg_id = res_json.get("message_id") or res_json.get("messageId") or res_json.get("id") or msg_id
                json_parsed = True
            except Exception:
                pass

            is_accepted = (
                res_json.get("success") is True or
                res_json.get("ok") is True or
                res_json.get("status") in ("accepted", "sent", "already_sent")
            )

            sanitized_body = body_str.replace(secret, "[REDACTED_SECRET]") if secret else body_str
            logger.info(
                f"[GAS-RESPONSE] Recipient: {recipient} | HTTP {status_code} | "
                f"Redirect: {redirect_occurred} (Final URL: {final_url}) | "
                f"Content-Type: {content_type} | JSON parsed: {json_parsed} | "
                f"Accepted: {is_accepted} | Body: {sanitized_body[:300]}"
            )

            if status_code in (200, 201, 202) and is_accepted:
                logger.info(f"Google Apps Script email accepted for delivery to {recipient} (ID: {msg_id})")
                return _record_email_result(
                    db=db,
                    existing_record=existing_record,
                    rfq_id=rfq.id,
                    channel=channel,
                    recipient=recipient,
                    status="sent",
                    provider_message_id=msg_id,
                    error_summary=None,
                    created_at=now,
                    sent_at=now
                )
            else:
                if "<html" in body_str.lower() or "accounts.google.com" in body_str:
                    err_detail = "Google Apps Script returned an HTML login page. Check that Web App deployment 'Who has access' is set to 'Anyone'."
                else:
                    err_detail = res_json.get("error") or res_json.get("message") or f"Google Apps Script returned unexpected response (status {status_code}): {body_str[:250]}"
                sanitized_err_detail = err_detail.replace(secret, "[REDACTED_SECRET]") if secret else err_detail
                logger.error(f"Google Apps Script delivery error for {recipient}: {sanitized_err_detail}")
                return _record_email_result(
                    db=db,
                    existing_record=existing_record,
                    rfq_id=rfq.id,
                    channel=channel,
                    recipient=recipient,
                    status="failed",
                    provider_message_id=None,
                    error_summary=sanitized_err_detail[:350],
                    created_at=now,
                    sent_at=None
                )

    except urllib.error.HTTPError as e:
        logger.warning(f"[GAS-HTTP-ERROR] Recipient: {recipient} | Code: {e.code} | Location: {e.headers.get('Location') if e.headers else None}")
        # Check if HTTPError is a redirect with a Location header (e.g. 302, 307)
        if e.code in (301, 302, 303, 307, 308) and e.headers and e.headers.get("Location"):
            redirect_url = e.headers.get("Location")
            try:
                with urllib.request.urlopen(redirect_url, timeout=20) as red_resp:
                    red_bytes = red_resp.read()
                    red_str = red_bytes.decode("utf-8", errors="ignore").strip()
                    res_json = {}
                    try:
                        res_json = json.loads(red_str)
                    except Exception:
                        pass
                    msg_id = res_json.get("message_id") or res_json.get("messageId") or res_json.get("id") or f"gas-{int(now.timestamp())}-{rfq.enquiry_reference}"
                    is_accepted = (
                        res_json.get("success") is True or
                        res_json.get("ok") is True or
                        res_json.get("status") in ("accepted", "sent", "already_sent")
                    )
                    logger.info(f"[GAS-REDIRECT-RESPONSE] Recipient: {recipient} | Accepted: {is_accepted} | Body: {red_str[:300]}")
                    if is_accepted:
                        logger.info(f"Google Apps Script email accepted via redirect for {recipient} (ID: {msg_id})")
                        return _record_email_result(
                            db=db,
                            existing_record=existing_record,
                            rfq_id=rfq.id,
                            channel=channel,
                            recipient=recipient,
                            status="sent",
                            provider_message_id=msg_id,
                            error_summary=None,
                            created_at=now,
                            sent_at=now
                        )
                    else:
                        if "<html" in red_str.lower() or "accounts.google.com" in red_str:
                            err_detail = "Redirected to Google login page. Check that Web App deployment 'Who has access' is set to 'Anyone'."
                        else:
                            err_detail = res_json.get("error") or res_json.get("message") or f"Redirected response reported failure: {red_str[:250]}"
                        return _record_email_result(
                            db=db,
                            existing_record=existing_record,
                            rfq_id=rfq.id,
                            channel=channel,
                            recipient=recipient,
                            status="failed",
                            provider_message_id=None,
                            error_summary=err_detail[:350],
                            created_at=now,
                            sent_at=None
                        )
            except Exception as follow_err:
                logger.error(f"Failed following redirect Location {redirect_url}: {follow_err}")

        error_body = e.read().decode("utf-8", errors="ignore")
        detailed_error = f"HTTP {e.code}"
        try:
            err_json = json.loads(error_body)
            if "error" in err_json:
                detailed_error = f"HTTP {e.code}: {err_json['error']}"
            elif "message" in err_json:
                detailed_error = f"HTTP {e.code}: {err_json['message']}"
        except Exception:
            detailed_error = f"HTTP {e.code}: {error_body[:200]}"

        sanitized_detailed_error = detailed_error.replace(secret, "[REDACTED_SECRET]") if secret else detailed_error
        logger.error(f"Google Apps Script HTTPError for {recipient}: {sanitized_detailed_error}")
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="failed",
            provider_message_id=None,
            error_summary=sanitized_detailed_error[:350],
            created_at=now,
            sent_at=None
        )

    except urllib.error.URLError as e:
        err_msg = f"Network or connection error communicating with Google Apps Script: {e.reason}"
        logger.error(err_msg)
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="failed",
            provider_message_id=None,
            error_summary=err_msg[:350],
            created_at=now,
            sent_at=None
        )

    except Exception as e:
        err_msg = f"Unexpected error during Google Apps Script dispatch: {str(e)}"
        logger.error(err_msg)
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="failed",
            provider_message_id=None,
            error_summary=err_msg[:350],
            created_at=now,
            sent_at=None
        )


def _dispatch_brevo(
    rfq: RFQSubmission,
    recipient: str,
    customer_name: str,
    is_sales_alert: bool,
    subject: str,
    body_text: str,
    body_html: str,
    db: Session,
    now: datetime.datetime,
    existing_record: Optional[NotificationRecord] = None,
    attachments: Optional[list[dict]] = None
) -> NotificationRecord:
    channel = "email"

    if not settings.BREVO_API_KEY:
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="awaiting_credentials",
            provider_message_id=None,
            error_summary="BREVO_API_KEY is not configured in backend environment variables.",
            created_at=now,
            sent_at=None
        )

    # Brevo Transactional Email API v3
    url = "https://api.brevo.com/v3/smtp/email"
    headers = {
        "api-key": settings.BREVO_API_KEY,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "HSMLE-Portal-Backend/2.0"
    }

    recipient_name = "HSMLE Sales Desk" if is_sales_alert else customer_name

    payload = {
        "sender": {
            "name": settings.EMAIL_FROM_NAME,
            "email": settings.EMAIL_FROM
        },
        "to": [
            {
                "email": recipient,
                "name": recipient_name
            }
        ],
        "replyTo": {
            "email": company_config.SALES_EMAIL,
            "name": f"{company_config.COMPANY_NAME} Sales Desk"
        },
        "subject": subject,
        "textContent": body_text,
        "htmlContent": body_html
    }

    if attachments:
        brevo_attachments = []
        for att in attachments:
            brevo_attachments.append({
                "content": base64.b64encode(att["data"]).decode("utf-8"),
                "name": att["filename"]
            })
        payload["attachment"] = brevo_attachments

    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=12) as response:
            status_code = response.status
            body_bytes = response.read()
            msg_id = f"brevo-{int(now.timestamp())}"
            try:
                res_json = json.loads(body_bytes.decode("utf-8"))
                msg_id = res_json.get("messageId", msg_id)
            except Exception:
                pass

            if status_code in (200, 201, 202):
                logger.info(f"Brevo email accepted for delivery to {recipient} (ID: {msg_id})")
                return _record_email_result(
                    db=db,
                    existing_record=existing_record,
                    rfq_id=rfq.id,
                    channel=channel,
                    recipient=recipient,
                    status="sent",
                    provider_message_id=msg_id,
                    error_summary=None,
                    created_at=now,
                    sent_at=now
                )
            else:
                err_msg = f"Brevo returned unexpected status {status_code}: {body_bytes.decode('utf-8', errors='ignore')[:250]}"
                logger.error(err_msg)
                return _record_email_result(
                    db=db,
                    existing_record=existing_record,
                    rfq_id=rfq.id,
                    channel=channel,
                    recipient=recipient,
                    status="failed",
                    provider_message_id=None,
                    error_summary=err_msg,
                    created_at=now,
                    sent_at=None
                )

    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="ignore")
        detailed_error = f"HTTP {e.code}"
        try:
            err_json = json.loads(error_body)
            if "message" in err_json:
                detailed_error = f"HTTP {e.code}: {err_json['message']}"
            elif "code" in err_json:
                detailed_error = f"HTTP {e.code} [{err_json['code']}]: {error_body[:200]}"
        except Exception:
            detailed_error = f"HTTP {e.code}: {error_body[:200]}"

        logger.error(f"Brevo API error for {recipient}: {detailed_error}")
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="failed",
            provider_message_id=None,
            error_summary=f"Brevo provider error: {detailed_error}",
            created_at=now,
            sent_at=None
        )

    except Exception as e:
        logger.error(f"Network error delivering via Brevo to {recipient}: {e}")
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="failed",
            provider_message_id=None,
            error_summary=f"Brevo transmission error: {str(e)[:300]}",
            created_at=now,
            sent_at=None
        )



def _dispatch_sendgrid(
    rfq: RFQSubmission,
    recipient: str,
    subject: str,
    body_text: str,
    body_html: str,
    db: Session,
    now: datetime.datetime,
    existing_record: Optional[NotificationRecord] = None,
    attachments: Optional[list[dict]] = None
) -> NotificationRecord:
    channel = "email"

    if not settings.SENDGRID_API_KEY:
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="awaiting_credentials",
            provider_message_id=None,
            error_summary="SENDGRID_API_KEY is not configured in backend environment variables.",
            created_at=now,
            sent_at=None
        )

    url = "https://api.sendgrid.com/v3/mail/send"
    headers = {
        "Authorization": f"Bearer {settings.SENDGRID_API_KEY}",
        "Content-Type": "application/json",
        "User-Agent": "HSMLE-Portal-Backend/2.0"
    }

    payload = {
        "personalizations": [
            {
                "to": [{"email": recipient}],
                "subject": subject
            }
        ],
        "from": {
            "email": settings.EMAIL_FROM,
            "name": settings.EMAIL_FROM_NAME
        },
        "reply_to": {
            "email": company_config.SALES_EMAIL,
            "name": f"{company_config.COMPANY_NAME} Sales Desk"
        },
        "content": [
            {
                "type": "text/plain",
                "value": body_text
            },
            {
                "type": "text/html",
                "value": body_html
            }
        ]
    }

    if attachments:
        sg_attachments = []
        for att in attachments:
            sg_attachments.append({
                "content": base64.b64encode(att["data"]).decode("utf-8"),
                "type": "application/pdf",
                "filename": att["filename"],
                "disposition": "attachment"
            })
        payload["attachments"] = sg_attachments

    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=12) as response:
            status_code = response.status
            msg_id = response.headers.get("X-Message-Id", f"sg-{int(now.timestamp())}")

            if status_code in (200, 201, 202):
                logger.info(f"SendGrid email successfully delivered to {recipient} (ID: {msg_id})")
                return _record_email_result(
                    db=db,
                    existing_record=existing_record,
                    rfq_id=rfq.id,
                    channel=channel,
                    recipient=recipient,
                    status="sent",
                    provider_message_id=msg_id,
                    error_summary=None,
                    created_at=now,
                    sent_at=now
                )
            else:
                body_resp = response.read().decode("utf-8", errors="ignore")
                err_msg = f"SendGrid returned unexpected status {status_code}: {body_resp[:250]}"
                logger.error(err_msg)
                return _record_email_result(
                    db=db,
                    existing_record=existing_record,
                    rfq_id=rfq.id,
                    channel=channel,
                    recipient=recipient,
                    status="failed",
                    provider_message_id=None,
                    error_summary=err_msg,
                    created_at=now,
                    sent_at=None
                )

    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="ignore")
        # Try to parse SendGrid error JSON
        detailed_error = f"HTTP {e.code}"
        try:
            err_json = json.loads(error_body)
            if "errors" in err_json and len(err_json["errors"]) > 0:
                detailed_error = f"HTTP {e.code}: {err_json['errors'][0].get('message', error_body[:200])}"
        except Exception:
            detailed_error = f"HTTP {e.code}: {error_body[:200]}"

        logger.error(f"SendGrid API delivery error for {recipient}: {detailed_error}")
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="failed",
            provider_message_id=None,
            error_summary=f"SendGrid provider error: {detailed_error}",
            created_at=now,
            sent_at=None
        )

    except Exception as e:
        logger.error(f"Network error delivering via SendGrid to {recipient}: {e}")
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="failed",
            provider_message_id=None,
            error_summary=f"SendGrid transmission error: {str(e)[:300]}",
            created_at=now,
            sent_at=None
        )


def _dispatch_smtp(
    rfq: RFQSubmission,
    recipient: str,
    subject: str,
    body_text: str,
    body_html: str,
    db: Session,
    now: datetime.datetime,
    existing_record: Optional[NotificationRecord] = None,
    attachments: Optional[list[dict]] = None
) -> NotificationRecord:
    channel = "email"

    if not settings.SMTP_HOST or not settings.SMTP_USERNAME or not settings.SMTP_PASSWORD:
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="awaiting_credentials",
            provider_message_id=None,
            error_summary="SMTP credentials (SMTP_HOST, SMTP_USERNAME, SMTP_PASSWORD) are not configured in backend environment variables.",
            created_at=now,
            sent_at=None
        )

    try:
        if attachments:
            msg = MIMEMultipart("mixed")
            msg["From"] = formataddr((settings.EMAIL_FROM_NAME, settings.EMAIL_FROM))
            msg["To"] = recipient
            msg["Reply-To"] = f"{company_config.COMPANY_NAME} Sales Desk <{company_config.SALES_EMAIL}>"
            msg["Subject"] = subject

            # Plain-text and HTML alternative parts nested within mixed container
            alt_part = MIMEMultipart("alternative")
            alt_part.attach(MIMEText(body_text, "plain", "utf-8"))
            alt_part.attach(MIMEText(body_html, "html", "utf-8"))
            msg.attach(alt_part)

            for att in attachments:
                part = MIMEApplication(att["data"], _subtype="pdf")
                part.add_header("Content-Disposition", "attachment", filename=att["filename"])
                msg.attach(part)
        else:
            msg = MIMEMultipart("alternative")
            msg["From"] = formataddr((settings.EMAIL_FROM_NAME, settings.EMAIL_FROM))
            msg["To"] = recipient
            msg["Reply-To"] = f"{company_config.COMPANY_NAME} Sales Desk <{company_config.SALES_EMAIL}>"
            msg["Subject"] = subject
            msg.attach(MIMEText(body_text, "plain", "utf-8"))
            msg.attach(MIMEText(body_html, "html", "utf-8"))

        if settings.SMTP_PORT == 465:
            with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as server:
                if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                server.send_message(msg)
        else:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as server:
                server.starttls()
                if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                server.send_message(msg)

        logger.info(f"SMTP email successfully sent to {recipient}")
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="sent",
            provider_message_id=f"smtp-{int(now.timestamp())}",
            error_summary=None,
            created_at=now,
            sent_at=now
        )
    except Exception as e:
        logger.error(f"SMTP transmission error for {recipient}: {e}")
        return _record_email_result(
            db=db,
            existing_record=existing_record,
            rfq_id=rfq.id,
            channel=channel,
            recipient=recipient,
            status="failed",
            provider_message_id=None,
            error_summary=f"SMTP transmission error: {str(e)[:300]}",
            created_at=now,
            sent_at=None
        )


def _handle_whatsapp_dispatch(
    rfq: RFQSubmission,
    db: Session,
    existing_record: Optional[NotificationRecord] = None
) -> NotificationRecord:
    from backend.services.meta_whatsapp_service import send_meta_whatsapp_rfq_template, normalize_whatsapp_number
    now = datetime.datetime.utcnow()
    channel = "whatsapp"
    target_number = rfq.customer.mobile_number if (rfq.customer and rfq.customer.mobile_number) else "Not provided"

    # Find existing record if not explicitly passed
    if existing_record is None:
        existing_record = db.query(NotificationRecord).filter(
            NotificationRecord.rfq_id == rfq.id,
            NotificationRecord.channel == channel
        ).order_by(NotificationRecord.id.desc()).first()

    # Avoid duplicate delivery if already dispatched or accepted
    if existing_record and existing_record.status in ("accepted", "delivered", "read", "sent"):
        logger.info(f"WhatsApp already recorded with status '{existing_record.status}' for RFQ {rfq.enquiry_reference}. Skipping duplicate.")
        return existing_record

    # 1. Check explicit customer consent first
    if not getattr(rfq, "whatsapp_consent", False):
        if existing_record:
            existing_record.status = "not_opted_in"
            existing_record.recipient = target_number
            existing_record.error_summary = "Customer did not opt in for automatic WhatsApp notifications."
            return existing_record
        rec = NotificationRecord(
            rfq_id=rfq.id,
            channel=channel,
            recipient=target_number,
            status="not_opted_in",
            provider_message_id=None,
            error_summary="Customer did not opt in for automatic WhatsApp notifications.",
            created_at=now,
            sent_at=None
        )
        db.add(rec)
        return rec

    # 2. Check whether Meta Cloud API credentials are configured and active
    if not settings.is_whatsapp_automated_active:
        msg = "Automatic WhatsApp API notifications are not configured. Free manual Click-to-Chat (wa.me) remains available in the portal."
        if existing_record:
            existing_record.status = "awaiting_credentials"
            existing_record.recipient = target_number
            existing_record.error_summary = msg
            return existing_record
        rec = NotificationRecord(
            rfq_id=rfq.id,
            channel=channel,
            recipient=target_number,
            status="awaiting_credentials",
            provider_message_id=None,
            error_summary=msg,
            created_at=now,
            sent_at=None
        )
        db.add(rec)
        return rec

    # Attempt Meta Cloud API dispatch
    try:
        clean_number, norm_err = normalize_whatsapp_number(target_number)
        if norm_err or not clean_number:
            err_msg = f"Phone validation error: {norm_err or 'Invalid number'}"
            if existing_record:
                existing_record.status = "failed"
                existing_record.recipient = target_number
                existing_record.error_summary = err_msg
                return existing_record
            rec = NotificationRecord(
                rfq_id=rfq.id,
                channel=channel,
                recipient=target_number,
                status="failed",
                provider_message_id=None,
                error_summary=err_msg,
                created_at=now,
                sent_at=None
            )
            db.add(rec)
            return rec

        primary_product = rfq.items[0].product_name if (rfq.items and len(rfq.items) > 0) else "Material Testing Equipment"
        result = send_meta_whatsapp_rfq_template(
            to_number=clean_number,
            rfq_reference=rfq.enquiry_reference,
            product_name=primary_product
        )

        final_status = result["status"]
        p_msg_id = result.get("message_id")
        err_msg = result.get("error")
        sent_time = now if final_status in ("accepted", "sent") else None

        if existing_record:
            existing_record.status = final_status
            existing_record.recipient = clean_number
            existing_record.provider_message_id = p_msg_id
            existing_record.error_summary = err_msg
            if sent_time:
                existing_record.sent_at = sent_time
            return existing_record

        rec = NotificationRecord(
            rfq_id=rfq.id,
            channel=channel,
            recipient=clean_number,
            status=final_status,
            provider_message_id=p_msg_id,
            error_summary=err_msg,
            created_at=now,
            sent_at=sent_time
        )
        db.add(rec)
        return rec
    except Exception as e:
        err = f"WhatsApp dispatch exception: {str(e)[:250]}"
        if existing_record:
            existing_record.status = "failed"
            existing_record.recipient = target_number
            existing_record.error_summary = err
            return existing_record
        rec = NotificationRecord(
            rfq_id=rfq.id,
            channel=channel,
            recipient=target_number,
            status="failed",
            provider_message_id=None,
            error_summary=err,
            created_at=now,
            sent_at=None
        )
        db.add(rec)
        return rec


def _handle_sms_dispatch(
    rfq: RFQSubmission,
    db: Session,
    existing_record: Optional[NotificationRecord] = None
) -> NotificationRecord:
    now = datetime.datetime.utcnow()
    channel = "sms"
    target_number = rfq.customer.mobile_number if rfq.customer else "Not provided"

    # Find existing record if not explicitly passed
    if existing_record is None:
        existing_record = db.query(NotificationRecord).filter(
            NotificationRecord.rfq_id == rfq.id,
            NotificationRecord.channel == channel,
            NotificationRecord.recipient == target_number
        ).order_by(NotificationRecord.id.desc()).first()

    # Avoid duplicate delivery if already dispatched or accepted
    if existing_record and existing_record.status in ("mocked", "accepted", "delivered", "sent"):
        logger.info(f"SMS already recorded with status '{existing_record.status}' for RFQ {rfq.enquiry_reference}. Skipping duplicate.")
        return existing_record

    primary_product = rfq.items[0].product_name if (rfq.items and len(rfq.items) > 0) else "Material Testing Equipment"
    customer_name = rfq.customer.full_name if rfq.customer else "Valued Client"

    from backend.services.sms_service import send_msg91_rfq_sms
    res = send_msg91_rfq_sms(
        mobile_number=target_number,
        rfq_reference=rfq.enquiry_reference,
        product_name=primary_product,
        customer_name=customer_name
    )

    status = res.get("status", "failed")
    provider_msg_id = res.get("provider_message_id")
    error_summary = res.get("error_summary")
    sent_at = now if status in ("mocked", "accepted", "delivered", "sent") else None

    if existing_record:
        existing_record.status = status
        existing_record.provider_message_id = provider_msg_id
        existing_record.error_summary = error_summary
        if sent_at is not None:
            existing_record.sent_at = sent_at
        return existing_record
    else:
        rec = NotificationRecord(
            rfq_id=rfq.id,
            channel=channel,
            recipient=target_number,
            status=status,
            provider_message_id=provider_msg_id,
            error_summary=error_summary,
            created_at=now,
            sent_at=sent_at
        )
        db.add(rec)
        return rec


def retry_sms_notification(rfq_id: int, db: Session) -> dict:
    """
    Retries sending an SMS notification for a given RFQ.
    Guards against duplicate sending if status is already 'mocked', 'accepted', 'delivered', or 'sent'.
    Updates existing notification record in place.
    """
    from backend.config import reload_settings
    reload_settings()

    rfq = db.query(RFQSubmission).filter(RFQSubmission.id == rfq_id).first()
    if not rfq:
        raise ValueError(f"RFQ with ID {rfq_id} not found.")

    if not rfq.customer or not rfq.customer.mobile_number:
        raise ValueError("Customer mobile number is not available for this RFQ.")

    target_number = rfq.customer.mobile_number

    # Check if already processed
    existing_sent = db.query(NotificationRecord).filter(
        NotificationRecord.rfq_id == rfq.id,
        NotificationRecord.channel == "sms",
        NotificationRecord.recipient == target_number,
        NotificationRecord.status.in_(["mocked", "accepted", "delivered", "sent"])
    ).first()
    if existing_sent:
        return {
            "success": True,
            "status": existing_sent.status,
            "message": f"SMS is already recorded with status '{existing_sent.status}'. Duplicate dispatch prevented.",
            "record_id": existing_sent.id,
            "provider_message_id": existing_sent.provider_message_id
        }

    # Dispatch SMS
    record = _handle_sms_dispatch(rfq=rfq, db=db)
    db.commit()

    is_successful = record.status in ("mocked", "accepted", "delivered", "sent")
    return {
        "success": is_successful,
        "status": record.status,
        "message": f"SMS status: {record.status}." if is_successful else (record.error_summary or "Delivery pending or failed."),
        "record_id": record.id,
        "provider_message_id": record.provider_message_id,
        "error_summary": record.error_summary
    }


def retry_whatsapp_notification(rfq_id: int, db: Session) -> dict:
    """
    Retries sending an automated Meta WhatsApp notification for a given RFQ.
    Guards against duplicate sending if status is already in ("accepted", "delivered", "read", "sent").
    Updates existing notification record in place.
    """
    from backend.config import reload_settings
    reload_settings()

    rfq = db.query(RFQSubmission).filter(RFQSubmission.id == rfq_id).first()
    if not rfq:
        raise ValueError(f"RFQ with ID {rfq_id} not found.")

    if not rfq.customer or not rfq.customer.mobile_number:
        raise ValueError("Customer mobile number is not available for this RFQ.")

    # Check if already processed
    existing_record = db.query(NotificationRecord).filter(
        NotificationRecord.rfq_id == rfq.id,
        NotificationRecord.channel == "whatsapp"
    ).order_by(NotificationRecord.id.desc()).first()

    if existing_record and existing_record.status in ("accepted", "delivered", "read", "sent"):
        return {
            "success": True,
            "status": existing_record.status,
            "message": f"WhatsApp notification is already in '{existing_record.status}' state. Duplicate dispatch prevented.",
            "record_id": existing_record.id,
            "provider_message_id": existing_record.provider_message_id
        }

    # Dispatch WhatsApp
    record = _handle_whatsapp_dispatch(rfq=rfq, db=db, existing_record=existing_record)
    db.commit()

    is_successful = record.status in ("accepted", "delivered", "read", "sent")
    return {
        "success": is_successful,
        "status": record.status,
        "message": f"WhatsApp status: {record.status}." if is_successful else (record.error_summary or "Delivery pending or failed."),
        "record_id": record.id,
        "provider_message_id": record.provider_message_id,
        "error_summary": record.error_summary
    }


def retry_notification(rfq_id: int, target: str, db: Session) -> dict:
    """
    Retries sending an email notification for a given RFQ.
    target: "customer" (acknowledgement) or "sales" (internal notification).
    Guards against duplicate sending if status is already 'sent'.
    Updates existing notification record in place.
    """
    from backend.config import reload_settings
    reload_settings()

    rfq = db.query(RFQSubmission).filter(RFQSubmission.id == rfq_id).first()
    if not rfq:
        raise ValueError(f"RFQ with ID {rfq_id} not found.")

    if target == "customer":
        if not rfq.customer or not rfq.customer.business_email:
            raise ValueError("Customer email address is not available for this RFQ.")
        recipient = rfq.customer.business_email
        is_sales_alert = False
    elif target == "sales":
        recipient = getattr(settings, "RFQ_NOTIFICATION_EMAIL", company_config.SALES_EMAIL) or company_config.SALES_EMAIL
        is_sales_alert = True
    else:
        raise ValueError(f"Invalid retry target: '{target}'. Must be 'customer' or 'sales'.")

    # Check if already sent
    existing_sent = db.query(NotificationRecord).filter(
        NotificationRecord.rfq_id == rfq.id,
        NotificationRecord.channel == "email",
        NotificationRecord.recipient == recipient,
        NotificationRecord.status == "sent"
    ).first()
    if existing_sent:
        return {
            "success": True,
            "status": "sent",
            "message": "Email has already been successfully sent. Duplicate sending prevented.",
            "record_id": existing_sent.id,
            "provider_message_id": existing_sent.provider_message_id
        }

    # Dispatch email
    attachments, fallback_links = [], []
    if not is_sales_alert:
        try:
            attachments, fallback_links = _resolve_rfq_brochures(rfq=rfq, db=db)
        except Exception as be:
            logger.error(f"Error resolving brochures during email retry: {be}")

    record = _handle_email_dispatch(
        rfq=rfq,
        recipient=recipient,
        is_sales_alert=is_sales_alert,
        db=db,
        attachments=attachments,
        fallback_links=fallback_links
    )
    db.commit()

    return {
        "success": record.status == "sent",
        "status": record.status,
        "message": "Email sent successfully." if record.status == "sent" else (record.error_summary or "Delivery pending or failed."),
        "record_id": record.id,
        "provider_message_id": record.provider_message_id,
        "error_summary": record.error_summary
    }

