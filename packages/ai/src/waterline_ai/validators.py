"""Numeric Binding Protocol validators AI-01 to AI-06 (spec §14.3)."""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Any, Final, Literal

from waterline_ai import lexicon
from waterline_ai.refs import ReceiptIndex, Ref, RefError
from waterline_ai.schema import Draft, RefBlock, Sentence, TextBlock

type Rule = Literal["AI-01", "AI-02", "AI-04", "AI-05", "AI-06"]
type Scope = Literal["sentence", "response"]

# How each rule fails (spec table): reject the sentence or the whole response.
RULE_SCOPE: Final[dict[str, Scope]] = {
    "AI-01": "sentence",
    "AI-02": "response",
    "AI-04": "sentence",
    "AI-05": "sentence",
    "AI-06": "response",
}

NUMERIC_FORMATS: Final = frozenset(
    {"pct0", "pct1", "pct2", "money", "money0", "int", "int_words", "decimal2", "one_in"}
)


@dataclass(frozen=True)
class Violation:
    """Machine-readable failure, fed back to the model for one repair attempt."""

    rule: Rule
    sentence: int
    message: str

    @property
    def scope(self) -> Scope:
        return RULE_SCOPE[self.rule]

    def as_dict(self) -> dict[str, Any]:
        return {"rule": self.rule, "sentence": self.sentence, "message": self.message}


def as_number(value: Any) -> Decimal | None:
    """Numeric receipt values are JSON numbers or Decimal strings; bools are not numbers."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int | float | Decimal):
        return Decimal(str(value))
    if isinstance(value, str):
        try:
            d = Decimal(value)
        except InvalidOperation:
            return None
        return d if d.is_finite() else None
    return None


def _text(sentence: Sentence) -> str:
    return " ".join(b.v for b in sentence.blocks if isinstance(b, TextBlock))


def _refs(sentence: Sentence) -> list[RefBlock]:
    return [b for b in sentence.blocks if isinstance(b, RefBlock)]


def _check_digits(i: int, sentence: Sentence) -> Iterable[Violation]:
    text = _text(sentence)
    if any(ch.isdigit() for ch in text):
        yield Violation("AI-01", i, "text blocks must not contain digits; use a ref")
    if "%" in text or "£" in text or "€" in text or "$" in text:
        yield Violation("AI-01", i, "text blocks must not contain units of quantities; use a ref")
    found = sorted({w for w in lexicon.words(text) if w in lexicon.NUMBER_WORDS})
    if found:
        yield Violation("AI-01", i, f"number words in text: {', '.join(found)}; use a ref")


def _resolve_refs(
    i: int, sentence: Sentence, index: ReceiptIndex
) -> tuple[list[tuple[Ref, Any]], list[Violation]]:
    resolved: list[tuple[Ref, Any]] = []
    errors: list[Violation] = []
    for block in _refs(sentence):
        try:
            ref = Ref.parse(block.r)
            value = index.resolve(ref)
        except RefError as exc:
            errors.append(Violation("AI-02", i, str(exc)))
            continue
        if block.fmt in NUMERIC_FORMATS and as_number(value) is None:
            errors.append(Violation("AI-02", i, f"{ref} is not numeric but uses {block.fmt}"))
            continue
        if block.fmt == "text" and as_number(value) is not None:
            errors.append(Violation("AI-02", i, f"{ref} is numeric and needs a numeric format"))
            continue
        if block.fmt == "text" and not isinstance(value, str):
            errors.append(Violation("AI-02", i, f"{ref} is not a displayable field"))
            continue
        resolved.append((ref, value))
    return resolved, errors


def _check_direction(
    i: int, sentence: Sentence, resolved: list[tuple[Ref, Any]]
) -> Iterable[Violation]:
    tokens = set(lexicon.words(_text(sentence)))
    up = tokens & lexicon.UP_WORDS
    down = tokens & lexicon.DOWN_WORDS
    if not up and not down:
        return
    if up and down:
        yield Violation("AI-04", i, "one sentence may use only one direction")
        return
    expected = 1 if up else -1
    numbers = [(r, as_number(v)) for r, v in resolved if as_number(v) is not None]
    deltas = [(r, n) for r, n in numbers if r.is_delta]
    if deltas:
        for ref, n in deltas:
            assert n is not None
            if n.is_zero() or (n > 0) != (expected > 0):
                yield Violation("AI-04", i, f"direction words disagree with the sign of {ref}")
        return
    if len(numbers) >= 2:
        first, last = numbers[0][1], numbers[-1][1]
        assert first is not None and last is not None
        if last == first or (last > first) != (expected > 0):
            yield Violation("AI-04", i, "direction words disagree with the from/to refs")
        return
    word = sorted(up or down)[0]
    yield Violation("AI-04", i, f"{word!r} needs a delta ref or a from/to pair of refs")


def _check_causal(
    i: int, sentence: Sentence, resolved: list[tuple[Ref, Any]]
) -> Iterable[Violation]:
    text = _text(sentence)
    for phrase in sorted(lexicon.CAUSAL_UNREWRITABLE):
        if lexicon.contains_phrase(text, phrase):
            yield Violation("AI-05", i, f"{phrase!r} is not allowed; use 'was attributed to'")
    used = [p for p in lexicon.CAUSAL_REWRITES if lexicon.contains_phrase(text, p)]
    if used and not any(ref.is_attribution for ref, _ in resolved):
        yield Violation(
            "AI-05", i, f"{used[0]!r} needs a ref to an Euler, factor or Shapley component"
        )


def _check_perimeter(
    i: int, sentence: Sentence, disallowed_products: Iterable[str]
) -> Iterable[Violation]:
    text = _text(sentence)
    lowered = text.lower()
    for phrase in lexicon.BANNED_PHRASES:
        if lexicon.contains_phrase(lowered, phrase):
            yield Violation("AI-06", i, f"banned phrase {phrase!r}")
    first_text = next((b.v for b in sentence.blocks if isinstance(b, TextBlock)), "")
    leading = lexicon.words(first_text)
    starts_with_text = isinstance(sentence.blocks[0], TextBlock)
    if starts_with_text and leading and leading[0] in lexicon.INSTRUCTION_VERBS:
        yield Violation("AI-06", i, f"imperative investment instruction {leading[0]!r}")
    for lead in lexicon.IMPERATIVE_LEADS:
        for verb in lexicon.INSTRUCTION_VERBS:
            if lexicon.contains_phrase(lowered, f"{lead} {verb}"):
                yield Violation("AI-06", i, f"investment instruction {lead + ' ' + verb!r}")
    for name in disallowed_products:
        if name and name.lower() in lowered:
            yield Violation("AI-06", i, "mentions a product outside the user's portfolio")


def validate_draft(
    draft: Draft,
    index: ReceiptIndex,
    disallowed_products: Iterable[str] = (),
) -> list[Violation]:
    """Run AI-01, AI-02, AI-04, AI-05 and AI-06 on every sentence.

    `disallowed_products` lists names the model may not mention: products not held in
    the portfolio and not named by the user in this request.
    """
    banned_names = tuple(disallowed_products)
    out: list[Violation] = []
    for i, sentence in enumerate(draft.sentences):
        out.extend(_check_digits(i, sentence))
        resolved, ref_errors = _resolve_refs(i, sentence, index)
        out.extend(ref_errors)
        out.extend(_check_direction(i, sentence, resolved))
        out.extend(_check_causal(i, sentence, resolved))
        out.extend(_check_perimeter(i, sentence, banned_names))
    return out
