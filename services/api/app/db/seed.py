"""Load the synthetic portfolio pack into Postgres.

Usage (repository root): uv run python -m app.db.seed  (with DATABASE_URL set and
services/api on the path). Re-running is a no-op for portfolios that already exist.
"""

from sqlalchemy.orm import Session

from app.db.models import LedgerEventRow, Portfolio
from app.db.session import configured_database_url, get_session_factory
from app.ledger_rows import parse_effective_at, synthetic_rows
from app.portfolio_data import (
    get_portfolio_name,
    list_portfolio_keys,
    load_synthetic_transactions,
    synthetic_alias,
)
from app.security import get_portfolio_owner


def seed_synthetic(session: Session) -> list[str]:
    """Insert synthetic portfolios missing from the database; returns the keys inserted."""
    inserted: list[str] = []
    for key in list_portfolio_keys():
        if session.get(Portfolio, key) is not None:
            continue
        rows = synthetic_rows(load_synthetic_transactions(key))
        session.add(
            Portfolio(
                portfolio_id=key,
                alias=synthetic_alias(key),
                tenant_id=get_portfolio_owner(key),
                name=get_portfolio_name(key),
                base_currency=rows[0].currency if rows else "EUR",
            )
        )
        session.flush()
        session.add_all(
            LedgerEventRow(
                portfolio_id=key,
                event_id=r.event_id,
                event_type=r.action,
                isin=r.isin,
                ticker=r.ticker,
                account_name=r.account_name,
                quantity=r.quantity,
                price=r.price,
                fee=r.fee,
                currency=r.currency,
                effective_at=parse_effective_at(r.effective_at),
            )
            for r in rows
        )
        inserted.append(key)
    session.commit()
    return inserted


def main() -> None:
    url = configured_database_url()
    if url is None:
        raise SystemExit("DATABASE_URL is not set; see .env.example")
    with get_session_factory(url)() as session:
        inserted = seed_synthetic(session)
    print(f"seeded {len(inserted)} synthetic portfolio(s)")


if __name__ == "__main__":
    main()
