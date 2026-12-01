"""Draft → validate → one repair → template fallback, with an AI receipt (spec §14.3, §14.7)."""

import time
from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any, Final, Literal, Protocol

from dag.canonical import canonical_hash

from waterline_ai.lexicon import LEXICON_VERSION
from waterline_ai.refs import REFERENCEABLE_ROOTS, ReceiptIndex, Ref
from waterline_ai.registry import PromptSpec, load_prompt
from waterline_ai.renderer import render_draft
from waterline_ai.schema import Draft, RefBlock, SchemaError, parse_draft
from waterline_ai.templates import TEMPLATE_VERSION, fallback_draft
from waterline_ai.validators import Violation, as_number, validate_draft

AI_RECEIPT_VERSION: Final = "ai-1.0"
MAX_ATTEMPTS: Final = 2


class DrafterError(RuntimeError):
    """Provider failed (outage, timeout, budget cap); the pipeline falls back to templates."""


@dataclass(frozen=True)
class DraftRequest:
    prompt: PromptSpec
    fields: dict[str, Any]
    repair_errors: list[dict[str, Any]] | None = None


@dataclass(frozen=True)
class DraftReply:
    raw: Any
    model_id: str
    input_tokens: int = 0
    output_tokens: int = 0


class Drafter(Protocol):
    """Provider-neutral model call returning risk_brief.v1 JSON."""

    def __call__(self, request: DraftRequest) -> DraftReply: ...


@dataclass(frozen=True)
class ExplainResult:
    sentences: list[str]
    statement_type: Literal["ai_summary", "template"]
    ai_receipt: dict[str, Any] = field(repr=False)

    @property
    def fallback_used(self) -> bool:
        return self.statement_type == "template"


def _leaves(node: Any, path: str) -> Iterable[tuple[str, Any]]:
    if isinstance(node, Mapping):
        for k in sorted(node):
            yield from _leaves(node[k], f"{path}.{k}")
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from _leaves(v, f"{path}[{i}]")
    else:
        yield path, node


def describe_fields(index: ReceiptIndex) -> dict[str, Any]:
    """What the model may see: field paths, names, and the sign of numbers (spec §14.5)."""
    out: dict[str, Any] = {}
    for rid in index.receipt_ids:
        receipt = index.receipt(rid)
        fields: list[dict[str, Any]] = []
        for root in sorted(REFERENCEABLE_ROOTS & set(receipt)):
            for path, value in _leaves(receipt[root], root):
                n = as_number(value)
                if isinstance(value, str) and n is None:
                    fields.append({"path": path, "kind": "text", "value": value})
                elif n is not None:
                    sign = "zero" if n.is_zero() else ("positive" if n > 0 else "negative")
                    fields.append({"path": path, "kind": "number", "sign": sign})
        out[rid] = {"run_type": receipt.get("run_type"), "fields": fields}
    return out


def _referenced(draft: Draft) -> list[str]:
    ids = {
        Ref.parse(b.r).receipt_id
        for s in draft.sentences
        for b in s.blocks
        if isinstance(b, RefBlock)
    }
    return sorted(ids)


def _attempt_record(violations: list[Violation], schema_error: bool) -> dict[str, Any]:
    # Rule counts only: messages can echo field paths and are not kept in receipts.
    return {"schema_error": schema_error, "violations": dict(Counter(v.rule for v in violations))}


def _accept(draft: Draft, violations: list[Violation], final: bool) -> Draft | None:
    if not violations:
        return draft
    if not final or any(v.scope == "response" for v in violations):
        return None
    bad = {v.sentence for v in violations}
    kept = tuple(s for i, s in enumerate(draft.sentences) if i not in bad)
    return Draft(kept) if kept else None


def explain(
    drafter: Drafter,
    receipts: Mapping[str, Mapping[str, Any]],
    *,
    prompt_id: str = "risk_brief.v1",
    disallowed_products: Iterable[str] = (),
) -> ExplainResult:
    """Produce a numeric-bound summary of `receipts`, which must already be authorised."""
    started = time.monotonic()
    index = ReceiptIndex(receipts)
    prompt = load_prompt(prompt_id)
    banned = tuple(disallowed_products)
    fields = describe_fields(index)

    attempts: list[dict[str, Any]] = []
    model_id: str | None = None
    tokens = {"input": 0, "output": 0}
    accepted: Draft | None = None
    dropped = 0
    repair: list[dict[str, Any]] | None = None
    provider_error = False

    for n in range(MAX_ATTEMPTS):
        try:
            reply = drafter(DraftRequest(prompt, fields, repair))
        except DrafterError:
            provider_error = True
            break
        model_id = reply.model_id
        tokens["input"] += reply.input_tokens
        tokens["output"] += reply.output_tokens
        try:
            draft = parse_draft(reply.raw)
        except SchemaError as exc:
            attempts.append(_attempt_record([], True))
            repair = [{"rule": "schema", "sentence": -1, "message": str(exc)}]
            continue
        if draft.insufficient:
            attempts.append(_attempt_record([], False) | {"insufficient": True})
            break
        violations = validate_draft(draft, index, banned)
        attempts.append(_attempt_record(violations, False))
        accepted = _accept(draft, violations, final=n == MAX_ATTEMPTS - 1)
        if accepted is not None:
            dropped = len(draft.sentences) - len(accepted.sentences)
            break
        repair = [v.as_dict() for v in violations]

    statement_type: Literal["ai_summary", "template"] = "ai_summary"
    if accepted is None:
        accepted = fallback_draft(index)
        statement_type = "template"

    sentences = render_draft(accepted, index)
    receipt: dict[str, Any] = {
        "schema_version": AI_RECEIPT_VERSION,
        "prompt_id": prompt.prompt_id,
        "prompt_sha256": prompt.sha256,
        "lexicon_version": LEXICON_VERSION,
        "template_version": TEMPLATE_VERSION,
        "model_id": model_id,
        "receipt_ids": _referenced(accepted),
        "attempts": attempts,
        "provider_error": provider_error,
        "fallback_used": statement_type == "template",
        "dropped_sentences": dropped,
        "tokens": tokens,
        "latency_ms": round((time.monotonic() - started) * 1000),
    }
    receipt["ai_receipt_sha256"] = canonical_hash(receipt)
    return ExplainResult(sentences, statement_type, receipt)
