"""Registered node functions and run builders shared by producers and `prl replay`.

A function's (name, version) pair is part of every node id, so a registered function
must never change behaviour; ship a new version instead.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Final

from risk_core.metrics import calculate_historical_var_es

from dag.canonical import canonical_hash
from dag.executor import DAGExecutor
from dag.node import DAGNode
from dag.receipt import build_receipt_v2

CENT: Final = Decimal("0.01")
RATIO: Final = Decimal("1e-12")

# Snapshot: {"base_currency": "GBP", "positions": [{"isin": "...", "quantity": "10"}]}
# Prices:   {"<isin>": ["101.25", ...]} oldest first, as strings (no float in inputs).


class NodeInputError(ValueError):
    """Inputs cannot be evaluated (unpriced positions, too little history)."""


def _money(value: Decimal) -> str:
    return str(value.quantize(CENT, rounding=ROUND_HALF_UP))


def _last_price(prices: Mapping[str, Sequence[str]], isin: str) -> Decimal:
    series = prices.get(isin)
    if not series:
        raise NodeInputError(f"no price for {isin}")
    return Decimal(series[-1])


def snapshot_value(
    snapshot: Mapping[str, Any], prices: Mapping[str, Sequence[str]]
) -> dict[str, Any]:
    """valuation.snapshot_value@1.0.0: last close times quantity, per position and total."""
    values = {
        p["isin"]: Decimal(p["quantity"]) * _last_price(prices, p["isin"])
        for p in snapshot["positions"]
    }
    total = sum(values.values(), Decimal(0))
    return {
        "currency": snapshot["base_currency"],
        "positions": {k: _money(v) for k, v in sorted(values.items())},
        "total": _money(total),
    }


def linear_asset_shock(
    valuation: Mapping[str, Any], shocks: Sequence[Mapping[str, Any]]
) -> dict[str, Any]:
    """scenario.linear_asset_shock@1.0.0: apply simple returns per instrument, floored at -100%."""
    by_isin = {s["instrument"]: Decimal(str(s["return"])) for s in shocks}
    baseline = Decimal(0)
    stressed = Decimal(0)
    for isin, raw in valuation["positions"].items():
        value = Decimal(raw)
        baseline += value
        stressed += value * max(Decimal(0), 1 + by_isin.get(isin, Decimal(0)))
    loss = baseline - stressed
    ret = Decimal(0) if baseline.is_zero() else (stressed - baseline) / baseline
    return {
        "baseline_value": _money(baseline),
        "stressed_value": _money(stressed),
        "loss": _money(loss),
        "return": float(ret.quantize(RATIO, rounding=ROUND_HALF_UP)),
    }


def historical_var_es(
    snapshot: Mapping[str, Any],
    prices: Mapping[str, Sequence[str]],
    confidence: float,
    window_days: int,
) -> dict[str, Any]:
    """risk.historical_var_es@1.0.0: one-day historical VaR/ES of today's holdings."""
    positions = [(p["isin"], Decimal(p["quantity"])) for p in snapshot["positions"]]
    missing = [isin for isin, _ in positions if not prices.get(isin)]
    if missing:
        raise NodeInputError(f"no price history for {', '.join(sorted(missing))}")
    n = min(window_days + 1, *(len(prices[isin]) for isin, _ in positions))
    if n < 11:
        raise NodeInputError("insufficient price history for historical VaR/ES")
    # Floats only inside analytics; wealth is exact before conversion.
    wealth = [
        float(sum((q * Decimal(prices[isin][t]) for isin, q in positions), Decimal(0)))
        for t in range(-n, 0)
    ]
    losses = [wealth[i - 1] - wealth[i] for i in range(1, len(wealth))]
    res = calculate_historical_var_es(losses, alpha=confidence)
    if res.value is None:
        raise NodeInputError(res.error or "historical VaR/ES failed")
    var, es = res.value
    return {
        "var": _money(Decimal(repr(var))),
        "es": _money(Decimal(repr(es))),
        "confidence": confidence,
        "window_days": window_days,
        "observations": len(losses),
        "horizon_days": 1,
    }


