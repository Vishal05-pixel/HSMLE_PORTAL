"""
HSMLE India Corporation — Phase 1 Test Suite
Tests for:
1. Staff Portal CSV Export Authentication & Authorization
2. Itemized Multi-Product Export Completeness
3. CSV Formula Injection (CWE-1236 / OWASP) Protection
4. Summary Export Mode Multi-Item Preservation
5. SQLite Hot-Backup Creation, PRAGMA Integrity & Restore Guardrails

All database operations run against isolated temporary test databases.
The live database (backend_portal.db) is never modified or reset.
Uses Python standard library (unittest, sqlite3, csv, urllib) without requiring external test clients.
"""

import unittest
import os
os.environ.setdefault("DISABLE_SQLALCHEMY_C_EXTENSIONS", "1")
import tempfile
import sqlite3
import csv
import io
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from fastapi import HTTPException

from backend.database import Base
from backend.models import AdminUser, RFQSubmission, RFQItem, Customer
from backend.auth import hash_password, create_access_token
from backend.routers.admin import (
    sanitize_csv_cell,
    export_enquiries_csv,
    trigger_database_backup,
    get_current_admin
)
from scripts.backup_db import (
    perform_hot_backup,
    verify_database_integrity,
    safe_restore,
    list_backups,
    prune_old_backups
)


