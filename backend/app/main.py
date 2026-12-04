from fastapi import FastAPI

app = FastAPI(
    title="CivicLens API",
    description="API for civic issue reports and status tracking.",
    version="0.1.0",
)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Report whether the API process is responding."""
    return {"status": "ok", "service": "civiclens-api"}
