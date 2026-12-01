# HSMLE India Corporation — FastAPI Production Image for Render Web Service
# Working directory is /app so `uvicorn backend.main:app` resolves the `backend` package cleanly.

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    ENVIRONMENT=production \
    HOST=0.0.0.0 \
    PORT=8000 \
    REQUIRE_EXISTING_DB=true \
    SQLITE_JOURNAL_MODE=WAL \
    SQLITE_BUSY_TIMEOUT_MS=30000

WORKDIR /app

# Install openssh-client only (provides `scp` binary for Render SSH/SCP file transfers;
# NEVER install or run sshd inside the container — Render manages SSH tunneling externally)
# and prepare /root/.ssh with 0700 permissions as required by Render Docker SSH docs.
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssh-client \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /root/.ssh \
    && chmod 700 /root/.ssh

# Install Python runtime dependencies (all 21 pinned wheels verified for manylinux x86_64 cp312)
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r /app/requirements.txt

# Copy FastAPI backend application & brochure registry
COPY backend /app/backend

# Copy required operational utilities used by admin backup & safe DB init
COPY scripts/backup_db.py /app/scripts/backup_db.py
COPY scripts/init_render_db.py /app/scripts/init_render_db.py

# Copy verified brochure-to-product mapping used by notification service
COPY reports/brochure_matching_audit_v2.json /app/reports/brochure_matching_audit_v2.json

# Copy all 152 approved canonical brochure PDFs (checked by backend/services/document_service.py)
COPY frontend/public/brochures /app/frontend/public/brochures

# Prepare persistent disk mount point (Render mounts the Persistent Disk at /var/data at runtime)
# NOTE: backend_portal.db and .env are intentionally NOT baked into this image.
RUN mkdir -p /var/data/backups

EXPOSE 8000

# Render injects the dynamic $PORT environment variable at runtime
CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
