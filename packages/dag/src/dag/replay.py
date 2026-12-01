"""Receipt replay (spec §15.3): integrity, node identity, then recomputation.

L0 checks the receipt hash and that every node id is the content hash of its spec.
L1 additionally recomputes from user-supplied inputs whose hashes match the receipt.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from typing import Any, Final, Literal

from dag.canonical import canonical_hash
from dag.catalog import NodeInputError, catalog_executor
from dag.executor import DAGExecutor
from dag.node import DAGNode
from dag.receipt import verify_receipt_integrity

REL_TOLERANCE: Final = Decimal("1e-9")

type Level = Literal["none", "L0", "L1"]


@dataclass(frozen=True)
class ReplayOutcome:
    level: Level
    ok: bool
    problems: list[str] = field(default_factory=list)
    mismatches: list[str] = field(default_factory=list)


def _node_from_spec(spec: Mapping[str, Any]) -> DAGNode:
    return DAGNode(
        fn=spec["fn"],
        version=spec["version"],
        params=dict(spec.get("params") or {}),
        inputs=list(spec.get("inputs") or []),
    )


def _recorded_hashes(receipt: Mapping[str, Any]) -> dict[str, str]:
    out: dict[str, str] = {}
    snap = receipt.get("portfolio_snapshot") or {}
    if snap.get("id"):
        out[snap["id"]] = snap.get("content_sha256", "")
    for d in receipt.get("inputs") or []:
        out[f"{d.get('dataset_id')}@{d.get('version')}"] = d.get("content_sha256", "")
    return out


def _as_decimal(value: Any) -> Decimal | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int | float):
        return Decimal(repr(value))
    if isinstance(value, str):
        try:
            return Decimal(value)
        except InvalidOperation:
            return None
    return None


def compare(recorded: Any, recomputed: Any, path: str = "result") -> list[str]:
    """Field-by-field comparison; numbers within a relative 1e-9 (spec §15.4)."""
    if isinstance(recorded, Mapping) and isinstance(recomputed, Mapping):
        out: list[str] = []
        for key in sorted(set(recorded) | set(recomputed)):
            if key not in recorded or key not in recomputed:
                out.append(f"{path}.{key}: present on one side only")
                continue
            out.extend(compare(recorded[key], recomputed[key], f"{path}.{key}"))
        return out
    if isinstance(recorded, list) and isinstance(recomputed, list):
        if len(recorded) != len(recomputed):
            return [f"{path}: length {len(recorded)} != {len(recomputed)}"]
        return [
            m
            for i, (a, b) in enumerate(zip(recorded, recomputed, strict=True))
            for m in compare(a, b, f"{path}[{i}]")
        ]
    a, b = _as_decimal(recorded), _as_decimal(recomputed)
    if a is not None and b is not None:
        scale = max(abs(a), abs(b))
        if scale.is_zero() or abs(a - b) <= REL_TOLERANCE * scale:
            return []
        return [f"{path}: recorded {recorded} != recomputed {recomputed}"]
    return [] if recorded == recomputed else [f"{path}: recorded {recorded!r} != {recomputed!r}"]


def check_structure(receipt: Mapping[str, Any]) -> list[str]:
    """L0: receipt hash plus content-addressed node ids and a known root."""
    problems: list[str] = []
    if not verify_receipt_integrity(dict(receipt)):
        problems.append("receipt hash does not match its content")
    dag = receipt.get("dag") or {}
    specs = dag.get("nodes") or []
    ids: set[str] = set()
    for spec in specs:
        try:
            node = _node_from_spec(spec)
        except (KeyError, TypeError):
            problems.append("node spec is missing fn or version")
            continue
        if node.node_id != spec.get("id"):
            problems.append(f"node {spec.get('id')} is not the hash of its spec")
        ids.add(node.node_id)
    if dag.get("root") not in ids:
        problems.append("dag root is not one of its nodes")
    return problems


def replay_receipt(
    receipt: Mapping[str, Any],
    inputs: Mapping[str, Any] | None = None,
    executor: DAGExecutor | None = None,
) -> ReplayOutcome:
    """Replay at the highest level the supplied inputs allow."""
    problems = check_structure(receipt)
    if problems:
        return ReplayOutcome("none", False, problems)
    if inputs is None:
        return ReplayOutcome("L0", True)

    specs = receipt["dag"]["nodes"]
    nodes = [_node_from_spec(s) for s in specs]
    node_ids = {n.node_id for n in nodes}
    external = sorted({i for n in nodes for i in n.inputs if i not in node_ids})
    recorded = _recorded_hashes(receipt)
    for input_id in external:
        if input_id not in inputs:
            problems.append(f"input {input_id} was not supplied")
        elif input_id not in recorded:
            problems.append(f"input {input_id} has no recorded hash in the receipt")
        elif canonical_hash(inputs[input_id]) != recorded[input_id]:
            problems.append(f"input {input_id} does not match its recorded hash")
    if problems:
        return ReplayOutcome("L0", False, problems)

    runner = executor or catalog_executor()
    context = {i: inputs[i] for i in external}
    try:
        results = runner.execute(nodes, context=context)
    except KeyError as exc:
        return ReplayOutcome("L0", False, [f"cannot replay: {exc.args[0]}"])
    except NodeInputError as exc:
        return ReplayOutcome("L0", False, [f"inputs cannot be evaluated: {exc}"])

    mismatches = compare(receipt.get("result"), results[receipt["dag"]["root"]])
    return ReplayOutcome("L1", not mismatches, [], mismatches)
