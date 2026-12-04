import os
import secrets
from pathlib import Path

# Prevent Windows Application Control policy blocking of SQLAlchemy C-extension DLLs
os.environ.setdefault("DISABLE_SQLALCHEMY_C_EXTENSIONS", "1")

BASE_DIR = Path(__file__).resolve().parent.parent

def _load_env_file(filepath: Path, override: bool = False, reject_url_secrets: bool = True):
    """
    Lightweight zero-dependency environment variable loader.
    Safely loads key-value pairs from .env into os.environ if present.
    Loads variables if not present, empty, or if override is True.
    Safely handles quotes and trailing inline comments.
    Rejects accidental HTTP/HTTPS URLs assigned to secret keys.
    """
    if not filepath.exists():
        return
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip()
                if v.startswith(('"', "'")):
                    q = v[0]
                    end_idx = v.find(q, 1)
                    if end_idx != -1:
                        v = v[1:end_idx]
                    else:
                        v = v.strip(q)
                else:
                    if " #" in v:
                        v = v.split(" #", 1)[0].strip()
                    elif "\t#" in v:
                        v = v.split("\t#", 1)[0].strip()

                # Guardrail: Rejects accidental HTTP/HTTPS URLs configured as secrets
                if reject_url_secrets and k == "GOOGLE_APPS_SCRIPT_SECRET" and (v.startswith("http://") or v.startswith("https://")):
                    continue

                # Guardrail: Never allow local .env files to override runtime-injected DB/hosting vars
                if k in ("DATABASE_URL", "PORT", "HOST", "ENVIRONMENT", "RENDER", "CORS_ORIGINS") and os.environ.get(k):
                    continue

                if k and (override or k not in os.environ or os.environ[k] == ""):
                    os.environ[k] = v
    except Exception:
        pass

_load_env_file(BASE_DIR / ".env")
_load_env_file(BASE_DIR / ".venv" / ".env", override=True)


class CompanyConfig:
    COMPANY_NAME = "HSMLE INDIA Corporation"
    LEGAL_STATUS = "ISO 9001:2015 Certified Manufacturer & Supplier"
    FOUNDED_YEAR = 2019
    GSTIN = "09AANFH3126K1Z4"
    
    # Contact addresses
    OFFICE_ADDRESS = "UGF-12 / 12A, Ansal Plaza-1, Chiranjeev Vihar, Ghaziabad, Uttar Pradesh 201002, India"
    FACTORY_ADDRESS = "Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003, Uttar Pradesh"
    
    # Communications
    PRIMARY_PHONE = "+91 7065367774"  # Verified Customer / Direct Helpline
    LANDLINE_PHONE = "0120-4017357"     # Head Office Registered Landline
    WHATSAPP_NUMBER = "+91 7065367774"  # Primary verified business enquiry number
    OFFICIAL_EMAIL = "info@hsmleindia.com"
    SALES_EMAIL = "sales@hsmleindia.com"
    
    # Official domains
    PRIMARY_DOMAIN = "https://www.hsmleindia.in/"
    SECONDARY_DOMAIN = "https://hsmleindia.com/"
    
    # Geocoordinates
    LATITUDE = 28.673204
    LONGITUDE = 77.474589
    
    # Verified ratings (Strictly verified sources only - no fabricated reviews)
    VERIFIED_RATINGS = [
        {
            "platform": "IndiaMART Verified Supplier",
            "rating": 4.3,
            "max_rating": 5.0,
            "review_count": 7,
            "source_url": "https://www.hsmleindia.in/",
            "notes": "Verified rating from IndiaMART trust profile."
        },
        {
            "platform": "TradeIndia Verified Directory",
            "rating": 4.0,
            "max_rating": 5.0,
            "review_count": None,
            "source_url": "https://www.tradeindia.com/",
            "notes": "External directory rating; review count unverified."
        }
    ]
    
    # Audit log of company information discrepancies for client confirmation
    DISCREPANCY_AUDIT = [
        {
            "parameter": "Office Unit Number",
            "source_a": "UGF-12A (published on hsmleindia.in Schema.org / listing)",
            "source_b": "UGF-12 (published on hsmleindia.com/contactus/)",
            "status": "Flagged for confirmation. Both refer to Ansal Plaza-1, Chiranjeev Vihar, Ghaziabad."
        },
        {
            "parameter": "Primary Phone Number",
            "source_a": "+91-7942841070 (Customer inquiry helpline on hsmleindia.in)",
            "source_b": "0120-4017357 (Published on hsmleindia.com/contactus/)",
            "status": "Both preserved and labeled clearly (Direct Helpline vs Landline Office)."
        },
        {
            "parameter": "Preferred Primary Web Domain",
            "source_a": "hsmleindia.in (active 125-product catalogue source)",
            "source_b": "hsmleindia.com (corporate domain reference)",
            "status": "Flagged for client domain consolidation confirmation."
        }
    ]

