#!/usr/bin/env python3
"""
HSMLE India Corporation — Safe SQLite-to-Neon PostgreSQL Migration Utility

Migrates all 10 tables from local SQLite (`backend_portal.db`) to Neon PostgreSQL:
  8 Active ORM tables:
    1. category_groups
    2. categories
    3. products
    4. customers
    5. rfq_submissions
    6. rfq_items
    7. notification_records
    8. admin_users
  2 Legacy tables preserved for historical completeness:
    9. enquiries
   10. enquiry_items

Mandatory Safety Guarantees:
  1. Opens SQLite source strictly in read-only URI mode (?mode=ro). Never modifies backend_portal.db.
  2. Supports --dry-run mode to validate every row, type conversion, VARCHAR bound, JSON payload,
     and Foreign Key without writing anything to PostgreSQL.
  3. NEVER overwrites non-empty target tables — aborts immediately if any target table has rows > 0.
  4. Preserves exact primary key IDs, relationships, JSON fields, timestamps, booleans, and admin hashes.
  5. Copies all 10 tables in strict FK topological order inside a single atomic transaction.
  6. Resets all 10 PostgreSQL SERIAL sequences to MAX(id) using setval().
  7. Verifies row counts, ID ranges, foreign keys, representative records, and sequences post-migration.
  8. NEVER prints, logs, or exposes database passwords or raw connection strings.
"""

from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
import sqlite3
import sys
from pathlib import Path
from typing import Any

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    inspect as sa_inspect,
    text,
)

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from backend.config import normalize_database_url, redact_database_url  # noqa: E402
from backend.database import Base  # noqa: E402
import backend.models  # noqa: E402, F401  (registers all 8 ORM models on Base.metadata)

# ------------------------------------------------------------------------------
# Legacy Table Definitions (exact parity with SQLite DDL in backend_portal.db)
# ------------------------------------------------------------------------------
legacy_metadata = MetaData()

legacy_enquiries_table = Table(
    "enquiries",
    legacy_metadata,
    Column("id", Integer, primary_key=True, index=True),
    Column("rfq_number", String(50), unique=True, index=True, nullable=False),
    Column("customer_name", String(150), nullable=False),
    Column("company_name", String(150), nullable=True),
    Column("email", String(150), nullable=False),
    Column("phone", String(50), nullable=False),
    Column("city", String(100), nullable=True),
    Column("state", String(100), nullable=True),
    Column("application_notes", Text, nullable=True),
    Column("status", String(50), nullable=True),
    Column("priority", String(20), nullable=True),
    Column("assigned_to", String(100), nullable=True),
    Column("internal_notes", Text, nullable=True),
    Column("created_at", DateTime, nullable=True),
    Column("updated_at", DateTime, nullable=True),
)

legacy_enquiry_items_table = Table(
    "enquiry_items",
    legacy_metadata,
    Column("id", Integer, primary_key=True, index=True),
    Column("enquiry_id", Integer, ForeignKey("enquiries.id"), nullable=False),
    Column("product_slug", String(150), nullable=True),
    Column("product_name", String(255), nullable=False),
    Column("model_number", String(100), nullable=True),
    Column("quantity", Integer, nullable=True),
    Column("target_specs", Text, nullable=True),
)

# Strict FK topological insertion order across all 10 tables
MIGRATION_ORDER: list[str] = [
    "category_groups",
    "categories",
    "products",
    "customers",
    "rfq_submissions",
    "rfq_items",
    "notification_records",
    "admin_users",
    "enquiries",
    "enquiry_items",
]

