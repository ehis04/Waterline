# waterline-ai

Numeric Binding Protocol (spec §14.3) for AI-written summaries.

A model never emits a digit that reaches the user. It returns sentences made of
`text` blocks and `ref` blocks; each ref points at a field of a calculation receipt
produced or read in the same request (`<receipt_id>:result.var`). This package:

- parses and validates drafts against the `risk_brief.v1` schema (`schema.py`);
- enforces rules AI-01 to AI-06 with machine-readable violations (`validators.py`);
- renders refs deterministically from receipt values (`renderer.py`);
- runs draft → validate → one repair → template fallback (`pipeline.py`) and
  records an AI receipt (prompt hash, model id, validator results, fallback used);
- classifies advice-seeking requests and answers with the fixed redirect (`perimeter.py`);
- keeps prompts and templates versioned and hashed (`prompts/`, `registry.py`).

No model provider is wired in: callers pass a `Drafter` (any callable returning
the draft JSON). Provider choice is still an open decision (spec §14.5).

The web formatter must stay in step with `renderer.py` so text and cards match (AI-03).
