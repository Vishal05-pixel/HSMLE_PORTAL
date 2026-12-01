"""
HSMLE India Corporation — Meta WhatsApp Cloud API Test Suite

Tests for:
1. Recipient phone number normalization (+91 7678323506 -> 917678323506).
2. Template message payload generation (hsmle_rfq_confirmation, variables: rfq_ref, product_name).
3. Secret redaction (META_WHATSAPP_ACCESS_TOKEN never leaked in error messages).
4. Meta Cloud API dispatch returning 'accepted' status with provider message ID (wamid).
5. Customer consent enforcement: not_opted_in when consent is false.
6. Awaiting credentials status when WHATSAPP_ENABLED is false or tokens are missing.
7. Duplicate dispatch protection for accepted/delivered notifications.
8. Webhook subscription verification (GET /api/webhooks/whatsapp).
9. Webhook delivery status tracking (POST /api/webhooks/whatsapp -> delivered, read, failed).
10. Staff retry action (POST /api/admin/enquiries/{id}/retry-whatsapp).
"""

import unittest
import os
os.environ.setdefault("DISABLE_SQLALCHEMY_C_EXTENSIONS", "1")
from unittest.mock import patch, MagicMock
import json
import datetime
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.database import Base
from backend.models import Customer, RFQSubmission, RFQItem, NotificationRecord, AdminUser
from backend.auth import hash_password, create_access_token
from backend.config import settings, reload_settings
from backend.services.meta_whatsapp_service import (
    normalize_whatsapp_number,
    send_meta_whatsapp_rfq_template,
    _sanitize_error_text
)
from backend.services.notification_service import (
    _handle_whatsapp_dispatch,
    retry_whatsapp_notification,
    send_rfq_notifications
)
from backend.routers.webhooks import verify_whatsapp_webhook, handle_whatsapp_webhook
from backend.routers.admin import retry_enquiry_whatsapp


