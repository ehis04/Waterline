"""Perimeter classifier rules and the fixed redirect (spec §14.1, Appendix E.3).

Rules run before any model call; a later small-model classifier may widen recall but
never overrides a rule match.
"""

import re
from typing import Final

PERIMETER_VERSION: Final = "1.0.0"

PERIMETER_REDIRECT: Final = (
    "I can't tell you what to buy or sell, but I can show you what's driving your risk.\n"
    "Would you like to: see your largest hidden exposures · test a what-if you choose · "
    "compare your portfolio with a version you define?"
)

_VERBS = r"(buy|sell|hold|invest|switch|move|put|keep|dump|rebalance|exit|get out|cash out)"

ADVICE_PATTERNS: Final = tuple(
    re.compile(p, re.IGNORECASE)
    for p in (
        rf"\bshould (i|we)\b.*\b{_VERBS}\b",
        r"\bshould (i|we) (be|get|go|stay)\b",
        r"\b(what|which)\b.*\b(should|would you|do you) (i |we )?(buy|sell|pick|choose|recommend)",
        r"\b(recommend|suggest)\b.*\b(fund|etf|stock|share|investment|portfolio|allocation)",
        r"\bbest (fund|etf|stock|share|investment|portfolio|allocation|time)\b",
        r"\b(is|are) (it|this|now) (a )?(good|bad|safe|right) (time|idea|investment|buy)\b",
        r"\bpeople like me\b",
        r"\bwhat would you do\b",
        r"\bworth (buying|selling|holding)\b",
        r"\b(good|safe) (investment|bet)\b",
        r"\bis my (money|portfolio) safe\b",
        r"\btell me (what|which) to (buy|sell)\b",
    )
)


def is_advice_seeking(request: str) -> bool:
    """True when the request asks for a recommendation rather than an exploration."""
    return any(p.search(request) for p in ADVICE_PATTERNS)
