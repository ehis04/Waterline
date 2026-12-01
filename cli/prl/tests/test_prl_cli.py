"""prl command line: receipt verification exit codes and output."""

import copy
import io
import json
from pathlib import Path

import pytest
from dag.node import DAGNode
from dag.receipt import build_receipt_v2
from prl.main import run


def _receipt() -> dict:
    node = DAGNode(fn="valuation.snapshot_value", version="1.0.0", inputs=["snap_demo_01"])
    return build_receipt_v2(
        run_id="run_cli_01",
        run_type="risk",
        statement_type="var",
        created_at="2026-12-01T09:00:00Z",
        as_of="2026-11-30T21:00:00Z",
        knowledge_time="2026-12-01T09:00:00Z",
        mode="synthetic_demo",
        base_currency="EUR",
        portfolio_snapshot={"id": "snap_demo_01", "content_sha256": "abc123"},
        inputs=[],
        nodes=[node],
        root_node_id=node.node_id,
        result={"var": "0.0123"},
        coverage={"ratio": "1.0"},
    )


@pytest.fixture()
def valid_path(tmp_path: Path) -> Path:
    p = tmp_path / "valid.json"
    p.write_text(json.dumps(_receipt()))
    return p


@pytest.fixture()
def tampered_path(tmp_path: Path) -> Path:
    r = copy.deepcopy(_receipt())
    r["result"]["var"] = "0.0001"
    p = tmp_path / "tampered.json"
    p.write_text(json.dumps(r))
    return p


def test_verify_valid_receipt_exits_zero(valid_path: Path) -> None:
    out = io.StringIO()
    assert run(["verify", str(valid_path)], out=out) == 0
    assert out.getvalue().startswith("OK")
    assert "run_cli_01" in out.getvalue()


def test_verify_tampered_receipt_exits_one(valid_path: Path, tampered_path: Path) -> None:
    out = io.StringIO()
    assert run(["verify", str(valid_path), str(tampered_path)], out=out) == 1
    lines = out.getvalue().splitlines()
    assert lines[0].startswith("OK")
    assert lines[1].startswith("INVALID") and "hash mismatch" in lines[1]


def test_verify_reads_stdin_and_emits_json(valid_path: Path) -> None:
    out = io.StringIO()
    code = run(["verify", "--json", "-"], out=out, stdin=io.StringIO(valid_path.read_text()))
    assert code == 0
    [outcome] = json.loads(out.getvalue())
    assert outcome["valid"] is True
    assert outcome["source"] == "-"
    assert len(outcome["receipt_sha256"]) == 64


@pytest.mark.parametrize(
    "content, reason",
    [
        ("not json", "unreadable"),
        ("[1, 2]", "unreadable"),
        ('{"run_id": "r1", "integrity": {}}', "missing integrity.receipt_sha256"),
    ],
)
def test_verify_rejects_malformed_input(tmp_path: Path, content: str, reason: str) -> None:
    p = tmp_path / "bad.json"
    p.write_text(content)
    out = io.StringIO()
    assert run(["verify", "--json", str(p)], out=out) == 1
    [outcome] = json.loads(out.getvalue())
    assert outcome["valid"] is False
    assert outcome["reason"].startswith(reason)


def test_verify_missing_file_is_invalid(tmp_path: Path) -> None:
    out = io.StringIO()
    assert run(["verify", str(tmp_path / "nope.json")], out=out) == 1
    assert "unreadable" in out.getvalue()


def test_seed_without_database_url_exits_two(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    out = io.StringIO()
    assert run(["seed"], out=out) == 2
    assert "DATABASE_URL" in out.getvalue()
