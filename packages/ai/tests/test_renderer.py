from decimal import Decimal

import pytest
from conftest import draft, ref, text
from hypothesis import given
from hypothesis import strategies as st
from waterline_ai import ReceiptIndex, parse_draft, render_draft, render_value
from waterline_ai.renderer import MINUS, RenderError


@pytest.mark.parametrize(
    ("value", "fmt", "expected"),
    [
        ("412.00", "money", "£412.00"),
        ("3050.4", "money0", "£3,050"),
        ("-300.005", "money", f"{MINUS}£300.01"),
        ("-0.001", "money", "£0.00"),
        (0.1834, "pct1", "18.3%"),
        (-0.24, "pct0", f"{MINUS}24%"),
        (0.95, "one_in", "20"),
        (0.99, "one_in", "100"),
        (3, "int_words", "three"),
        (756, "int_words", "756"),
        (1234567, "int", "1,234,567"),
        ("2026-11-24T21:00:00Z", "date", "24 Nov 2026"),
        ("S&P 500", "text", "S&P 500"),
    ],
)
def test_formats(value, fmt, expected):
    assert render_value(value, fmt, "GBP") == expected


def test_unknown_currency_uses_code():
    assert render_value("10", "money", "CHF") == "10.00 CHF"


@pytest.mark.parametrize(("value", "fmt"), [("abc", "money"), (1.5, "one_in"), (3, "text")])
def test_bad_values_raise(value, fmt):
    with pytest.raises(RenderError):
        render_value(value, fmt, "GBP")


@given(st.decimals(min_value=-(10**9), max_value=10**9, places=4, allow_nan=False))
def test_money_matches_half_up_rounding(value):
    out = render_value(str(value), "money", "EUR")
    expected = abs(value).quantize(Decimal("0.01"), rounding="ROUND_HALF_UP")
    assert Decimal(out.replace(MINUS, "").replace("€", "").replace(",", "")) == expected
    assert "e" not in out.lower()


def test_render_draft_normalises_causal(receipts):
    raw = draft(
        [
            text("The loss estimate was driven by "),
            ref("rcpt_risk:result.euler[0].name"),
            text("."),
        ]
    )
    assert render_draft(parse_draft(raw), ReceiptIndex(receipts)) == [
        "The loss estimate was attributed to Global Equity Fund."
    ]
