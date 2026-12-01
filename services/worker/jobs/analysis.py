"""Analysis runs: portfolio snapshot + synthetic prices through the DAG catalog to a receipt."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Final, Literal

from app.portfolio_data import build_portfolio_snapshot, get_synthetic_close_prices
from app.store import PortfolioStore
from dag.canonical import canonical_hash
from dag.catalog import RunInputs, RunMeta, historical_var_receipt, scenario_receipt

PRICES_DATASET: Final = "synthetic_prices"
PRICES_VERSION: Final = "1.0.0"
PRICES_LICENCE: Final = "project-owned"

type Kind = Literal["historical_var", "scenario"]


class AnalysisRequestError(ValueError):
    """Job arguments are invalid; retrying cannot help."""


@dataclass(frozen=True)
class AnalysisRequest:
    kind: Kind
    confidence: float = 0.95
    window_days: int = 250
    shocks: tuple[Mapping[str, Any], ...] = field(default_factory=tuple)

    @classmethod
    def parse(cls, kind: str, params: Mapping[str, Any]) -> "AnalysisRequest":
        if kind == "historical_var":
            confidence = float(params.get("confidence", 0.95))
            window = int(params.get("window_days", 250))
            if not 0.5 <= confidence < 1 or not 10 <= window <= 2520:
                raise AnalysisRequestError("confidence must be in [0.5, 1), window in [10, 2520]")
            return cls("historical_var", confidence=confidence, window_days=window)
        if kind == "scenario":
            shocks = params.get("shocks")
            if not isinstance(shocks, list) or not shocks:
                raise AnalysisRequestError("scenario needs a non-empty list of shocks")
            for s in shocks:
                if not isinstance(s, dict) or set(s) != {"instrument", "return"}:
                    raise AnalysisRequestError("each shock needs only instrument and return")
                if not -1 <= float(s["return"]) <= 10:
                    raise AnalysisRequestError("shock returns must be within [-1, 10]")
            return cls(
                "scenario",
                shocks=tuple(
                    {"instrument": str(s["instrument"]), "return": float(s["return"])}
                    for s in shocks
                ),
            )
        raise AnalysisRequestError(f"unknown analysis kind {kind!r}")

    def params(self) -> dict[str, Any]:
        if self.kind == "historical_var":
            return {"confidence": self.confidence, "window_days": self.window_days}
        return {"shocks": [dict(s) for s in self.shocks]}


def _utc_now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def build_inputs(store: PortfolioStore, key: str) -> RunInputs:
    snapshot, _ = build_portfolio_snapshot(store, key)
    positions = sorted(
        (
            {"isin": p.instrument_id, "quantity": str(p.quantity)}
            for p in snapshot.positions
            if not p.quantity.is_zero()
        ),
        key=lambda p: p["isin"],
    )
    snap = {"base_currency": snapshot.base_currency, "positions": positions}
    closes = get_synthetic_close_prices()
    # Prices as strings: inputs are hashed and replayed, so no float formatting drift.
    prices: dict[str, Sequence[str]] = {
        p["isin"]: [repr(c) for c in closes[p["isin"]]] for p in positions if p["isin"] in closes
    }
    return RunInputs(
        snapshot_id=f"snap_{canonical_hash(snap)[:16]}",
        snapshot=snap,
        prices_id=PRICES_DATASET,
        prices_version=PRICES_VERSION,
        prices=prices,
        prices_licence=PRICES_LICENCE,
        prices_available_at=_utc_now(),
    )


def run_id_for(inputs: RunInputs, request: AnalysisRequest) -> str:
    """Same inputs and parameters give the same run id, so at-least-once delivery is safe."""
    digest = canonical_hash(
        {
            "kind": request.kind,
            "params": request.params(),
            "snapshot": canonical_hash(inputs.snapshot),
            "prices": canonical_hash(inputs.prices),
        }
    )
    return f"run_{digest[:24]}"


def build_receipt(store: PortfolioStore, key: str, request: AnalysisRequest) -> dict[str, Any]:
    inputs = build_inputs(store, key)
    now = _utc_now()
    meta = RunMeta(
        run_id_for(inputs, request), as_of=now, knowledge_time=now, mode="synthetic_demo"
    )
    if request.kind == "historical_var":
        return historical_var_receipt(meta, inputs, request.confidence, request.window_days)
    return scenario_receipt(meta, inputs, list(request.shocks))
