"""Catalog node functions, receipt builders and replay levels."""

import copy
from decimal import Decimal

import pytest
from dag.canonical import canonical_hash
from dag.catalog import (
    RunInputs,
    RunMeta,
    historical_var_receipt,
    linear_asset_shock,
    scenario_receipt,
    snapshot_value,
)
from dag.replay import compare, replay_receipt
from hypothesis import given
from hypothesis import strategies as st

SNAPSHOT = {
    "base_currency": "GBP",
    "positions": [
        {"isin": "ZZDEMO000001", "quantity": "10"},
        {"isin": "ZZDEMO000002", "quantity": "40"},
    ],
}
PRICES = {
    "ZZDEMO000001": [str(100 + (i * 7) % 11 - 5) for i in range(40)],
    "ZZDEMO000002": [str(50 + (i * 3) % 7 - 3) + ".25" for i in range(40)],
}
INPUTS = RunInputs(
    "snap_t1",
    SNAPSHOT,
    "synthetic_prices",
    "1.0.0",
    PRICES,
    "project-owned",
    "2026-11-24T22:00:00Z",
)
META = RunMeta(
    "run_t1",
    "2026-11-24T21:00:00Z",
    "2026-11-25T09:00:00Z",
    "synthetic_demo",
    created_at="2026-11-25T09:00:01Z",
)
SHOCKS = [
    {"instrument": "ZZDEMO000001", "return": -0.10},
    {"instrument": "ZZDEMO000002", "return": 0.04},
]


def test_hand_checked_valuation_and_shock():
    # Last closes: 100 + (39*7)%11 - 5 = 100 + 9 - 5 = 104; 50 + (39*3)%7 - 3 = 52 -> 52.25
    v = snapshot_value(SNAPSHOT, PRICES)
    assert v["positions"] == {"ZZDEMO000001": "1040.00", "ZZDEMO000002": "2090.00"}
    assert v["total"] == "3130.00"
    s = linear_asset_shock(v, SHOCKS)
    # 1040 * 0.9 + 2090 * 1.04 = 936 + 2173.60 = 3109.60
    assert s == {
        "baseline_value": "3130.00",
        "stressed_value": "3109.60",
        "loss": "20.40",
        "return": pytest.approx(-20.40 / 3130, rel=1e-9),
    }


def test_shock_floors_at_total_loss():
    s = linear_asset_shock({"positions": {"A": "100.00"}}, [{"instrument": "A", "return": -1.5}])
    assert s["stressed_value"] == "0.00" and s["loss"] == "100.00"


@given(st.lists(st.decimals(min_value=-1, max_value=2, places=4), min_size=1, max_size=5))
def test_shock_loss_is_baseline_minus_stressed(returns):
    positions = {f"I{i}": "100.00" for i in range(len(returns))}
    shocks = [{"instrument": f"I{i}", "return": float(r)} for i, r in enumerate(returns)]
    s = linear_asset_shock({"positions": positions}, shocks)
    assert Decimal(s["baseline_value"]) - Decimal(s["stressed_value"]) == Decimal(s["loss"])


def test_scenario_receipt_replays_at_l1():
    receipt = scenario_receipt(META, INPUTS, SHOCKS)
    assert receipt["result"]["loss"] == "20.40"
    out = replay_receipt(receipt, INPUTS.bundle())
    assert out.ok and out.level == "L1", out


def test_var_receipt_replays_at_l1():
    receipt = historical_var_receipt(META, INPUTS, 0.95, 30)
    assert receipt["result"]["observations"] == 30
    assert replay_receipt(receipt, INPUTS.bundle()).ok


def test_without_inputs_is_l0_only():
    out = replay_receipt(scenario_receipt(META, INPUTS, SHOCKS))
    assert out.ok and out.level == "L0"


def test_tampered_result_with_resealed_hash_is_caught():
    receipt = scenario_receipt(META, INPUTS, SHOCKS)
    forged = copy.deepcopy(receipt)
    forged["result"]["loss"] = "10.00"
    forged["integrity"]["receipt_sha256"] = ""
    forged["integrity"]["receipt_sha256"] = canonical_hash(forged)
    out = replay_receipt(forged, INPUTS.bundle())
    assert not out.ok and out.level == "L1"
    assert any("result.loss" in m for m in out.mismatches)


def test_unsealed_tamper_fails_l0():
    receipt = scenario_receipt(META, INPUTS, SHOCKS)
    receipt["result"]["loss"] = "10.00"
    out = replay_receipt(receipt, INPUTS.bundle())
    assert out.level == "none" and not out.ok


def test_inputs_must_match_recorded_hashes():
    receipt = scenario_receipt(META, INPUTS, SHOCKS)
    bundle = INPUTS.bundle()
    bundle["snap_t1"] = {**SNAPSHOT, "base_currency": "EUR"}
    out = replay_receipt(receipt, bundle)
    assert not out.ok and "does not match its recorded hash" in out.problems[0]
    del bundle["snap_t1"]
    assert "was not supplied" in replay_receipt(receipt, bundle).problems[0]


def test_unknown_function_cannot_replay():
    from dag.node import DAGNode
    from dag.receipt import build_receipt_v2

    node = DAGNode("mystery.fn", "9.9.9", inputs=["snap_t1"])
    receipt = build_receipt_v2(
        "r",
        "x",
        "x",
        "a",
        "k",
        "synthetic_demo",
        "GBP",
        {"id": "snap_t1", "content_sha256": canonical_hash(SNAPSHOT)},
        [],
        [node],
        node.node_id,
        {},
        {},
    )
    out = replay_receipt(receipt, {"snap_t1": SNAPSHOT})
    assert not out.ok and "cannot replay" in out.problems[0]


def test_compare_tolerance():
    assert compare({"a": 1.0}, {"a": 1.0 + 1e-12}) == []
    assert compare({"a": "1.00"}, {"a": "1.01"}) != []
    assert compare({"a": [1, 2]}, {"a": [1]}) == ["result.a: length 2 != 1"]
    assert compare({"a": "x"}, {"b": "x"}) != []
