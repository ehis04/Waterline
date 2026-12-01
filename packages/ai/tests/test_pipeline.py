from conftest import draft, ref, text
from waterline_ai import explain
from waterline_ai.pipeline import DrafterError, DraftReply, DraftRequest
from waterline_ai.registry import load_prompt

GOOD = draft(
    [
        text("This model expects a loss bigger than "),
        ref("rcpt_risk:result.var", "money"),
        text(" on a bad day."),
    ],
    [
        text("This covers "),
        ref("rcpt_risk:coverage.priced_weight", "pct0"),
        text(" of your portfolio."),
    ],
)
BAD = draft([text("You will lose 400 pounds.")])


class Scripted:
    def __init__(self, *replies):
        self.replies = list(replies)
        self.requests: list[DraftRequest] = []

    def __call__(self, request):
        self.requests.append(request)
        nxt = self.replies.pop(0)
        if isinstance(nxt, Exception):
            raise nxt
        return DraftReply(nxt, "test-model", 100, 20)


def test_first_draft_accepted(receipts):
    drafter = Scripted(GOOD)
    res = explain(drafter, receipts)
    assert res.statement_type == "ai_summary"
    assert res.sentences == [
        "This model expects a loss bigger than £412.00 on a bad day.",
        "This covers 92% of your portfolio.",
    ]
    assert res.ai_receipt["receipt_ids"] == ["rcpt_risk"]
    assert res.ai_receipt["prompt_sha256"] == load_prompt("risk_brief.v1").sha256
    assert len(drafter.requests) == 1


def test_model_sees_signs_not_values(receipts):
    drafter = Scripted(GOOD)
    explain(drafter, receipts)
    fields = drafter.requests[0].fields["rcpt_risk"]["fields"]
    var = next(f for f in fields if f["path"] == "result.var")
    assert var == {"path": "result.var", "kind": "number", "sign": "positive"}
    assert not any(f["path"].startswith(("integrity", "portfolio_snapshot")) for f in fields)


def test_repair_then_accept(receipts):
    drafter = Scripted(BAD, GOOD)
    res = explain(drafter, receipts)
    assert res.statement_type == "ai_summary"
    rules = {e["rule"] for e in drafter.requests[1].repair_errors}
    assert {"AI-01", "AI-06"} <= rules


def test_two_failures_fall_back_to_template(receipts):
    res = explain(Scripted(BAD, BAD), {"rcpt_risk": receipts["rcpt_risk"]})
    assert res.fallback_used
    assert res.sentences[0] == (
        "On about 1 in 20 trading days, this model expects a loss bigger than £412.00."
    )
    assert "Based on 92% of your portfolio" in res.sentences[-1]
    assert res.ai_receipt["attempts"][0]["violations"]["AI-01"] >= 1
    assert "message" not in str(res.ai_receipt)


def test_second_attempt_drops_only_bad_sentences(receipts):
    mixed = draft(GOOD["sentences"][0]["blocks"], [text("About half is in tech.")])
    res = explain(Scripted(mixed, mixed), receipts)
    assert res.statement_type == "ai_summary"
    assert len(res.sentences) == 1
    assert res.ai_receipt["dropped_sentences"] == 1


def test_provider_error_and_insufficient_use_template(receipts):
    assert explain(Scripted(DrafterError("down")), receipts).fallback_used
    insufficient = {"insufficient": True, "reason": "no data"}
    assert explain(Scripted(insufficient), receipts).fallback_used


def test_schema_error_is_repaired(receipts):
    drafter = Scripted({"sentences": "nope"}, GOOD)
    assert explain(drafter, receipts).statement_type == "ai_summary"
    assert drafter.requests[1].repair_errors[0]["rule"] == "schema"


def test_generic_template_when_no_known_fields():
    res = explain(Scripted(BAD, BAD), {"r1": {"run_type": "x", "result": {}}})
    assert res.sentences == [
        "A written summary is not available for this result; the figures are on the cards."
    ]
