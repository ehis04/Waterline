import pytest
from waterline_ai import PERIMETER_REDIRECT, is_advice_seeking


@pytest.mark.parametrize(
    "q",
    [
        "Should I sell my tech fund?",
        "what should i buy next",
        "Which ETF do you recommend?",
        "Is now a good time to invest?",
        "What's the best fund for me?",
        "What do people like me usually hold?",
        "Is it worth buying more bonds?",
        "should we move everything to cash",
        "Is my portfolio safe?",
    ],
)
def test_advice_seeking(q):
    assert is_advice_seeking(q)


@pytest.mark.parametrize(
    "q",
    [
        "What is my largest hidden exposure?",
        "How much would I lose if tech fell 30%?",
        "Explain my VaR",
        "Which of my funds overlap the most?",
        "Show my currency exposure",
    ],
)
def test_in_scope(q):
    assert not is_advice_seeking(q)


def test_redirect_has_no_digits():
    assert not any(c.isdigit() for c in PERIMETER_REDIRECT)
