import hmac
import hashlib
import json
import logging
from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import get_db
from backend.models import NotificationRecord

logger = logging.getLogger("webhooks")

router = APIRouter(prefix="/api/webhooks", tags=["Webhooks"])


def verify_meta_signature(raw_body: bytes, signature_header: Optional[str]) -> bool:
    """
    Verifies the X-Hub-Signature-256 header using META_WHATSAPP_APP_SECRET.
    Local development may omit the secret for fixture testing, but production must
    reject unsigned webhook traffic instead of accepting unauthenticated updates.
    """
    if not settings.META_WHATSAPP_APP_SECRET:
        return settings.ENVIRONMENT != "production"
    if not signature_header or not signature_header.startswith("sha256="):
        return False

    expected_sig = "sha256=" + hmac.new(
        key=settings.META_WHATSAPP_APP_SECRET.encode("utf-8"),
        msg=raw_body,
        digestmod=hashlib.sha256
    ).hexdigest()

    return hmac.compare_digest(expected_sig, signature_header)


@router.get("/whatsapp")
def verify_whatsapp_webhook(
    mode: Optional[str] = Query(None, alias="hub.mode"),
    token: Optional[str] = Query(None, alias="hub.verify_token"),
    challenge: Optional[str] = Query(None, alias="hub.challenge"),
):
    """
    Meta Cloud API Webhook Subscription Verification (GET).
    Meta queries this endpoint during webhook setup with mode, verify_token, and challenge.
    """
    configured_token = settings.META_WHATSAPP_WEBHOOK_VERIFY_TOKEN
    if not configured_token:
        logger.warning("Webhook verification attempted but META_WHATSAPP_WEBHOOK_VERIFY_TOKEN is not configured.")
        raise HTTPException(status_code=403, detail="Webhook verification token not configured on server.")

    if mode == "subscribe" and token == configured_token:
        logger.info("Meta WhatsApp webhook successfully verified.")
        return Response(content=challenge or "", media_type="text/plain")

    logger.warning("Meta WhatsApp webhook verification failed: token or mode mismatch.")
    raise HTTPException(status_code=403, detail="Verification token mismatch or invalid mode.")


@router.post("/whatsapp")
async def handle_whatsapp_webhook(
    request: Request,
    x_hub_signature_256: Optional[str] = Header(None, alias="X-Hub-Signature-256"),
    db: Session = Depends(get_db)
):
    """
    Meta Cloud API Webhook Event Receiver (POST).
    Receives message delivery status notifications ('accepted', 'delivered', 'read', 'failed')
    and updates NotificationRecord by matching provider_message_id (wamid).
    """
    raw_body = await request.body()

    if not verify_meta_signature(raw_body, x_hub_signature_256):
        logger.warning("Invalid X-Hub-Signature-256 signature on Meta webhook.")
        raise HTTPException(status_code=401, detail="Invalid webhook signature.")

    try:
        payload = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    except Exception as e:
        logger.warning(f"Could not parse Meta webhook JSON: {e}")
        return {"status": "ignored", "reason": "invalid_json"}

    updated_count = 0
    entries = payload.get("entry", [])
    for entry in entries:
        changes = entry.get("changes", [])
        for change in changes:
            value = change.get("value", {})
            statuses = value.get("statuses", [])
            for st in statuses:
                wamid = st.get("id")
                new_status = st.get("status")
                if not wamid or not new_status:
                    continue

                record = db.query(NotificationRecord).filter(
                    NotificationRecord.provider_message_id == wamid
                ).first()

                if not record:
                    logger.debug(f"Webhook status for untracked provider_message_id {wamid}: {new_status}")
                    continue

                # Ignore duplicate webhook events or out-of-order regressions
                if record.status == new_status:
                    logger.debug(f"Duplicate webhook status '{new_status}' ignored for {wamid}.")
                    continue
                if record.status == "read" and new_status in ("sent", "accepted", "delivered"):
                    logger.debug(f"Out-of-order webhook status '{new_status}' ignored for already-read {wamid}.")
                    continue
                if record.status == "delivered" and new_status in ("sent", "accepted"):
                    logger.debug(f"Out-of-order webhook status '{new_status}' ignored for already-delivered {wamid}.")
                    continue

                if new_status in ("delivered", "read"):
                    record.status = new_status
                    updated_count += 1
                    logger.info(f"NotificationRecord #{record.id} updated to '{new_status}' for {wamid}.")
                elif new_status == "failed":
                    record.status = "failed"
                    errors = st.get("errors", [])
                    if errors:
                        err_text = errors[0].get("title") or errors[0].get("message") or str(errors[0])
                        record.error_summary = f"Meta delivery failed: {err_text[:250]}"
                    else:
                        record.error_summary = "Meta delivery failed (unspecified error)."
                    updated_count += 1
                    logger.info(f"NotificationRecord #{record.id} marked failed for {wamid}: {record.error_summary}")
                elif new_status == "sent" and record.status not in ("delivered", "read"):
                    # Record accepted status remains unless already marked delivered/read
                    pass

    if updated_count > 0:
        db.commit()

    return {"status": "ok", "updated_count": updated_count}

