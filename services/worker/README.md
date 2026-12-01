# waterline-worker

Background jobs on Procrastinate, using the API's Postgres database (ADR-003).

```bash
DATABASE_URL=postgresql://... uv run python -m jobs   # applies the queue schema if missing, works all queues
```

Queues (spec §23): `analysis`, `research`, `ingestion`, `notifications`.

| Task | Queue | What it does |
|---|---|---|
| `analysis.run(portfolio_id, kind, params)` | analysis | Builds the portfolio snapshot, runs `historical_var` or `scenario` through the DAG catalog and stores the sealed receipt in `run_receipts` |

Run ids are derived from the snapshot, price dataset and parameters, so a job that is
delivered twice stores one receipt. Bad arguments fail without retry; connection errors
retry up to three times with backoff. Logs carry run ids only, never holdings or values.

Enqueue from Python:

```python
from jobs.queue import app
with app.open():
    app.tasks["analysis.run"].defer(portfolio_id="student_starter", kind="historical_var",
                                    params={"confidence": 0.95, "window_days": 250})
```