class TestMetaWhatsAppCloudAPI(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(self.engine)
        self.SessionLocal = sessionmaker(bind=self.engine)
        self.db = self.SessionLocal()

        self.customer = Customer(
            full_name="Testing Client",
            company_name="Metrology Labs India",
            business_email="test.client@example.com",
            mobile_number="+91 7678323506"
        )
        self.db.add(self.customer)
        self.db.flush()

        self.rfq = RFQSubmission(
            enquiry_reference="HSM-RFQ-2026-TEST",
            customer_id=self.customer.id,
            delivery_city="Ghaziabad",
            delivery_state="Uttar Pradesh",
            consent_record=True,
            whatsapp_consent=True,
            status="New",
            priority="Normal"
        )
        self.db.add(self.rfq)
        self.db.flush()

        self.item = RFQItem(
            rfq_id=self.rfq.id,
            product_name="Advanced Digital Vickers Hardness Tester",
            model_or_variant="HV-50D",
            quantity=1
        )
        self.db.add(self.item)

        self.admin = AdminUser(
            username="admin_test",
            password_hash=hash_password("admin_test_pass"),
            full_name="Staff Admin",
            role="superadmin",
            is_active=True
        )
        self.db.add(self.admin)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_phone_number_normalization(self):
        """Validates that +91 7678323506 normalizes to 917678323506 without spaces or plus."""
        num, err = normalize_whatsapp_number("+91 7678323506")
        self.assertIsNone(err)
        self.assertEqual(num, "917678323506")

        num2, err2 = normalize_whatsapp_number("7678323506")
        self.assertIsNone(err2)
        self.assertEqual(num2, "917678323506")

        num3, err3 = normalize_whatsapp_number("invalid-phone")
        self.assertIsNotNone(err3)

    def test_access_token_redaction(self):
        """Verifies that META_WHATSAPP_ACCESS_TOKEN is strictly redacted from error messages."""
        with patch.object(settings, "META_WHATSAPP_ACCESS_TOKEN", "EAAX_SUPER_SECRET_TOKEN_12345"):
            leaked_msg = "Error connecting with token EAAX_SUPER_SECRET_TOKEN_12345: Bad Request"
            sanitized = _sanitize_error_text(leaked_msg)
            self.assertNotIn("EAAX_SUPER_SECRET_TOKEN_12345", sanitized)
            self.assertIn("[REDACTED_ACCESS_TOKEN]", sanitized)

    def test_meta_whatsapp_dispatch_success_records_accepted(self):
        """
        Verifies that a successful Meta API response records status='accepted' (NOT 'delivered')
        with the provider message ID (wamid).
        """
        mock_response_json = {
            "messaging_product": "whatsapp",
            "contacts": [{"input": "917678323506", "wa_id": "917678323506"}],
            "messages": [{"id": "wamid.HBgMOTE3Njc4MzIzNTA2FQIAERgSQkYwM0MyNzE5OTI1NDI3RkFEAA=="}]
        }

        mock_resp = MagicMock()
        mock_resp.status = 200
        mock_resp.read.return_value = json.dumps(mock_response_json).encode("utf-8")
        mock_resp.__enter__.return_value = mock_resp

        with patch.object(settings, "WHATSAPP_ENABLED", True), \
             patch.object(settings, "WHATSAPP_PROVIDER", "meta"), \
             patch.object(settings, "META_WHATSAPP_ACCESS_TOKEN", "test_access_token"), \
             patch.object(settings, "META_WHATSAPP_PHONE_NUMBER_ID", "108745231998821"), \
             patch("urllib.request.urlopen", return_value=mock_resp) as mock_urlopen:

            rec = _handle_whatsapp_dispatch(rfq=self.rfq, db=self.db)
            self.db.commit()

            self.assertEqual(rec.channel, "whatsapp")
            self.assertEqual(rec.status, "accepted")
            self.assertEqual(rec.recipient, "917678323506")
            self.assertEqual(rec.provider_message_id, "wamid.HBgMOTE3Njc4MzIzNTA2FQIAERgSQkYwM0MyNzE5OTI1NDI3RkFEAA==")
            self.assertIsNone(rec.error_summary)
            self.assertIsNotNone(rec.sent_at)

            # Check outbound request payload
            mock_urlopen.assert_called_once()
            req = mock_urlopen.call_args[0][0]
            self.assertEqual(req.get_method(), "POST")
            self.assertIn("108745231998821/messages", req.full_url)
            self.assertEqual(req.headers.get("Authorization"), "Bearer test_access_token")

            body = json.loads(req.data.decode("utf-8"))
            self.assertEqual(body["messaging_product"], "whatsapp")
            self.assertEqual(body["to"], "917678323506")
            self.assertEqual(body["type"], "template")
            self.assertEqual(body["template"]["name"], "hsmle_rfq_confirmation")
            params = body["template"]["components"][0]["parameters"]
            self.assertEqual(params[0]["text"], "HSM-RFQ-2026-TEST")
            self.assertEqual(params[1]["text"], "Advanced Digital Vickers Hardness Tester")

    def test_customer_opt_out_records_not_opted_in(self):
        """Verifies that if customer did not consent, status is not_opted_in and no API call is made."""
        self.rfq.whatsapp_consent = False
        self.db.commit()

        with patch.object(settings, "WHATSAPP_ENABLED", True), \
             patch.object(settings, "WHATSAPP_PROVIDER", "meta"), \
             patch.object(settings, "META_WHATSAPP_ACCESS_TOKEN", "test_token"), \
             patch.object(settings, "META_WHATSAPP_PHONE_NUMBER_ID", "12345"), \
             patch("urllib.request.urlopen") as mock_urlopen:

            rec = _handle_whatsapp_dispatch(rfq=self.rfq, db=self.db)
            self.db.commit()

            self.assertEqual(rec.status, "not_opted_in")
            self.assertFalse(mock_urlopen.called)
            self.assertIn("Customer did not opt in", rec.error_summary)

    def test_missing_credentials_records_awaiting_credentials(self):
        """Verifies that missing access token records awaiting_credentials and makes no HTTP call."""
        with patch.object(settings, "WHATSAPP_ENABLED", False), \
             patch("urllib.request.urlopen") as mock_urlopen:

            rec = _handle_whatsapp_dispatch(rfq=self.rfq, db=self.db)
            self.db.commit()

            self.assertEqual(rec.status, "awaiting_credentials")
            self.assertFalse(mock_urlopen.called)
            self.assertIn("Click-to-Chat", rec.error_summary)

    def test_duplicate_dispatch_protection(self):
        """Verifies that already accepted or delivered notifications are not resent."""
        # Insert existing accepted record
        existing = NotificationRecord(
            rfq_id=self.rfq.id,
            channel="whatsapp",
            recipient="917678323506",
            status="accepted",
            provider_message_id="wamid.EXISTING_ID_123",
            created_at=datetime.datetime.utcnow(),
            sent_at=datetime.datetime.utcnow()
        )
        self.db.add(existing)
        self.db.commit()

        with patch.object(settings, "WHATSAPP_ENABLED", True), \
             patch.object(settings, "META_WHATSAPP_ACCESS_TOKEN", "test_token"), \
             patch.object(settings, "META_WHATSAPP_PHONE_NUMBER_ID", "12345"), \
             patch("urllib.request.urlopen") as mock_urlopen:

            rec = _handle_whatsapp_dispatch(rfq=self.rfq, db=self.db)
            self.db.commit()

            self.assertFalse(mock_urlopen.called)
            self.assertEqual(rec.status, "accepted")
            self.assertEqual(rec.provider_message_id, "wamid.EXISTING_ID_123")

    def test_webhook_get_verification_token(self):
        """Verifies Meta webhook GET verification handshakes correctly."""
        with patch.object(settings, "META_WHATSAPP_WEBHOOK_VERIFY_TOKEN", "hsmle_secure_token_xyz"):
            # Valid challenge
            resp = verify_whatsapp_webhook(mode="subscribe", token="hsmle_secure_token_xyz", challenge="11559933")
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.body.decode("utf-8"), "11559933")

            # Invalid token
            with self.assertRaises(Exception) as cm:
                verify_whatsapp_webhook(mode="subscribe", token="wrong_token", challenge="11559933")
            self.assertEqual(cm.exception.status_code, 403)

    def test_webhook_post_delivery_tracking(self):
        """Verifies Meta webhook POST updates NotificationRecord to 'delivered' and 'read'."""
        # First create an accepted notification record
        rec = NotificationRecord(
            rfq_id=self.rfq.id,
            channel="whatsapp",
            recipient="917678323506",
            status="accepted",
            provider_message_id="wamid.TEST_DELIVERY_TRACKING_456",
            created_at=datetime.datetime.utcnow(),
            sent_at=datetime.datetime.utcnow()
        )
        self.db.add(rec)
        self.db.commit()

        # Simulate delivered webhook event
        delivered_payload = {
            "object": "whatsapp_business_account",
            "entry": [
                {
                    "id": "108745231998821",
                    "changes": [
                        {
                            "value": {
                                "messaging_product": "whatsapp",
                                "metadata": {"display_phone_number": "15550269382", "phone_number_id": "108745231998821"},
                                "statuses": [
                                    {
                                        "id": "wamid.TEST_DELIVERY_TRACKING_456",
                                        "status": "delivered",
                                        "timestamp": "1710000000",
                                        "recipient_id": "917678323506"
                                    }
                                ]
                            },
                            "field": "messages"
                        }
                    ]
                }
            ]
        }

        mock_req = MagicMock()
        import asyncio
        async def get_body1():
            return json.dumps(delivered_payload).encode("utf-8")
        mock_req.body = get_body1

        with patch.object(settings, "META_WHATSAPP_APP_SECRET", ""):
            res = asyncio.run(handle_whatsapp_webhook(request=mock_req, x_hub_signature_256=None, db=self.db))
            self.assertEqual(res["status"], "ok")
            self.assertEqual(res["updated_count"], 1)

            updated = self.db.query(NotificationRecord).filter(
                NotificationRecord.provider_message_id == "wamid.TEST_DELIVERY_TRACKING_456"
            ).first()
            self.assertEqual(updated.status, "delivered")

        # Now simulate 'read' webhook event
        read_payload = {
            "object": "whatsapp_business_account",
            "entry": [
                {
                    "id": "108745231998821",
                    "changes": [
                        {
                            "value": {
                                "messaging_product": "whatsapp",
                                "statuses": [
                                    {
                                        "id": "wamid.TEST_DELIVERY_TRACKING_456",
                                        "status": "read",
                                        "timestamp": "1710000050",
                                        "recipient_id": "917678323506"
                                    }
                                ]
                            },
                            "field": "messages"
                        }
                    ]
                }
            ]
        }

        mock_req2 = MagicMock()
        async def get_body2():
            return json.dumps(read_payload).encode("utf-8")
        mock_req2.body = get_body2

        with patch.object(settings, "META_WHATSAPP_APP_SECRET", ""):
            res2 = asyncio.run(handle_whatsapp_webhook(request=mock_req2, x_hub_signature_256=None, db=self.db))
            self.assertEqual(res2["status"], "ok")
            self.assertEqual(res2["updated_count"], 1)

            updated2 = self.db.query(NotificationRecord).filter(
                NotificationRecord.provider_message_id == "wamid.TEST_DELIVERY_TRACKING_456"
            ).first()
            self.assertEqual(updated2.status, "read")

        # Simulate duplicate 'read' webhook event - should be ignored (updated_count == 0)
        mock_req_dup = MagicMock()
        async def get_body_dup():
            return json.dumps(read_payload).encode("utf-8")
        mock_req_dup.body = get_body_dup

        with patch.object(settings, "META_WHATSAPP_APP_SECRET", ""):
            res_dup = asyncio.run(handle_whatsapp_webhook(request=mock_req_dup, x_hub_signature_256=None, db=self.db))
            self.assertEqual(res_dup["status"], "ok")
            self.assertEqual(res_dup["updated_count"], 0)

    def test_api_rejection_and_timeout_handling(self):
        """Verifies API HTTP 400/401 rejection and network timeout record status='failed' without leaking tokens."""
        import urllib.error
        import io

        err_json = {
            "error": {
                "message": "Invalid OAuth access token: secret_token_xyz_999",
                "type": "OAuthException",
                "code": 190,
                "error_subcode": 463
            }
        }
        http_err = urllib.error.HTTPError(
            url="https://graph.facebook.com/v20.0/12345/messages",
            code=401,
            msg="Unauthorized",
            hdrs={},
            fp=io.BytesIO(json.dumps(err_json).encode("utf-8"))
        )

        with patch.object(settings, "WHATSAPP_ENABLED", True), \
             patch.object(settings, "WHATSAPP_PROVIDER", "meta"), \
             patch.object(settings, "META_WHATSAPP_ACCESS_TOKEN", "secret_token_xyz_999"), \
             patch.object(settings, "META_WHATSAPP_PHONE_NUMBER_ID", "12345"), \
             patch("urllib.request.urlopen", side_effect=http_err):

            rec = _handle_whatsapp_dispatch(rfq=self.rfq, db=self.db)
            self.db.commit()

            self.assertEqual(rec.status, "failed")
            self.assertIsNone(rec.provider_message_id)
            self.assertNotIn("secret_token_xyz_999", rec.error_summary)
            self.assertIn("[REDACTED_ACCESS_TOKEN]", rec.error_summary)
            self.assertIn("190", rec.error_summary)

        # Now test network timeout
        with patch.object(settings, "WHATSAPP_ENABLED", True), \
             patch.object(settings, "WHATSAPP_PROVIDER", "meta"), \
             patch.object(settings, "META_WHATSAPP_ACCESS_TOKEN", "secret_token_xyz_999"), \
             patch.object(settings, "META_WHATSAPP_PHONE_NUMBER_ID", "12345"), \
             patch("urllib.request.urlopen", side_effect=TimeoutError("Request timed out after 15s")):

            rec_timeout = _handle_whatsapp_dispatch(rfq=self.rfq, db=self.db, existing_record=rec)
            self.db.commit()

            self.assertEqual(rec_timeout.status, "failed")
            self.assertIn("timed out", rec_timeout.error_summary)
            self.assertNotIn("secret_token_xyz_999", rec_timeout.error_summary)

    def test_failure_isolation_from_rfq_email_and_sms_mock(self):
        """
        Verifies that when Meta WhatsApp fails, RFQ submission, Google Apps Script email notifications,
        and MSG91 SMS mock-mode notifications still succeed completely.
        """
        from backend.routers.enquiries import submit_rfq
        from backend.schemas import RFQCreate, RFQItemCreate

        payload = RFQCreate(
            customer_name="Testing Client",
            company_name="HSMLE Lab",
            email="isolation.test@example.com",
            phone="+91 7678323506",
            city="Ghaziabad",
            state="Uttar Pradesh",
            consent=True,
            whatsapp_consent=True,
            items=[
                RFQItemCreate(
                    product_name="Rockwell Hardness Tester",
                    model_number="RAS-150",
                    quantity=1
                )
            ]
        )

        def side_effect_router(req, timeout=15):
            url = req.full_url if hasattr(req, "full_url") else str(req)
            if "graph.facebook.com" in url:
                raise TimeoutError("Meta Cloud API unreachable")
            # Google Apps Script mock success
            mock_gas = MagicMock()
            mock_gas.status = 200
            mock_gas.geturl.return_value = url
            mock_gas.headers = {"Content-Type": "application/json"}
            mock_gas.read.return_value = json.dumps({"success": True, "status": "sent", "messageId": "gas-ok-123"}).encode("utf-8")
            mock_gas.__enter__.return_value = mock_gas
            return mock_gas

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"), \
             patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/AKfycbx_valid/exec"), \
             patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "a" * 64), \
             patch.object(settings, "WHATSAPP_ENABLED", True), \
             patch.object(settings, "WHATSAPP_PROVIDER", "meta"), \
             patch.object(settings, "META_WHATSAPP_ACCESS_TOKEN", "valid_meta_token_123"), \
             patch.object(settings, "META_WHATSAPP_PHONE_NUMBER_ID", "9988776655"), \
             patch.object(settings, "SMS_ENABLED", True), \
             patch.object(settings, "SMS_PROVIDER", "msg91"), \
             patch.object(settings, "SMS_MOCK_MODE", True), \
             patch("urllib.request.urlopen", side_effect=side_effect_router):

            res = submit_rfq(payload=payload, db=self.db)
            self.assertTrue(res["success"])
            self.assertTrue(res["rfq_number"].startswith("HSM-RFQ-"))

            channels = {n["channel"]: n["status"] for n in res["notifications"]}
            self.assertEqual(channels.get("email"), "sent")
            self.assertEqual(channels.get("whatsapp"), "failed")
            self.assertEqual(channels.get("sms"), "mocked")

    def test_staff_retry_action(self):
        """Verifies staff retry endpoint updates a previously failed WhatsApp record."""
        failed_rec = NotificationRecord(
            rfq_id=self.rfq.id,
            channel="whatsapp",
            recipient="917678323506",
            status="failed",
            error_summary="Temporary connection timeout",
            created_at=datetime.datetime.utcnow()
        )
        self.db.add(failed_rec)
        self.db.commit()

        mock_response_json = {
            "messaging_product": "whatsapp",
            "messages": [{"id": "wamid.RETRY_SUCCESS_789"}]
        }
        mock_resp = MagicMock()
        mock_resp.status = 200
        mock_resp.read.return_value = json.dumps(mock_response_json).encode("utf-8")
        mock_resp.__enter__.return_value = mock_resp

        with patch.object(settings, "WHATSAPP_ENABLED", True), \
             patch.object(settings, "META_WHATSAPP_ACCESS_TOKEN", "test_token"), \
             patch.object(settings, "META_WHATSAPP_PHONE_NUMBER_ID", "12345"), \
             patch("urllib.request.urlopen", return_value=mock_resp):

            result = retry_enquiry_whatsapp(enquiry_id=self.rfq.id, admin=self.admin, db=self.db)
            self.assertTrue(result["success"])
            self.assertEqual(result["status"], "accepted")
            self.assertEqual(result["provider_message_id"], "wamid.RETRY_SUCCESS_789")


if __name__ == "__main__":
    unittest.main()
