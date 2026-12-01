from typing import Any

import pytest


@pytest.fixture
def receipts() -> dict[str, dict[str, Any]]:
    return {
        "rcpt_risk": {
            "run_type": "historical_var",
            "base_currency": "GBP",
            "as_of": "2026-11-24T21:00:00Z",
            "result": {
                "var": "412.00",
                "es": "590.40",
                "confidence": 0.95,
                "window_days": 756,
                "top_entity": {"name": "S&P 500 Tracker", "weight": 0.1834, "route_count": 3},
                "var_delta": "-35.10",
                "euler": [{"name": "Global Equity Fund", "contribution": 0.62}],
            },
            "coverage": {"priced_weight": 0.92},
            "integrity": {"receipt_sha256": "abc"},
            "portfolio_snapshot": {"id": "snap_1"},
        },
        "rcpt_prev": {
            "run_type": "historical_var",
            "base_currency": "GBP",
            "result": {"var": "447.10", "es": "600.00", "confidence": 0.95},
            "coverage": {"priced_weight": 1.0},
        },
    }


def text(v: str) -> dict[str, str]:
    return {"t": "text", "v": v}


def ref(r: str, fmt: str | None = None) -> dict[str, str]:
    out = {"t": "ref", "r": r}
    if fmt:
        out["fmt"] = fmt
    return out


def draft(*sentences: list[dict[str, str]]) -> dict[str, Any]:
    return {"statement_type": "ai_summary", "sentences": [{"blocks": s} for s in sentences]}
