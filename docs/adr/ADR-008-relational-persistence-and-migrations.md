# ADR-008: Relational Persistence and Migrations

## Status
Accepted

## Context
The API served portfolios from the synthetic JSON pack only. Real users need durable,
tenant-scoped storage, and ADR-005 requires bitemporal ledger records. The routes are
synchronous, and the queue chosen in ADR-003 already assumes Postgres.

## Decision
1. Postgres 16 is the system of record, accessed through SQLAlchemy 2 with the sync
   psycopg 3 driver; async drivers can be adopted later behind the same store interface.
2. Alembic owns the schema (`services/api/migrations`). One migration per PR,
   expand/contract, and applied migrations are never edited. CI runs `alembic check`
   so the ORM models cannot drift from the migrations.
3. Money and quantity columns are `NUMERIC(28, 10)`; currencies are three-letter ISO
   codes and instruments are keyed by ISIN, enforced with check constraints.
4. Ledger events are append-only versions keyed by (`portfolio_id`, `event_id`,
   `recorded_at`); reads take the latest recorded version of each event.
5. Routes depend on a `PortfolioStore` interface. `DATABASE_URL` selects Postgres;
   without it the synthetic pack is served, so tests and demos stay offline.

## Consequences
- Tenant ownership moves from a hard-coded map to the `portfolios.tenant_id` column.
- Persistence tests need a disposable Postgres (`TEST_DATABASE_URL`) and run in a
  dedicated CI job; the default suite skips them.
- Market prices are still synthetic; the last trade price stands in for a quote until
  a licensed market data adapter lands.
