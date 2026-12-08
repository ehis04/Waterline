# Backend (services/api/)

Applies to everything under `services/api/`. The root AGENTS.md still applies; this file adds backend specifics.

## Commands (run from repo root)

| Task | Command |
|---|---|
| Dev server | `docker compose -f infra/compose/docker-compose.yml up postgres api` (http://localhost:8000/docs) |
| Test one file | `uv run pytest services/api/tests/test_portfolio_routes.py` |
| Persistence tests | `TEST_DATABASE_URL=postgresql://… uv run pytest services/api/tests/test_db_persistence.py` (throwaway DB only: it drops `public`) |
| New migration | `uv run alembic -c services/api/alembic.ini revision --autogenerate -m "<msg>"`, then review the file by hand |
| Apply / check migrations | `uv run alembic -c services/api/alembic.ini upgrade head` · `... check` |
| Seed synthetic portfolios | `(cd services/api && uv run python -m app.db.seed)` |

## Layout

- `app/routes/`: one module per bounded context (`portfolio`, `analytics`, `receipts`, `public_overlap`, `demo`, `health`). Routes validate input and delegate; no maths in routes.
- `app/store.py`: storage backends (synthetic JSON pack by default, Postgres when `DATABASE_URL` is set). Only stores and `app/db/` touch the database.
- `app/contracts.py`: Pydantic request/response models and the error contract. Never return ORM objects or raw dicts of floats.
- `app/security.py`: tenant resolution and ownership checks, CSV-injection guards. `app/logging_utils.py`: redacting logger.
- Analytics come from `risk_core` / `lookthrough` through the DAG and return a receipt hash with every figure.

## Conventions

- Money in responses is `Decimal` serialised as a string, with an ISO currency next to it.
- Every route that reads or writes a portfolio checks tenant ownership (`verify_tenant_owns`); add a test for the cross-tenant case.
- Errors: raise `HTTPException` with the contract's error shape; the handlers in `app/main.py` format them. Don't leak stack traces or holdings in messages.
- Log through `logging_utils`; log identifiers, never holdings, values, emails or tokens.
- Ledger events are bitemporal (ADR-005): amendments insert a new row; never update or delete history.
- No queries inside loops (N+1); batch reads and writes.

## Ask first

- Any migration, and especially one that drops or renames a column or table.
- Changes to `app/security.py`, tenancy, CORS or the error contract.
