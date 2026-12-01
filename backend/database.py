import logging
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker
from backend.config import settings

logger = logging.getLogger("hsmle.database")


def validate_sqlite_file_presence() -> None:
    """
    Production safety guard: when REQUIRE_EXISTING_DB is enabled (e.g. Render Persistent Disk
    at /var/data/backend_portal.db), fail safely instead of silently creating a new empty SQLite file.
    """
    db_path = settings.sqlite_db_path
    if db_path is None:
        return

    if settings.REQUIRE_EXISTING_DB:
        if not db_path.exists():
            raise RuntimeError(
                f"FATAL: Existing production SQLite database not found at '{db_path}'. "
                "Refusing to auto-create an empty database. Mount the persistent disk and "
                "initialize the database once using scripts/init_render_db.py."
            )
        if db_path.stat().st_size == 0:
            raise RuntimeError(
                f"FATAL: Production SQLite database at '{db_path}' is empty (0 bytes). "
                "Refusing to start against an uninitialized database."
            )


# Validate before SQLAlchemy opens any SQLite connection
validate_sqlite_file_presence()

# Handle SQLite vs Postgres connect_args
connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {
        "check_same_thread": False,
        "timeout": max(5, settings.SQLITE_BUSY_TIMEOUT_MS // 1000),
    }

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True,
)

if settings.DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _configure_sqlite_connection(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute(f"PRAGMA busy_timeout = {int(settings.SQLITE_BUSY_TIMEOUT_MS)};")
            cursor.execute("PRAGMA foreign_keys = ON;")
            if settings.SQLITE_JOURNAL_MODE in ("WAL", "DELETE", "TRUNCATE", "PERSIST", "MEMORY", "OFF"):
                cursor.execute(f"PRAGMA journal_mode = {settings.SQLITE_JOURNAL_MODE};")
                if settings.SQLITE_JOURNAL_MODE == "WAL":
                    cursor.execute("PRAGMA synchronous = NORMAL;")
        finally:
            cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def verify_database_ready(target_engine=None) -> dict:
    """
    Verifies database connectivity and confirms core catalogue tables exist.
    Does not mutate data or auto-create missing tables/files.
    """
    eng = target_engine or engine
    validate_sqlite_file_presence()

    with eng.connect() as conn:
        if settings.DATABASE_URL.startswith("sqlite"):
            tables = {
                row[0]
                for row in conn.exec_driver_sql(
                    "SELECT name FROM sqlite_master WHERE type='table';"
                ).fetchall()
            }
            required = {"products", "categories", "category_groups"}
            missing = sorted(required - tables)
            if missing:
                raise RuntimeError(
                    f"FATAL: SQLite database at '{settings.sqlite_db_path}' is missing required tables: {missing}. "
                    "Verify the persistent database was initialized from backend_portal.db."
                )

        products_count = conn.exec_driver_sql(
            "SELECT COUNT(*) FROM products WHERE is_active = 1;"
        ).scalar()
        categories_count = conn.exec_driver_sql(
            "SELECT COUNT(*) FROM categories;"
        ).scalar()

    return {
        "database": "connected",
        "products_count": int(products_count or 0),
        "categories_count": int(categories_count or 0),
    }


def ensure_schema_migrations(target_engine=None):
    """
    Non-destructive SQLite schema migration helper.
    Ensures newly added columns exist without altering or dropping existing rows.
    Never creates an empty database file when the SQLite file does not exist.
    """
    eng = target_engine or engine
    if target_engine is None and settings.sqlite_db_path is not None and not settings.sqlite_db_path.exists():
        return
    try:
        with eng.connect() as conn:
            # Check if rfq_submissions table exists
            res = conn.exec_driver_sql("SELECT name FROM sqlite_master WHERE type='table' AND name='rfq_submissions';").fetchone()
            if res:
                col_info = conn.exec_driver_sql("PRAGMA table_info(rfq_submissions);").fetchall()
                col_names = [c[1] for c in col_info]
                if "whatsapp_consent" not in col_names:
                    conn.exec_driver_sql("ALTER TABLE rfq_submissions ADD COLUMN whatsapp_consent BOOLEAN DEFAULT 0;")
                    conn.commit()
    except Exception:
        pass


ensure_schema_migrations()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
