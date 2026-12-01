#!/usr/bin/env python3
"""
HSMLE India Corporation — Safe Database Hot-Backup & Verification Utility
Target Database: backend_portal.db (SQLite)

Uses SQLite's native online backup API (sqlite3.Connection.backup) to produce
atomic, consistent hot snapshots without file locking, read interruption, or risk of corruption.
"""

import os
import sys
import sqlite3
import argparse
import datetime
from pathlib import Path
from typing import Dict, Any, List, Optional

# Base directory of the repository
BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "backend_portal.db"
DEFAULT_BACKUP_DIR = BASE_DIR / "backups"


def perform_hot_backup(
    source_db_path: Path = DEFAULT_DB_PATH,
    backup_dir: Path = DEFAULT_BACKUP_DIR,
    retention_count: int = 10,
    progress_callback: Optional[Any] = None
) -> Dict[str, Any]:
    """
    Performs a non-blocking hot backup of an active SQLite database using
    sqlite3.Connection.backup(). Verifies database integrity after backup.
    
    Never modifies or overwrites the live database.
    """
    source_path = Path(source_db_path).resolve()
    if not source_path.exists():
        raise FileNotFoundError(f"Source database file not found: {source_path}")

    # Ensure backup directory exists
    backup_dir = Path(backup_dir).resolve()
    backup_dir.mkdir(parents=True, exist_ok=True)

    timestamp_str = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    dest_filename = f"backend_portal_{timestamp_str}.db"
    dest_path = backup_dir / dest_filename

    # 1. Connect to source in read-only mode to prevent any accidental write
    source_uri = f"file:{source_path.as_posix()}?mode=ro"
    src_conn = sqlite3.connect(source_uri, uri=True, timeout=30.0)
    dest_conn = sqlite3.connect(dest_path.as_posix(), timeout=30.0)

    try:
        # 2. Perform atomic online backup in page batches
        # pages=100 transfers 100 pages per step without monopolizing the lock
        src_conn.backup(dest_conn, pages=100, progress=progress_callback)
    finally:
        dest_conn.close()
        src_conn.close()

    # 3. Verify backup file integrity
    integrity_status = verify_database_integrity(dest_path)
    if integrity_status != "ok":
        # Remove corrupted backup snapshot if integrity check fails
        if dest_path.exists():
            dest_path.unlink()
        raise RuntimeError(f"Backup failed integrity verification: {integrity_status}")

    file_size_bytes = dest_path.stat().st_size

    # 4. Enforce retention policy (keep the latest N backups)
    rotated_files = []
    if retention_count > 0:
        rotated_files = prune_old_backups(backup_dir, keep_count=retention_count)

    return {
        "success": True,
        "filename": dest_filename,
        "backup_path": str(dest_path),
        "source_path": str(source_path),
        "size_bytes": file_size_bytes,
        "timestamp": timestamp_str,
        "integrity": integrity_status,
        "rotated_count": len(rotated_files)
    }


def verify_database_integrity(db_path: Path) -> str:
    """
    Runs PRAGMA integrity_check on the specified SQLite database.
    Returns 'ok' on success, or error string.
    """
    path = Path(db_path).resolve()
    if not path.exists():
        return f"File does not exist: {path}"

    conn = sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True)
    try:
        cursor = conn.cursor()
        cursor.execute("PRAGMA integrity_check;")
        result = cursor.fetchone()
        return result[0] if result else "unknown_result"
    except Exception as exc:
        return f"Integrity check failed with error: {str(exc)}"
    finally:
        conn.close()


def get_database_stats(db_path: Path) -> Dict[str, Any]:
    """
    Gathers table record counts for audit and verification.
    """
    path = Path(db_path).resolve()
    conn = sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True)
    stats: Dict[str, Any] = {}
    try:
        cursor = conn.cursor()
        for table in ["products", "categories", "customers", "rfq_submissions", "rfq_items", "admin_users"]:
            try:
                cursor.execute(f"SELECT COUNT(*) FROM {table};")
                stats[table] = cursor.fetchone()[0]
            except sqlite3.OperationalError:
                stats[table] = "table_missing"
    finally:
        conn.close()
    return stats


def prune_old_backups(backup_dir: Path, keep_count: int = 10) -> List[str]:
    """
    Deletes older backups if the total count exceeds keep_count.
    Only touches files named 'backend_portal_*.db'.
    """
    backup_files = sorted(
        backup_dir.glob("backend_portal_*.db"),
        key=lambda p: p.stat().st_mtime,
        reverse=True
    )
    removed: List[str] = []
    if len(backup_files) > keep_count:
        for old_file in backup_files[keep_count:]:
            try:
                old_file.unlink()
                removed.append(old_file.name)
            except OSError as err:
                print(f"Warning: Could not remove old backup {old_file.name}: {err}", file=sys.stderr)
    return removed


def list_backups(backup_dir: Path = DEFAULT_BACKUP_DIR) -> List[Dict[str, Any]]:
    """
    Lists all available backup files sorted from newest to oldest.
    """
    backup_dir = Path(backup_dir).resolve()
    if not backup_dir.exists():
        return []

    files = sorted(
        backup_dir.glob("backend_portal_*.db"),
        key=lambda p: p.stat().st_mtime,
        reverse=True
    )
    result = []
    for f in files:
        mtime = datetime.datetime.fromtimestamp(f.stat().st_mtime)
        result.append({
            "filename": f.name,
            "path": str(f),
            "size_bytes": f.stat().st_size,
            "created_at": mtime.strftime("%Y-%m-%d %H:%M:%S")
        })
    return result


