"""Analysis jobs: request validation, receipts that replay, queue wiring and storage."""

import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from app.db.models import RunReceipt
from app.db.seed import seed_synthetic
from app.db.session import get_session_factory, normalize_database_url
from app.store import SyntheticStore
from dag.replay import replay_receipt
from jobs import tasks
from jobs.analysis import AnalysisRequest, AnalysisRequestError, build_inputs, build_receipt
from procrastinate import App, testing
from sqlalchemy import create_engine, func, select, text

_TEST_URL = os.environ.get("TEST_DATABASE_URL", "").strip()
_ALEMBIC_INI = Path(__file__).resolve().parents[2] / "api" / "alembic.ini"
needs_db = pytest.mark.skipif(not _TEST_URL, reason="TEST_DATABASE_URL not set")

STORE = SyntheticStore()
KEY = STORE.list_keys()[0]


@pytest.mark.parametrize(
    ("kind", "params"),
    [
        ("historical_var", {"confidence": 1.2}),
        ("historical_var", {"window_days": 3}),
        ("scenario", {}),
        ("scenario", {"shocks": [{"instrument": "X"}]}),
        ("scenario", {"shocks": [{"instrument": "X", "return": -2}]}),
        ("monte_carlo", {}),
    ],
)
def test_bad_requests_are_rejected(kind, params):
    with pytest.raises(AnalysisRequestError):
        AnalysisRequest.parse(kind, params)


def test_var_receipt_replays_from_its_inputs():
    request = AnalysisRequest.parse("historical_var", {"window_days": 60})
    receipt = build_receipt(STORE, KEY, request)
    assert receipt["run_type"] == "historical_var"
    assert receipt["result"]["observations"] == 60
    outcome = replay_receipt(receipt, build_inputs(STORE, KEY).bundle())
    assert outcome.ok and outcome.level == "L1", outcome


def test_scenario_run_id_is_stable_for_same_inputs():
    isin = build_inputs(STORE, KEY).snapshot["positions"][0]["isin"]
    request = AnalysisRequest.parse("scenario", {"shocks": [{"instrument": isin, "return": -0.2}]})
    a = build_receipt(STORE, KEY, request)
    b = build_receipt(STORE, KEY, request)
    assert a["run_id"] == b["run_id"]
    assert a["result"]["loss"] != "0.00"
    other = AnalysisRequest.parse("scenario", {"shocks": [{"instrument": isin, "return": -0.3}]})
    assert build_receipt(STORE, KEY, other)["run_id"] != a["run_id"]


def test_task_runs_on_analysis_queue(monkeypatch):
    calls = []
    monkeypatch.setattr(tasks, "execute_analysis", lambda *a: calls.append(a) or "run_x")
    app = App(connector=testing.InMemoryConnector())
    app.add_tasks_from(tasks.bp, namespace="")
    with app.open():
        app.tasks["analysis.run"].defer(portfolio_id=KEY, kind="historical_var", params={})
        jobs = list(app.connector.jobs.values())
        assert jobs[0]["queue_name"] == "analysis"
        app.run_worker(queues=["analysis"], wait=False)
    assert calls == [(KEY, "historical_var", {})]


def test_missing_database_url_fails_fast(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(tasks.WorkerConfigError):
        tasks.execute_analysis(KEY, "historical_var", {})


@needs_db
def test_execute_analysis_stores_once(monkeypatch):
    url = normalize_database_url(_TEST_URL)
    with create_engine(url).begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
    cfg = Config(str(_ALEMBIC_INI))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    factory = get_session_factory(url)
    with factory() as s:
        seed_synthetic(s)
    monkeypatch.setenv("DATABASE_URL", _TEST_URL)

    first = tasks.execute_analysis(KEY, "historical_var", {"window_days": 60})
    second = tasks.execute_analysis(KEY, "historical_var", {"window_days": 60})
    assert first == second
    with factory() as s:
        assert s.scalar(select(func.count()).select_from(RunReceipt)) == 1
        row = s.get(RunReceipt, first)
        assert row is not None and row.tenant_id
        assert replay_receipt(row.receipt).ok
