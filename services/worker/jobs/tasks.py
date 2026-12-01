"""Job definitions. Queues follow spec §23: interactive analysis, research, ingestion,
notifications. Only analysis has jobs so far."""

import logging
from typing import Any, Final

from app.db.session import configured_database_url, get_session_factory
from app.store import SqlStore
from procrastinate import Blueprint, RetryStrategy

from jobs.analysis import AnalysisRequest, build_receipt
from jobs.persistence import save_receipt

QUEUES: Final = ("analysis", "research", "ingestion", "notifications")

log = logging.getLogger(__name__)
bp = Blueprint()


class WorkerConfigError(RuntimeError):
    """The worker cannot run without DATABASE_URL."""


def execute_analysis(portfolio_id: str, kind: str, params: dict[str, Any]) -> str:
    """Compute and store one receipt; returns its run_id. Safe to run more than once."""
    request = AnalysisRequest.parse(kind, params)
    url = configured_database_url()
    if url is None:
        raise WorkerConfigError("DATABASE_URL is not set")
    factory = get_session_factory(url)
    store = SqlStore(factory)
    key = store.resolve_key(portfolio_id)
    receipt = build_receipt(store, key, request)
    with factory() as session:
        inserted = save_receipt(session, store.get_owner(key), key, receipt)
    # Ids and outcome only: holdings and values never go to logs.
    log.info("analysis run %s kind=%s stored=%s", receipt["run_id"], kind, inserted)
    return receipt["run_id"]


@bp.task(
    name="analysis.run",
    queue="analysis",
    # Bad arguments and missing portfolios fail fast; transient DB errors back off.
    retry=RetryStrategy(max_attempts=3, exponential_wait=5, retry_exceptions={OSError}),
    queueing_lock=None,
)
def run_analysis(portfolio_id: str, kind: str, params: dict[str, Any]) -> str:
    return execute_analysis(portfolio_id, kind, params)
