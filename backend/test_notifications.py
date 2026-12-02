"""
HSMLE INDIA Corporation — Phase 2 Notification Test Suite
Tests for:
1. Brevo Transactional Email API Dispatch & Response Parsing
2. Customer Thank-You Acknowledgement & Sales Notification Separation
3. Multi-Product Email Table & Specification Rendering
4. Missing Provider Credentials Handling (awaiting_credentials status)
5. Provider Errors (HTTP 401, HTTP 400) and Network Timeouts
6. Duplicate Email Prevention on Retry
7. Full RFQ Submission Flow, Database Persistence & Notification Records
8. Staff Portal Admin API Notification Record Visibility

All tests use in-memory SQLite and mocked email provider responses.
No real emails are dispatched.
"""

import unittest
import os
os.environ.setdefault("DISABLE_SQLALCHEMY_C_EXTENSIONS", "1")
from unittest.mock import patch, MagicMock
import urllib.error
import io
import json
import datetime
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from pathlib import Path

from backend.database import Base
from backend.models import Customer, RFQSubmission, RFQItem, NotificationRecord, AdminUser
from backend.auth import hash_password
from backend.config import settings, company_config
from backend.services.notification_service import (
    send_rfq_notifications,
    _handle_email_dispatch,
    _handle_sms_dispatch,
    _dispatch_google_apps_script,
    _dispatch_brevo,
    _dispatch_sendgrid,
    _dispatch_smtp,
    retry_notification,
    retry_sms_notification
)
from backend.services.sms_service import normalize_mobile_number, send_msg91_rfq_sms
from backend.routers.enquiries import submit_rfq
from backend.routers.admin import list_enquiries, retry_enquiry_email, retry_enquiry_sms, RetryEmailRequest
from backend.schemas import RFQCreate, RFQItemCreate


