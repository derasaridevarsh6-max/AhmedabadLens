from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.database import engine
from app.routers.admin import router as admin_router
from app.routers.assistant import router as assistant_router
from app.routers.complaints import router as complaints_router
from app.settings import settings

app = FastAPI(
    title="CivicLens API",
    description="API for civic issue reports and status tracking.",
    version="0.4.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type"],
)
app.include_router(complaints_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(assistant_router, prefix="/api/v1")


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Report whether the API process is responding."""
    return {"status": "ok", "service": "civiclens-api"}


@app.get("/health/database", tags=["health"])
def database_health_check() -> dict[str, str]:
    """Check database connectivity without exposing connection details."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(status_code=503, detail="Database unavailable") from None
    return {"status": "ok", "database": "connected"}
