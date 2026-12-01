import pytest
from conftest import draft, ref, text
from hypothesis import given
from hypothesis import strategies as st
from waterline_ai import ReceiptIndex, SchemaError, parse_draft, validate_draft


def rules(raw, receipts, **kw):
    return [v.rule for v in validate_draft(parse_draft(raw), ReceiptIndex(receipts), **kw)]


def test_spec_example_passes(receipts):
    raw = draft(
        [
            text("Looking inside your funds, your largest single company exposure is "),
            ref("rcpt_risk:result.top_entity.name"),
            text(" at "),
            ref("rcpt_risk:result.top_entity.weight", "pct1"),
            text(" of your portfolio, reached through "),
            ref("rcpt_risk:result.top_entity.route_count", "int_words"),
            text(" of your funds."),
        ]
    )
    assert rules(raw, receipts) == []


@pytest.mark.parametrize(
    "words",
    [
        "a loss of 412 pounds",
        "about half of it",
        "twice as large",
        "a third of value",
        "roughly twenty percent",
        "around 5%",
    ],
)
def test_ai01_rejects_numbers_in_text(receipts, words):
    assert "AI-01" in rules(draft([text(words)]), receipts)


@given(st.text(min_size=0, max_size=20), st.integers(min_value=0, max_value=10**6))
def test_ai01_any_digit_is_rejected(prefix, number):
    raw = draft([text(f"{prefix}{number}")])
    assert "AI-01" in rules(raw, {"r": {"result": {}}})


@pytest.mark.parametrize(
    "r",
    [
        "rcpt_other:result.var",
        "rcpt_risk:result.missing",
        "rcpt_risk:integrity.receipt_sha256",
        "rcpt_risk:portfolio_snapshot.id",
        "not a ref",
        "rcpt_risk:result.euler[9].name",
    ],
)
def test_ai02_rejects_unresolvable_or_private_refs(receipts, r):
    assert rules(draft([text("Value "), ref(r, "text")]), receipts) == ["AI-02"]


def test_ai02_requires_numeric_format_for_numbers(receipts):
    assert rules(draft([ref("rcpt_risk:result.var")]), receipts) == ["AI-02"]
    assert rules(draft([ref("rcpt_risk:result.top_entity.name", "money")]), receipts) == ["AI-02"]


def test_ai04_delta_sign_must_agree(receipts):
    fell = draft([text("Your loss estimate fell by "), ref("rcpt_risk:result.var_delta", "money")])
    rose = draft([text("Your loss estimate rose by "), ref("rcpt_risk:result.var_delta", "money")])
    assert rules(fell, receipts) == []
    assert rules(rose, receipts) == ["AI-04"]


def test_ai04_from_to_pair(receipts):
    def s(word):
        return draft(
            [
                text(f"The model loss estimate {word} from "),
                ref("rcpt_prev:result.var", "money"),
                text(" to "),
                ref("rcpt_risk:result.var", "money"),
            ]
        )

    assert rules(s("fell"), receipts) == []
    assert rules(s("rose"), receipts) == ["AI-04"]


def test_ai04_needs_backing_ref(receipts):
    assert rules(draft([text("Risk is higher than before.")]), receipts) == ["AI-04"]


def test_ai05_causal_needs_attribution(receipts):
    unbacked = draft([text("The loss is driven by "), ref("rcpt_risk:result.top_entity.name")])
    backed = draft(
        [
            text("Most of the risk came from "),
            ref("rcpt_risk:result.euler[0].name"),
            text(", at "),
            ref("rcpt_risk:result.euler[0].contribution", "pct0"),
        ]
    )
    assert rules(unbacked, receipts) == ["AI-05"]
    assert rules(backed, receipts) == []
    assert "AI-05" in rules(draft([text("This happened because markets moved.")]), receipts)


@pytest.mark.parametrize(
    "sentence",
    [
        "You should look at this.",
        "This fund is safe.",
        "Sell your tech fund.",
        "You could buy more bonds.",
        "We recommend a review.",
        "People like you often worry.",
    ],
)
def test_ai06_perimeter(receipts, sentence):
    assert "AI-06" in rules(draft([text(sentence)]), receipts)


def test_ai06_allows_descriptive_hold(receipts):
    assert rules(draft([text("The funds you hold overlap.")]), receipts) == []


def test_ai06_products_outside_portfolio(receipts):
    raw = draft([text("Unlike Acme World Fund, this portfolio is diversified.")])
    assert rules(raw, receipts, disallowed_products=["Acme World Fund"]) == ["AI-06"]


@pytest.mark.parametrize(
    "raw",
    [
        None,
        {"sentences": []},
        {"statement_type": "ai_summary", "sentences": []},
        {"statement_type": "ai_summary", "sentences": [{"blocks": [{"t": "img", "v": "x"}]}]},
        {
            "statement_type": "ai_summary",
            "sentences": [{"blocks": [{"t": "ref", "r": "a:b", "fmt": "raw"}]}],
        },
        {"insufficient": True},
    ],
)
def test_schema_rejects_malformed(raw):
    with pytest.raises(SchemaError):
        parse_draft(raw)


def test_schema_insufficient():
    d = parse_draft({"insufficient": True, "reason": "no receipts"})
    assert d.insufficient and d.sentences == ()
