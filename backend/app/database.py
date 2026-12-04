from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.settings import settings


# pool_pre_ping checks idle connections before reusing them, which helps after
# PostgreSQL has restarted while the API process was still running.
engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db() -> Generator[Session, None, None]:
    """Yield one short-lived SQLAlchemy session for a request."""
    with SessionLocal() as session:
        yield session
