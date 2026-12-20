from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import get_settings

engine = create_engine(
    get_settings().sqlalchemy_url, pool_pre_ping=True, pool_size=5, max_overflow=5, pool_recycle=300,
    connect_args={"prepare_threshold": None},  # works with pooled connections too
)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