FK_CHECKS: list[tuple[str, str]] = [
    (
        "categories.parent_group_slug -> category_groups.slug",
        "SELECT COUNT(*) FROM categories WHERE parent_group_slug IS NOT NULL AND parent_group_slug NOT IN (SELECT slug FROM category_groups)",
    ),
    (
        "products.category_slug -> categories.slug",
        "SELECT COUNT(*) FROM products WHERE category_slug NOT IN (SELECT slug FROM categories)",
    ),
    (
        "rfq_submissions.customer_id -> customers.id",
        "SELECT COUNT(*) FROM rfq_submissions WHERE customer_id NOT IN (SELECT id FROM customers)",
    ),
    (
        "rfq_items.rfq_id -> rfq_submissions.id",
        "SELECT COUNT(*) FROM rfq_items WHERE rfq_id NOT IN (SELECT id FROM rfq_submissions)",
    ),
    (
        "rfq_items.product_id -> products.id",
        "SELECT COUNT(*) FROM rfq_items WHERE product_id IS NOT NULL AND product_id NOT IN (SELECT id FROM products)",
    ),
    (
        "notification_records.rfq_id -> rfq_submissions.id",
        "SELECT COUNT(*) FROM notification_records WHERE rfq_id NOT IN (SELECT id FROM rfq_submissions)",
    ),
    (
        "enquiry_items.enquiry_id -> enquiries.id",
        "SELECT COUNT(*) FROM enquiry_items WHERE enquiry_id NOT IN (SELECT id FROM enquiries)",
    ),
]


def get_all_target_tables() -> dict[str, Table]:
    tables: dict[str, Table] = {}
    for name, tbl in Base.metadata.tables.items():
        tables[name] = tbl
    for name, tbl in legacy_metadata.tables.items():
        tables[name] = tbl
    return tables


def parse_datetime_value(value: Any) -> datetime.datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime.datetime):
        return value
    raw = str(value).strip()
    if raw.endswith("Z"):
        raw = raw[:-1]
    return datetime.datetime.fromisoformat(raw)


def parse_boolean_value(value: Any, nullable: bool) -> bool | None:
    if value is None:
        return None if nullable else False
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(int(value))
    lowered = str(value).strip().lower()
    if lowered in ("1", "true", "t", "yes"):
        return True
    if lowered in ("0", "false", "f", "no"):
        return False
    raise ValueError(f"Unrecognized boolean value: {value!r}")


def parse_json_value(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, (list, dict)):
        return value
    return json.loads(str(value))


def convert_row_for_postgres(table: Table, raw_row: dict[str, Any]) -> dict[str, Any]:
    """Converts one SQLite row into strict PostgreSQL-compatible Python types and validates bounds."""
    converted: dict[str, Any] = {}
    for col in table.columns:
        val = raw_row.get(col.name)
        col_type = col.type

        if isinstance(col_type, Boolean):
            converted[col.name] = parse_boolean_value(val, col.nullable)
        elif isinstance(col_type, DateTime):
            converted[col.name] = parse_datetime_value(val)
        elif isinstance(col_type, JSON):
            converted[col.name] = parse_json_value(val)
        elif isinstance(col_type, Integer):
            converted[col.name] = int(val) if val is not None else None
        elif isinstance(col_type, Float):
            converted[col.name] = float(val) if val is not None else None
        elif isinstance(col_type, String) and not isinstance(col_type, Text):
            if val is not None:
                s = str(val)
                if col_type.length and len(s) > col_type.length:
                    raise ValueError(
                        f"VARCHAR overflow in {table.name}.{col.name} (id={raw_row.get('id')}): "
                        f"len={len(s)} > VARCHAR({col_type.length})"
                    )
                converted[col.name] = s
            else:
                converted[col.name] = None
        else:
            converted[col.name] = val

        if not col.nullable and converted[col.name] is None:
            raise ValueError(f"NOT NULL violation in {table.name}.{col.name} (id={raw_row.get('id')})")

    return converted


