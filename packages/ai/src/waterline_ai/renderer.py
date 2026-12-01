"""Deterministic renderer: the only place receipt values become user-facing text (AI-03).

Formatting is en-GB. The web card formatter mirrors these rules so text and cards match.
"""

import re
from collections.abc import Mapping
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Final

from waterline_ai import lexicon
from waterline_ai.refs import ReceiptIndex, Ref
from waterline_ai.schema import Draft, RefBlock, Sentence, TextBlock
from waterline_ai.validators import as_number

CURRENCY_SYMBOLS: Final[dict[str, str]] = {"GBP": "£", "EUR": "€", "USD": "$"}

_SMALL: Final = (
    "zero one two three four five six seven eight nine ten eleven twelve thirteen "
    "fourteen fifteen sixteen seventeen eighteen nineteen twenty"
).split()

MINUS: Final = "−"


class RenderError(ValueError):
    """Value cannot be rendered in the requested format."""


def _q(value: Decimal, places: int) -> Decimal:
    return value.quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)


def _grouped(value: Decimal, places: int) -> str:
    q = _q(abs(value), places)
    text = f"{q:,.{places}f}"
    return f"{MINUS}{text}" if value < 0 and q != 0 else text


def _money(value: Decimal, currency: str, places: int) -> str:
    symbol = CURRENCY_SYMBOLS.get(currency)
    signed = _grouped(value, places)
    sign, body = (MINUS, signed[1:]) if signed.startswith(MINUS) else ("", signed)
    return f"{sign}{symbol}{body}" if symbol else f"{sign}{body} {currency}"


def _date(value: Any) -> str:
    if not isinstance(value, str):
        raise RenderError("date fields must be ISO strings")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00")).date()
    except ValueError:
        parsed = date.fromisoformat(value)
    return f"{parsed.day} {parsed:%b %Y}"


def render_value(value: Any, fmt: str, currency: str | None = None) -> str:
    """Format one receipt value. Ratios are decimals (0.05 = 5%)."""
    if fmt == "text":
        if not isinstance(value, str):
            raise RenderError("text format needs a string field")
        return value
    if fmt == "date":
        return _date(value)
    n = as_number(value)
    if n is None:
        raise RenderError(f"{fmt} needs a numeric field")
    match fmt:
        case "pct0" | "pct1" | "pct2":
            return f"{_grouped(n * 100, int(fmt[-1]))}%"
        case "money" | "money0":
            if not currency:
                raise RenderError("money format needs the receipt base_currency")
            return _money(n, currency, 0 if fmt == "money0" else 2)
        case "int":
            return _grouped(n, 0)
        case "decimal2":
            return _grouped(n, 2)
        case "int_words":
            whole = int(_q(n, 0))
            return _SMALL[whole] if 0 <= whole < len(_SMALL) else _grouped(n, 0)
        case "one_in":
            # Confidence level to "1 in N" denominator: 0.95 -> 20.
            if not Decimal(0) < n < Decimal(1):
                raise RenderError("one_in needs a confidence strictly between 0 and 1")
            return _grouped(1 / (1 - n), 0)
    raise RenderError(f"unknown format {fmt!r}")


def normalise_causal(text: str) -> str:
    """AI-05: rewrite causal connectives into accounting language."""
    out = text
    for phrase, replacement in lexicon.CAUSAL_REWRITES.items():
        if phrase == replacement:
            continue
        out = _replace_phrase(out, phrase, replacement)
    return out


def _replace_phrase(text: str, phrase: str, replacement: str) -> str:
    return re.sub(rf"(?i)(?<![a-z-]){re.escape(phrase)}(?![a-z-])", replacement, text)


def _currency(receipt: Mapping[str, Any]) -> str | None:
    cur = receipt.get("base_currency")
    return cur if isinstance(cur, str) else None


def render_sentence(sentence: Sentence, index: ReceiptIndex) -> str:
    parts: list[str] = []
    for block in sentence.blocks:
        if isinstance(block, TextBlock):
            parts.append(normalise_causal(block.v))
        else:
            parts.append(render_ref(block, index))
    return "".join(parts).strip()


def render_ref(block: RefBlock, index: ReceiptIndex) -> str:
    ref = Ref.parse(block.r)
    return render_value(index.resolve(ref), block.fmt, _currency(index.receipt(ref.receipt_id)))


def render_draft(draft: Draft, index: ReceiptIndex) -> list[str]:
    """Render a validated draft to sentences. Call only after validate_draft passes."""
    return [render_sentence(s, index) for s in draft.sentences]
