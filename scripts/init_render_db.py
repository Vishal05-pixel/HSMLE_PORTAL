#!/usr/bin/env python3
"""
HSMLE India Corporation — Safe Persistent SQLite Initializer for Render

Guarantees:
1. NEVER overwrites an existing non-empty database at the persistent target path
   (default: /var/data/backend_portal.db).
2. NEVER creates an empty database file when the persistent database is missing.
3. Copies from an explicit verified --source SQLite file ONLY when the target
   does not already exist, using SQLite's atomic online backup API + temp-file rename.
4. Verifies PRAGMA integrity_check and core table record counts (products, categories,
   category_groups, customers, rfq_submissions) before and after initialization.
"""

import argparse
import hashlib
import os
import sqlite3
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from backend.config import settings  # noqa: E402

REQUIRED_TABLES = (
    "products",
    "categories",
    "category_groups",
    "customers",
    "rfq_submissions",
    "rfq_items",
    "notification_records",
    "admin_users",
)


def compute_sha256(file_path: Path) -> str:
    """Computes SHA-256 hex digest of a file without loading it all into memory."""
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest().lower()


def inspect_sqlite_database(db_path: Path) -> dict:
    """Inspects an existing SQLite database in strict read-only mode."""
    if not db_path.exists():
        raise FileNotFoundError(f"Database file does not exist: {db_path}")
    size_bytes = db_path.stat().st_size
    if size_bytes == 0:
        raise ValueError(f"Database file is empty (0 bytes): {db_path}")

    conn = sqlite3.connect(f"file:{db_path.as_posix()}?mode=ro", uri=True, timeout=30.0)
    try:
        integrity = conn.execute("PRAGMA integrity_check;").fetchone()[0]
        if integrity != "ok":
            raise ValueError(f"PRAGMA integrity_check failed on {db_path}: {integrity}")

        existing_tables = {
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';"
            ).fetchall()
        }
        missing_tables = [t for t in REQUIRED_TABLES if t not in existing_tables]
        if missing_tables:
            raise ValueError(f"Database {db_path} is missing required tables: {missing_tables}")

        counts = {
            t: int(conn.execute(f"SELECT COUNT(*) FROM {t};").fetchone()[0])
            for t in REQUIRED_TABLES
        }
        active_products = int(
            conn.execute("SELECT COUNT(*) FROM products WHERE is_active = 1;").fetchone()[0]
        )
        return {
            "path": str(db_path),
            "size_bytes": size_bytes,
            "integrity": integrity,
            "counts": counts,
            "active_products": active_products,
        }
    finally:
        conn.close()