def safe_restore(
    backup_file_path: Path,
    target_db_path: Path = DEFAULT_DB_PATH,
    explicit_confirmation: bool = False
) -> Dict[str, Any]:
    """
    Safely restores a verified backup to the target database.
    
    SAFETY GUARDRAILS:
    1. Requires explicit_confirmation=True.
    2. Runs integrity verification on the backup before touching anything.
    3. Creates a timestamped pre-restore safety snapshot of the target database.
    4. Restores via atomic online backup or verified replacement.
    """
    if not explicit_confirmation:
        raise PermissionError(
            "Restore operation aborted: explicit confirmation is required. "
            "Pass --confirm-restore to execute."
        )

    backup_path = Path(backup_file_path).resolve()
    target_path = Path(target_db_path).resolve()

    if not backup_path.exists():
        raise FileNotFoundError(f"Backup file not found: {backup_path}")

    # 1. Verify backup integrity before touching target
    integrity = verify_database_integrity(backup_path)
    if integrity != "ok":
        raise ValueError(f"Cannot restore from corrupt backup: {integrity}")

    # 2. Create safety pre-restore backup of current live database if it exists
    pre_restore_backup = None
    if target_path.exists():
        print(f"[SAFE-RESTORE] Creating mandatory pre-restore safety snapshot of {target_path.name}...")
        pre_restore_backup = perform_hot_backup(
            source_db_path=target_path,
            backup_dir=backup_path.parent,
            retention_count=0  # Do not prune this safety snapshot
        )
        print(f"[SAFE-RESTORE] Pre-restore snapshot created: {pre_restore_backup['filename']}")

    # 3. Perform atomic restore from verified backup to target
    src_conn = sqlite3.connect(f"file:{backup_path.as_posix()}?mode=ro", uri=True, timeout=30.0)
    dest_conn = sqlite3.connect(target_path.as_posix(), timeout=30.0)
    try:
        src_conn.backup(dest_conn, pages=100)
    finally:
        dest_conn.close()
        src_conn.close()

    # 4. Verify target integrity after restore
    target_integrity = verify_database_integrity(target_path)
    if target_integrity != "ok":
        raise RuntimeError(f"Target database integrity failed after restore: {target_integrity}")

    return {
        "success": True,
        "restored_from": str(backup_path),
        "target": str(target_path),
        "pre_restore_snapshot": pre_restore_backup["backup_path"] if pre_restore_backup else None,
        "target_integrity": target_integrity
    }


def main():
    parser = argparse.ArgumentParser(
        description="HSMLE India Corporation SQLite Safe Hot-Backup & Verification Utility"
    )
    parser.add_argument("--backup", action="store_true", help="Perform a hot backup of backend_portal.db")
    parser.add_argument("--list", action="store_true", help="List all available backups in the backup directory")
    parser.add_argument("--verify", type=str, help="Verify the SQLite integrity of a specific backup file")
    parser.add_argument("--restore", type=str, help="Restore target database from specified backup file (requires --confirm-restore)")
    parser.add_argument("--confirm-restore", action="store_true", help="Explicit confirmation required to execute restore")
    parser.add_argument("--retention", type=int, default=10, help="Number of backups to retain (default: 10)")
    parser.add_argument("--db-path", type=str, default=str(DEFAULT_DB_PATH), help="Path to live SQLite database")
    parser.add_argument("--backup-dir", type=str, default=str(DEFAULT_BACKUP_DIR), help="Directory to store backups")

    args = parser.parse_args()

    db_path = Path(args.db_path)
    backup_dir = Path(args.backup_dir)

    if args.backup:
        print(f"Starting hot backup of: {db_path} ...")
        res = perform_hot_backup(source_db_path=db_path, backup_dir=backup_dir, retention_count=args.retention)
        print(f"[SUCCESS] Hot backup created: {res['filename']}")
        print(f"  Path:       {res['backup_path']}")
        print(f"  Size:       {res['size_bytes']:,} bytes")
        print(f"  Integrity:  {res['integrity']}")
        stats = get_database_stats(Path(res['backup_path']))
        print("  Record counts in backup:")
        for tbl, cnt in stats.items():
            print(f"    - {tbl}: {cnt}")
        sys.exit(0)

    elif args.list:
        backups = list_backups(backup_dir)
        print(f"Available backups in {backup_dir} ({len(backups)} total):")
        for b in backups:
            print(f"  [{b['created_at']}] {b['filename']} ({b['size_bytes']:,} bytes)")
        sys.exit(0)

    elif args.verify:
        v_path = Path(args.verify)
        print(f"Verifying integrity of: {v_path} ...")
        status = verify_database_integrity(v_path)
        print(f"Result: {status}")
        if status == "ok":
            stats = get_database_stats(v_path)
            for tbl, cnt in stats.items():
                print(f"  - {tbl}: {cnt}")
            sys.exit(0)
        else:
            sys.exit(1)

    elif args.restore:
        r_path = Path(args.restore)
        if not args.confirm_restore:
            print(
                "ERROR: Safe restore requires explicit confirmation. "
                "Include --confirm-restore to execute.\n"
                f"Example: python scripts/backup_db.py --restore \"{r_path}\" --confirm-restore",
                file=sys.stderr
            )
            sys.exit(1)
        try:
            res = safe_restore(r_path, target_db_path=db_path, explicit_confirmation=True)
            print(f"[SUCCESS] Database safely restored from: {res['restored_from']}")
            print(f"  Target:                {res['target']}")
            print(f"  Target Integrity:      {res['target_integrity']}")
            print(f"  Pre-restore Snapshot:  {res['pre_restore_snapshot']}")
            sys.exit(0)
        except Exception as e:
            print(f"[ERROR] Restore failed: {e}", file=sys.stderr)
            sys.exit(1)

    else:
        parser.print_help()


if __name__ == "__main__":
    main()
