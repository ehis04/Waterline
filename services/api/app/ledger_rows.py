"""Storage-neutral ledger rows shared by the synthetic pack and Postgres."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal


@dataclass(frozen=True)
class LedgerRow:
    event_id: str
    effective_at: str
    action: str
    isin: str | None
    ticker: str | None
    account_name: str | None
    quantity: Decimal
    price: Decimal
    fee: Decimal
    currency: str


def format_effective_at(value: datetime) -> str:
    """Render UTC ISO-8601 with a Z suffix so string ordering matches the synthetic pack."""
    utc = value.astimezone(UTC)
    base = utc.strftime("%Y-%m-%dT%H:%M:%S")
    return f"{base}.{utc.microsecond:06d}Z" if utc.microsecond else f"{base}Z"


def parse_effective_at(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def synthetic_rows(txs: Sequence[dict]) -> list[LedgerRow]:
    return [
        LedgerRow(
            event_id=tx["transaction_id"],
            effective_at=tx["timestamp"],
            action=tx["action"],
            isin=tx.get("isin"),
            ticker=tx.get("ticker"),
            account_name=tx.get("account_name"),
            quantity=Decimal(str(tx["shares"])),
            price=Decimal(str(tx["price"])),
            fee=Decimal(str(tx.get("fee", "0"))),
            currency=tx["currency"],
        )
        for tx in txs
    ]
