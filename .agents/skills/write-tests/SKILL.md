---
name: write-tests
description: Write or improve automated tests (unit, property, API, component, e2e, regression) for Waterline. Use when adding or changing behaviour or a metric, fixing a bug, when coverage of a module is thin, or when the user asks for tests.
---

# Write tests

A good test fails when the code is wrong, passes when it's right, and tells the reader what behaviour is expected. Commands are in AGENTS.md.

## 1. Decide what to test

- **New behaviour:** the main path, each meaningful branch, boundaries (empty portfolio, one holding, many, max), invalid input (missing ISIN, unknown currency, NaN), and failure of each dependency (adapter, DB).
- **New metric or maths:** a **hand-checked fixture** (inputs small enough to verify on paper or in a spreadsheet, expected values written as `Decimal` or exact floats with a stated tolerance) **and** a Hypothesis **property test** for its invariants (ES ≥ VaR, HHI in [1/N, 1], Euler contributions sum to the total, look-through weights sum to 1 with residuals).
- **Bug fix:** write the regression test **first**, run it, and confirm it fails for the reason in the ticket. Then fix and confirm it passes.
- **Refactor:** add characterisation tests *before* refactoring if coverage is thin, then don't change them during the refactor.
- Don't test framework internals, private helpers directly, or trivial getters.

## 2. Pick the level

| What | Level | Where |
|---|---|---|
| Maths, accounting, look-through, DAG hashing | Unit + property (Hypothesis) | `packages/<pkg>/tests/` |
| API route | Integration with `TestClient` | `services/api/tests/` |
| DB persistence | Integration against a throwaway Postgres (`TEST_DATABASE_URL`) | `services/api/tests/test_db_persistence.py` |
| CLI | Unit via the CLI entry point | `cli/prl/tests/` |
| UI component or page | Jest + Testing Library, query by role/label | `apps/web/src/__tests__/` |
| Critical journey, accessibility | Playwright + axe-core (a few only) | `apps/web/e2e/` |

## 3. Write it

- **Copy the nearest existing test file's** structure, fixtures and helpers. Don't invent a new style.
- **Name tests after behaviour:** `test_es_never_below_var`, not `test_metrics_2`.
- **Arrange / Act / Assert**, one behaviour per test.
- **Money:** compare `Decimal` values exactly; use a stated tolerance only for float analytics.
- **Mock at boundaries only** (provider adapters, clock, randomness). Don't mock the code under test.
- **Deterministic and offline:** seed randomness (Monte Carlo included), freeze time, no network, no sleeping; tests pass in any order.
- **Synthetic data only:** use `data/synthetic/` portfolios and fictional ISINs; never real holdings.
- Assert on behaviour (return values, HTTP status and body, rendered text, DB state), not on log text or snapshots.

Example shapes (from this repo):
```python
@settings(max_examples=50)
@given(
    st.lists(st.floats(min_value=-0.5, max_value=0.5, allow_nan=False, allow_infinity=False),
             min_size=20, max_size=200),
    st.floats(min_value=0.90, max_value=0.99),
)
def test_var_es_monotonicity_property(raw_losses, alpha):
    res = calculate_historical_var_es(raw_losses, alpha=alpha)
    if res.is_ok:
        var, es = res.value
        assert es >= var - 1e-9


def test_get_portfolio_detail():
    res = client.get("/v1/portfolios/overlapping_etfs")

    assert res.status_code == 200
    assert res.json()["base_currency"] == "EUR"
```

## 4. Check the test is real

- Run the new test alone and confirm it passes.
- **Sabotage check:** briefly break the code under test (flip a sign, drop a residual bucket) and confirm the test fails, then revert. A test that still passes tests nothing.
- Run the affected test file (or package) and confirm nothing else broke.

## Rules

- Never weaken, skip or delete an existing test to make a change pass. If a test looks wrong, say why and ask.
- Commit tests with the change they cover; use `test:` only for test-only additions.
