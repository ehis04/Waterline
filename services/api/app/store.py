"""Portfolio storage backends: synthetic JSON pack (default) or Postgres via DATABASE_URL."""

from typing import Protocol

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.db.models import LedgerEventRow, Portfolio
from app.db.session import configured_database_url, get_session_factory
from app.ledger_rows import LedgerRow, format_effective_at, synthetic_rows
from app.portfolio_data import (
    get_portfolio_name,
    list_portfolio_keys,
    load_synthetic_transactions,
    resolve_portfolio_key,
)
from app.security import get_portfolio_owner


class PortfolioStore(Protocol):
    def list_keys(self) -> list[str]: ...

    def resolve_key(self, portfolio_id: str) -> str: ...

    def get_name(self, key: str) -> str: ...

    def get_owner(self, key: str) -> str: ...

    def get_transactions(self, key: str) -> list[LedgerRow]: ...


def _not_found(portfolio_id: str) -> HTTPException:
    return HTTPException(status_code=404, detail=f"Portfolio '{portfolio_id}' not found")


class SyntheticStore:
    """Read-only store over data/synthetic/portfolios.json."""

    def list_keys(self) -> list[str]:
        return list_portfolio_keys()

    def resolve_key(self, portfolio_id: str) -> str:
        return resolve_portfolio_key(portfolio_id)

    def get_name(self, key: str) -> str:
        return get_portfolio_name(key)

    def get_owner(self, key: str) -> str:
        return get_portfolio_owner(key)

    def get_transactions(self, key: str) -> list[LedgerRow]:
        return synthetic_rows(load_synthetic_transactions(key))


class SqlStore:
    """Postgres-backed store reading the latest known version of each ledger event."""

    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._sessions = session_factory

    def list_keys(self) -> list[str]:
        with self._sessions() as s:
            return list(
                s.scalars(
                    select(Portfolio.portfolio_id).order_by(
                        Portfolio.created_at, Portfolio.portfolio_id
                    )
                )
            )

    def _get(self, s: Session, key: str) -> Portfolio:
        row = s.get(Portfolio, key)
        if row is None:
            raise _not_found(key)
        return row

    def resolve_key(self, portfolio_id: str) -> str:
        with self._sessions() as s:
            if s.get(Portfolio, portfolio_id) is not None:
                return portfolio_id
            key = s.scalar(select(Portfolio.portfolio_id).where(Portfolio.alias == portfolio_id))
        if key is None:
            raise _not_found(portfolio_id)
        return key

    def get_name(self, key: str) -> str:
        with self._sessions() as s:
            return self._get(s, key).name

    def get_owner(self, key: str) -> str:
        with self._sessions() as s:
            return self._get(s, key).tenant_id

    def get_transactions(self, key: str) -> list[LedgerRow]:
        latest = (
            select(
                LedgerEventRow.event_id,
                func.max(LedgerEventRow.recorded_at).label("recorded_at"),
            )
            .where(LedgerEventRow.portfolio_id == key)
            .group_by(LedgerEventRow.event_id)
            .subquery()
        )
        stmt = (
            select(LedgerEventRow)
            .join(
                latest,
                (LedgerEventRow.event_id == latest.c.event_id)
                & (LedgerEventRow.recorded_at == latest.c.recorded_at),
            )
            .where(LedgerEventRow.portfolio_id == key)
            .order_by(LedgerEventRow.effective_at, LedgerEventRow.event_id)
        )
        with self._sessions() as s:
            self._get(s, key)
            return [
                LedgerRow(
                    event_id=r.event_id,
                    effective_at=format_effective_at(r.effective_at),
                    action=r.event_type,
                    isin=r.isin,
                    ticker=r.ticker,
                    account_name=r.account_name,
                    quantity=r.quantity,
                    price=r.price,
                    fee=r.fee,
                    currency=r.currency,
                )
                for r in s.scalars(stmt)
            ]


def get_store() -> PortfolioStore:
    """FastAPI dependency: Postgres when DATABASE_URL is set, otherwise the synthetic pack."""
    url = configured_database_url()
    if url is None:
        return SyntheticStore()
    return SqlStore(get_session_factory(url))
