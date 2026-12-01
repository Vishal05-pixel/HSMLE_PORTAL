"""
HSMLE India Corporation — MSG91 SMS Flow API Client

Handles:
1. Indian & International mobile number normalization (E.164 without leading plus).
2. Construction of MSG91 Flow API payloads with template variables.
3. Safe Mock / Simulation Mode (guarantees zero live SMS dispatch without credentials).
4. Live dispatch via POST https://control.msg91.com/api/v5/flow.
5. Extraction and logging of MSG91 request / message IDs and error responses.
"""

import re
import json
import time
import logging
import urllib.request
import urllib.error
from typing import Optional, Tuple

from backend.config import settings, company_config

logger = logging.getLogger("notifications.sms")

MSG91_FLOW_URL = "https://control.msg91.com/api/v5/flow"


def normalize_mobile_number(raw_number: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
    """
    Normalizes a mobile number string into MSG91 format (country code + subscriber digits, no '+' or spaces).
    Validates Indian 10-digit mobile numbers (prepends country code 91).
    Returns (normalized_number, error_message).
    """
    if not raw_number or not str(raw_number).strip():
        return None, "Mobile number not provided"

    # Strip whitespace, hyphens, parentheses, and leading plus
    cleaned = re.sub(r"[\s\-\(\)\.]", "", str(raw_number).strip())
    if cleaned.startswith("+"):
        cleaned = cleaned[1:]

    # Remove non-digits
    digits_only = re.sub(r"\D", "", cleaned)
    if not digits_only:
        return None, f"Invalid mobile number format: '{raw_number}'"

    # Indian 10-digit mobile number: e.g. 9876543210 -> 919876543210
    if len(digits_only) == 10 and digits_only[0] in "6789":
        return f"91{digits_only}", None

    # Indian 11-digit mobile number starting with 0: e.g. 09876543210 -> 919876543210
    if len(digits_only) == 11 and digits_only.startswith("0") and digits_only[1] in "6789":
        return f"91{digits_only[1:]}", None

    # Indian 12-digit mobile number starting with 91: e.g. 919876543210
    if len(digits_only) == 12 and digits_only.startswith("91") and digits_only[2] in "6789":
        return digits_only, None

    # International number: 7 to 15 digits
    if 7 <= len(digits_only) <= 15:
        return digits_only, None

    return None, f"Invalid mobile number length ({len(digits_only)} digits): '{raw_number}'"


def send_msg91_rfq_sms(
    mobile_number: str,
    rfq_reference: str,
    product_name: str,
    customer_name: str
) -> dict:
    """
    Dispatches an SMS notification to the customer for a newly created RFQ.
    Respects SMS_MOCK_MODE and handles MSG91 Flow API responses.

    Returns:
        dict: {
            "success": bool,
            "status": "sent" | "awaiting_credentials" | "failed",
            "provider_message_id": Optional[str],
            "error_summary": Optional[str],
            "is_mock": bool
        }
    """
    normalized_mobile, norm_err = normalize_mobile_number(mobile_number)
    if norm_err or not normalized_mobile:
        logger.warning(f"[MSG91-SMS] Phone validation failed for {mobile_number}: {norm_err}")
        return {
            "success": False,
            "status": "failed",
            "provider_message_id": None,
            "error_summary": f"Phone number validation failed: {norm_err}",
            "is_mock": False
        }

    # Check if SMS is disabled entirely
    if not settings.SMS_ENABLED:
        return {
            "success": False,
            "status": "awaiting_credentials",
            "provider_message_id": None,
            "error_summary": "SMS automation disabled in .env (SMS_ENABLED=false).",
            "is_mock": False
        }

    # Clean product and customer name for SMS payload
    clean_product = product_name.strip() if product_name else "Testing Equipment"
    if len(clean_product) > 40:
        clean_product = clean_product[:37] + "..."

    clean_customer = customer_name.strip() if customer_name else "Valued Client"
    if len(clean_customer) > 30:
        clean_customer = clean_customer[:27] + "..."

    # Check for Mock Mode or unconfigured credentials
    is_mock = settings.SMS_MOCK_MODE or (settings.SMS_PROVIDER.lower() == "mock")
    is_configured = settings.is_msg91_configured

    if is_mock or not is_configured:
        if not is_configured and not is_mock:
            # Live mode requested but credentials missing
            return {
                "success": False,
                "status": "awaiting_credentials",
                "provider_message_id": None,
                "error_summary": "MSG91 credentials not configured (MSG91_AUTH_KEY or MSG91_FLOW_TEMPLATE_ID missing in .env).",
                "is_mock": False
            }

        # Mock Mode Simulation
        mock_id = f"msg91-mock-{int(time.time())}-{rfq_reference}"
        logger.info(
            f"[MSG91-MOCK] Simulated SMS to {normalized_mobile} | "
            f"Ref: {rfq_reference} | Product: {clean_product} | MockID: {mock_id}"
        )
        return {
            "success": True,
            "status": "mocked",
            "provider_message_id": mock_id,
            "error_summary": None,
            "is_mock": True
        }

    # Live MSG91 Flow API Dispatch
    headers = {
        "authkey": settings.MSG91_AUTH_KEY.strip(),
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "HSMLE-Portal-Backend/2.0"
    }

    # Matches both named variables and positional VAR1/VAR2 fallbacks
    payload = {
        "template_id": settings.MSG91_FLOW_TEMPLATE_ID.strip(),
        "short_url": "0",
        "recipients": [
            {
                "mobiles": normalized_mobile,
                "ref": rfq_reference,
                "reference": rfq_reference,
                "product": clean_product,
                "product_name": clean_product,
                "customer": clean_customer,
                "customer_name": clean_customer,
                "company": company_config.COMPANY_NAME,
                "VAR1": rfq_reference,
                "VAR2": clean_product,
                "var1": rfq_reference,
                "var2": clean_product
            }
        ]
    }

    logger.info(f"[MSG91-DISPATCH] Sending SMS to {normalized_mobile} for RFQ {rfq_reference}")

    try:
        req = urllib.request.Request(
            MSG91_FLOW_URL,
            data=json.dumps(payload).encode("utf-8"),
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

            res_type = res_json.get("type", "").lower()
            res_message = str(res_json.get("message", ""))

            # MSG91 Flow API returns type="success" and message="<request_id>"
            if status_code in (200, 202) and (res_type == "success" or not res_type):
                msg_id = res_message if res_message else f"msg91-{int(time.time())}"
                logger.info(f"[MSG91-SUCCESS] SMS accepted for {normalized_mobile} (Request ID: {msg_id})")
                return {
                    "success": True,
                    "status": "accepted",
                    "provider_message_id": msg_id,
                    "error_summary": None,
                    "is_mock": False
                }
            else:
                err_msg = res_message or f"MSG91 returned status {status_code}: {body_str[:200]}"
                logger.error(f"[MSG91-ERROR] Delivery rejected for {normalized_mobile}: {err_msg}")
                return {
                    "success": False,
                    "status": "failed",
                    "provider_message_id": None,
                    "error_summary": err_msg[:350],
                    "is_mock": False
                }

    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="ignore")
        detail = f"HTTP {e.code}"
        try:
            ej = json.loads(err_body)
            detail = ej.get("errors") or ej.get("message") or detail
        except Exception:
            detail = f"HTTP {e.code}: {err_body[:200]}"

        logger.error(f"[MSG91-HTTP-ERROR] For {normalized_mobile}: {detail}")
        return {
            "success": False,
            "status": "failed",
            "provider_message_id": None,
            "error_summary": f"MSG91 error: {detail}"[:350],
            "is_mock": False
        }

    except Exception as e:
        logger.error(f"[MSG91-EXCEPTION] Connection error sending SMS to {normalized_mobile}: {e}")
        return {
            "success": False,
            "status": "failed",
            "provider_message_id": None,
            "error_summary": f"Network error communicating with MSG91: {str(e)}"[:350],
            "is_mock": False
        }
