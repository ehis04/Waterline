"""Alembic environment: reads DATABASE_URL and targets the API's declarative metadata."""

from alembic import context
from app.db.models import Base
from app.db.session import configured_database_url
from sqlalchemy import create_engine, pool

config = context.config
target_metadata = Base.metadata


def _url() -> str:
    url = config.get_main_option("sqlalchemy.url") or configured_database_url()
    if not url:
        raise RuntimeError("DATABASE_URL is not set; see .env.example")
    return url


def _include_object(
    obj: object, name: str | None, type_: str, reflected: bool, compare_to: object
) -> bool:
    # The worker's job queue owns its procrastinate_* tables; keep them out of autogenerate.
    return not (reflected and name is not None and name.startswith("procrastinate"))


def run_migrations_offline() -> None:
    context.configure(
        url=_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        include_object=_include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(_url(), poolclass=pool.NullPool)
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_object=_include_object,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
