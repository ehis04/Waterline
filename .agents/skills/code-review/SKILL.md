---
name: code-review
description: Review a pull request or local diff for correctness, financial accuracy, security, tests and maintainability, then post the review to GitHub. Use after a PR is opened, when the user asks to review a PR or branch, or before merging.
# Run in a separate context so the review isn't biased by the
# session that wrote the code. Tools that don't support it ignore it.
context: fork
---

# Code review

Find the problems that matter, explain them well enough to fix, and say plainly when a change is good. Two real findings beat fifteen nits.

## 1. Gather context

- `gh pr view <n> --json title,body,headRefOid,files,closingIssuesReferences`
- The ticket or linked issue (`gh issue view <issue>`). Its acceptance criteria are what you review against. If it cites a spec section, read only that section.
- `gh pr diff <n>` (local branch: `git diff main...HEAD`)
- Read each changed file **in full**, plus the callers of any changed function.
- `gh pr checks <n>`: note failing CI or PR title checks.

## 2. Review in priority order

1. **Does it meet the ticket?** Go through each acceptance criterion.
2. **Financial correctness:**
   - Money and quantities are `Decimal` / `NUMERIC`; float64 only inside analytics. Every money value has an ISO currency.
   - Ratios are decimals (bp only in the UI). Instruments keyed by ISIN (+ MIC), never ticker alone.
   - Missing data stays missing: no zero-fill, no interpolated returns, coverage reported.
   - The quantile/ES convention (ADR-007) is unchanged unless the PR adds an ADR.
   - FX, splits, distributions, timezones and bitemporal reads (latest `recorded_at`, ADR-005) are handled.
3. **Architecture:** `risk_core` imports no DB, HTTP, filesystem or AI packages. Every number goes through the DAG and has a receipt. Text generation never invents numbers; it binds to receipt fields. API changes update the contract and the web consumers. At most one Alembic migration, expand/contract, no edited applied migration.
4. **Correctness:** edge cases (empty portfolio, single holding, zero weights, very large values, NaN/inf), error handling, async races, off-by-one, ignored `Result` values.
5. **Security and data:** tenant isolation on new endpoints (`app/security.py`), input sanitisation, secrets, holdings/values/emails/tokens in logs, CORS, new data sources without a licence entry and ADR, spec text or business details leaking into the public repo.
6. **Tests:** new behaviour tested? New maths has a hand-checked fixture *and* a Hypothesis property test? Would the tests fail if the code were wrong? Bug fixes come with a regression test? Tests use `data/synthetic/` and run offline?
7. **Frontend:** design tokens, not raw hex; keyboard access, accessible names, contrast; loading, error and empty states; numbers shown with their receipt chip where the screen has one.
8. **Design and performance:** follows AGENTS.md patterns, no duplicated utility, accurate names, no dead code; no N+1 queries or unbounded loops where they plausibly matter.

Skip anything ruff, eslint or the formatter already enforces.

## 3. Verify before reporting

Confirm every finding by reading the code or running a test (`uv run pytest <file>`, `pnpm -C apps/web test <file>`). If you can't confirm it, phrase it as a question. Never present speculation as a defect.

## 4. Write findings

Each finding gets:
- a **severity**: `blocking` (a bug, wrong number, security or data-loss risk, or new behaviour without a test), `suggestion`, or `nit` (at most 3 per review)
- a **location**: `path:line`
- **what's wrong and why it matters**, with a concrete scenario
- a **suggested fix** (with code if short)

Example (illustrative):
> **blocking**: `packages/lookthrough/src/lookthrough/overlap.py:88`
> `weighted_overlap` divides by the fund's covered weight, so a fund with no disclosed holdings raises `ZeroDivisionError` and `/v1/public/overlap` returns a 500. Return a typed coverage warning instead, and add a fixture plus a property test for zero coverage.

Summary:
```markdown
## Review summary
<1-2 sentences: overall assessment and whether it's ready to merge>

**Blocking:** <n> · **Suggestions:** <n> · **Nits:** <n>

### What's good
- <specific things done well; leave out if nothing genuine>
```

## 5. Post to GitHub

Post everything as **one** review with inline comments:

```bash
# /tmp/review.json
{
  "commit_id": "<headRefOid>",
  "event": "COMMENT",
  "body": "<summary markdown>",
  "comments": [
    { "path": "packages/risk_core/src/risk_core/metrics.py", "line": 88, "side": "RIGHT", "body": "**blocking**: ..." }
  ]
}

gh api repos/ehis04/Waterline/pulls/<n>/reviews --method POST --input /tmp/review.json
```

- `line` must appear in the diff (RIGHT side). Findings on unchanged lines go in the summary body.
- Use `event: "COMMENT"`. GitHub doesn't let a PR's author approve or request changes on their own PR; on someone else's PR, use `APPROVE` or `REQUEST_CHANGES` only after the user confirms.

## Rules

- If nothing is blocking, say so plainly. Don't invent findings.
- Report; don't push fixes during the review. Fixes happen in phase 5 of `ship-change`.
- Comment on the code, not the author. Be direct and specific.
- No tool attribution in the review text.
