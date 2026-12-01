"""Engine and session factory built from DATABASE_URL."""

import os
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

DATABASE_URL_ENV = "DATABASE_URL"

_DRIVER_ALIASES = (
    "postgresql+asyncpg://",
    "postgresql+psycopg2://",
    "postgres://",
    "postgresql://",
)


def normalize_database_url(url: str) -> str:
    """Map any Postgres URL flavour onto the sync psycopg 3 driver the API uses."""
    for prefix in _DRIVER_ALIASES:
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return url


def configured_database_url() -> str | None:
    raw = os.environ.get(DATABASE_URL_ENV, "").strip()
    return normalize_database_url(raw) if raw else None


@lru_cache(maxsize=4)
def get_engine(url: str) -> Engine:
    return create_engine(url, pool_pre_ping=True)


@lru_cache(maxsize=4)
def get_session_factory(url: str) -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(url), expire_on_commit=False)
