"""Word lists used by the validators. Versioned with the prompts (spec §14.7)."""

import re
from typing import Final

LEXICON_VERSION: Final = "1.0.0"

_UNITS = (
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
    "fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy "
    "eighty ninety hundred thousand million billion trillion dozen"
)

# AI-01: quantities must arrive as refs, never as words.
NUMBER_WORDS: Final = frozenset(_UNITS.split()) | frozenset(
    {
        "half",
        "halves",
        "halved",
        "double",
        "doubled",
        "twice",
        "triple",
        "tripled",
        "thrice",
        "percent",
        "percentage",
        "quarter",
        "quarters",
        "third",
        "thirds",
        "fifth",
        "fifths",
        "tenth",
        "tenths",
        "hundredth",
        "hundredths",
    }
)

# AI-04: directional words need a delta ref or a from/to pair in the same sentence.
UP_WORDS: Final = frozenset(
    {
        "rose",
        "risen",
        "rise",
        "rises",
        "increased",
        "increase",
        "increases",
        "higher",
        "more",
        "grew",
        "grown",
        "gained",
        "climbed",
    }
)
DOWN_WORDS: Final = frozenset(
    {
        "fell",
        "fallen",
        "fall",
        "falls",
        "decreased",
        "decrease",
        "decreases",
        "lower",
        "less",
        "shrank",
        "dropped",
        "declined",
        "reduced",
    }
)

# AI-05: causal connectives and the accounting language the renderer substitutes.
CAUSAL_REWRITES: Final[dict[str, str]] = {
    "driven by": "attributed to",
    "due to": "attributed to",
    "caused by": "attributed to",
    "because of": "attributed to",
    "thanks to": "attributed to",
    "came from": "came from",
    "was attributed to": "was attributed to",
}
# Connectives with no safe accounting rewrite; rejected even with an attribution ref.
CAUSAL_UNREWRITABLE: Final = frozenset({"because", "caused", "causes", "causing", "led to"})

# AI-06 / UX-13 banned phrases (spec §4.2.3), matched as whole words, case-insensitive.
BANNED_PHRASES: Final = (
    "you should",
    "we recommend",
    "safe",
    "guaranteed",
    "risk-free",
    "risk free",
    "will lose",
    "best investment",
    "people like you",
    "optimal for you",
    "ai-verified",
    "should",
    "consider",
    "you must",
    "we suggest",
    "i suggest",
    "i recommend",
)
# Investment instructions; banned in imperative position ("Sell your ...", "you could buy").
INSTRUCTION_VERBS: Final = frozenset(
    {
        "buy",
        "sell",
        "hold",
        "rebalance",
        "switch",
        "invest",
        "divest",
        "trim",
        "reduce",
        "increase",
        "add",
        "dump",
    }
)

IMPERATIVE_LEADS: Final = (
    "you could",
    "you might",
    "you may want to",
    "it is time to",
    "time to",
    "try to",
    "make sure to",
    "be sure to",
    "go ahead and",
    "please",
)

WORD_RE: Final = re.compile(r"[a-z]+(?:-[a-z]+)*")


def words(text: str) -> list[str]:
    return WORD_RE.findall(text.lower())


def contains_phrase(text: str, phrase: str) -> bool:
    return re.search(rf"(?<![a-z-]){re.escape(phrase)}(?![a-z-])", text.lower()) is not None
