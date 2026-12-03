# HSMLE INDIA Corporation — FastAPI Production Image for Render Web Service (Neon PostgreSQL)
# Working directory is /app so `uvicorn backend.main:app` resolves the `backend` package cleanly.

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    ENVIRONMENT=production \
    HOST=0.0.0.0 \
    PORT=8000 \
    REQUIRE_EXISTING_DB=true

WORKDIR /app

# Install Python runtime dependencies (all 22 pinned wheels incl. psycopg[binary] verified for manylinux x86_64 cp312)
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r /app/requirements.txt

# Copy FastAPI backend application, catalogue source, & brochure registry
COPY backend /app/backend
COPY data/catalogue.json /app/data/catalogue.json

# Copy required operational utilities
COPY scripts/backup_db.py /app/scripts/backup_db.py
COPY scripts/init_render_db.py /app/scripts/init_render_db.py

# Copy verified brochure-to-product mapping used by notification service
COPY reports/brochure_matching_audit_v2.json /app/reports/brochure_matching_audit_v2.json

# Copy all 152 approved canonical brochure PDFs (checked by backend/services/document_service.py)
COPY frontend/public/brochures /app/frontend/public/brochures

# NOTE: backend_portal.db and .env are intentionally NOT baked into this image.
# Production database is hosted in Neon PostgreSQL via Render's secret DATABASE_URL env var.

EXPOSE 8000

# Render injects the dynamic $PORT environment variable at runtime
CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