class TestNotificationService(unittest.TestCase):
    def setUp(self):
        # In-memory SQLite for complete isolation
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
        Base.metadata.create_all(self.engine)
        self.SessionLocal = sessionmaker(bind=self.engine)
        self.db = self.SessionLocal()

        # Seed sample customer and RFQ
        self.customer = Customer(
            full_name="Rajesh Sharma <script>alert(1)</script>",
            company_name="Apex Precision Labs & Engineering Ltd.",
            business_email="rajesh.sharma@example.com",
            mobile_number="+91-9876543210"
        )
        self.db.add(self.customer)
        self.db.flush()

        self.rfq = RFQSubmission(
            enquiry_reference="HSM-RFQ-2026-TEST",
            customer_id=self.customer.id,
            delivery_city="Noida",
            delivery_state="Uttar Pradesh",
            technical_requirements="Special gripping jaws for ASTM E8 tensile testing & <b>corrosion</b>",
            whatsapp_consent=True,
            status="New",
            priority="Normal",
            assigned_to="Sales Metrology Desk"
        )
        self.db.add(self.rfq)
        self.db.flush()

        self.item1 = RFQItem(
            rfq_id=self.rfq.id,
            product_name="Universal Testing Machine 10kN",
            model_or_variant="UTM-10KN",
            quantity=1,
            item_requirements="Load cell accuracy 0.5% & extensometer"
        )
        self.item2 = RFQItem(
            rfq_id=self.rfq.id,
            product_name="Optical Emission Spectrometer",
            model_or_variant="OES-800",
            quantity=2,
            item_requirements="Fe and Al calibration blocks"
        )
        self.db.add_all([self.item1, self.item2])
        self.db.commit()

        # Seed admin user for staff portal testing
        self.admin_user = AdminUser(
            username="admin_test",
            password_hash=hash_password("Pass123!"),
            full_name="Staff Admin",
            role="admin",
            is_active=True
        )
        self.db.add(self.admin_user)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    # ------------------------------------------------------------------
    # 1. Brevo Transactional Email Tests
    # ------------------------------------------------------------------
    def test_brevo_mock_successful_delivery(self):
        """When BREVO_API_KEY is provided and Brevo returns 201 Created, record status must be 'sent'."""
        mock_response = MagicMock()
        mock_response.status = 201
        mock_response.read.return_value = json.dumps({
            "messageId": "<202610291415.1234567890@smtp-relay.mailin.fr>"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "BREVO_API_KEY", "xkeysib-mock-test-key"):
            with patch.object(settings, "EMAIL_PROVIDER", "brevo"):
                with patch("urllib.request.urlopen", return_value=mock_response) as mock_urlopen:
                    records = send_rfq_notifications(rfq=self.rfq, db=self.db)

                    email_records = [r for r in records if r.channel == "email"]
                    self.assertEqual(len(email_records), 2, "Must send sales alert and customer acknowledgement")

                    for r in email_records:
                        self.assertEqual(r.status, "sent")
                        self.assertEqual(r.provider_message_id, "<202610291415.1234567890@smtp-relay.mailin.fr>")
                        self.assertIsNone(r.error_summary)
                        self.assertIsNotNone(r.sent_at)

                    # Verify HTTP request headers & payload to Brevo API
                    self.assertTrue(mock_urlopen.called)
                    call_arg = mock_urlopen.call_args[0][0]
                    self.assertEqual(call_arg.full_url, "https://api.brevo.com/v3/smtp/email")
                    self.assertEqual(call_arg.headers["Api-key"], "xkeysib-mock-test-key")
                    self.assertEqual(call_arg.headers["Content-type"], "application/json")

                    payload = json.loads(call_arg.data.decode("utf-8"))
                    self.assertEqual(payload["sender"]["email"], settings.EMAIL_FROM)
                    self.assertEqual(payload["replyTo"]["email"], company_config.SALES_EMAIL)

    def test_unconfigured_brevo_creates_awaiting_credentials_record(self):
        """When BREVO_API_KEY is not set, notification must record awaiting_credentials without failing RFQ."""
        with patch.object(settings, "BREVO_API_KEY", ""):
            with patch.object(settings, "EMAIL_PROVIDER", "brevo"):
                records = send_rfq_notifications(rfq=self.rfq, db=self.db)

                email_records = [r for r in records if r.channel == "email"]
                self.assertEqual(len(email_records), 2)
                for r in email_records:
                    self.assertEqual(r.status, "awaiting_credentials")
                    self.assertIn("BREVO_API_KEY", r.error_summary)

                # Verify RFQ in database remains completely intact
                db_rfq = self.db.query(RFQSubmission).filter_by(id=self.rfq.id).first()
                self.assertIsNotNone(db_rfq)
                self.assertEqual(db_rfq.enquiry_reference, "HSM-RFQ-2026-TEST")

    def test_brevo_http_error_does_not_corrupt_rfq(self):
        """When Brevo returns HTTP 401 Unauthorized, failure is logged cleanly and RFQ remains intact."""
        error_json = json.dumps({
            "code": "unauthorized",
            "message": "Key not found"
        }).encode("utf-8")
        fp = io.BytesIO(error_json)
        http_error = urllib.error.HTTPError(
            url="https://api.brevo.com/v3/smtp/email",
            code=401,
            msg="Unauthorized",
            hdrs={},
            fp=fp
        )

        now = datetime.datetime.now(datetime.timezone.utc)
        with patch.object(settings, "BREVO_API_KEY", "xkeysib-invalid"):
            with patch("urllib.request.urlopen", side_effect=http_error):
                rec = _dispatch_brevo(
                    rfq=self.rfq,
                    recipient="customer@example.com",
                    customer_name="Rajesh Sharma",
                    is_sales_alert=False,
                    subject="Quotation Acknowledgement",
                    body_text="Test Body",
                    body_html="<p>Test</p>",
                    db=self.db,
                    now=now
                )
                self.assertEqual(rec.status, "failed")
                self.assertIn("HTTP 401", rec.error_summary)
                self.assertIn("Key not found", rec.error_summary)

                # Check database record
                db_record = self.db.query(NotificationRecord).filter_by(recipient="customer@example.com").first()
                self.assertIsNotNone(db_record)
                self.assertEqual(db_record.status, "failed")

    def test_brevo_network_timeout_handled_gracefully(self):
        """When Brevo request times out, record status is 'failed' with safe transmission error."""
        now = datetime.datetime.now(datetime.timezone.utc)
        timeout_err = TimeoutError("Connection timed out after 12 seconds")

        with patch.object(settings, "BREVO_API_KEY", "xkeysib-test"):
            with patch("urllib.request.urlopen", side_effect=timeout_err):
                rec = _dispatch_brevo(
                    rfq=self.rfq,
                    recipient="sales@hsmleindia.com",
                    customer_name="Sales Desk",
                    is_sales_alert=True,
                    subject="New RFQ Alert",
                    body_text="Test Body",
                    body_html="<p>Test</p>",
                    db=self.db,
                    now=now
                )
                self.assertEqual(rec.status, "failed")
                self.assertIn("Connection timed out", rec.error_summary)

    # ------------------------------------------------------------------
    # 2. Template Structure, Multi-Product & HTML Escaping
    # ------------------------------------------------------------------
    def test_customer_thank_you_and_sales_alert_content_separation(self):
        """
        Verifies:
        1. Customer acknowledgement email contains next steps, reference ID, helpline, and requested items.
        2. Internal sales alert contains buyer contact details and delivery location without exposing internal staff notes.
        3. All multi-product items are present in both emails.
        """
        captured_payloads = []

        def fake_urlopen(req, timeout=12):
            payload = json.loads(req.data.decode("utf-8"))
            captured_payloads.append(payload)
            mock_res = MagicMock()
            mock_res.status = 201
            mock_res.read.return_value = json.dumps({"messageId": "msg-phase2-test"}).encode("utf-8")
            mock_res.__enter__.return_value = mock_res
            return mock_res

        with patch.object(settings, "BREVO_API_KEY", "xkeysib-mock-key"):
            with patch.object(settings, "EMAIL_PROVIDER", "brevo"):
                with patch("urllib.request.urlopen", side_effect=fake_urlopen):
                    send_rfq_notifications(rfq=self.rfq, db=self.db)

        self.assertEqual(len(captured_payloads), 2)
        customer_payload = next(p for p in captured_payloads if p["to"][0]["email"] == "rajesh.sharma@example.com")
        sales_payload = next(p for p in captured_payloads if p["to"][0]["email"] == settings.RFQ_NOTIFICATION_EMAIL)

        # 1. Sales Alert Checks
        sales_to = sales_payload["to"][0]["email"]
        self.assertEqual(sales_to, settings.RFQ_NOTIFICATION_EMAIL)
        self.assertIn("[New RFQ]", sales_payload["subject"])
        self.assertIn("HSM-RFQ-2026-TEST", sales_payload["subject"])
        self.assertIn("Rajesh Sharma", sales_payload["htmlContent"])
        self.assertIn("Apex Precision Labs", sales_payload["htmlContent"])
        self.assertIn("Noida", sales_payload["htmlContent"])
        # Ensure internal notes are NOT exposed in customer or sales notification
        self.assertNotIn("Quotation request submitted via official portal.", sales_payload["htmlContent"])

        # 2. Customer Acknowledgement Checks
        customer_to = customer_payload["to"][0]["email"]
        self.assertEqual(customer_to, "rajesh.sharma@example.com")
        self.assertEqual(customer_payload["subject"], "RFQ Received – HSMLE INDIA Corporation")
        self.assertIn("Thank you for contacting HSMLE INDIA Corporation. We have received your quotation request.", customer_payload["htmlContent"])
        self.assertIn("Reference: HSM-RFQ-2026-TEST", customer_payload["textContent"])
        self.assertIn("Our technical sales team will review your requirements and contact you regarding the quotation.", customer_payload["htmlContent"])
        self.assertIn("Regards,", customer_payload["htmlContent"])
        self.assertIn("HSMLE INDIA Corporation", customer_payload["htmlContent"])
        self.assertIn(company_config.PRIMARY_PHONE, customer_payload["htmlContent"])
        self.assertIn(company_config.GSTIN, customer_payload["htmlContent"])

        # 3. Both emails must contain ALL requested multi-products
        for payload in [sales_payload, customer_payload]:
            html_body = payload["htmlContent"]
            self.assertIn("Universal Testing Machine 10kN", html_body)
            self.assertIn("UTM-10KN", html_body)
            self.assertIn("Optical Emission Spectrometer", html_body)
            self.assertIn("OES-800", html_body)
            # HTML escaping check
            self.assertNotIn("<script>", html_body)
            self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", html_body)

    # ------------------------------------------------------------------
    # 3. Duplicate Delivery Protection on Retry
    # ------------------------------------------------------------------
    def test_duplicate_notification_protection_on_retry(self):
        """When an email has already been recorded as 'sent' for an RFQ, a retry must not dispatch another email."""
        # Pre-seed a 'sent' notification record
        existing = NotificationRecord(
            rfq_id=self.rfq.id,
            channel="email",
            recipient="rajesh.sharma@example.com",
            status="sent",
            provider_message_id="brevo-prev-uuid-999",
            sent_at=datetime.datetime.now(datetime.timezone.utc)
        )
        self.db.add(existing)
        self.db.commit()

        with patch.object(settings, "BREVO_API_KEY", "xkeysib-mock-key"):
            with patch.object(settings, "EMAIL_PROVIDER", "brevo"):
                with patch("urllib.request.urlopen") as mock_urlopen:
                    rec = _handle_email_dispatch(
                        rfq=self.rfq,
                        recipient="rajesh.sharma@example.com",
                        is_sales_alert=False,
                        db=self.db
                    )
                    self.assertEqual(rec.status, "sent")
                    self.assertEqual(rec.provider_message_id, "brevo-prev-uuid-999")
                    # urlopen must NOT have been called because duplicate check short-circuited
                    mock_urlopen.assert_not_called()

    # ------------------------------------------------------------------
    # 4. Full RFQ Submission Flow & Staff Portal API Visibility
    # ------------------------------------------------------------------
    def test_full_rfq_submission_and_staff_portal_notification_records(self):
        """
        End-to-end integration test:
        1. Submits multi-product RFQ via submit_rfq.
        2. Verifies database persistence of customer, RFQ, and items.
        3. Verifies automated notification records are generated.
        4. Verifies Staff Portal list_enquiries endpoint exposes the notification logs.
        """
        payload = RFQCreate(
            customer_name="Dr. Vikram Anand",
            company_name="Anand Materials Testing Ltd",
            email="vikram.anand@anandtesting.in",
            phone="+91-9822334455",
            city="Faridabad",
            state="Haryana",
            application_notes="Automotive spring fatigue testing",
            consent=True,
            items=[
                RFQItemCreate(
                    product_slug="universal-testing-machine",
                    product_name="Universal Testing Machine 50kN",
                    model_number="UTM-50KN",
                    quantity=1,
                    target_specs="Servo electric 0.5% accuracy"
                ),
                RFQItemCreate(
                    product_slug="vickers-hardness-tester",
                    product_name="Micro Vickers Hardness Tester",
                    model_number="MVH-10",
                    quantity=2,
                    target_specs="HV 0.01 to HV 2"
                )
            ]
        )

        mock_brevo_response = MagicMock()
        mock_brevo_response.status = 201
        mock_brevo_response.read.return_value = json.dumps({
            "messageId": "<brevo-test-e2e-uuid>"
        }).encode("utf-8")
        mock_brevo_response.__enter__.return_value = mock_brevo_response

        with patch.object(settings, "BREVO_API_KEY", "xkeysib-live-mock"):
            with patch.object(settings, "EMAIL_PROVIDER", "brevo"):
                with patch("urllib.request.urlopen", return_value=mock_brevo_response):
                    res = submit_rfq(payload=payload, db=self.db)

        self.assertTrue(res["success"])
        ref = res["enquiry_reference"]
        self.assertTrue(ref.startswith("HSM-RFQ-"))
        self.assertEqual(res["customer"]["email"], "vikram.anand@anandtesting.in")
        self.assertEqual(res["items_count"], 2)

        # 1. Verify RFQ and items exist in DB
        rfq_db = self.db.query(RFQSubmission).filter_by(enquiry_reference=ref).first()
        self.assertIsNotNone(rfq_db)
        self.assertEqual(len(rfq_db.items), 2)
        self.assertEqual(rfq_db.customer.company_name, "Anand Materials Testing Ltd")

        # 2. Verify NotificationRecords exist in DB
        notifs = self.db.query(NotificationRecord).filter_by(rfq_id=rfq_db.id).all()
        email_notifs = [n for n in notifs if n.channel == "email"]
        self.assertEqual(len(email_notifs), 2)
        for n in email_notifs:
            self.assertEqual(n.status, "sent")
            self.assertEqual(n.provider_message_id, "<brevo-test-e2e-uuid>")

        # 3. Verify Staff Portal list_enquiries endpoint returns the notifications
        staff_enquiries = list_enquiries(
            page=1,
            limit=20,
            admin=self.admin_user,
            db=self.db
        )
        self.assertGreater(staff_enquiries["total"], 0)
        matched_enq = next(e for e in staff_enquiries["items"] if e["enquiry_reference"] == ref)
        self.assertEqual(matched_enq["customer_name"], "Dr. Vikram Anand")
        self.assertEqual(len(matched_enq["items"]), 2)
        self.assertGreaterEqual(len(matched_enq["notifications"]), 2)
        # Verify notification channels and recipients are visible in Staff Portal
        recipients = [n["recipient"] for n in matched_enq["notifications"]]
        self.assertIn("vikram.anand@anandtesting.in", recipients)

    # ------------------------------------------------------------------
    # 5. Email Retry Functionality & Admin Action
    # ------------------------------------------------------------------
    def test_retry_notification_success_updates_existing_record(self):
        """When an email previously failed, retrying it successfully updates the existing record to 'sent'."""
        # 1. Pre-seed a failed record
        failed_rec = NotificationRecord(
            rfq_id=self.rfq.id,
            channel="email",
            recipient="rajesh.sharma@example.com",
            status="failed",
            error_summary="Previous transmission error"
        )
        self.db.add(failed_rec)
        self.db.commit()

        mock_response = MagicMock()
        mock_response.status = 201
        mock_response.read.return_value = json.dumps({"messageId": "brevo-retried-ok-123"}).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "BREVO_API_KEY", "xkeysib-mock-retry"):
            with patch.object(settings, "EMAIL_PROVIDER", "brevo"):
                with patch("urllib.request.urlopen", return_value=mock_response):
                    res = retry_notification(rfq_id=self.rfq.id, target="customer", db=self.db)

        self.assertTrue(res["success"])
        self.assertEqual(res["status"], "sent")
        self.assertEqual(res["provider_message_id"], "brevo-retried-ok-123")

        # Verify DB: exactly 1 record for this recipient, updated to sent
        records = self.db.query(NotificationRecord).filter_by(
            rfq_id=self.rfq.id,
            channel="email",
            recipient="rajesh.sharma@example.com"
        ).all()
        self.assertEqual(len(records), 1, "Must update existing record in place rather than creating duplicate row")
        self.assertEqual(records[0].status, "sent")
        self.assertEqual(records[0].provider_message_id, "brevo-retried-ok-123")

    def test_retry_notification_duplicate_safeguard(self):
        """Retrying an email that is already 'sent' returns early without contacting the provider."""
        sent_rec = NotificationRecord(
            rfq_id=self.rfq.id,
            channel="email",
            recipient="rajesh.sharma@example.com",
            status="sent",
            provider_message_id="existing-msg-id"
        )
        self.db.add(sent_rec)
        self.db.commit()

        with patch("urllib.request.urlopen") as mock_url:
            res = retry_notification(rfq_id=self.rfq.id, target="customer", db=self.db)
            mock_url.assert_not_called()

        self.assertTrue(res["success"])
        self.assertEqual(res["status"], "sent")
        self.assertIn("Duplicate sending prevented", res["message"])

    def test_admin_router_retry_email_endpoint(self):
        """Admin POST /api/admin/enquiries/{id}/retry-email triggers retry and returns JSON outcome."""
        mock_response = MagicMock()
        mock_response.status = 201
        mock_response.read.return_value = json.dumps({"messageId": "brevo-admin-retry-999"}).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "BREVO_API_KEY", "xkeysib-admin-test"):
            with patch.object(settings, "EMAIL_PROVIDER", "brevo"):
                with patch("urllib.request.urlopen", return_value=mock_response):
                    result = retry_enquiry_email(
                        enquiry_id=self.rfq.id,
                        body=RetryEmailRequest(target="customer"),
                        admin=self.admin_user,
                        db=self.db
                    )

        self.assertTrue(result["success"])
        self.assertEqual(result["status"], "sent")
        self.assertEqual(result["provider_message_id"], "brevo-admin-retry-999")

    # ------------------------------------------------------------------
    # 6. SMTP Provider Tests
    # ------------------------------------------------------------------
    def test_smtp_mock_successful_delivery(self):
        """When SMTP credentials are provided and EMAIL_PROVIDER='smtp', email is sent via smtplib.SMTP."""
        with patch.object(settings, "EMAIL_PROVIDER", "smtp"):
            with patch.object(settings, "SMTP_HOST", "smtp-relay.brevo.com"):
                with patch.object(settings, "SMTP_PORT", 587):
                    with patch.object(settings, "SMTP_USERNAME", "test-user@hsmleindia.com"):
                        with patch.object(settings, "SMTP_PASSWORD", "test-password-123"):
                            with patch("smtplib.SMTP") as mock_smtp_cls:
                                mock_server = MagicMock()
                                mock_smtp_cls.return_value.__enter__.return_value = mock_server

                                records = send_rfq_notifications(rfq=self.rfq, db=self.db)
                                email_records = [r for r in records if r.channel == "email"]
                                self.assertEqual(len(email_records), 2)
                                for r in email_records:
                                    self.assertEqual(r.status, "sent")
                                    self.assertTrue(r.provider_message_id.startswith("smtp-"))

                                self.assertTrue(mock_server.starttls.called)
                                self.assertTrue(mock_server.login.called)
                                self.assertTrue(mock_server.send_message.called)

    def test_smtp_missing_credentials_records_awaiting(self):
        """When EMAIL_PROVIDER='smtp' but SMTP_USERNAME is empty, status is recorded as awaiting_credentials."""
        with patch.object(settings, "EMAIL_PROVIDER", "smtp"):
            with patch.object(settings, "SMTP_HOST", "smtp-relay.brevo.com"):
                with patch.object(settings, "SMTP_USERNAME", ""):
                    with patch.object(settings, "SMTP_PASSWORD", ""):
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)
                        email_records = [r for r in records if r.channel == "email"]
                        self.assertEqual(len(email_records), 2)
                        for r in email_records:
                            self.assertEqual(r.status, "awaiting_credentials")
                            self.assertIn("SMTP credentials", r.error_summary)

    # ------------------------------------------------------------------
    # 7. Google Apps Script MailApp Provider Tests
    # ------------------------------------------------------------------
    def test_gas_mock_successful_delivery(self):
        """When GOOGLE_APPS_SCRIPT_URL & SECRET are configured and GAS returns 200 with success:true, status is 'sent'."""
        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.read.return_value = json.dumps({
            "success": True,
            "status": "sent",
            "message_id": "gas-1730200000-TESTREF",
            "remaining_quota": 99,
            "timestamp": "2026-10-29T12:00:00.000Z"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST_DEPLOYMENT/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "super-secret-key-123"):
                    with patch("urllib.request.urlopen", return_value=mock_response) as mock_urlopen:
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)
                        email_records = [r for r in records if r.channel == "email"]
                        self.assertEqual(len(email_records), 2)
                        
                        # Verify customer acknowledgement
                        cust_rec = next(r for r in email_records if r.recipient == "rajesh.sharma@example.com")
                        self.assertEqual(cust_rec.status, "sent")
                        self.assertEqual(cust_rec.provider_message_id, "gas-1730200000-TESTREF")
                        self.assertIsNone(cust_rec.error_summary)

                        # Verify request payload sent to Google Apps Script for customer acknowledgement
                        self.assertTrue(mock_urlopen.called)
                        gas_calls = [
                            json.loads(c[0][0].data.decode("utf-8"))
                            for c in mock_urlopen.call_args_list
                            if c[0][0].full_url == "https://script.google.com/macros/s/TEST_DEPLOYMENT/exec"
                        ]
                        cust_payload = next(p for p in gas_calls if p["to"] == "rajesh.sharma@example.com")
                        self.assertEqual(cust_payload["secret"], "super-secret-key-123")
                        self.assertEqual(cust_payload["rfq_reference"], self.rfq.enquiry_reference)
                        self.assertIn("Hello Rajesh Sharma", cust_payload["body_text"])
                        self.assertIn(self.rfq.enquiry_reference, cust_payload["body_text"])

    def test_gas_missing_credentials_records_awaiting(self):
        """When EMAIL_PROVIDER='google_apps_script' but URL or SECRET is missing, status is recorded as awaiting_credentials."""
        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", ""):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", ""):
                    records = send_rfq_notifications(rfq=self.rfq, db=self.db)
                    email_records = [r for r in records if r.channel == "email"]
                    self.assertEqual(len(email_records), 2)
                    for r in email_records:
                        self.assertEqual(r.status, "awaiting_credentials")
                        self.assertIn("GOOGLE_APPS_SCRIPT_URL", r.error_summary)

    def test_gas_invalid_secret_rejection(self):
        """When Google Apps Script returns success:false due to invalid secret, status is recorded as 'failed'."""
        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.read.return_value = json.dumps({
            "success": False,
            "status": "failed",
            "error": "Unauthorized: Invalid or missing authentication secret"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST_DEPLOYMENT/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "wrong-secret"):
                    with patch("urllib.request.urlopen", return_value=mock_response):
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)
                        email_records = [r for r in records if r.channel == "email"]
                        for r in email_records:
                            self.assertEqual(r.status, "failed")
                            self.assertIn("Unauthorized", r.error_summary)

    def test_gas_network_timeout_does_not_corrupt_rfq(self):
        """Network error or timeout contacting Google Apps Script marks notification as failed without corrupting RFQ data."""
        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST_DEPLOYMENT/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "test-secret"):
                    with patch("urllib.request.urlopen", side_effect=urllib.error.URLError("Connection timed out")):
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)
                        email_records = [r for r in records if r.channel == "email"]
                        for r in email_records:
                            self.assertEqual(r.status, "failed")
                            self.assertIn("Connection timed out", r.error_summary)

        # Confirm RFQ in database is intact
        persisted_rfq = self.db.query(RFQSubmission).filter_by(id=self.rfq.id).first()
        self.assertIsNotNone(persisted_rfq)
        self.assertEqual(len(persisted_rfq.items), 2)
        self.assertEqual(persisted_rfq.enquiry_reference, "HSM-RFQ-2026-TEST")

    def test_gas_end_to_end_rfq_submission_auto_notification(self):
        """Submitting an RFQ via submit_rfq automatically triggers Google Apps Script email dispatch with customer email."""
        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.read.return_value = json.dumps({
            "success": True,
            "status": "sent",
            "message_id": "gas-auto-submit-998877"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        rfq_payload = RFQCreate(
            customer_name="Vikramaditya Verma",
            company_name="Verma Metallurgical Works",
            email="vikram.verma@example-client.com",
            phone="+91-9988776655",
            city="Faridabad",
            state="Haryana",
            application_notes="Rockwell Hardness Tester with diamond indenter",
            items=[
                RFQItemCreate(
                    product_id=None,
                    product_name="Digital Rockwell Hardness Tester",
                    model_number="HR-150D",
                    quantity=1,
                    target_specs="Pre-calibrated with ISO 6508 standard blocks"
                )
            ]
        )

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "gas-test-secret"):
                    with patch("urllib.request.urlopen", return_value=mock_response) as mock_urlopen:
                        result = submit_rfq(payload=rfq_payload, db=self.db)

        self.assertTrue(result["success"])
        ref = result["enquiry_reference"]
        self.assertTrue(ref.startswith("HSM-RFQ-"))

        # Look up saved RFQ in database
        saved_rfq = self.db.query(RFQSubmission).filter_by(enquiry_reference=ref).first()
        self.assertIsNotNone(saved_rfq)

        # Verify notification records in DB
        cust_notif = self.db.query(NotificationRecord).filter_by(
            rfq_id=saved_rfq.id,
            channel="email",
            recipient="vikram.verma@example-client.com"
        ).first()
        self.assertIsNotNone(cust_notif, "Must create automated customer acknowledgement notification record")
        self.assertEqual(cust_notif.status, "sent")
        self.assertEqual(cust_notif.provider_message_id, "gas-auto-submit-998877")

    def test_gas_payload_contract_reconciliation_aliases(self):
        """Verifies that Google Apps Script payload contains both snake_case and camelCase/legacy aliases for full contract reconciliation."""
        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.read.return_value = json.dumps({
            "success": True,
            "status": "sent",
            "message_id": "gas-alias-contract-test"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "gas-test-secret"):
                    with patch("urllib.request.urlopen", return_value=mock_response) as mock_urlopen:
                        send_rfq_notifications(rfq=self.rfq, db=self.db)

                        gas_calls = [
                            json.loads(c[0][0].data.decode("utf-8"))
                            for c in mock_urlopen.call_args_list
                            if c[0][0].full_url == "https://script.google.com/macros/s/TEST/exec"
                        ]
                        cust_payload = next(p for p in gas_calls if p["to"] == "rajesh.sharma@example.com")

                        # Verify both primary (snake_case) and reconciled alias (camelCase/legacy) fields
                        self.assertEqual(cust_payload["to"], "rajesh.sharma@example.com")
                        self.assertEqual(cust_payload["recipient"], "rajesh.sharma@example.com")
                        self.assertEqual(cust_payload["customer_name"], self.customer.full_name)
                        self.assertEqual(cust_payload["customerName"], self.customer.full_name)
                        self.assertEqual(cust_payload["rfq_reference"], self.rfq.enquiry_reference)
                        self.assertEqual(cust_payload["reference"], self.rfq.enquiry_reference)
                        self.assertIn("idempotency_key", cust_payload)
                        self.assertIn("idempotencyKey", cust_payload)
                        self.assertEqual(cust_payload["idempotency_key"], cust_payload["idempotencyKey"])
                        self.assertEqual(cust_payload["reply_to"], company_config.SALES_EMAIL)
                        self.assertEqual(cust_payload["replyTo"], company_config.SALES_EMAIL)
                        self.assertEqual(cust_payload["sender_name"], settings.EMAIL_FROM_NAME)
                        self.assertEqual(cust_payload["senderName"], settings.EMAIL_FROM_NAME)

    def test_gas_retry_awaiting_credentials_updates_in_place(self):
        """Retrying an existing 'awaiting_credentials' record after configuring GAS credentials updates the record to 'sent' in-place without duplicates."""
        # 1. Pre-seed awaiting_credentials record
        awaiting_rec = NotificationRecord(
            rfq_id=self.rfq.id,
            channel="email",
            recipient="rajesh.sharma@example.com",
            status="awaiting_credentials",
            error_summary="GOOGLE_APPS_SCRIPT_URL or GOOGLE_APPS_SCRIPT_SECRET is not configured with active credentials in .env."
        )
        self.db.add(awaiting_rec)
        self.db.commit()

        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.read.return_value = json.dumps({
            "success": True,
            "status": "sent",
            "message_id": "gas-retry-updated-4455"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "active-secret"):
                    with patch("urllib.request.urlopen", return_value=mock_response):
                        res = retry_notification(rfq_id=self.rfq.id, target="customer", db=self.db)

        self.assertTrue(res["success"])
        self.assertEqual(res["status"], "sent")
        self.assertEqual(res["provider_message_id"], "gas-retry-updated-4455")

        # Verify only 1 record exists in DB for this recipient and was updated in-place
        records = self.db.query(NotificationRecord).filter_by(
            rfq_id=self.rfq.id,
            channel="email",
            recipient="rajesh.sharma@example.com"
        ).all()
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0].status, "sent")
        self.assertEqual(records[0].provider_message_id, "gas-retry-updated-4455")
        self.assertIsNone(records[0].error_summary)

    def test_gas_quota_exceeded_error_logged(self):
        """When Google MailApp daily quota is exhausted, status is recorded as 'failed' with descriptive quota error."""
        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.read.return_value = json.dumps({
            "success": False,
            "status": "failed",
            "error": "Quota Exceeded: Google MailApp daily email limit reached for this account"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "active-secret"):
                    with patch("urllib.request.urlopen", return_value=mock_response):
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)

        email_records = [r for r in records if r.channel == "email"]
        for r in email_records:
            self.assertEqual(r.status, "failed")
            self.assertIn("Quota Exceeded", r.error_summary)

    def test_gas_html_login_page_detection_error_summary(self):
        """When GAS returns an HTML Google login page (access not set to Anyone), backend sets status 'failed' with actionable advice."""
        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.read.return_value = b"<!DOCTYPE html><html><head><title>Sign in - Google Accounts</title></head><body>Login</body></html>"
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "active-secret"):
                    with patch("urllib.request.urlopen", return_value=mock_response):
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)

        email_records = [r for r in records if r.channel == "email"]
        for r in email_records:
            self.assertEqual(r.status, "failed")
            self.assertIn("HTML login page", r.error_summary)
            self.assertIn("Anyone", r.error_summary)

    def test_gas_redirect_html_detection(self):
        """When HTTP redirect Location leads to an HTML page, backend catches it safely and reports actionable guidance."""
        redirect_err = urllib.error.HTTPError(
            url="https://script.google.com/macros/s/TEST/exec",
            code=302,
            msg="Found",
            hdrs={"Location": "https://accounts.google.com/ServiceLogin"},
            fp=io.BytesIO(b"")
        )

        mock_red_resp = MagicMock()
        mock_red_resp.read.return_value = b"<!DOCTYPE html><html><body>Google Login</body></html>"
        mock_red_resp.__enter__.return_value = mock_red_resp

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "active-secret"):
                    with patch("urllib.request.urlopen", side_effect=[redirect_err, mock_red_resp, redirect_err, mock_red_resp]):
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)

        email_records = [r for r in records if r.channel == "email"]
        for r in email_records:
            self.assertEqual(r.status, "failed")
            self.assertIn("login page", r.error_summary.lower())

    def test_gas_ok_true_status_accepted_treated_as_sent(self):
        """When GAS returns {'ok': true, 'status': 'accepted', 'message_id': '...'}, backend marks notification as 'sent'."""
        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.geturl.return_value = "https://script.google.com/macros/s/TEST/exec"
        mock_response.headers = {"Content-Type": "application/json"}
        mock_response.read.return_value = json.dumps({
            "ok": True,
            "status": "accepted",
            "message_id": "gas-accepted-test-999"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "active-secret"):
                    with patch("urllib.request.urlopen", return_value=mock_response):
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)

        email_records = [r for r in records if r.channel == "email"]
        for r in email_records:
            self.assertEqual(r.status, "sent")
            self.assertEqual(r.provider_message_id, "gas-accepted-test-999")
            self.assertIsNone(r.error_summary)

    def test_gas_unauthorized_error_summary(self):
        """When GAS returns {'ok': false, 'error': 'Unauthorized'}, backend marks notification as 'failed' with error 'Unauthorized'."""
        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.geturl.return_value = "https://script.google.com/macros/s/TEST/exec"
        mock_response.headers = {"Content-Type": "application/json"}
        mock_response.read.return_value = json.dumps({
            "ok": False,
            "error": "Unauthorized"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "active-secret"):
                    with patch("urllib.request.urlopen", return_value=mock_response):
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)

        email_records = [r for r in records if r.channel == "email"]
        for r in email_records:
            self.assertEqual(r.status, "failed")
            self.assertEqual(r.error_summary, "Unauthorized")

    def test_gas_secret_with_http_url_raises_error_and_records_failed(self):
        """When GOOGLE_APPS_SCRIPT_SECRET is an HTTP/HTTPS URL, validate_gas_credentials raises ValueError and notification is recorded as failed."""
        from backend.config import Settings
        s = Settings()
        with patch.object(s, "GOOGLE_APPS_SCRIPT_SECRET", "https://script.google.com/home/projects/1QQSS8Pt/edit"):
            with self.assertRaises(ValueError) as cm:
                s.validate_gas_credentials()
            self.assertIn("GOOGLE_APPS_SCRIPT_SECRET is set to an HTTP/HTTPS URL", str(cm.exception))
            self.assertNotIn("https://script.google.com/home/projects", str(cm.exception))

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "https://script.google.com/home/projects/1QQSS8Pt/edit"):
                    with patch("urllib.request.urlopen") as mock_urlopen:
                        records = send_rfq_notifications(rfq=self.rfq, db=self.db)
                        # Ensure no network call was made with an invalid URL as secret
                        mock_urlopen.assert_not_called()

        email_records = [r for r in records if r.channel == "email"]
        self.assertEqual(len(email_records), 2)
        for r in email_records:
            self.assertEqual(r.status, "failed")
            self.assertIn("Configuration Error", r.error_summary)
            self.assertIn("HTTP/HTTPS URL", r.error_summary)
            # Ensure the actual secret string is never leaked into error_summary
            self.assertNotIn("1QQSS8Pt", r.error_summary)

    def test_gas_diagnostic_validation(self):
        """get_gas_diagnostic returns expected dictionary format with valid booleans."""
        from backend.config import get_gas_diagnostic
        diag = get_gas_diagnostic()
        self.assertIn("Google Apps Script URL valid", diag)
        self.assertIn("Google Apps Script secret configured", diag)
        self.assertIn("Google Apps Script secret is URL", diag)
        self.assertIn("Google Apps Script secret length valid", diag)
        self.assertIsInstance(diag["Google Apps Script URL valid"], bool)
        self.assertIsInstance(diag["Google Apps Script secret configured"], bool)
        self.assertIsInstance(diag["Google Apps Script secret is URL"], bool)
        self.assertIsInstance(diag["Google Apps Script secret length valid"], bool)

    def test_gas_payload_contract_compatibility(self):
        """Backend dispatch sends exact fields expected by Code.gs: shared_secret, to, subject, body, html_body."""
        mock_response = MagicMock()
        mock_response.status = 200
        mock_response.geturl.return_value = "https://script.google.com/macros/s/TEST/exec"
        mock_response.headers = {"Content-Type": "application/json"}
        mock_response.read.return_value = json.dumps({"ok": True, "status": "sent"}).encode("utf-8")
        mock_response.__enter__.return_value = mock_response

        with patch.object(settings, "EMAIL_PROVIDER", "google_apps_script"):
            with patch.object(settings, "GOOGLE_APPS_SCRIPT_URL", "https://script.google.com/macros/s/TEST/exec"):
                with patch.object(settings, "GOOGLE_APPS_SCRIPT_SECRET", "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef"):
                    with patch("urllib.request.urlopen", return_value=mock_response) as mock_urlopen:
                        send_rfq_notifications(rfq=self.rfq, db=self.db)
                        self.assertTrue(mock_urlopen.called)
                        for call in mock_urlopen.call_args_list:
                            req = call[0][0]
                            sent_payload = json.loads(req.data.decode("utf-8"))
                            # Verify top-level contract keys
                            self.assertIn("shared_secret", sent_payload)
                            self.assertIn("to", sent_payload)
                            self.assertIn("subject", sent_payload)
                            self.assertIn("body", sent_payload)
                            self.assertIn("html_body", sent_payload)
                            self.assertEqual(sent_payload["shared_secret"], "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef")

    def test_env_loader_rejects_accidental_url_secrets(self):
        """_load_env_file skips populating GOOGLE_APPS_SCRIPT_SECRET if the value is an HTTP URL."""
        import tempfile
        from backend.config import _load_env_file
        with tempfile.NamedTemporaryFile("w", delete=False, suffix=".env") as tf:
            tf.write("GOOGLE_APPS_SCRIPT_SECRET=https://script.google.com/edit\n")
            tf.write("OTHER_VAR=valid_value\n")
            temp_path = Path(tf.name)

        try:
            test_env = {}
            with patch.dict(os.environ, test_env, clear=True):
                _load_env_file(temp_path, override=True)
                self.assertNotIn("GOOGLE_APPS_SCRIPT_SECRET", os.environ)
                self.assertEqual(os.environ.get("OTHER_VAR"), "valid_value")
        finally:
            if temp_path.exists():
                temp_path.unlink()

    # =========================================================================
    # MSG91 SMS AUTOMATION TEST SUITE
    # =========================================================================

    def test_normalize_mobile_number_formats(self):
        """Validates mobile number normalization across standard Indian and international formats."""
        # 10-digit Indian
        norm, err = normalize_mobile_number("9876543210")
        self.assertEqual(norm, "919876543210")
        self.assertIsNone(err)

        # +91 prefix with spaces
        norm, err = normalize_mobile_number("+91 98765 43210")
        self.assertEqual(norm, "919876543210")
        self.assertIsNone(err)

        # 0 prefix (11 digits)
        norm, err = normalize_mobile_number("09876543210")
        self.assertEqual(norm, "919876543210")
        self.assertIsNone(err)

        # 12-digit already with 91
        norm, err = normalize_mobile_number("919876543210")
        self.assertEqual(norm, "919876543210")
        self.assertIsNone(err)

        # Invalid numbers
        norm, err = normalize_mobile_number("12345")
        self.assertIsNone(norm)
        self.assertIn("Invalid mobile number length", err)

        norm, err = normalize_mobile_number("not_a_number")
        self.assertIsNone(norm)
        self.assertIn("Invalid mobile number format", err)

        norm, err = normalize_mobile_number("")
        self.assertIsNone(norm)
        self.assertIn("not provided", err)

    def test_msg91_mock_mode_simulation(self):
        """When SMS_MOCK_MODE=True, SMS is simulated without making external network calls."""
        with patch.object(settings, "SMS_ENABLED", True):
            with patch.object(settings, "SMS_MOCK_MODE", True):
                with patch.object(settings, "SMS_PROVIDER", "msg91"):
                    res = send_msg91_rfq_sms(
                        mobile_number="+91-9876543210",
                        rfq_reference="HSM-RFQ-MOCK-1",
                        product_name="Universal Testing Machine",
                        customer_name="Rajesh Sharma"
                    )
                    self.assertTrue(res["success"])
                    self.assertEqual(res["status"], "mocked")
                    self.assertTrue(res["is_mock"])
                    self.assertTrue(res["provider_message_id"].startswith("msg91-mock-"))
                    self.assertIsNone(res["error_summary"])

    def test_msg91_awaiting_credentials_when_not_mock(self):
        """When SMS_MOCK_MODE=False and MSG91 credentials are unset, returns awaiting_credentials."""
        with patch.object(settings, "SMS_ENABLED", True):
            with patch.object(settings, "SMS_MOCK_MODE", False):
                with patch.object(settings, "SMS_PROVIDER", "msg91"):
                    with patch.object(settings, "MSG91_AUTH_KEY", ""):
                        with patch.object(settings, "MSG91_FLOW_TEMPLATE_ID", ""):
                            res = send_msg91_rfq_sms(
                                mobile_number="+91-9876543210",
                                rfq_reference="HSM-RFQ-MOCK-2",
                                product_name="Hardness Tester",
                                customer_name="Rajesh Sharma"
                            )
                            self.assertFalse(res["success"])
                            self.assertEqual(res["status"], "awaiting_credentials")
                            self.assertIn("MSG91 credentials not configured", res["error_summary"])

    def test_msg91_flow_api_success_contract(self):
        """Validates payload construction and response parsing for live MSG91 Flow API POST."""
        mock_resp = MagicMock()
        mock_resp.status = 200
        mock_resp.read.return_value = json.dumps({
            "message": "65b7a123msg91requestid",
            "type": "success"
        }).encode("utf-8")
        mock_resp.__enter__.return_value = mock_resp

        with patch.object(settings, "SMS_ENABLED", True):
            with patch.object(settings, "SMS_MOCK_MODE", False):
                with patch.object(settings, "SMS_PROVIDER", "msg91"):
                    with patch.object(settings, "MSG91_AUTH_KEY", "valid_auth_key_12345"):
                        with patch.object(settings, "MSG91_FLOW_TEMPLATE_ID", "template_flow_999"):
                            with patch("urllib.request.urlopen", return_value=mock_resp) as mock_urlopen:
                                res = send_msg91_rfq_sms(
                                    mobile_number="+91-9876543210",
                                    rfq_reference="HSM-RFQ-LIVE-1",
                                    product_name="Micro Vickers Hardness Tester",
                                    customer_name="Dr. Mehta"
                                )
                                self.assertTrue(res["success"])
                                self.assertEqual(res["status"], "accepted")
                                self.assertEqual(res["provider_message_id"], "65b7a123msg91requestid")

                                # Verify HTTP request details
                                self.assertTrue(mock_urlopen.called)
                                req = mock_urlopen.call_args[0][0]
                                self.assertEqual(req.full_url, "https://control.msg91.com/api/v5/flow")
                                self.assertEqual(req.headers.get("Authkey"), "valid_auth_key_12345")

                                sent_payload = json.loads(req.data.decode("utf-8"))
                                self.assertEqual(sent_payload["template_id"], "template_flow_999")
                                self.assertEqual(len(sent_payload["recipients"]), 1)
                                recipient_obj = sent_payload["recipients"][0]
                                self.assertEqual(recipient_obj["mobiles"], "919876543210")
                                self.assertEqual(recipient_obj["ref"], "HSM-RFQ-LIVE-1")
                                self.assertIn("Micro Vickers", recipient_obj["product"])
                                self.assertEqual(recipient_obj["customer"], "Dr. Mehta")

    def test_msg91_flow_api_http_error_handling(self):
        """Gracefully handles HTTP 401 Unauthorized from MSG91 without raising exceptions."""
        error_resp = urllib.error.HTTPError(
            url="https://control.msg91.com/api/v5/flow",
            code=401,
            msg="Unauthorized",
            hdrs={},
            fp=io.BytesIO(json.dumps({"status": "fail", "errors": "Invalid AuthKey"}).encode("utf-8"))
        )

        with patch.object(settings, "SMS_ENABLED", True):
            with patch.object(settings, "SMS_MOCK_MODE", False):
                with patch.object(settings, "SMS_PROVIDER", "msg91"):
                    with patch.object(settings, "MSG91_AUTH_KEY", "bad_key"):
                        with patch.object(settings, "MSG91_FLOW_TEMPLATE_ID", "tpl_123"):
                            with patch("urllib.request.urlopen", side_effect=error_resp):
                                res = send_msg91_rfq_sms(
                                    mobile_number="+91-9876543210",
                                    rfq_reference="HSM-RFQ-ERR",
                                    product_name="Spectrometer",
                                    customer_name="Client"
                                )
                                self.assertFalse(res["success"])
                                self.assertEqual(res["status"], "failed")
                                self.assertIn("Invalid AuthKey", res["error_summary"])

    def test_handle_sms_dispatch_duplicate_prevention(self):
        """_handle_sms_dispatch avoids sending a duplicate SMS if a record with status 'mocked' exists."""
        with patch.object(settings, "SMS_ENABLED", True):
            with patch.object(settings, "SMS_MOCK_MODE", True):
                # First dispatch
                rec1 = _handle_sms_dispatch(rfq=self.rfq, db=self.db)
                self.db.commit()
                self.assertEqual(rec1.status, "mocked")
                self.assertEqual(rec1.channel, "sms")

                # Second dispatch - duplicate protection
                with patch("backend.services.sms_service.send_msg91_rfq_sms") as mock_sms:
                    rec2 = _handle_sms_dispatch(rfq=self.rfq, db=self.db)
                    self.assertFalse(mock_sms.called, "Must not re-dispatch SMS if already sent/mocked")
                    self.assertEqual(rec2.id, rec1.id)
                    self.assertEqual(rec2.status, "mocked")

    def test_retry_sms_notification_authenticated_flow(self):
        """retry_sms_notification re-attempts SMS dispatch and updates record in place."""
        with patch.object(settings, "SMS_ENABLED", True):
            with patch.object(settings, "SMS_MOCK_MODE", True):
                # Create initially failed SMS record
                failed_rec = NotificationRecord(
                    rfq_id=self.rfq.id,
                    channel="sms",
                    recipient=self.rfq.customer.mobile_number,
                    status="failed",
                    error_summary="Simulated network failure",
                    created_at=datetime.datetime.utcnow()
                )
                self.db.add(failed_rec)
                self.db.commit()

                res = retry_sms_notification(rfq_id=self.rfq.id, db=self.db)
                self.assertTrue(res["success"])
                self.assertEqual(res["status"], "mocked")
                self.assertEqual(res["record_id"], failed_rec.id)
                self.assertTrue(res["provider_message_id"].startswith("msg91-mock-"))

    def test_retry_enquiry_sms_admin_endpoint(self):
        """Staff Admin /api/admin/enquiries/{id}/retry-sms endpoint executes authenticated retry."""
        with patch.object(settings, "SMS_ENABLED", True):
            with patch.object(settings, "SMS_MOCK_MODE", True):
                res = retry_enquiry_sms(
                    enquiry_id=self.rfq.id,
                    admin=self.admin_user,
                    db=self.db
                )
                self.assertTrue(res["success"])
                self.assertEqual(res["status"], "mocked")

    def test_target_mobile_7678323506_case(self):
        """Verifies mobile number 7678323506 normalization, mock mode, and MSG91 Flow API payload contract."""
        raw_phone = "7678323506"
        norm_phone, err = normalize_mobile_number(raw_phone)
        self.assertIsNone(err)
        self.assertEqual(norm_phone, "917678323506")

        # 1. Mock mode dispatch for 7678323506
        with patch.object(settings, "SMS_ENABLED", True), \
             patch.object(settings, "SMS_MOCK_MODE", True):
            mock_res = send_msg91_rfq_sms(
                mobile_number=raw_phone,
                rfq_reference="HSM-RFQ-2026-9419",
                product_name="Advanced Digital Vickers Hardness Tester",
                customer_name="Vishal Chaudhary"
            )
            self.assertTrue(mock_res["success"])
            self.assertEqual(mock_res["status"], "mocked")
            self.assertTrue(mock_res["is_mock"])
            self.assertTrue(mock_res["provider_message_id"].startswith("msg91-mock-"))

        # 2. Simulated MSG91 Flow API payload verification for 7678323506 (intercepted, no network call)
        captured_req = {}

        class DummyResp:
            status = 200
            def read(self):
                return b'{"type":"success","message":"3465726f37363738333233353036"}'
            def __enter__(self):
                return self
            def __exit__(self, *args):
                pass

        def fake_urlopen(req, timeout=15):
            captured_req["url"] = req.full_url
            captured_req["headers"] = dict(req.header_items())
            captured_req["body"] = json.loads(req.data.decode("utf-8"))
            return DummyResp()

        with patch.object(settings, "SMS_ENABLED", True), \
             patch.object(settings, "SMS_MOCK_MODE", False), \
             patch.object(settings, "MSG91_AUTH_KEY", "test_valid_msg91_auth_key_12345"), \
             patch.object(settings, "MSG91_FLOW_TEMPLATE_ID", "1207160000000000001"), \
             patch("urllib.request.urlopen", side_effect=fake_urlopen):
            live_sim_res = send_msg91_rfq_sms(
                mobile_number=raw_phone,
                rfq_reference="HSM-RFQ-2026-9419",
                product_name="Advanced Digital Vickers Hardness Tester",
                customer_name="Vishal Chaudhary"
            )
            self.assertTrue(live_sim_res["success"])
            self.assertEqual(live_sim_res["status"], "accepted")
            self.assertFalse(live_sim_res["is_mock"])
            self.assertEqual(live_sim_res["provider_message_id"], "3465726f37363738333233353036")
            self.assertEqual(captured_req["url"], "https://control.msg91.com/api/v5/flow")
            recipient_entry = captured_req["body"]["recipients"][0]
            self.assertEqual(recipient_entry["mobiles"], "917678323506")
            self.assertEqual(recipient_entry["VAR1"], "HSM-RFQ-2026-9419")
            self.assertEqual(recipient_entry["VAR2"], "Advanced Digital Vickers Hardness Tester")

    def test_whatsapp_click_to_chat_config_and_endpoint(self):
        """Verifies WHATSAPP_NUMBER is read from backend config and exposed via /api/company/info."""
        from backend.routers.company import get_company_info
        import urllib.parse

        info = get_company_info()
        self.assertIn("whatsapp_number", info)
        self.assertEqual(info["whatsapp_number"], "917678323506")

        # Verify URL generation and encoding
        wa_num = info["whatsapp_number"]
        rfq_ref = "HSM-RFQ-2026-9419"
        prod_name = "Advanced Digital Vickers Hardness Tester"
        msg = (
            f"Hello HSMLE INDIA Corporation, I have submitted an RFQ enquiry "
            f"(Reference: {rfq_ref}) for {prod_name}. Please confirm my enquiry and share the quotation details."
        )
        encoded = urllib.parse.quote(msg)
        wa_url = f"https://wa.me/{wa_num}?text={encoded}"
        self.assertTrue(wa_url.startswith("https://wa.me/917678323506?text="))
        self.assertIn("HSM-RFQ-2026-9419", urllib.parse.unquote(wa_url))
        self.assertIn("Advanced Digital Vickers Hardness Tester", urllib.parse.unquote(wa_url))

    def test_whatsapp_disabled_records_awaiting_credentials_with_no_network_calls(self):
        """Verifies that when WHATSAPP_ENABLED=false, no API requests are made and awaiting_credentials is recorded."""
        from backend.services.notification_service import _handle_whatsapp_dispatch

        with patch.object(settings, "WHATSAPP_ENABLED", False):
            with patch("urllib.request.urlopen") as mock_urlopen:
                rec = _handle_whatsapp_dispatch(rfq=self.rfq, db=self.db)
                self.db.commit()

                # Confirm zero network requests to WhatsApp/Meta API
                self.assertFalse(mock_urlopen.called)

                # Confirm record fields
                self.assertEqual(rec.channel, "whatsapp")
                self.assertEqual(rec.status, "awaiting_credentials")
                self.assertIsNone(rec.provider_message_id)
                self.assertIsNone(rec.sent_at)
                self.assertIn("Automatic WhatsApp API notifications are not configured", rec.error_summary)
                self.assertIn("Click-to-Chat", rec.error_summary)


from backend.test_meta_whatsapp import TestMetaWhatsAppCloudAPI  # noqa: E402, F401

if __name__ == "__main__":
    unittest.main()





