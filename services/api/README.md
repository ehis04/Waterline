# waterline-api

FastAPI backend service for Waterline.

## Persistence

Without `DATABASE_URL` the API serves the synthetic data pack in `data/synthetic/`.
With it set, portfolios and ledger events are read from Postgres. Any
`postgresql://`, `postgres://` or `postgresql+asyncpg://` URL is accepted and mapped
to the psycopg 3 driver.

From the repository root:

```bash
docker compose -f infra/compose/docker-compose.yml up -d postgres
export DATABASE_URL=postgresql://waterline:waterline_dev@localhost:5432/waterline
uv run alembic -c services/api/alembic.ini upgrade head
(cd services/api && uv run python -m app.db.seed)   # loads the synthetic portfolios
```

Ledger events are bitemporal (ADR-005): an amendment inserts a new row with the same
`event_id` and a later `recorded_at`, and reads use the latest recorded version.
Migrations follow AGENTS.md: one per PR, expand/contract, never edit an applied one.

`TEST_DATABASE_URL` enables `tests/test_db_persistence.py`; it drops and recreates the
`public` schema of that database, so point it at a throwaway database only.