REGISTRY: Final = {
    ("valuation.snapshot_value", "1.0.0"): snapshot_value,
    ("scenario.linear_asset_shock", "1.0.0"): linear_asset_shock,
    ("risk.historical_var_es", "1.0.0"): historical_var_es,
}


def catalog_executor() -> DAGExecutor:
    executor = DAGExecutor()
    for (fn, version), func in REGISTRY.items():
        executor.register(fn, version)(func)
    return executor


@dataclass(frozen=True)
class RunInputs:
    """Snapshot and price dataset for one run, keyed by the ids nodes refer to."""

    snapshot_id: str
    snapshot: Mapping[str, Any]
    prices_id: str
    prices_version: str
    prices: Mapping[str, Sequence[str]]
    prices_licence: str
    prices_available_at: str

    @property
    def prices_ref(self) -> str:
        return f"{self.prices_id}@{self.prices_version}"

    def bundle(self) -> dict[str, Any]:
        """What a user keeps to replay at L1: every external input by node-input id."""
        return {self.snapshot_id: self.snapshot, self.prices_ref: self.prices}


@dataclass(frozen=True)
class RunMeta:
    run_id: str
    as_of: str
    knowledge_time: str
    mode: str
    created_at: str | None = None


def _seal(
    meta: RunMeta,
    inputs: RunInputs,
    run_type: str,
    statement_type: str,
    nodes: list[DAGNode],
    warnings: list[str],
) -> dict[str, Any]:
    results = catalog_executor().execute(nodes, context=inputs.bundle())
    root = nodes[-1].node_id
    return build_receipt_v2(
        run_id=meta.run_id,
        run_type=run_type,
        statement_type=statement_type,
        as_of=meta.as_of,
        knowledge_time=meta.knowledge_time,
        mode=meta.mode,
        base_currency=inputs.snapshot["base_currency"],
        portfolio_snapshot={
            "id": inputs.snapshot_id,
            "content_sha256": canonical_hash(inputs.snapshot),
        },
        inputs=[
            {
                "dataset_id": inputs.prices_id,
                "version": inputs.prices_version,
                "content_sha256": canonical_hash(inputs.prices),
                "licence_id": inputs.prices_licence,
                "available_at": inputs.prices_available_at,
            }
        ],
        nodes=nodes,
        root_node_id=root,
        result=results[root],
        coverage={"priced_weight": 1.0, "mapped_weight": 1.0},
        warnings=warnings,
        replay_level="L1",
        created_at=meta.created_at,
    )


def scenario_receipt(
    meta: RunMeta, inputs: RunInputs, shocks: Sequence[Mapping[str, Any]]
) -> dict[str, Any]:
    valuation = DAGNode(
        "valuation.snapshot_value", "1.0.0", inputs=[inputs.snapshot_id, inputs.prices_ref]
    )
    shock = DAGNode(
        "scenario.linear_asset_shock",
        "1.0.0",
        params={"shocks": [dict(s) for s in shocks]},
        inputs=[valuation.node_id],
    )
    return _seal(
        meta,
        inputs,
        "hypothetical_stress",
        "scenario",
        [valuation, shock],
        ["Illustrative direct shocks; no probability attached"],
    )


def historical_var_receipt(
    meta: RunMeta, inputs: RunInputs, confidence: float, window_days: int
) -> dict[str, Any]:
    node = DAGNode(
        "risk.historical_var_es",
        "1.0.0",
        params={"confidence": confidence, "window_days": window_days},
        inputs=[inputs.snapshot_id, inputs.prices_ref],
    )
    return _seal(
        meta,
        inputs,
        "historical_var",
        "model_estimate",
        [node],
        ["Model estimate; losses can be larger than this"],
    )
