"""risk_brief.v1 draft schema: sentences of text and ref blocks (spec §14.3)."""

from dataclasses import dataclass
from typing import Any, Final

FORMATS: Final = frozenset(
    {
        "text",
        "pct0",
        "pct1",
        "pct2",
        "money",
        "money0",
        "int",
        "int_words",
        "decimal2",
        "one_in",
        "date",
    }
)

MAX_SENTENCES: Final = 8
MAX_BLOCKS: Final = 40
MAX_TEXT_LEN: Final = 400

# Handed to the provider's structured-output mode; parse_draft re-checks everything
# server-side because provider enforcement is not trusted.
RISK_BRIEF_V1_SCHEMA: Final[dict[str, Any]] = {
    "$id": "risk_brief.v1",
    "type": "object",
    "oneOf": [
        {
            "properties": {
                "statement_type": {"const": "ai_summary"},
                "sentences": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": MAX_SENTENCES,
                    "items": {
                        "type": "object",
                        "properties": {
                            "blocks": {
                                "type": "array",
                                "minItems": 1,
                                "maxItems": MAX_BLOCKS,
                                "items": {
                                    "oneOf": [
                                        {
                                            "type": "object",
                                            "properties": {
                                                "t": {"const": "text"},
                                                "v": {"type": "string", "maxLength": MAX_TEXT_LEN},
                                            },
                                            "required": ["t", "v"],
                                            "additionalProperties": False,
                                        },
                                        {
                                            "type": "object",
                                            "properties": {
                                                "t": {"const": "ref"},
                                                "r": {"type": "string", "maxLength": 200},
                                                "fmt": {"enum": sorted(FORMATS)},
                                            },
                                            "required": ["t", "r"],
                                            "additionalProperties": False,
                                        },
                                    ]
                                },
                            }
                        },
                        "required": ["blocks"],
                        "additionalProperties": False,
                    },
                },
            },
            "required": ["statement_type", "sentences"],
            "additionalProperties": False,
        },
        {
            "properties": {
                "insufficient": {"const": True},
                "reason": {"type": "string", "maxLength": MAX_TEXT_LEN},
            },
            "required": ["insufficient", "reason"],
            "additionalProperties": False,
        },
    ],
}


class SchemaError(ValueError):
    """Draft does not match risk_brief.v1."""


@dataclass(frozen=True)
class TextBlock:
    v: str


@dataclass(frozen=True)
class RefBlock:
    r: str
    fmt: str = "text"


type Block = TextBlock | RefBlock


@dataclass(frozen=True)
class Sentence:
    blocks: tuple[Block, ...]


@dataclass(frozen=True)
class Draft:
    sentences: tuple[Sentence, ...]
    insufficient_reason: str | None = None

    @property
    def insufficient(self) -> bool:
        return self.insufficient_reason is not None


def _block(raw: Any, where: str) -> Block:
    if not isinstance(raw, dict):
        raise SchemaError(f"{where}: block must be an object")
    kind = raw.get("t")
    if kind == "text":
        if set(raw) != {"t", "v"} or not isinstance(raw["v"], str):
            raise SchemaError(f"{where}: text block needs only a string 'v'")
        if len(raw["v"]) > MAX_TEXT_LEN:
            raise SchemaError(f"{where}: text block longer than {MAX_TEXT_LEN}")
        return TextBlock(raw["v"])
    if kind == "ref":
        if not set(raw) <= {"t", "r", "fmt"} or not isinstance(raw.get("r"), str):
            raise SchemaError(f"{where}: ref block needs a string 'r' and optional 'fmt'")
        fmt = raw.get("fmt", "text")
        if fmt not in FORMATS:
            raise SchemaError(f"{where}: unknown format {fmt!r}")
        return RefBlock(raw["r"], fmt)
    raise SchemaError(f"{where}: block type must be 'text' or 'ref'")


def parse_draft(raw: Any) -> Draft:
    """Re-validate model output server-side and return a typed draft."""
    if not isinstance(raw, dict):
        raise SchemaError("draft must be an object")
    if raw.get("insufficient") is True:
        reason = raw.get("reason")
        if set(raw) != {"insufficient", "reason"} or not isinstance(reason, str):
            raise SchemaError("insufficient draft needs only a string 'reason'")
        return Draft(sentences=(), insufficient_reason=reason[:MAX_TEXT_LEN])
    if set(raw) != {"statement_type", "sentences"} or raw["statement_type"] != "ai_summary":
        raise SchemaError("draft needs statement_type 'ai_summary' and sentences only")
    sentences = raw["sentences"]
    if not isinstance(sentences, list) or not 1 <= len(sentences) <= MAX_SENTENCES:
        raise SchemaError(f"sentences must be a list of 1 to {MAX_SENTENCES}")
    parsed: list[Sentence] = []
    for i, s in enumerate(sentences):
        if not isinstance(s, dict) or set(s) != {"blocks"} or not isinstance(s["blocks"], list):
            raise SchemaError(f"sentences[{i}] must be an object with only 'blocks'")
        if not 1 <= len(s["blocks"]) <= MAX_BLOCKS:
            raise SchemaError(f"sentences[{i}] must have 1 to {MAX_BLOCKS} blocks")
        parsed.append(
            Sentence(
                tuple(_block(b, f"sentences[{i}].blocks[{j}]") for j, b in enumerate(s["blocks"]))
            )
        )
    return Draft(sentences=tuple(parsed))
