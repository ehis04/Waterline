"""portfolios and bitemporal ledger events

Revision ID: 0001
Revises:
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

AMOUNT = sa.Numeric(28, 10)


def upgrade() -> None:
    op.create_table(
        "portfolios",
        sa.Column("portfolio_id", sa.String(64), primary_key=True),
        sa.Column("alias", sa.String(64), nullable=True),
        sa.Column("tenant_id", sa.String(64), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("base_currency", sa.String(3), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint("alias", name="uq_portfolios_alias"),
        sa.CheckConstraint(
            "char_length(base_currency) = 3", name="ck_portfolios_base_currency_iso"
        ),
    )
    op.create_index("ix_portfolios_tenant_id", "portfolios", ["tenant_id"])

    op.create_table(
        "ledger_events",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column(
            "portfolio_id",
            sa.String(64),
            sa.ForeignKey("portfolios.portfolio_id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_id", sa.String(64), nullable=False),
        sa.Column("event_type", sa.String(32), nullable=False),
        sa.Column("isin", sa.String(12), nullable=True),
        sa.Column("ticker", sa.String(32), nullable=True),
        sa.Column("account_name", sa.String(200), nullable=True),
        sa.Column("quantity", AMOUNT, nullable=False),
        sa.Column("price", AMOUNT, nullable=False),
        sa.Column("fee", AMOUNT, nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("effective_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "recorded_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint(
            "portfolio_id", "event_id", "recorded_at", name="uq_ledger_events_version"
        ),
        sa.CheckConstraint("char_length(currency) = 3", name="ck_ledger_events_currency_iso"),
        sa.CheckConstraint("isin IS NULL OR char_length(isin) = 12", name="ck_ledger_events_isin"),
    )
    op.create_index(
        "ix_ledger_events_portfolio_effective", "ledger_events", ["portfolio_id", "effective_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_ledger_events_portfolio_effective", table_name="ledger_events")
    op.drop_table("ledger_events")
    op.drop_index("ix_portfolios_tenant_id", table_name="portfolios")
    op.drop_table("portfolios")
