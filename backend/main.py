import os
os.environ["DISABLE_SQLALCHEMY_CEXT"] = "1"
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from backend.config import settings
from backend.database import verify_database_ready
from backend.seed import sync_catalogue_products
from backend.routers import products, enquiries, admin, company, assistant, documents, webhooks

# Configure application logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("hsmle.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        db_status = verify_database_ready()
        sync_info = sync_catalogue_products()
        if sync_info.get("synced"):
            logger.info("Catalogue sync completed: +%s added, %s updated.", sync_info["added"], sync_info["updated"])
            db_status = verify_database_ready()
    except Exception as exc:
        logger.error(
            "Startup database verification failed for %s: %s",
            settings.redacted_database_url,
            type(exc).__name__,
        )
        raise
    logger.info(
        "Database verified on startup (%s @ %s): %s active products across %s categories.",
        db_status["dialect"],
        settings.redacted_database_url,
        db_status["products_count"],
        db_status["categories_count"],
    )
    logger.info("CORS allowed origins: %s", settings.cors_origins_list)
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Official HSMLE INDIA Corporation Business Portal API",
    lifespan=lifespan,
)

# Explicit CORS policy configured via CORS_ORIGINS (never unrestricted wildcard with credentials)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Register routers
app.include_router(products.router)
app.include_router(enquiries.router)
app.include_router(company.router)
app.include_router(admin.router)
app.include_router(assistant.router)
app.include_router(documents.router)
app.include_router(webhooks.router)


@app.get("/api/health")
def health_check():
    try:
        db_status = verify_database_ready()
        return {
            "status": "healthy",
            "company": "HSMLE INDIA Corporation",
            "version": settings.VERSION,
            "database": db_status["database"],
            "dialect": db_status["dialect"],
            "products_count": db_status["products_count"],
            "categories_count": db_status["categories_count"],
        }
    except Exception as exc:
        logger.error("Health check failed: %s", exc)
        return JSONResponse(
            status_code=503,
            content={
                "status": "unhealthy",
                "company": "HSMLE INDIA Corporation",
                "version": settings.VERSION,
                "database": "error",
                "detail": str(exc),
            },
        )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "backend.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.ENVIRONMENT != "production",
    )
