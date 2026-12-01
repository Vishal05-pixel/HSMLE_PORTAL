"""
HSMLE India Corporation — Meta WhatsApp Cloud API Service
Integrates with Meta's official WhatsApp Cloud API (Graph API) to dispatch
pre-approved WhatsApp RFQ confirmation templates to prospective clients.

Guarantees:
- Strict Bearer token authentication using META_WHATSAPP_ACCESS_TOKEN.
- Never exposes access tokens in logs, exception traces, or error summaries.
- Normalizes recipient phone numbers into international telecom format (e.g. 917678323506).
- Dispatches approved template messages with variables:
    1. RFQ Reference Number (e.g. HSM-RFQ-2026-9419)
    2. Equipment / Product Name (e.g. Advanced Digital Vickers Hardness Tester)
- Distinguishes "accepted" (Meta queued the message) from "delivered" (requires webhook receipt).
- Enforces HTTP timeouts (15s) and graceful error handling.
"""

import json
import logging
import urllib.request
import urllib.error
from typing import Optional, Dict, Any

from backend.config import settings, company_config
from backend.services.sms_service import normalize_mobile_number

logger = logging.getLogger("hsmle.meta_whatsapp")


def normalize_whatsapp_number(raw_number: Optional[str]):
    """Normalizes mobile number into Meta WhatsApp format (country code + subscriber digits)."""
    return normalize_mobile_number(raw_number)


def _sanitize_error_text(text: str) -> str:
    """Removes sensitive access token strings from any raw error message or traceback."""
    if not text:
        return ""
    token = settings.META_WHATSAPP_ACCESS_TOKEN.strip()
    if token and len(token) > 8:
        text = text.replace(token, "[REDACTED_ACCESS_TOKEN]")
    return text[:400]