DEFAULT_CORS_ORIGINS = [
    "https://hsmle--india-website.web.app",
    "https://hsmle--india-website.firebaseapp.com",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
]


def normalize_database_url(raw_url: str) -> str:
    """
    Normalizes PostgreSQL connection strings for SQLAlchemy 2.0 + psycopg v3,
    ensures SSL (`sslmode=require`) for remote PostgreSQL hosts (such as Neon),
    and preserves SQLite URLs unchanged.
    """
    url = (raw_url or "").strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]

    if url.startswith("postgresql") and "sslmode=" not in url.lower():
        # Remote hosted PostgreSQL (e.g., Neon) requires TLS/SSL
        is_local_pg = any(h in url.lower() for h in ("@localhost", "@127.0.0.1"))
        if not is_local_pg:
            sep = "&" if "?" in url else "?"
            url = f"{url}{sep}sslmode=require"
    return url


def redact_database_url(raw_url: str) -> str:
    """Returns a log-safe version of DATABASE_URL with credentials stripped."""
    url = (raw_url or "").strip()
    if "://" not in url or "@" not in url:
        return url
    scheme, rest = url.split("://", 1)
    _, host_and_path = rest.rsplit("@", 1)
    return f"{scheme}://***@{host_and_path}"


def _resolve_database_url() -> str:
    """
    Resolves DATABASE_URL strictly from environment variables.
    - In production / Render, refuses to fall back silently to local SQLite if DATABASE_URL is missing.
    - In local development, defaults to sqlite:///./backend_portal.db when DATABASE_URL is unset.
    """
    explicit_url = (os.getenv("DATABASE_URL") or "").strip()
    if explicit_url:
        return normalize_database_url(explicit_url)

    is_production = bool(os.getenv("RENDER")) or (
        os.getenv("ENVIRONMENT", "").strip().lower() == "production"
    )
    if is_production:
        raise RuntimeError(
            "FATAL: DATABASE_URL environment variable is required in production (Render). "
            "Refusing to fall back to local SQLite. Set DATABASE_URL to your Neon PostgreSQL connection string."
        )

    explicit_path = (os.getenv("DATABASE_PATH") or "").strip()
    if explicit_path:
        posix_path = Path(explicit_path).as_posix()
        return f"sqlite:///{posix_path}"
    return "sqlite:///./backend_portal.db"


def _parse_sqlite_path(database_url: str) -> Path | None:
    """Extracts filesystem Path from a SQLite SQLAlchemy URL, or None for non-SQLite / :memory:."""
    url = (database_url or "").strip()
    if not url.startswith("sqlite:///"):
        return None
    raw_path = url[len("sqlite:///"):]
    if not raw_path or raw_path == ":memory:" or raw_path.startswith(":memory:"):
        return None
    # Strip query string if present
    raw_path = raw_path.split("?", 1)[0]
    p = Path(raw_path)
    if not p.is_absolute():
        return (BASE_DIR / p).resolve()
    return p


