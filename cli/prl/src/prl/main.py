"""Entry point for the prl command line."""

import argparse
import json
import sys
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, TextIO

from dag.receipt import verify_receipt_integrity
from dag.replay import replay_receipt


@dataclass(frozen=True)
class VerifyOutcome:
    source: str
    valid: bool
    run_id: str | None
    receipt_sha256: str | None
    reason: str | None


def _load(source: str, stdin: TextIO) -> dict[str, Any]:
    text = stdin.read() if source == "-" else Path(source).read_text(encoding="utf-8")
    data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError("receipt must be a JSON object")
    return data


def verify_source(source: str, stdin: TextIO) -> VerifyOutcome:
    try:
        receipt = _load(source, stdin)
    except (OSError, ValueError) as exc:
        # json.JSONDecodeError is a ValueError subclass.
        return VerifyOutcome(source, False, None, None, f"unreadable: {exc}")

    integrity = receipt.get("integrity")
    recorded = integrity.get("receipt_sha256") if isinstance(integrity, dict) else None
    run_id = receipt.get("run_id")
    if not recorded:
        return VerifyOutcome(source, False, run_id, None, "missing integrity.receipt_sha256")
    if not verify_receipt_integrity(receipt):
        return VerifyOutcome(source, False, run_id, recorded, "hash mismatch")
    return VerifyOutcome(source, True, run_id, recorded, None)


def cmd_verify(args: argparse.Namespace, out: TextIO, stdin: TextIO) -> int:
    outcomes = [verify_source(s, stdin) for s in args.receipts]
    if args.json:
        json.dump([asdict(o) for o in outcomes], out, indent=2)
        out.write("\n")
    else:
        for o in outcomes:
            status = "OK      " if o.valid else "INVALID "
            detail = o.receipt_sha256[:12] if o.valid and o.receipt_sha256 else o.reason
            out.write(f"{status}{o.source} ({o.run_id or 'no run_id'}): {detail}\n")
    return 0 if all(o.valid for o in outcomes) else 1


def cmd_replay(args: argparse.Namespace, out: TextIO, stdin: TextIO) -> int:
    try:
        receipt = _load(args.receipt, stdin)
        inputs = _load(args.inputs, stdin) if args.inputs else None
    except (OSError, ValueError) as exc:
        out.write(f"unreadable: {exc}\n")
        return 2
    outcome = replay_receipt(receipt, inputs)
    if args.json:
        json.dump(
            {"source": args.receipt, "run_id": receipt.get("run_id")} | asdict(outcome),
            out,
            indent=2,
        )
        out.write("\n")
    else:
        status = "OK      " if outcome.ok else "FAILED  "
        out.write(
            f"{status}{args.receipt} ({receipt.get('run_id') or 'no run_id'}): "
            f"replayed at {outcome.level}\n"
        )
        for line in outcome.problems + outcome.mismatches:
            out.write(f"  - {line}\n")
        if outcome.ok and outcome.level == "L0":
            out.write("  integrity only; pass --inputs to recompute\n")
    return 0 if outcome.ok else 1


def cmd_seed(args: argparse.Namespace, out: TextIO, stdin: TextIO) -> int:
    # Imported lazily so `prl verify` works without database drivers configured.
    from app.db.seed import seed_synthetic
    from app.db.session import configured_database_url, get_session_factory

    url = configured_database_url()
    if url is None:
        out.write("DATABASE_URL is not set; see .env.example\n")
        return 2
    with get_session_factory(url)() as session:
        inserted = seed_synthetic(session)
    out.write(f"seeded {len(inserted)} synthetic portfolio(s)\n")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="prl", description="Waterline command line tools")
    sub = parser.add_subparsers(dest="command", required=True)

    verify = sub.add_parser("verify", help="verify receipt integrity hashes")
    verify.add_argument("receipts", nargs="+", help="receipt JSON files, or - for stdin")
    verify.add_argument("--json", action="store_true", help="print results as JSON")
    verify.set_defaults(handler=cmd_verify)

    replay = sub.add_parser("replay", help="recompute a receipt and compare its result")
    replay.add_argument("receipt", help="receipt JSON file, or - for stdin")
    replay.add_argument(
        "--inputs", help="JSON bundle of the run's inputs keyed by node input id (L1 replay)"
    )
    replay.add_argument("--json", action="store_true", help="print the outcome as JSON")
    replay.set_defaults(handler=cmd_replay)

    seed = sub.add_parser("seed", help="load the synthetic portfolios into DATABASE_URL")
    seed.set_defaults(handler=cmd_seed)
    return parser


def run(argv: Sequence[str], out: TextIO = sys.stdout, stdin: TextIO = sys.stdin) -> int:
    args = build_parser().parse_args(argv)
    return args.handler(args, out, stdin)


def main() -> None:
    raise SystemExit(run(sys.argv[1:]))
