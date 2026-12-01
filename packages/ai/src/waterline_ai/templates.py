"""Deterministic templates (Appendix E.1) used as the fallback when a draft fails twice.

Templates are owned by us, not the model, so their fixed wording is not subject to AI-01;
every quantity still comes from a receipt ref through the renderer.
"""

import re
from collections.abc import Mapping
from typing import Any, Final

from waterline_ai.refs import ReceiptIndex, Ref, RefError
from waterline_ai.schema import Draft, RefBlock, Sentence, TextBlock
from waterline_ai.validators import as_number

TEMPLATE_VERSION: Final = "1.0.0"

VAR_SIMPLE: Final = (
    "On about 1 in {freq} trading days, this model expects a loss bigger than {var}."
)
ES_SIMPLE: Final = "On those bad days, the average loss in this model is about {es}."
QUALIFIER: Final = (
    "Model estimate using the last {window} trading days of data. Losses can be larger than this."
)
COVERAGE: Final = "Based on {coverage} of your portfolio; the rest could not be included."
SCENARIO: Final = "In this scenario you set, the portfolio would lose {loss}, or {loss_pct}."
GENERIC: Final = "A written summary is not available for this result; the figures are on the cards."

_SLOT: Final = re.compile(r"\{(\w+)\}")


def fill(template: str, bindings: Mapping[str, RefBlock]) -> Sentence:
    """Split a template into text and ref blocks; every slot must be bound."""
    blocks: list[TextBlock | RefBlock] = []
    pos = 0
    for m in _SLOT.finditer(template):
        if m.start() > pos:
            blocks.append(TextBlock(template[pos : m.start()]))
        blocks.append(bindings[m.group(1)])
        pos = m.end()
    if pos < len(template):
        blocks.append(TextBlock(template[pos:]))
    return Sentence(tuple(blocks))


def _has(index: ReceiptIndex, rid: str, path: str) -> bool:
    try:
        index.resolve(Ref.parse(f"{rid}:{path}"))
    except RefError:
        return False
    return True


def _value(index: ReceiptIndex, rid: str, path: str) -> Any:
    return index.resolve(Ref.parse(f"{rid}:{path}"))


def _coverage_sentence(index: ReceiptIndex, rid: str) -> list[Sentence]:
    if not _has(index, rid, "coverage.priced_weight"):
        return []
    weight = as_number(_value(index, rid, "coverage.priced_weight"))
    if weight is None or weight >= 1:
        return []
    return [fill(COVERAGE, {"coverage": RefBlock(f"{rid}:coverage.priced_weight", "pct0")})]


def fallback_draft(index: ReceiptIndex) -> Draft:
    """Template rendering of the same facts, keyed on what each receipt contains."""
    sentences: list[Sentence] = []
    for rid in index.receipt_ids:
        r = f"{rid}:result"
        if all(_has(index, rid, f"result.{k}") for k in ("var", "es", "confidence")):
            sentences.append(
                fill(
                    VAR_SIMPLE,
                    {
                        "freq": RefBlock(f"{r}.confidence", "one_in"),
                        "var": RefBlock(f"{r}.var", "money"),
                    },
                )
            )
            sentences.append(fill(ES_SIMPLE, {"es": RefBlock(f"{r}.es", "money")}))
            if _has(index, rid, "result.window_days"):
                sentences.append(fill(QUALIFIER, {"window": RefBlock(f"{r}.window_days", "int")}))
        elif all(_has(index, rid, f"result.{k}") for k in ("loss", "return")):
            sentences.append(
                fill(
                    SCENARIO,
                    {
                        "loss": RefBlock(f"{r}.loss", "money"),
                        "loss_pct": RefBlock(f"{r}.return", "pct1"),
                    },
                )
            )
        else:
            continue
        sentences.extend(_coverage_sentence(index, rid))
    if not sentences:
        sentences.append(Sentence((TextBlock(GENERIC),)))
    return Draft(tuple(sentences))
