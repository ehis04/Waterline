"""Postgres persistence: migrations, seeding, and API parity with the synthetic pack.

Database tests need TEST_DATABASE_URL pointing at a disposable Postgres database; they
are skipped otherwise so the default suite stays offline.
"""

import os
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from app.db.models import LedgerEventRow, Portfolio
from app.db.seed import seed_synthetic
from app.db.session import normalize_database_url
from app.ledger_rows import format_effective_at, parse_effective_at
from app.main import app
from app.store import SqlStore, SyntheticStore, get_store
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.orm import Session, sessionmaker

_ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
_TEST_URL = os.environ.get("TEST_DATABASE_URL", "").strip()

needs_db = pytest.mark.skipif(not _TEST_URL, reason="TEST_DATABASE_URL not set")


# ---------------------------------------------------------------------------
# Offline helpers
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "raw",
    [
        "postgresql+asyncpg://u:p@h:5432/db",
        "postgresql+psycopg2://u:p@h:5432/db",
        "postgresql://u:p@h:5432/db",
        "postgres://u:p@h:5432/db",
    ],
)
def test_normalize_database_url_uses_psycopg(raw: str) -> None:
    assert normalize_database_url(raw) == "postgresql+psycopg://u:p@h:5432/db"


def test_effective_at_round_trip_preserves_synthetic_format() -> None:
    assert format_effective_at(parse_effective_at("2023-01-10T09:30:00Z")) == "2023-01-10T09:30:00Z"
    with_micros = datetime(2024, 5, 1, 12, 0, 0, 1500, tzinfo=UTC)
    assert format_effective_at(with_micros) == "2024-05-01T12:00:00.001500Z"


def test_get_store_defaults_to_synthetic(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert isinstance(get_store(), SyntheticStore)


# ---------------------------------------------------------------------------
# Postgres-backed tests
# ---------------------------------------------------------------------------


def _alembic_config(url: str) -> Config:
    cfg = Config(str(_ALEMBIC_INI))
    cfg.set_main_option("sqlalchemy.url", url)
    return cfg


@pytest.fixture(scope="module")
def db_url() -> Iterator[str]:
    url = normalize_database_url(_TEST_URL)
    engine = create_engine(url)
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
    engine.dispose()
    command.upgrade(_alembic_config(url), "head")
    yield url


@pytest.fixture(scope="module")
def sessions(db_url: str) -> Iterator[sessionmaker[Session]]:
    engine = create_engine(db_url)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    with factory() as s:
        seed_synthetic(s)
    yield factory
    engine.dispose()


@pytest.fixture()
def sql_client(sessions: sessionmaker[Session]) -> Iterator[TestClient]:
    app.dependency_overrides[get_store] = lambda: SqlStore(sessions)
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.pop(get_store, None)


@needs_db
def test_migration_creates_tables_and_downgrades_cleanly(db_url: str) -> None:
    engine = create_engine(db_url)
    tables = set(inspect(engine).get_table_names())
    assert {"portfolios", "ledger_events", "alembic_version"} <= tables

    cfg = _alembic_config(db_url)
    command.downgrade(cfg, "base")
    assert set(inspect(engine).get_table_names()) == {"alembic_version"}
    command.upgrade(cfg, "head")
    assert {"portfolios", "ledger_events"} <= set(inspect(engine).get_table_names())
    engine.dispose()


@needs_db
def test_seed_is_idempotent(sessions: sessionmaker[Session]) -> None:
    with sessions() as s:
        assert seed_synthetic(s) == []
        assert s.scalar(select(Portfolio).where(Portfolio.alias == "p_student")) is not None


@needs_db
def test_numeric_columns_keep_decimal_precision(sessions: sessionmaker[Session]) -> None:
    with sessions() as s:
        price = s.scalar(select(LedgerEventRow.price).where(LedgerEventRow.event_id == "tx_101"))
    assert isinstance(price, Decimal)
    assert price == Decimal("78.50")


@needs_db
@pytest.mark.parametrize(
    "path",
    [
        "/v1/portfolios",
        "/v1/portfolios/overlapping_etfs",
        "/v1/portfolios/p_uk_split",
        "/v1/portfolios/student_starter/xray",
    ],
)
def test_sql_store_matches_synthetic_responses(sql_client: TestClient, path: str) -> None:
    expected = TestClient(app).get(path)
    actual = sql_client.get(path)
    assert actual.status_code == expected.status_code == 200
    assert actual.json() == expected.json()


@needs_db
def test_sql_store_risk_run_matches_synthetic(sql_client: TestClient) -> None:
    body = {"portfolio_id": "overlapping_etfs", "confidence": 0.95, "window_days": 252}
    expected = TestClient(app).post("/v1/runs/risk", json=body).json()
    actual = sql_client.post("/v1/runs/risk", json=body).json()
    for field in ("var", "es", "mdd", "currency"):
        assert actual[field] == expected[field]


@needs_db
def test_sql_store_unknown_portfolio_is_404(sql_client: TestClient) -> None:
    res = sql_client.get("/v1/portfolios/unknown")
    assert res.status_code == 404
    assert res.json()["code"] == "HTTP_404"


@needs_db
def test_sql_store_enforces_tenant_from_database(
    sql_client: TestClient, sessions: sessionmaker[Session]
) -> None:
    with sessions() as s:
        s.get(Portfolio, "student_starter").tenant_id = "tenant-a"  # type: ignore[union-attr]
        s.commit()
    try:
        assert sql_client.get("/v1/portfolios/student_starter").status_code == 403
        ok = sql_client.get("/v1/portfolios/student_starter", headers={"X-Tenant-ID": "tenant-a"})
        assert ok.status_code == 200
        listed = sql_client.get("/v1/portfolios").json()
        assert "student_starter" not in {p["portfolio_id"] for p in listed}
    finally:
        with sessions() as s:
            s.get(Portfolio, "student_starter").tenant_id = "demo"  # type: ignore[union-attr]
            s.commit()


@needs_db
def test_amended_event_uses_latest_recorded_version(
    sql_client: TestClient, sessions: sessionmaker[Session]
) -> None:
    before = sql_client.get("/v1/portfolios/student_starter").json()
    with sessions() as s:
        original = s.scalars(
            select(LedgerEventRow)
            .where(LedgerEventRow.portfolio_id == "student_starter")
            .order_by(LedgerEventRow.effective_at)
        ).first()
        assert original is not None
        amended = LedgerEventRow(
            portfolio_id=original.portfolio_id,
            event_id=original.event_id,
            event_type=original.event_type,
            isin=original.isin,
            ticker=original.ticker,
            account_name=original.account_name,
            quantity=original.quantity * 2,
            price=original.price,
            fee=original.fee,
            currency=original.currency,
            effective_at=original.effective_at,
            recorded_at=original.recorded_at + timedelta(days=1),
        )
        s.add(amended)
        s.commit()
        isin, qty, amended_id = original.isin, original.quantity, amended.id
    try:
        after = sql_client.get("/v1/portfolios/student_starter").json()
        pos = {p["instrument_id"]: p for p in after["positions"]}
        before_qty = {p["instrument_id"]: Decimal(p["quantity"]) for p in before["positions"]}
        # Only the amended event's quantity doubles; other events for the ISIN are unchanged.
        assert Decimal(pos[isin]["quantity"]) == before_qty[isin] + qty
        assert len(after["positions"]) == len(before["positions"])
    finally:
        with sessions() as s:
            s.delete(s.get(LedgerEventRow, amended_id))
            s.commit()