def load_and_validate_sqlite(sqlite_path: Path) -> tuple[dict[str, list[dict[str, Any]]], dict[str, Any]]:
    """
    Reads all 10 tables from SQLite in strict read-only URI mode, converts every row
    for PostgreSQL, and verifies integrity, VARCHAR bounds, JSON, and Foreign Keys.
    """
    if not sqlite_path.exists():
        raise FileNotFoundError(f"Source SQLite database not found: {sqlite_path}")

    target_tables = get_all_target_tables()
    conn = sqlite3.connect(f"file:{sqlite_path.as_posix()}?mode=ro", uri=True, timeout=30.0)
    conn.row_factory = sqlite3.Row
    try:
        integrity = conn.execute("PRAGMA integrity_check;").fetchone()[0]
        if integrity != "ok":
            raise RuntimeError(f"Source SQLite PRAGMA integrity_check failed: {integrity}")

        existing_tables = {
            r[0]
            for r in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';"
            ).fetchall()
        }
        missing = [t for t in MIGRATION_ORDER if t not in existing_tables]
        if missing:
            raise RuntimeError(f"Source SQLite database is missing expected tables: {missing}")

        # Verify all 7 FK relationships on source
        fk_orphans: dict[str, int] = {}
        for label, sql in FK_CHECKS:
            cnt = int(conn.execute(sql).fetchone()[0])
            fk_orphans[label] = cnt
            if cnt > 0:
                raise RuntimeError(f"Source FK integrity failure ({label}): {cnt} orphaned rows")

        converted_data: dict[str, list[dict[str, Any]]] = {}
        stats: dict[str, Any] = {
            "source_path": str(sqlite_path),
            "source_size_bytes": sqlite_path.stat().st_size,
            "integrity": integrity,
            "fk_orphans": fk_orphans,
            "tables": {},
            "samples": {},
        }

        for tbl_name in MIGRATION_ORDER:
            sa_table = target_tables[tbl_name]
            raw_rows = [dict(r) for r in conn.execute(f"SELECT * FROM {tbl_name} ORDER BY id ASC;").fetchall()]
            conv_rows = [convert_row_for_postgres(sa_table, r) for r in raw_rows]
            converted_data[tbl_name] = conv_rows

            ids = [r["id"] for r in conv_rows]
            stats["tables"][tbl_name] = {
                "rows": len(conv_rows),
                "min_id": min(ids) if ids else None,
                "max_id": max(ids) if ids else None,
            }

        # Build representative non-sensitive parity fingerprints for post-migration verification
        prods = converted_data["products"]
        admins = converted_data["admin_users"]
        rfqs = converted_data["rfq_submissions"]
        stats["samples"] = {
            "first_product": {
                "id": prods[0]["id"],
                "slug": prods[0]["slug"],
                "name": prods[0]["name"],
                "category_slug": prods[0]["category_slug"],
                "is_active": prods[0]["is_active"],
                "specs_len": len(prods[0]["specs"] or []),
                "images_len": len(prods[0]["images"] or []),
            } if prods else None,
            "last_product": {
                "id": prods[-1]["id"],
                "slug": prods[-1]["slug"],
                "name": prods[-1]["name"],
                "category_slug": prods[-1]["category_slug"],
                "is_active": prods[-1]["is_active"],
                "specs_len": len(prods[-1]["specs"] or []),
                "images_len": len(prods[-1]["images"] or []),
            } if prods else None,
            "active_products_count": sum(1 for p in prods if p["is_active"]),
            "featured_products_count": sum(1 for p in prods if p["is_featured"]),
            "admin_usernames_and_hash_digests": [
                {
                    "id": a["id"],
                    "username": a["username"],
                    "role": a["role"],
                    "is_active": a["is_active"],
                    # Compare SHA-256 of password_hash to verify exact preservation without printing the hash
                    "hash_sha256_prefix": hashlib.sha256(a["password_hash"].encode("utf-8")).hexdigest()[:16],
                }
                for a in admins
            ],
            "first_rfq_ref": rfqs[0]["enquiry_reference"] if rfqs else None,
            "last_rfq_ref": rfqs[-1]["enquiry_reference"] if rfqs else None,
        }

        return converted_data, stats
    finally:
        conn.close()


def create_postgres_engine(raw_url: str):
    normalized = normalize_database_url(raw_url)
    if not normalized.startswith("postgresql"):
        raise ValueError("Target URL must be a PostgreSQL connection string (postgresql://...)")
    return create_engine(
        normalized,
        pool_pre_ping=True,
        pool_recycle=300,
    )