def send_meta_whatsapp_rfq_template(
    mobile_number: Optional[str] = None,
    rfq_reference: str = "",
    product_name: str = "",
    customer_name: Optional[str] = None,
    to_number: Optional[str] = None
) -> Dict[str, Any]:
    """
    Sends an automated WhatsApp RFQ acknowledgement template message via Meta WhatsApp Cloud API.

    Returns:
        dict: {
            "success": bool,
            "status": "accepted" | "awaiting_credentials" | "failed",
            "provider_message_id": str | None,
            "error_summary": str | None
        }
    """
    target_number = mobile_number or to_number or ""
    # Step 1: Normalize mobile number to international format
    normalized_mobile, norm_err = normalize_mobile_number(target_number)
    if norm_err:
        logger.warning(f"[META-WA-VALIDATION] Mobile number rejected for '{target_number}': {norm_err}")
        err_msg = f"Phone normalization error: {norm_err}"
        return {
            "success": False,
            "status": "failed",
            "provider_message_id": None,
            "message_id": None,
            "error_summary": err_msg,
            "error": err_msg,
            "recipient": target_number
        }

    # Step 2: Validate Meta Cloud API credentials
    if not settings.is_meta_whatsapp_configured:
        logger.info("[META-WA] Credentials missing or incomplete. Awaiting configuration.")
        return {
            "success": False,
            "status": "awaiting_credentials",
            "provider_message_id": None,
            "error_summary": (
                "Meta WhatsApp Cloud API credentials not configured "
                "(META_WHATSAPP_ACCESS_TOKEN or META_WHATSAPP_PHONE_NUMBER_ID missing)."
            )
        }

    clean_ref = rfq_reference.strip() if rfq_reference else "HSM-RFQ"
    clean_product = product_name.strip() if product_name else "Testing Equipment"
    if len(clean_product) > 120:
        clean_product = clean_product[:117] + "..."

    # Step 3: Construct Meta Graph API Request
    api_version = (settings.META_WHATSAPP_API_VERSION or "v20.0").strip()
    if not api_version.startswith("v"):
        api_version = f"v{api_version}"

    phone_number_id = settings.META_WHATSAPP_PHONE_NUMBER_ID.strip()
    endpoint_url = f"https://graph.facebook.com/{api_version}/{phone_number_id}/messages"

    headers = {
        "Authorization": f"Bearer {settings.META_WHATSAPP_ACCESS_TOKEN.strip()}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "HSMLE-Portal-Backend/2.0"
    }

    # Standard WhatsApp Cloud API template payload
    payload = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": normalized_mobile,
        "type": "template",
        "template": {
            "name": settings.META_WHATSAPP_TEMPLATE_NAME.strip(),
            "language": {
                "code": settings.META_WHATSAPP_TEMPLATE_LANGUAGE.strip()
            },
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {
                            "type": "text",
                            "text": clean_ref
                        },
                        {
                            "type": "text",
                            "text": clean_product
                        }
                    ]
                }
            ]
        }
    }

    logger.info(
        f"[META-WA-DISPATCH] Sending template '{settings.META_WHATSAPP_TEMPLATE_NAME}' "
        f"to {normalized_mobile} for RFQ {clean_ref}"
    )

    # Step 4: Dispatch HTTP Request
    try:
        req_data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            endpoint_url,
            data=req_data,
            headers=headers,
            method="POST"
        )

        with urllib.request.urlopen(req, timeout=15) as resp:
            status_code = resp.status
            body_bytes = resp.read()
            body_str = body_bytes.decode("utf-8", errors="ignore").strip()

            res_json = {}
            try:
                res_json = json.loads(body_str)
            except Exception:
                pass

            messages = res_json.get("messages", [])
            if status_code in (200, 201) and messages:
                wamid = messages[0].get("id")
                logger.info(f"[META-WA-SUCCESS] Accepted by Meta Cloud API for {normalized_mobile} | ID: {wamid}")
                return {
                    "success": True,
                    "status": "accepted",  # NOTE: In queue at Meta; delivery confirmed via webhook only.
                    "provider_message_id": wamid,
                    "message_id": wamid,
                    "error_summary": None,
                    "error": None,
                    "recipient": normalized_mobile
                }
            else:
                err_text = f"Meta API returned status {status_code}: {body_str[:200]}"
                logger.error(f"[META-WA-ERROR] {err_text}")
                safe_err = _sanitize_error_text(err_text)
                return {
                    "success": False,
                    "status": "failed",
                    "provider_message_id": None,
                    "message_id": None,
                    "error_summary": safe_err,
                    "error": safe_err,
                    "recipient": normalized_mobile
                }

    except urllib.error.HTTPError as he:
        err_body = he.read().decode("utf-8", errors="ignore") if hasattr(he, "read") else ""
        error_msg = f"HTTP {he.code}: {he.reason}"
        try:
            err_json = json.loads(err_body)
            meta_err = err_json.get("error", {})
            msg = meta_err.get("message")
            code = meta_err.get("code")
            subcode = meta_err.get("error_subcode")
            subcode_str = f" / subcode {subcode}" if subcode else ""
            error_msg = f"Meta API Error ({code}{subcode_str}): {msg}"
        except Exception:
            if err_body:
                error_msg += f" - {err_body[:200]}"

        safe_err = _sanitize_error_text(error_msg)
        logger.error(f"[META-WA-HTTP-ERROR] For {normalized_mobile}: {safe_err}")
        return {
            "success": False,
            "status": "failed",
            "provider_message_id": None,
            "message_id": None,
            "error_summary": safe_err,
            "error": safe_err,
            "recipient": normalized_mobile
        }

    except Exception as exc:
        safe_exc = _sanitize_error_text(f"Connection error with Meta WhatsApp API: {str(exc)}")
        logger.error(f"[META-WA-CONN-ERROR] For {normalized_mobile}: {safe_exc}")
        return {
            "success": False,
            "status": "failed",
            "provider_message_id": None,
            "message_id": None,
            "error_summary": safe_exc,
            "error": safe_exc,
            "recipient": normalized_mobile
        }
