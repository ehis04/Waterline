"""Numeric Binding Protocol for AI summaries: schemas, validators, renderer and pipeline."""

from waterline_ai.perimeter import PERIMETER_REDIRECT, is_advice_seeking
from waterline_ai.pipeline import ExplainResult, explain
from waterline_ai.refs import ReceiptIndex, Ref
from waterline_ai.renderer import render_draft, render_value
from waterline_ai.schema import Draft, RefBlock, SchemaError, Sentence, TextBlock, parse_draft
from waterline_ai.validators import Violation, validate_draft

__version__ = "0.1.0"

__all__ = [
    "PERIMETER_REDIRECT",
    "Draft",
    "ExplainResult",
    "ReceiptIndex",
    "Ref",
    "RefBlock",
    "SchemaError",
    "Sentence",
    "TextBlock",
    "Violation",
    "explain",
    "is_advice_seeking",
    "parse_draft",
    "render_draft",
    "render_value",
    "validate_draft",
]