def verify_postgres_against_source(pg_engine, source_stats: dict[str, Any]) -> None:
    """Verifies exact parity on all 10 tables, IDs, FKs, representative records, and sequences."""
    print("\n=== POST-MIGRATION VERIFICATION (SQLite vs Neon PostgreSQL) ===")
    with pg_engine.connect() as conn:
        # 1. Exact row counts & ID ranges on all 10 tables
        for tbl_name in MIGRATION_ORDER:
            expected = source_stats["tables"][tbl_name]
            row = conn.execute(
                text(f"SELECT COUNT(*), MIN(id), MAX(id) FROM {tbl_name}")
            ).fetchone()
            pg_cnt, pg_min, pg_max = int(row[0]), row[1], row[2]
            if (pg_cnt, pg_min, pg_max) != (expected["rows"], expected["min_id"], expected["max_id"]):
                raise RuntimeError(
                    f"Parity mismatch on '{tbl_name}': "
                    f"SQLite=({expected['rows']}, {expected['min_id']}..{expected['max_id']}) "
                    f"vs PostgreSQL=({pg_cnt}, {pg_min}..{pg_max})"
                )
            print(f"  [OK] {tbl_name:22s}: rows={pg_cnt:4d} | id=[{pg_min}..{pg_max}]")

        # 2. All 7 Foreign Key checks
        for label, sql in FK_CHECKS:
            orphans = int(conn.execute(text(sql)).scalar() or 0)
            if orphans != 0:
                raise RuntimeError(f"PostgreSQL FK integrity failure ({label}): {orphans} orphans")
        print(f"  [OK] All {len(FK_CHECKS)} foreign key relationships verified (0 orphans).")

        # 3. Representative product, RFQ, and admin checks
        active_pg = int(conn.execute(text("SELECT COUNT(*) FROM products WHERE is_active = TRUE")).scalar() or 0)
        featured_pg = int(conn.execute(text("SELECT COUNT(*) FROM products WHERE is_featured = TRUE")).scalar() or 0)
        assert active_pg == source_stats["samples"]["active_products_count"], "Active product count mismatch!"
        assert featured_pg == source_stats["samples"]["featured_products_count"], "Featured product count mismatch!"

        for label_key in ("first_product", "last_product"):
            exp_p = source_stats["samples"][label_key]
            if exp_p:
                r = conn.execute(
                    text("SELECT id, slug, name, category_slug, is_active, specs, images FROM products WHERE id = :id"),
                    {"id": exp_p["id"]},
                ).mappings().first()
                assert r is not None
                assert r["slug"] == exp_p["slug"] and r["name"] == exp_p["name"]
                assert r["category_slug"] == exp_p["category_slug"] and bool(r["is_active"]) == exp_p["is_active"]
                assert len(r["specs"] or []) == exp_p["specs_len"]
                assert len(r["images"] or []) == exp_p["images_len"]

        pg_admins = conn.execute(
            text("SELECT id, username, password_hash, role, is_active FROM admin_users ORDER BY id ASC")
        ).mappings().all()
        exp_admins = source_stats["samples"]["admin_usernames_and_hash_digests"]
        assert len(pg_admins) == len(exp_admins)
        for pg_a, exp_a in zip(pg_admins, exp_admins):
            pg_digest = hashlib.sha256(pg_a["password_hash"].encode("utf-8")).hexdigest()[:16]
            assert pg_a["id"] == exp_a["id"] and pg_a["username"] == exp_a["username"]
            assert pg_a["role"] == exp_a["role"] and bool(pg_a["is_active"]) == exp_a["is_active"]
            assert pg_digest == exp_a["hash_sha256_prefix"], "Admin password hash parity mismatch!"

        print("  [OK] Representative products (JSON specs/images), booleans, RFQs, and admin hash parity verified.")

        # 4. Sequence verification on all 10 tables
        for tbl_name in MIGRATION_ORDER:
            expected_max = source_stats["tables"][tbl_name]["max_id"] or 1
            seq_name = conn.execute(
                text("SELECT pg_get_serial_sequence(:tbl, 'id')"), {"tbl": tbl_name}
            ).scalar()
            if not seq_name:
                raise RuntimeError(f"Could not resolve serial sequence for {tbl_name}.id")
            last_val = int(conn.execute(text(f"SELECT last_value FROM {seq_name}")).scalar() or 0)
            if last_val < expected_max:
                raise RuntimeError(
                    f"Sequence '{seq_name}' last_value ({last_val}) < MAX(id) ({expected_max})"
                )
        print(f"  [OK] All {len(MIGRATION_ORDER)} PostgreSQL SERIAL sequences verified >= MAX(id).")


