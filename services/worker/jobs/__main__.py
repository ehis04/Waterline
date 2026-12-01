"""Worker entry point: ensure the queue schema exists, then process every queue."""

import logging

from app.db.session import configured_database_url
from procrastinate import App

from jobs.queue import app
from jobs.tasks import QUEUES, WorkerConfigError


def ensure_schema(application: App) -> None:
    with application.open():
        if not application.check_connection():
            application.schema_manager.apply_schema()


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    if configured_database_url() is None:
        raise WorkerConfigError("DATABASE_URL is not set; see .env.example")
    ensure_schema(app)
    app.run_worker(queues=list(QUEUES))


if __name__ == "__main__":
    main()
