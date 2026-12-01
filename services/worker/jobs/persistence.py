"""Idempotent receipt storage."""

from typing import Any

from app.db.models import RunReceipt
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session


def save_receipt(
    session: Session, tenant_id: str, portfolio_id: str, receipt: dict[str, Any]
) -> bool:
    """Insert once per run_id; returns False when the run was already stored."""
    stmt = (
        insert(RunReceipt)
        .values(
            run_id=receipt["run_id"],
            tenant_id=tenant_id,
            portfolio_id=portfolio_id,
            run_type=receipt["run_type"],
            receipt_sha256=receipt["integrity"]["receipt_sha256"],
            receipt=receipt,
        )
        .on_conflict_do_nothing(index_elements=["run_id"])
        .returning(RunReceipt.run_id)
    )
    inserted = session.execute(stmt).scalar_one_or_none() is not None
    session.commit()
    return inserted