def initialize_persistent_db(
    target_path: Path,
    source_path: Path | None,
    verify_only: bool = False,
    expected_sha256: str | None = None,
) -> int:
    target_path = target_path.resolve()

    # Case 1: Target database already exists — NEVER overwrite it.
    if target_path.exists():
        if target_path.stat().st_size == 0:
            print(
                f"[ERROR] Target database '{target_path}' exists but is 0 bytes (corrupt/empty). "
                "Remove the 0-byte file manually after inspecting /var/data before re-running.",
                file=sys.stderr,
            )
            return 1

        info = inspect_sqlite_database(target_path)
        target_sha = compute_sha256(target_path)
        print(f"[OK] Persistent database already exists at '{target_path}' — skipping copy to preserve live data.")
        print(f"     Size: {info['size_bytes']:,} bytes | SHA-256: {target_sha} | Integrity: {info['integrity']}")
        print(
            f"     Active products: {info['active_products']} | "
            f"Categories: {info['counts']['categories']} | "
            f"Groups: {info['counts']['category_groups']} | "
            f"Customers: {info['counts']['customers']} | "
            f"RFQs: {info['counts']['rfq_submissions']}"
        )
        return 0

    # Case 2: Target does not exist and verify-only was requested.
    if verify_only:
        print(
            f"[ERROR] Persistent database not found at '{target_path}'. "
            "No file was created.",
            file=sys.stderr,
        )
        return 1

    # Case 3: Target does not exist — require an explicit, verified source database.
    if source_path is None:
        print(
            f"[ERROR] Persistent database not found at '{target_path}' and no --source was provided. "
            "Refusing to create an empty database. Pass --source /path/to/backend_portal.db for first-time initialization.",
            file=sys.stderr,
        )
        return 1

    source_path = source_path.resolve()
    if source_path == target_path:
        print("[ERROR] --source and --target cannot be the same path.", file=sys.stderr)
        return 1

    if not source_path.exists():
        print(f"[ERROR] Source database not found: {source_path}", file=sys.stderr)
        return 1

    source_sha = compute_sha256(source_path)
    if expected_sha256:
        expected_clean = expected_sha256.strip().lower()
        if source_sha != expected_clean:
            print(
                f"[ERROR] SHA-256 mismatch on source file '{source_path}'!\n"
                f"        Expected: {expected_clean}\n"
                f"        Actual:   {source_sha}\n"
                "        Aborting initialization — re-transfer the database file and retry.",
                file=sys.stderr,
            )
            return 1
        print(f"[OK] Source SHA-256 verified: {source_sha}")
    else:
        print(f"[INFO] Source SHA-256: {source_sha}")

    print(f"[INIT] Validating source database: {source_path}")
    src_info = inspect_sqlite_database(source_path)
    if src_info["active_products"] == 0 or src_info["counts"]["categories"] == 0:
        print(
            f"[ERROR] Source database '{source_path}' has 0 active products or 0 categories. Aborting initialization.",
            file=sys.stderr,
        )
        return 1

    target_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_target = target_path.with_suffix(".db.init_tmp")
    if tmp_target.exists():
        tmp_target.unlink()

    print(f"[INIT] Performing atomic SQLite backup copy to temporary staging file: {tmp_target}")
    src_conn = sqlite3.connect(f"file:{source_path.as_posix()}?mode=ro", uri=True, timeout=30.0)
    dst_conn = sqlite3.connect(tmp_target.as_posix(), timeout=30.0)
    try:
        src_conn.backup(dst_conn, pages=100)
    finally:
        dst_conn.close()
        src_conn.close()

    # Verify staged copy before atomic rename into final persistent path
    staged_info = inspect_sqlite_database(tmp_target)
    if staged_info["counts"] != src_info["counts"] or staged_info["active_products"] != src_info["active_products"]:
        tmp_target.unlink(missing_ok=True)
        print("[ERROR] Row count mismatch after copy! Temporary file removed; target untouched.", file=sys.stderr)
        return 1

    # Final race-safety check right before atomic placement
    if target_path.exists():
        tmp_target.unlink(missing_ok=True)
        print(f"[OK] Target '{target_path}' appeared concurrently — preserving existing file.")
        return 0

    os.replace(tmp_target, target_path)
    final_sha = compute_sha256(target_path)
    print(f"[SUCCESS] Initialized persistent database at: {target_path}")
    print(f"          Size: {staged_info['size_bytes']:,} bytes | SHA-256: {final_sha} | Integrity: {staged_info['integrity']}")
    print(
        f"          Active products: {staged_info['active_products']} | "
        f"Categories: {staged_info['counts']['categories']} | "
        f"Groups: {staged_info['counts']['category_groups']} | "
        f"Customers: {staged_info['counts']['customers']} | "
        f"RFQs: {staged_info['counts']['rfq_submissions']}"
    )
    return 0


def main() -> int:
    default_target = settings.sqlite_db_path or Path("/var/data/backend_portal.db")
    parser = argparse.ArgumentParser(
        description="Safely initialize HSMLE persistent SQLite database once without ever overwriting existing data."
    )
    parser.add_argument(
        "--target",
        type=str,
        default=str(default_target),
        help="Destination SQLite file on the persistent disk (default: derived from DATABASE_URL or /var/data/backend_portal.db)",
    )
    parser.add_argument(
        "--source",
        type=str,
        default=None,
        help="Verified source backend_portal.db to copy ONLY if --target does not exist",
    )
    parser.add_argument(
        "--expected-sha256",
        type=str,
        default=None,
        help="Optional expected SHA-256 hex digest of --source to verify transfer integrity before initialization",
    )
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Only verify that --target already exists and passes integrity & table checks",
    )
    args = parser.parse_args()

    return initialize_persistent_db(
        target_path=Path(args.target),
        source_path=Path(args.source) if args.source else None,
        verify_only=args.verify_only,
        expected_sha256=args.expected_sha256,
    )


if __name__ == "__main__":
    sys.exit(main())