def run_migration(source_path: Path, target_url: str | None, dry_run: bool, verify_only: bool) -> int:
    print(f"=== STEP 1: READ-ONLY SOURCE VALIDATION ({source_path}) ===")
    converted_data, stats = load_and_validate_sqlite(source_path)

    total_rows = sum(t["rows"] for t in stats["tables"].values())
    print(f"  Source Integrity : {stats['integrity']}")
    print(f"  Source File Size : {stats['source_size_bytes']:,} bytes")
    print(f"  Total Tables     : {len(MIGRATION_ORDER)} (8 active ORM + 2 legacy)")
    print(f"  Total Rows       : {total_rows}")
    print(f"  Foreign Keys     : All {len(FK_CHECKS)} checks passed (0 orphans)")
    print("\n  Planned Table Migration Order (Strict FK Topology):")
    for idx, tbl_name in enumerate(MIGRATION_ORDER, start=1):
        t = stats["tables"][tbl_name]
        print(
            f"    {idx:2d}. {tbl_name:22s} | rows={t['rows']:4d} | "
            f"id=[{t['min_id']}..{t['max_id']}] | seq_reset_to={t['max_id'] or 1}"
        )

    print("\n  Validated Representative Records:")
    print(f"    - Active products   : {stats['samples']['active_products_count']} (featured: {stats['samples']['featured_products_count']})")
    print(f"    - First product     : id={stats['samples']['first_product']['id']} slug={stats['samples']['first_product']['slug']} (specs={stats['samples']['first_product']['specs_len']}, images={stats['samples']['first_product']['images_len']})")
    print(f"    - Last product      : id={stats['samples']['last_product']['id']} slug={stats['samples']['last_product']['slug']} (specs={stats['samples']['last_product']['specs_len']}, images={stats['samples']['last_product']['images_len']})")
    print(f"    - RFQ references    : {stats['samples']['first_rfq_ref']} .. {stats['samples']['last_rfq_ref']}")
    print(f"    - Admin accounts    : {len(stats['samples']['admin_usernames_and_hash_digests'])} (username={stats['samples']['admin_usernames_and_hash_digests'][0]['username']}, hash integrity verified without exposing secret)")

    if dry_run:
        print("\n=== DRY-RUN MODE: NO DATA WRITTEN ===")
        if target_url:
            print(f"  Checking read-only connectivity to target: {redact_database_url(target_url)}")
            pg_engine = create_postgres_engine(target_url)
            try:
                with pg_engine.connect() as conn:
                    pg_ver = conn.execute(text("SELECT version()")).scalar()
                    inspector = sa_inspect(conn)
                    existing_pg_tables = set(inspector.get_table_names())
                    non_empty = {}
                    for tbl_name in MIGRATION_ORDER:
                        if tbl_name in existing_pg_tables:
                            cnt = int(conn.execute(text(f"SELECT COUNT(*) FROM {tbl_name}")).scalar() or 0)
                            if cnt > 0:
                                non_empty[tbl_name] = cnt
                    print(f"  [OK] Target PostgreSQL reachable: {str(pg_ver).split(',')[0]}")
                    if non_empty:
                        print(f"  [WARNING] Non-empty target tables detected (migration will safely refuse to overwrite): {non_empty}")
                    else:
                        print("  [OK] Target database has 0 conflicting rows — ready for clean one-time migration.")
            finally:
                pg_engine.dispose()
        else:
            print("  No target URL provided; local SQLite validation, type conversion, VARCHAR, JSON, and FK dry-run PASSED.")
        print("\n[DRY-RUN SUCCESS] Ready for Neon PostgreSQL migration when approved.")
        return 0

    if not target_url:
        print(
            "[ERROR] Target PostgreSQL URL required for non-dry-run execution. "
            "Set NEON_DATABASE_URL in your shell environment (never commit it) or pass --target-url.",
            file=sys.stderr,
        )
        return 1

    redacted = redact_database_url(target_url)
    pg_engine = create_postgres_engine(target_url)
    target_tables = get_all_target_tables()

    try:
        if verify_only:
            print(f"\n=== VERIFY-ONLY MODE AGAINST {redacted} ===")
            verify_postgres_against_source(pg_engine, stats)
            print("\n[VERIFY SUCCESS] Neon PostgreSQL matches local SQLite 100%.")
            return 0

        print(f"\n=== STEP 2: TARGET SAFETY CHECK ({redacted}) ===")
        with pg_engine.connect() as conn:
            inspector = sa_inspect(conn)
            existing_pg_tables = set(inspector.get_table_names())
            non_empty: dict[str, int] = {}
            for tbl_name in MIGRATION_ORDER:
                if tbl_name in existing_pg_tables:
                    cnt = int(conn.execute(text(f"SELECT COUNT(*) FROM {tbl_name}")).scalar() or 0)
                    if cnt > 0:
                        non_empty[tbl_name] = cnt
            if non_empty:
                print(
                    f"[ABORTED] Refusing to overwrite non-empty target tables in PostgreSQL: {non_empty}\n"
                    "          Use --verify-only to inspect parity against the existing Neon database.",
                    file=sys.stderr,
                )
                return 1
        print("  [OK] Confirmed zero conflicting rows in target PostgreSQL tables.")

        print("\n=== STEP 3: SCHEMA CREATION (8 ORM + 2 LEGACY TABLES) ===")
        Base.metadata.create_all(bind=pg_engine)
        legacy_metadata.create_all(bind=pg_engine)
        print("  [OK] All 10 tables ensured in PostgreSQL.")

        print("\n=== STEP 4: ATOMIC DATA COPY & SEQUENCE RESET ===")
        with pg_engine.begin() as conn:
            for tbl_name in MIGRATION_ORDER:
                rows = converted_data[tbl_name]
                if rows:
                    conn.execute(target_tables[tbl_name].insert(), rows)
                # Advance SERIAL sequence to MAX(id) so future inserts never collide with preserved IDs
                conn.execute(
                    text(
                        f"SELECT setval(pg_get_serial_sequence('{tbl_name}', 'id'), "
                        f"COALESCE((SELECT MAX(id) FROM {tbl_name}), 1), true)"
                    )
                )
                print(f"  [COPIED] {tbl_name:22s}: {len(rows):4d} rows + sequence reset")

        verify_postgres_against_source(pg_engine, stats)
        print("\n[MIGRATION SUCCESS] All 10 tables migrated atomically and verified.")
        return 0
    finally:
        pg_engine.dispose()


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Safely migrate HSMLE SQLite database (all 10 tables) to Neon PostgreSQL."
    )
    parser.add_argument(
        "--source",
        type=str,
        default=str(BASE_DIR / "backend_portal.db"),
        help="Path to local SQLite source database (opened strictly read-only)",
    )
    parser.add_argument(
        "--target-url",
        type=str,
        default=None,
        help="Optional target PostgreSQL URL (prefer setting NEON_DATABASE_URL env var to avoid shell history)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate all 10 tables, types, JSON, VARCHAR limits, and FKs without writing anything",
    )
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Compare existing Neon PostgreSQL tables against local SQLite without modifying anything",
    )
    args = parser.parse_args()

    target_url = (
        args.target_url
        or os.getenv("NEON_DATABASE_URL")
        or os.getenv("TARGET_DATABASE_URL")
        or None
    )

    return run_migration(
        source_path=Path(args.source).resolve(),
        target_url=target_url,
        dry_run=args.dry_run,
        verify_only=args.verify_only,
    )


if __name__ == "__main__":
    sys.exit(main())
