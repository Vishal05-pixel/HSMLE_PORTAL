# HSMLE India Corporation — Database Hot-Backup & Disaster Recovery Procedure

> **Target Database**: `backend_portal.db` (SQLite 3)  
> **Repository Location**: `d:\Projects\PORTAL`  
> **Backup Storage**: `d:\Projects\PORTAL\backups\`  
> **Classification**: Restricted / Internal Operations Standard

---

## 1. Safety Principles & Architecture

The HSMLE India business portal uses a persistent SQLite database storing machinery catalogue records, verified customer leads, quotation requests (RFQs), and notification logs.

To ensure continuous operation without data loss or downtime:
1. **Non-Blocking Hot Backups**: Backups are generated using SQLite's native online backup API (`sqlite3.Connection.backup()`). The source database is opened with `mode=ro` (read-only), ensuring zero write locks and no read disruption.
2. **Crash-Safe Snapshots**: SQLite's backup API copies database pages sequentially while tracking concurrent transactional changes, producing a bit-for-bit consistent snapshot even while queries or RFQ submissions are being processed.
3. **Automated Verification**: Every backup undergoes immediate validation via `PRAGMA integrity_check;`. If a backup fails verification, it is automatically discarded, preventing corrupt backups from being retained.
4. **Guarded Restoration**: Live database restoration requires explicit command-line confirmation (`--confirm-restore`) and **automatically creates a verified pre-restore snapshot** of the active database before any restoration takes place.

---

## 2. CLI Hot-Backup Operations

All backup operations are executed via `scripts/backup_db.py` using the project's virtual environment:

### 2.1 Create an Instant Hot Backup
```powershell
.\.venv\Scripts\python.exe scripts/backup_db.py --backup
```
**Expected Output**:
```text
Starting hot backup of: D:\Projects\PORTAL\backend_portal.db ...
[SUCCESS] Hot backup created: backend_portal_20261029_135404.db
  Path:       D:\Projects\PORTAL\backups\backend_portal_20261029_135404.db
  Size:       626,688 bytes
  Integrity:  ok
  Record counts in backup:
    - products: 125
    - categories: 19
    - customers: 9
    - rfq_submissions: 10
    - rfq_items: 16
    - admin_users: 1
```

### 2.2 List Existing Backups
```powershell
.\.venv\Scripts\python.exe scripts/backup_db.py --list
```

### 2.3 Verify Backup File Integrity
```powershell
.\.venv\Scripts\python.exe scripts/backup_db.py --verify backups/backend_portal_20261029_135404.db
```

### 2.4 Configure Retention Policy
By default, the utility keeps the latest **10 backups** and prunes older snapshots. To specify a custom retention count:
```powershell
.\.venv\Scripts\python.exe scripts/backup_db.py --backup --retention 30
```

---

## 3. Staff Portal One-Click Backup

Authorised administrators can trigger hot backups directly from the Staff Admin Portal:
1. Log into the Staff Portal at `/admin`.
2. Click **Backup DB** in the top navigation bar.
3. The server generates an atomic snapshot, runs the integrity check, and displays the timestamp and file size in a confirmation notification.
4. Access to `/api/admin/backup-db` is strictly restricted to authenticated staff with `admin` role privileges.

---

## 4. Disaster Recovery & Safe Restoration Procedure

> [!CAUTION]
> Restoring a database replaces the current database state with the snapshot. Follow this verified checklist strictly.

### 4.1 Pre-Restoration Verification Checklist
1. Identify the desired backup file from `backups/`.
2. Verify its integrity:
   ```powershell
   .\.venv\Scripts\python.exe scripts/backup_db.py --verify backups/backend_portal_YYYYMMDD_HHMMSS.db
   ```
3. Ensure the verification reports `Result: ok` and expected record counts.

### 4.2 Executing Safe Restoration
Restoration requires explicit confirmation via `--confirm-restore`:
```powershell
.\.venv\Scripts\python.exe scripts/backup_db.py --restore "backups/backend_portal_YYYYMMDD_HHMMSS.db" --confirm-restore
```

### 4.3 Automated Safeguards During Restore
1. The script first checks the integrity of the selected backup file. If invalid, the restore is blocked.
2. The script automatically executes a hot backup of the current live database to `backups/backend_portal_PRE_RESTORE_*.db`.
3. The restore is applied atomically using SQLite page streaming.
4. The newly restored live database is verified with `PRAGMA integrity_check;`.

---

## 5. Automated Scheduling (Production & Staging)

### Windows Task Scheduler (Daily 02:00 AM)
Run the following PowerShell command as Administrator to register a daily backup task:
```powershell
$Action = New-ScheduledTaskAction -Execute "D:\Projects\PORTAL\.venv\Scripts\python.exe" -Argument "D:\Projects\PORTAL\scripts\backup_db.py --backup --retention 14" -WorkingDirectory "D:\Projects\PORTAL"
$Trigger = New-ScheduledTaskTrigger -Daily -At 02:00AM
Register-ScheduledTask -TaskName "HSMLE_Database_Daily_Backup" -Action $Action -Trigger $Trigger -Description "Daily hot backup of HSMLE SQLite database"
```

### Linux / Crontab (Daily 02:00 AM)
```bash
0 2 * * * cd /path/to/PORTAL && ./.venv/bin/python scripts/backup_db.py --backup --retention 14 >> /var/log/hsmle_backup.log 2>&1
```