class TestAdminExportAndBackup(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Create an isolated temporary SQLite database file for testing
        cls.temp_dir = tempfile.TemporaryDirectory()
        cls.test_db_path = Path(cls.temp_dir.name) / "test_portal.db"
        cls.engine = create_engine(f"sqlite:///{cls.test_db_path.as_posix()}", connect_args={"check_same_thread": False})
        Base.metadata.create_all(cls.engine)
        cls.TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=cls.engine)

        db = cls.TestingSessionLocal()

        # 1. Admin & Sales users
        cls.admin_user = AdminUser(
            username="admin_test",
            password_hash=hash_password("AdminPass123!"),
            full_name="Admin Director",
            role="admin",
            is_active=True
        )
        cls.sales_user = AdminUser(
            username="sales_test",
            password_hash=hash_password("SalesPass123!"),
            full_name="Sales Executive",
            role="sales",
            is_active=True
        )
        db.add(cls.admin_user)
        db.add(cls.sales_user)
        db.flush()

        # 2. Standard RFQ with 1 item
        cls.customer_standard = Customer(
            full_name="Amitabh Sen",
            company_name="Precision Metrology Pvt Ltd",
            business_email="amitabh@precisionlabs.in",
            mobile_number="+91-9811223344"
        )
        db.add(cls.customer_standard)
        db.flush()

        cls.rfq_standard = RFQSubmission(
            enquiry_reference="HSM-RFQ-TEST-001",
            customer_id=cls.customer_standard.id,
            delivery_city="Pune",
            delivery_state="Maharashtra",
            technical_requirements="Tensile testing of automotive sheet metal according to ASTM E8",
            status="New",
            priority="High"
        )
        db.add(cls.rfq_standard)
        db.flush()

        cls.item_standard = RFQItem(
            rfq_id=cls.rfq_standard.id,
            product_name="Universal Testing Machine 100kN",
            model_or_variant="UTM-100KN-SERVO",
            quantity=1,
            item_requirements="Equipped with 0.5 class load cell and high-temperature furnace"
        )
        db.add(cls.item_standard)

        # 3. Multi-Product RFQ with 3 items (Preserving multiple products)
        cls.customer_multi = Customer(
            full_name="Dr. Sunita Rao",
            company_name="Apex Metallurgical Institute",
            business_email="sunita.rao@apexmetals.ac.in",
            mobile_number="+91-9876543210"
        )
        db.add(cls.customer_multi)
        db.flush()

        cls.rfq_multi = RFQSubmission(
            enquiry_reference="HSM-RFQ-TEST-MULTI",
            customer_id=cls.customer_multi.id,
            delivery_city="Bengaluru",
            delivery_state="Karnataka",
            technical_requirements="Complete laboratory equipment package for ISO 17025 accreditation",
            status="Under Review",
            priority="Urgent"
        )
        db.add(cls.rfq_multi)
        db.flush()

        item_m1 = RFQItem(
            rfq_id=cls.rfq_multi.id,
            product_name="Digital Vickers Hardness Tester",
            model_or_variant="VHT-50-AUTO",
            quantity=1,
            item_requirements="Automatic turret with motorized stage"
        )
        item_m2 = RFQItem(
            rfq_id=cls.rfq_multi.id,
            product_name="Optical Emission Spectrometer",
            model_or_variant="OES-800-MULTI",
            quantity=2,
            item_requirements="Calibrated for Fe, Al, Cu, and Ni matrix analysis"
        )
        item_m3 = RFQItem(
            rfq_id=cls.rfq_multi.id,
            product_name="Metallurgical Sample Polishing Machine",
            model_or_variant="POL-DOUBLE-8",
            quantity=3,
            item_requirements="Twin wheel 8-inch variable speed 50-1000 RPM"
        )
        db.add_all([item_m1, item_m2, item_m3])

        # 4. Dangerous Inputs RFQ for CSV Formula Injection Testing
        # Injection vectors include leading '=', '+', '-', '@', '\t', '\r\n', and whitespace padding
        cls.customer_dangerous = Customer(
            full_name="=cmd|' /C calc'!A0",
            company_name="   +1234567890",
            business_email="@dangerous_domain.com",
            mobile_number=" \t-9876543210"
        )
        db.add(cls.customer_dangerous)
        db.flush()

        cls.rfq_dangerous = RFQSubmission(
            enquiry_reference="HSM-RFQ-TEST-INJECT",
            customer_id=cls.customer_dangerous.id,
            delivery_city="Delhi",
            delivery_state="Delhi",
            technical_requirements="=2+5*cmd|' /C notepad'!A0",
            status="New",
            priority="Normal"
        )
        db.add(cls.rfq_dangerous)
        db.flush()

        item_d1 = RFQItem(
            rfq_id=cls.rfq_dangerous.id,
            product_name="=DDE(\"cmd\";\"/C calc\";\"__DdeLink__\")",
            model_or_variant="  @INJECTION_MODEL",
            quantity=1,
            item_requirements="%OS% environment leak test"
        )
        db.add(item_d1)

        db.commit()
        db.close()

        # Generate access tokens
        cls.admin_token = create_access_token({"sub": "admin_test", "role": "admin"})
        cls.sales_token = create_access_token({"sub": "sales_test", "role": "sales"})

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()
        try:
            cls.temp_dir.cleanup()
        except Exception:
            pass

    def setUp(self):
        self.db = self.TestingSessionLocal()
        self.admin_user = self.db.query(AdminUser).filter(AdminUser.username == "admin_test").first()
        self.sales_user = self.db.query(AdminUser).filter(AdminUser.username == "sales_test").first()

    def tearDown(self):
        self.db.close()

    # ---------------------------------------------------------
    # Authentication & Authorization Tests
    # ---------------------------------------------------------
    def test_unauthenticated_export_is_rejected(self):
        """Export without Authorization header must raise HTTP 401."""
        with self.assertRaises(HTTPException) as ctx:
            get_current_admin(authorization=None, db=self.db)
        self.assertEqual(ctx.exception.status_code, 401)
        self.assertIn("Missing or invalid authentication token", ctx.exception.detail)

    def test_invalid_bearer_token_is_rejected(self):
        """Export with bogus bearer token must raise HTTP 401."""
        with self.assertRaises(HTTPException) as ctx:
            get_current_admin(authorization="Bearer invalid_token_xyz", db=self.db)
        self.assertEqual(ctx.exception.status_code, 401)

    def test_authorized_staff_can_authenticate(self):
        """Valid bearer token resolves to authorized user record."""
        user = get_current_admin(authorization=f"Bearer {self.admin_token}", db=self.db)
        self.assertEqual(user.username, "admin_test")
        self.assertEqual(user.role, "admin")

    # ---------------------------------------------------------
    # Itemized CSV Export Completeness & Multi-Product Handling
    # ---------------------------------------------------------
    def test_itemized_export_preserves_all_multi_product_details(self):
        """
        In default itemized mode:
        1. All 3 items of the multi-product RFQ must appear on separate rows.
        2. Specific models, quantities, and item-level requirements must be completely preserved.
        """
        response = export_enquiries_csv(mode="itemized", admin=self.admin_user, db=self.db)
        csv_text = response.body.decode("utf-8")
        reader = csv.DictReader(io.StringIO(csv_text))
        rows = list(reader)

        # Expected headers
        expected_headers = [
            "RFQ Reference", "Submission Date", "Customer Name", "Company", "Email", "Phone",
            "Delivery City", "Delivery State", "Status", "Priority", "Assigned To",
            "Item #", "Product Name", "Model / Variant", "Quantity",
            "Item Technical Requirements", "Overall Technical Requirements", "Internal Staff Notes"
        ]
        for header in expected_headers:
            self.assertIn(header, reader.fieldnames)

        # Find rows for multi-product RFQ
        multi_rows = [r for r in rows if "HSM-RFQ-TEST-MULTI" in r["RFQ Reference"]]
        self.assertEqual(len(multi_rows), 3, "Multi-product RFQ must produce exactly 3 rows in itemized mode")

        # Check item 1
        item1 = next(r for r in multi_rows if "VHT-50-AUTO" in r["Model / Variant"])
        self.assertEqual(item1["Product Name"], "Digital Vickers Hardness Tester")
        self.assertEqual(item1["Quantity"], "1")
        self.assertEqual(item1["Item Technical Requirements"], "Automatic turret with motorized stage")
        self.assertEqual(item1["Item #"], "1 of 3")

        # Check item 2
        item2 = next(r for r in multi_rows if "OES-800-MULTI" in r["Model / Variant"])
        self.assertEqual(item2["Product Name"], "Optical Emission Spectrometer")
        self.assertEqual(item2["Quantity"], "2")
        self.assertEqual(item2["Item Technical Requirements"], "Calibrated for Fe, Al, Cu, and Ni matrix analysis")
        self.assertEqual(item2["Item #"], "2 of 3")

        # Check item 3
        item3 = next(r for r in multi_rows if "POL-DOUBLE-8" in r["Model / Variant"])
        self.assertEqual(item3["Product Name"], "Metallurgical Sample Polishing Machine")
        self.assertEqual(item3["Quantity"], "3")
        self.assertEqual(item3["Item Technical Requirements"], "Twin wheel 8-inch variable speed 50-1000 RPM")
        self.assertEqual(item3["Item #"], "3 of 3")

    # ---------------------------------------------------------
    # Summary CSV Export Mode Multi-Product Preservation
    # ---------------------------------------------------------
    def test_summary_export_preserves_detailed_multi_product_breakdown(self):
        """
        In summary mode:
        1. Multi-product RFQ must be 1 row.
        2. Machinery Inquired column must contain all 3 items with their models, quantities and requirements.
        """
        response = export_enquiries_csv(mode="summary", admin=self.admin_user, db=self.db)
        csv_text = response.body.decode("utf-8")
        reader = csv.DictReader(io.StringIO(csv_text))
        rows = list(reader)

        multi_row = next(r for r in rows if "HSM-RFQ-TEST-MULTI" in r["RFQ Reference"])
        machinery = multi_row["Machinery Inquired (Detailed)"]

        # Ensure all models and specs are present
        self.assertIn("VHT-50-AUTO", machinery)
        self.assertIn("OES-800-MULTI", machinery)
        self.assertIn("POL-DOUBLE-8", machinery)
        self.assertIn("Qty: 2", machinery)
        self.assertIn("Qty: 3", machinery)
        self.assertIn("Fe, Al, Cu, and Ni matrix analysis", machinery)

    # ---------------------------------------------------------
    # CSV Formula Injection (CWE-1236 / OWASP) Protection Tests
    # ---------------------------------------------------------
    def test_sanitize_csv_cell_helper(self):
        """Unit test for the sanitize_csv_cell helper across dangerous trigger prefixes."""
        # Dangerous formula triggers must be prepended with a single quote
        self.assertEqual(sanitize_csv_cell("=1+1"), "'=1+1")
        self.assertEqual(sanitize_csv_cell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0")
        self.assertEqual(sanitize_csv_cell("-2+3"), "'-2+3")
        self.assertEqual(sanitize_csv_cell("@SUM(A1:B1)"), "'@SUM(A1:B1)")
        self.assertEqual(sanitize_csv_cell("\t=test"), "'\t=test")
        self.assertEqual(sanitize_csv_cell("\r=test"), "'\r=test")
        self.assertEqual(sanitize_csv_cell("\n=test"), "'\n=test")
        self.assertEqual(sanitize_csv_cell("%USERNAME%"), "'%USERNAME%")

        # Leading whitespace before dangerous formula trigger must still be sanitized
        self.assertEqual(sanitize_csv_cell("   =1+1"), "'   =1+1")
        self.assertEqual(sanitize_csv_cell("  @calc"), "'  @calc")

        # Safe inputs must not be modified
        self.assertEqual(sanitize_csv_cell("HSMLE India"), "HSMLE India")
        self.assertEqual(sanitize_csv_cell("Universal Testing Machine"), "Universal Testing Machine")
        self.assertEqual(sanitize_csv_cell(""), "")
        self.assertEqual(sanitize_csv_cell(None), "")

    def test_csv_export_neutralizes_formula_injection(self):
        """Exported CSV file must neutralize dangerous user inputs with single quote prefix."""
        response = export_enquiries_csv(mode="itemized", admin=self.admin_user, db=self.db)
        csv_text = response.body.decode("utf-8")
        reader = csv.DictReader(io.StringIO(csv_text))
        rows = list(reader)

        # Locate the injection row
        inject_row = next(r for r in rows if "HSM-RFQ-TEST-INJECT" in r["RFQ Reference"])

        # Name started with '='
        self.assertTrue(inject_row["Customer Name"].startswith("'="), f"Name not escaped: {inject_row['Customer Name']}")
        # Company started with '   +'
        self.assertTrue(inject_row["Company"].startswith("'   +"), f"Company not escaped: {inject_row['Company']}")
        # Email started with '@'
        self.assertTrue(inject_row["Email"].startswith("'@"), f"Email not escaped: {inject_row['Email']}")
        # Phone started with ' \t-'
        self.assertTrue(inject_row["Phone"].startswith("' \t-"), f"Phone not escaped: {inject_row['Phone']}")
        # Overall reqs started with '='
        self.assertTrue(inject_row["Overall Technical Requirements"].startswith("'="), f"Reqs not escaped: {inject_row['Overall Technical Requirements']}")
        # Product name started with '='
        self.assertTrue(inject_row["Product Name"].startswith("'="), f"Product name not escaped: {inject_row['Product Name']}")
        # Model started with '  @'
        self.assertTrue(inject_row["Model / Variant"].startswith("'  @"), f"Model not escaped: {inject_row['Model / Variant']}")
        # Item reqs started with '%'
        self.assertTrue(inject_row["Item Technical Requirements"].startswith("'%"), f"Item reqs not escaped: {inject_row['Item Technical Requirements']}")

    # ---------------------------------------------------------
    # Database Backup & Verification Tests
    # ---------------------------------------------------------
    def test_backup_endpoint_requires_admin_role(self):
        """Sales role must receive 403 Forbidden when calling trigger_database_backup."""
        with self.assertRaises(HTTPException) as ctx:
            trigger_database_backup(admin=self.sales_user)
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertIn("Super-admin privilege required", ctx.exception.detail)

    def test_hot_backup_creation_and_integrity(self):
        """
        Hot backup execution must:
        1. Produce a non-empty backup database.
        2. Pass SQLite PRAGMA integrity_check.
        3. Never modify the source database.
        """
        backup_dir = Path(self.temp_dir.name) / "test_backups"
        res = perform_hot_backup(
            source_db_path=self.test_db_path,
            backup_dir=backup_dir,
            retention_count=5
        )

        self.assertTrue(res["success"])
        self.assertEqual(res["integrity"], "ok")
        backup_file = Path(res["backup_path"])
        self.assertTrue(backup_file.exists())
        self.assertGreater(res["size_bytes"], 0)

        # Verify integrity directly on the backup file
        integrity = verify_database_integrity(backup_file)
        self.assertEqual(integrity, "ok")

        # Verify tables and records exist in the backup
        b_conn = sqlite3.connect(backup_file.as_posix())
        cur = b_conn.cursor()
        cur.execute("SELECT COUNT(*) FROM rfq_submissions;")
        rfq_count = cur.fetchone()[0]
        self.assertEqual(rfq_count, 3)
        b_conn.close()

    def test_safe_restore_guardrails(self):
        """
        Safe restore must:
        1. Refuse to run without explicit confirmation.
        2. Create a pre-restore safety snapshot before modifying target.
        3. Successfully restore data to a temporary destination.
        """
        backup_dir = Path(self.temp_dir.name) / "test_backups"
        backup_res = perform_hot_backup(
            source_db_path=self.test_db_path,
            backup_dir=backup_dir,
            retention_count=5
        )

        target_restore_db = Path(self.temp_dir.name) / "restore_target.db"

        # 1. Unconfirmed restore must raise PermissionError
        with self.assertRaises(PermissionError):
            safe_restore(
                backup_file_path=Path(backup_res["backup_path"]),
                target_db_path=target_restore_db,
                explicit_confirmation=False
            )

        # 2. Confirmed restore executes safely
        restore_res = safe_restore(
            backup_file_path=Path(backup_res["backup_path"]),
            target_db_path=target_restore_db,
            explicit_confirmation=True
        )
        self.assertTrue(restore_res["success"])
        self.assertEqual(restore_res["target_integrity"], "ok")
        self.assertTrue(target_restore_db.exists())


if __name__ == "__main__":
    unittest.main()
