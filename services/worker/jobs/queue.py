"""Procrastinate app over the same Postgres database as the API (ADR-003).

Run with `uv run python -m jobs` (applies the queue schema if missing, then works all
queues) or `uv run procrastinate --app=jobs.queue.app worker`.
"""

from app.db.session import configured_database_url
from procrastinate import App, PsycopgConnector

from jobs.tasks import bp


def conninfo() -> str:
    """libpq URL: the API's SQLAlchemy driver prefix is stripped for psycopg."""
    url = configured_database_url() or ""
    return url.replace("postgresql+psycopg://", "postgresql://", 1)


def build_app() -> App:
    application = App(connector=PsycopgConnector(conninfo=conninfo()), import_paths=["jobs.tasks"])
    application.add_tasks_from(bp, namespace="")
    return application


app = build_app()