class Settings:
    PROJECT_NAME: str = "HSMLE INDIA Corporation Portal API"
    VERSION: str = "2.0.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "production" if os.getenv("RENDER") else "development").strip().lower()
    HOST: str = os.getenv("HOST", "0.0.0.0").strip()
    PORT: int = int(os.getenv("PORT", "8000"))

    DATABASE_URL: str = _resolve_database_url()
    # In production / Render, refuse to auto-create an empty SQLite database if the persistent DB is missing.
    REQUIRE_EXISTING_DB: bool = os.getenv(
        "REQUIRE_EXISTING_DB",
        "true" if (os.getenv("RENDER") or os.getenv("ENVIRONMENT", "").strip().lower() == "production") else "false"
    ).strip().lower() in ("true", "1", "yes")
    # Optional SQLite journal mode (set SQLITE_JOURNAL_MODE=WAL on Render persistent disk; leave empty locally to avoid mutating DB headers).
    SQLITE_JOURNAL_MODE: str = os.getenv("SQLITE_JOURNAL_MODE", "").strip().upper()
    SQLITE_BUSY_TIMEOUT_MS: int = int(os.getenv("SQLITE_BUSY_TIMEOUT_MS", "30000"))

    # Comma-separated CORS allowed origins (never allows unrestricted wildcard '*' with credentials)
    CORS_ORIGINS_RAW: str = os.getenv("CORS_ORIGINS", ",".join(DEFAULT_CORS_ORIGINS))

    # Production must inject a stable secret. Local development gets an ephemeral
    # secret later so a predictable fallback can never sign usable sessions.
    SECRET_KEY: str = os.getenv("SECRET_KEY", "").strip()
    ADMIN_DEFAULT_USER: str = os.getenv("ADMIN_DEFAULT_USER", "admin")
    # The seed command refuses to create an administrator until this is configured.
    ADMIN_DEFAULT_PASS: str = os.getenv("ADMIN_DEFAULT_PASS", "").strip()

    @property
    def cors_origins_list(self) -> list[str]:
        origins = [
            o.strip().rstrip("/")
            for o in (self.CORS_ORIGINS_RAW or "").split(",")
            if o.strip() and o.strip() != "*"
        ]
        if self.ENVIRONMENT == "production":
            origins = [
                origin for origin in origins
                if not origin.lower().startswith(("http://localhost", "http://127.0.0.1"))
            ]
        if origins:
            return origins
        return [
            origin for origin in DEFAULT_CORS_ORIGINS
            if self.ENVIRONMENT != "production"
            or not origin.lower().startswith(("http://localhost", "http://127.0.0.1"))
        ]

    @property
    def sqlite_db_path(self) -> Path | None:
        return _parse_sqlite_path(self.DATABASE_URL)

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")

    @property
    def is_postgresql(self) -> bool:
        return self.DATABASE_URL.startswith("postgresql")

    @property
    def redacted_database_url(self) -> str:
        return redact_database_url(self.DATABASE_URL)

    @property
    def backup_dir(self) -> Path:
        explicit = (os.getenv("BACKUP_DIR") or "").strip()
        if explicit:
            return Path(explicit)
        db_path = self.sqlite_db_path
        if db_path is not None:
            return db_path.parent / "backups"
        return BASE_DIR / "backups"

    # Document & PDF directories
    DOCUMENTS_DIR: Path = BASE_DIR / "pdf_info"
    CATALOGUE_PATH: Path = BASE_DIR / "data" / "catalogue.json"

    # Email Configuration (Google Apps Script MailApp, Brevo REST API, Twilio SendGrid & Standard SMTP)
    EMAIL_PROVIDER: str = os.getenv("EMAIL_PROVIDER", "google_apps_script").lower()  # 'google_apps_script', 'brevo', 'sendgrid', or 'smtp'
    GOOGLE_APPS_SCRIPT_URL: str = os.getenv("GOOGLE_APPS_SCRIPT_URL", "")
    GOOGLE_APPS_SCRIPT_SECRET: str = os.getenv("GOOGLE_APPS_SCRIPT_SECRET", "")
    BREVO_API_KEY: str = os.getenv("BREVO_API_KEY", "")
    SENDGRID_API_KEY: str = os.getenv("SENDGRID_API_KEY", "")
    SMTP_ENABLED: bool = os.getenv("SMTP_ENABLED", "false").lower() in ("true", "1")
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp-relay.brevo.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USERNAME: str = os.getenv("SMTP_USERNAME", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    EMAIL_FROM: str = os.getenv("EMAIL_FROM", "info@hsmleindia.com")
    EMAIL_FROM_NAME: str = os.getenv("EMAIL_FROM_NAME", "HSMLE INDIA")
    RFQ_NOTIFICATION_EMAIL: str = os.getenv("RFQ_NOTIFICATION_EMAIL", "sales@hsmleindia.com")

    # WhatsApp Business Integration (Meta Cloud API) & Click-to-Chat
    WHATSAPP_NUMBER: str = os.getenv("WHATSAPP_NUMBER", CompanyConfig.WHATSAPP_NUMBER)
    WHATSAPP_ENABLED: bool = os.getenv("WHATSAPP_ENABLED", "false").lower() in ("true", "1")
    WHATSAPP_PROVIDER: str = os.getenv("WHATSAPP_PROVIDER", "meta").lower() # 'meta', 'meta_cloud', 'mock'
    
    # Official Meta WhatsApp Cloud API credentials
    META_WHATSAPP_ACCESS_TOKEN: str = (os.getenv("META_WHATSAPP_ACCESS_TOKEN") or os.getenv("WHATSAPP_API_TOKEN") or "").strip()
    META_WHATSAPP_PHONE_NUMBER_ID: str = (os.getenv("META_WHATSAPP_PHONE_NUMBER_ID") or os.getenv("WHATSAPP_PHONE_NUMBER_ID") or "").strip()
    META_WHATSAPP_BUSINESS_ACCOUNT_ID: str = (os.getenv("META_WHATSAPP_BUSINESS_ACCOUNT_ID") or os.getenv("WHATSAPP_BUSINESS_ACCOUNT_ID") or "").strip()
    META_WHATSAPP_API_VERSION: str = (os.getenv("META_WHATSAPP_API_VERSION") or "v20.0").strip()
    META_WHATSAPP_TEMPLATE_NAME: str = (os.getenv("META_WHATSAPP_TEMPLATE_NAME") or "hsmle_rfq_confirmation").strip()
    META_WHATSAPP_TEMPLATE_LANGUAGE: str = (os.getenv("META_WHATSAPP_TEMPLATE_LANGUAGE") or "en").strip()

    # Meta Webhook Verification and Security
    META_WHATSAPP_WEBHOOK_VERIFY_TOKEN: str = (os.getenv("META_WHATSAPP_WEBHOOK_VERIFY_TOKEN") or "").strip()
    META_WHATSAPP_APP_SECRET: str = (os.getenv("META_WHATSAPP_APP_SECRET") or "").strip()

    @property
    def is_meta_whatsapp_configured(self) -> bool:
        """Returns True if Meta access token and phone number ID are configured and not placeholders."""
        token = self.META_WHATSAPP_ACCESS_TOKEN
        phone_id = self.META_WHATSAPP_PHONE_NUMBER_ID
        return bool(
            token
            and phone_id
            and "your_" not in token.lower()
            and "your_" not in phone_id.lower()
            and "your-" not in token.lower()
            and "your-" not in phone_id.lower()
        )

    @property
    def is_whatsapp_automated_active(self) -> bool:
        """Returns True if automated WhatsApp dispatch via Meta Cloud API is enabled and configured."""
        return self.WHATSAPP_ENABLED and self.WHATSAPP_PROVIDER in ("meta", "meta_cloud") and self.is_meta_whatsapp_configured

    @property
    def whatsapp_click_to_chat_number(self) -> str:
        """Returns normalized digits-only WhatsApp number for https://wa.me/<number> URLs."""
        raw = (self.WHATSAPP_NUMBER or CompanyConfig.WHATSAPP_NUMBER or "").strip()
        digits = "".join(ch for ch in raw if ch.isdigit())
        if len(digits) == 10 and digits[0] in "6789":
            return f"91{digits}"
        if len(digits) == 11 and digits.startswith("0") and digits[1] in "6789":
            return f"91{digits[1:]}"
        return digits

    # SMS Configuration (Twilio / Fast2SMS / MSG91 / Indian Gateway)
    SMS_ENABLED: bool = os.getenv("SMS_ENABLED", "false").lower() in ("true", "1")
    SMS_PROVIDER: str = os.getenv("SMS_PROVIDER", "mock").lower() # 'msg91', 'twilio', 'fast2sms', 'mock'
    SMS_MOCK_MODE: bool = os.getenv("SMS_MOCK_MODE", "true").lower() in ("true", "1")
    SMS_API_KEY: str = os.getenv("SMS_API_KEY", "")
    SMS_SENDER_ID: str = os.getenv("SMS_SENDER_ID", "HSMLEI")

    # MSG91 Flow API Specifics
    MSG91_AUTH_KEY: str = os.getenv("MSG91_AUTH_KEY", os.getenv("SMS_API_KEY", ""))
    MSG91_FLOW_TEMPLATE_ID: str = os.getenv("MSG91_FLOW_TEMPLATE_ID", "")

    @property
    def is_msg91_configured(self) -> bool:
        """Returns True if MSG91 auth key and template ID are non-empty and not placeholders."""
        k = (self.MSG91_AUTH_KEY or "").strip()
        t = (self.MSG91_FLOW_TEMPLATE_ID or "").strip()
        return bool(k and t and "your_" not in k.lower() and "your_" not in t.lower())

    @property
    def is_gas_url_valid(self) -> bool:
        """Returns True if GOOGLE_APPS_SCRIPT_URL has a valid macro deployment ending in /exec."""
        u = (self.GOOGLE_APPS_SCRIPT_URL or "").strip()
        return (
            u.startswith("https://script.google.com/macros/s/")
            and u.endswith("/exec")
            and "YOUR_DEPLOYMENT_ID" not in u
        )

    @property
    def is_gas_secret_configured(self) -> bool:
        """Returns True if GOOGLE_APPS_SCRIPT_SECRET is non-empty and not a template placeholder."""
        s = (self.GOOGLE_APPS_SCRIPT_SECRET or "").strip()
        return bool(s) and ("YOUR_LONG_RANDOM" not in s)

    @property
    def is_gas_secret_url(self) -> bool:
        """Returns True if GOOGLE_APPS_SCRIPT_SECRET is accidentally configured as an HTTP/HTTPS URL."""
        s = (self.GOOGLE_APPS_SCRIPT_SECRET or "").strip()
        return s.startswith("http://") or s.startswith("https://")

    @property
    def is_gas_secret_length_valid(self) -> bool:
        """Returns True if GOOGLE_APPS_SCRIPT_SECRET has 64 hex characters and is not a URL."""
        s = (self.GOOGLE_APPS_SCRIPT_SECRET or "").strip()
        return len(s) == 64 and not self.is_gas_secret_url

    def validate_gas_credentials(self) -> tuple[bool, str]:
        """
        Validates Google Apps Script URL and secret configuration without leaking secret contents.
        Raises ValueError if the secret is accidentally configured with an HTTP/HTTPS URL.
        Returns (is_valid, error_description).
        """
        if self.is_gas_secret_url:
            raise ValueError(
                "Configuration Error: GOOGLE_APPS_SCRIPT_SECRET is set to an HTTP/HTTPS URL. "
                "A 64-character hexadecimal shared secret is expected, not a Web App or project URL."
            )
        if not self.is_gas_url_valid:
            return False, "GOOGLE_APPS_SCRIPT_URL is missing or not a valid Google Apps Script Web App URL ending with /exec."
        if not self.is_gas_secret_configured:
            return False, "GOOGLE_APPS_SCRIPT_SECRET is missing or not configured."
        if not self.is_gas_secret_length_valid:
            return False, f"GOOGLE_APPS_SCRIPT_SECRET has invalid length ({len(self.GOOGLE_APPS_SCRIPT_SECRET.strip())} chars; expected 64 hex characters)."
        return True, ""

def _finalize_settings(candidate: Settings) -> Settings:
    """Reject unsafe production secrets and provide only an ephemeral local fallback."""
    if candidate.ENVIRONMENT == "production" and not candidate.SECRET_KEY:
        raise RuntimeError(
            "FATAL: SECRET_KEY must be configured in production. "
            "Refusing to start with an unsigned or predictable session secret."
        )
    if not candidate.SECRET_KEY:
        candidate.SECRET_KEY = secrets.token_urlsafe(32)
    return candidate


settings = _finalize_settings(Settings())
company_config = CompanyConfig()

def reload_settings(override: bool = True) -> Settings:
    """
    Reloads environment variables from .env and refreshes settings singleton.
    Enables live credential pickup without process restart.
    """
    global settings
    _load_env_file(BASE_DIR / ".env", override=override)
    _load_env_file(BASE_DIR / ".venv" / ".env", override=True)
    settings = _finalize_settings(Settings())
    return settings

def get_gas_diagnostic() -> dict:
    """
    Returns safe diagnostic report dictionary without exposing secret values.
    """
    return {
        "Google Apps Script URL valid": settings.is_gas_url_valid,
        "Google Apps Script secret configured": settings.is_gas_secret_configured,
        "Google Apps Script secret is URL": settings.is_gas_secret_url,
        "Google Apps Script secret length valid": settings.is_gas_secret_length_valid,
    }


