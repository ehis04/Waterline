"""Shared synthetic portfolio, fund catalog, and price series loaders."""

import json
from collections.abc import Sequence
from decimal import ROUND_HALF_UP, Decimal
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING

from data_adapters.synthetic.generator import SyntheticMarketGenerator
from fastapi import HTTPException
from lookthrough.models import FundHoldingsDataset, HoldingRow
from risk_core.accounting import LedgerEvent, LedgerEventType, fold_ledger
from risk_core.types import ValuationSnapshot

from app.ledger_rows import LedgerRow

if TYPE_CHECKING:
    from app.store import PortfolioStore

_SYNTHETIC_DIR = Path(__file__).resolve().parent.parent.parent.parent / "data" / "synthetic"

_PORTFOLIO_METADATA: dict[str, dict[str, str]] = {
    "overlapping_etfs": {
        "name": "Three Overlapping ETFs",
        "alias": "p_overlapping",
    },
    "uk_wrapper_split": {
        "name": "UK Wrapper Split (ISA + SIPP)",
        "alias": "p_uk_split",
    },
    "student_starter": {
        "name": "Student Starter",
        "alias": "p_student",
    },
}


def _load_json(filename: str) -> dict | list:
    filepath = _SYNTHETIC_DIR / filename
    if not filepath.exists():
        raise HTTPException(
            status_code=503,
            detail=f"Synthetic data pack file {filename} not found.",
        )
    with open(filepath) as f:
        return json.load(f)


def resolve_portfolio_key(portfolio_id: str) -> str:
    """Resolve canonical portfolio key from either key name or transaction portfolio_id alias."""
    raw = _load_json("portfolios.json")
    if portfolio_id in raw:
        return portfolio_id
    for key, meta in _PORTFOLIO_METADATA.items():
        if meta["alias"] == portfolio_id and key in raw:
            return key
    raise HTTPException(
        status_code=404,
        detail=f"Portfolio '{portfolio_id}' not found",
    )


def get_portfolio_name(portfolio_key: str) -> str:
    meta = _PORTFOLIO_METADATA.get(portfolio_key)
    if meta:
        return meta["name"]
    return portfolio_key.replace("_", " ").title()


def synthetic_alias(portfolio_key: str) -> str | None:
    meta = _PORTFOLIO_METADATA.get(portfolio_key)
    return meta["alias"] if meta else None


def list_portfolio_keys() -> list[str]:
    raw = _load_json("portfolios.json")
    return list(raw.keys())


def load_synthetic_transactions(portfolio_key: str) -> list[dict]:
    raw = _load_json("portfolios.json")
    if portfolio_key not in raw:
        raise HTTPException(status_code=404, detail=f"Portfolio '{portfolio_key}' not found")
    return raw[portfolio_key]


def build_portfolio_snapshot(
    store: "PortfolioStore", portfolio_key: str
) -> tuple[ValuationSnapshot, dict[str, str]]:
    """Fold a portfolio's ledger into a ValuationSnapshot and ISIN-to-ticker map."""
    return fold_ledger_rows(store.get_transactions(portfolio_key))


def fold_ledger_rows(rows: Sequence[LedgerRow]) -> tuple[ValuationSnapshot, dict[str, str]]:
    base_currency = rows[0].currency if rows else "EUR"

    events: list[LedgerEvent] = []
    prices: dict[str, Decimal] = {}
    tickers: dict[str, str] = {}

    for row in rows:
        if row.isin is not None:
            # Last trade price stands in for a quote until the market data adapter lands.
            prices[row.isin] = row.price
            if row.ticker:
                tickers[row.isin] = row.ticker
        events.append(
            LedgerEvent(
                event_id=row.event_id,
                effective_at=row.effective_at,
                event_type=LedgerEventType(row.action),
                instrument_id=row.isin,
                quantity=row.quantity,
                price=row.price,
                currency=row.currency,
                fee=row.fee,
            )
        )

    res = fold_ledger(events, base_currency=base_currency, prices=prices, fx_rates={})
    if res.is_err or res.value is None:
        raise HTTPException(status_code=500, detail=f"Failed to value portfolio: {res.error}")
    return res.value, tickers


def holdings_market_value(snapshot: ValuationSnapshot) -> Decimal:
    return sum((p.market_value for p in snapshot.positions), start=Decimal("0")).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def get_funds_catalog() -> dict[str, FundHoldingsDataset]:
    """Load synthetic UCITS fund holdings catalog."""
    data = _load_json("funds.json")
    catalog: dict[str, FundHoldingsDataset] = {}
    for item in data:
        rows = [
            HoldingRow(
                constituent_id=c["constituent_isin"],
                name=c["name"],
                weight=Decimal(str(c["weight"])),
                sector=c.get("sector", "Unclassified"),
                country=c.get("country", "ZZ"),
            )
            for c in item.get("constituents", [])
        ]
        catalog[item["isin"]] = FundHoldingsDataset(
            fund_id=item["isin"],
            as_of="2026-11-25",
            rows=rows,
        )
    return catalog


@lru_cache(maxsize=1)
def get_synthetic_close_prices() -> dict[str, list[float]]:
    """Generate and cache deterministic daily close prices keyed by ISIN."""
    gen = SyntheticMarketGenerator(seed=42)
    companies = gen.generate_companies()
    funds = gen.generate_funds(companies)
    bars_by_isin, _ = gen.generate_prices(companies, funds)

    close_series: dict[str, list[float]] = {}
    for isin, bars in bars_by_isin.items():
        # Deduplicate multi-listing funds by date, preserving chronological order
        by_date: dict[str, float] = {}
        for bar in bars:
            if bar.date not in by_date:
                by_date[bar.date] = float(bar.close)
        close_series[isin] = list(by_date.values())
    return close_series
