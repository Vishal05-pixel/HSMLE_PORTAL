import logging
from sqlalchemy import create_engine, event, inspect as sa_inspect
from sqlalchemy.orm import declarative_base, sessionmaker
from backend.config import settings

logger = logging.getLogger("hsmle.database")


def validate_sqlite_file_presence() -> None:
    """
    Production safety guard: when REQUIRE_EXISTING_DB is enabled on a file-based SQLite
    database, fail safely instead of silently creating a new empty SQLite file.
    """
    db_path = settings.sqlite_db_path
    if db_path is None:
        return

    if settings.REQUIRE_EXISTING_DB:
        if not db_path.exists():
            raise RuntimeError(
                f"FATAL: Existing production SQLite database not found at '{db_path}'. "
                "Refusing to auto-create an empty database."
            )
        if db_path.stat().st_size == 0:
            raise RuntimeError(
                f"FATAL: Production SQLite database at '{db_path}' is empty (0 bytes). "
                "Refusing to start against an uninitialized database."
            )


# Validate before SQLAlchemy opens any SQLite connection
validate_sqlite_file_presence()

# Handle SQLite vs Neon PostgreSQL engine configuration
engine_kwargs: dict = {
    "pool_pre_ping": True,
}
if settings.is_sqlite:
    engine_kwargs["connect_args"] = {
        "check_same_thread": False,
        "timeout": max(5, settings.SQLITE_BUSY_TIMEOUT_MS // 1000),
    }
elif settings.is_postgresql:
    # Neon serverless PostgreSQL closes idle connections; pool_pre_ping + pool_recycle
    # keep pooled connections healthy across scale-to-zero wake-ups.
    engine_kwargs["pool_recycle"] = 300
    engine_kwargs["pool_size"] = 5
    engine_kwargs["max_overflow"] = 10

engine = create_engine(
    settings.DATABASE_URL,
    **engine_kwargs,
)

if settings.is_sqlite:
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
    Verifies database connectivity and confirms core catalogue tables exist
    on both SQLite and PostgreSQL (Neon). Does not mutate data or auto-create files.
    """
    eng = target_engine or engine
    is_sqlite = eng.dialect.name == "sqlite"
    if target_engine is None and is_sqlite:
        validate_sqlite_file_presence()

    with eng.connect() as conn:
        inspector = sa_inspect(conn)
        tables = set(inspector.get_table_names())
        required = {"products", "categories", "category_groups"}
        missing = sorted(required - tables)
        if missing:
            raise RuntimeError(
                f"FATAL: Database ({eng.dialect.name}) is missing required tables: {missing}. "
                "Verify the database has been initialized/migrated before starting the API."
            )

        # Standard SQL `is_active = TRUE` works on both SQLite (3.23+) and PostgreSQL
        products_count = conn.exec_driver_sql(
            "SELECT COUNT(*) FROM products WHERE is_active = TRUE;"
        ).scalar()
        categories_count = conn.exec_driver_sql(
            "SELECT COUNT(*) FROM categories;"
        ).scalar()

    return {
        "database": "connected",
        "dialect": eng.dialect.name,
        "products_count": int(products_count or 0),
        "categories_count": int(categories_count or 0),
    }


def ensure_schema_migrations(target_engine=None):
    """
    Dialect-safe, non-destructive schema migration helper (supports SQLite and PostgreSQL).
    Ensures newly added columns exist without altering or dropping existing rows.
    Never creates an empty SQLite database file when the file does not exist.
    """
    eng = target_engine or engine
    is_sqlite = eng.dialect.name == "sqlite"
    if target_engine is None and is_sqlite and settings.sqlite_db_path is not None and not settings.sqlite_db_path.exists():
        return
    try:
        with eng.connect() as conn:
            inspector = sa_inspect(conn)
            if "rfq_submissions" in inspector.get_table_names():
                col_names = {col["name"] for col in inspector.get_columns("rfq_submissions")}
                if "whatsapp_consent" not in col_names:
                    default_expr = "0" if is_sqlite else "FALSE"
                    conn.exec_driver_sql(
                        f"ALTER TABLE rfq_submissions ADD COLUMN whatsapp_consent BOOLEAN DEFAULT {default_expr};"
                    )
                    conn.commit()
    except Exception as exc:
        logger.warning("Non-fatal schema check skipped: %s", exc)


ensure_schema_migrations()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
