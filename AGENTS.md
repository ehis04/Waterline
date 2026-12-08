# AGENTS.md

Source of truth for coding-agent instructions in this repo. Read it at the start of every session; it overrides default habits. If it conflicts with a task request, ask before acting. Update it when conventions change, and don't put guidance in tool-specific files (`CLAUDE.md` only imports this one).

## Project

Waterline: an open-core portfolio risk workbench for ETF investors (look-through, overlap, VaR/ES, stress tests), where every number carries a verifiable receipt.
Stack: Python ≥3.12 (CI runs 3.12), uv workspace, FastAPI, SQLAlchemy + Alembic, PostgreSQL 16, Procrastinate, NumPy/SciPy, pytest + Hypothesis · TypeScript 5 (strict), Next.js 16, React 19, Tailwind CSS 4, Jest + Testing Library, Playwright + axe-core, pnpm.

## Commands

Run from the repo root.

| Task | Command |
|---|---|
| Install | `uv sync` · `pnpm install` |
| Dev servers | `docker compose -f infra/compose/docker-compose.yml up postgres api` (:8000; uvicorn isn't in the uv env) · `pnpm -C apps/web dev` (:3000) |
| Python lint + format | `uv run ruff check --fix <files> && uv run ruff format <files>` (changed files only: the tree has existing findings) |
| Python typecheck | `pyright --pythonpath .venv/bin/python <paths>` |
| Python test one file / case | `uv run pytest packages/risk_core/tests/test_x.py` · `uv run pytest path/test_x.py::test_name` |
| Python full suite | `uv run pytest` (offline; DB tests skip unless `TEST_DATABASE_URL` is set) |
| Web lint / typecheck | `pnpm -C apps/web lint` · `pnpm -C apps/web exec tsc --noEmit` |
| Web test one file | `pnpm -C apps/web test src/__tests__/XRayPage.test.tsx` |
| Web full suite / e2e | `pnpm -C apps/web test` · `pnpm -C apps/web build && pnpm -C apps/web e2e` |
| Migrations | `uv run alembic -c services/api/alembic.ini upgrade head` · `... check` (models match migrations) |
| Synthetic data | `uv run python scripts/verify_synthetic_manifest.py` |

- `pyproject.toml` already adds `-q` to pytest; add `-x` while iterating, `--lf` to rerun failures.
- Use `pnpm -C apps/web …`, not `cd` into the app. Use `tsc --noEmit`, never a bare `tsc` that writes output.
- If a command here is wrong or missing, say so in your final report rather than guessing silently.

## Project structure

```text
packages/risk_core/     pure numerical library: no DB, HTTP, filesystem or AI imports
packages/dag/           content-addressed computation DAG + receipts
packages/lookthrough/   ETF look-through, entity resolution, overlap
packages/data_adapters/ provider adapters + licence checks (default deny)
services/api/           FastAPI app: app/routes/ per bounded context, app/db/ models, migrations/
services/worker/        background jobs (Procrastinate)
apps/web/               Next.js app; components in src/components/, tokens in src/tokens.ts
cli/prl/                verify / replay / seed CLI
data/synthetic/         the only data allowed in tests, fixtures and screenshots
docs/adr/ docs/methods/ decisions and versioned method notes
```

Tests live beside each package in `<package>/tests/`. Nested guides: `apps/web/AGENTS.md`, `services/api/AGENTS.md`.

**The product spec is private and is not in this repo** (it's gitignored). When a task cites a spec section (§n) or ticket (e.g. `WEB-005`), work from the section you're given or read only that section from the local copy; list headings with `rg -n "^#{1,3} "` first, never read it whole. Never commit the spec, a trimmed copy, or business details from it (pricing, names, plans) into code, docs, commits or PRs.

## Code style

- Follow existing patterns in neighbouring files before inventing new ones.
- Python: full type hints, ruff and pyright clean on changed files. No `except: pass` or `except Exception: return 0`; raise typed errors or return typed warnings (`Result`/`Warning` in risk_core).
- TypeScript: `strict`; no `any` without a comment saying why. Use the design-system Tailwind classes, never arbitrary values like `bg-[#…]` (see `docs/design-system.md`).
- Small pure functions, no global state. Comments explain *why*. No commented-out code; no TODO without a ticket ID.
- UK/Irish English in docs and UI copy (behaviour, colour, vectorised).
- Every interactive UI element is keyboard-reachable and has an accessible name.

**Financial correctness**
- Money and quantities: `Decimal` / `NUMERIC`, never float. Convert to float64 arrays only inside analytics.
- Ratios as decimals (`0.05` = 5%); bp only in the UI. Every money value carries an ISO currency.
- Instruments are identified by ISIN (+ MIC for listings), never by ticker alone (ADR-006).
- Missing data stays missing: never fill with zero, never interpolate returns. Report coverage.
- The quantile/ES convention is fixed (ADR-007). Don't change it without a new ADR.
- Every new metric ships with a hand-checked fixture and a property test.

**Architecture**
- All results go through the DAG and produce a receipt. Don't compute numbers outside it (ADR-004).
- Explanation/text-generation code never produces numbers; it emits references bound to receipt fields.
- API changes: update the OpenAPI contract and its consumers in the same PR.
- DB changes: one Alembic migration per PR, expand/contract, never edit an applied migration (ADR-008).

## Testing

- Every behaviour change ships with a test. Bug fixes start with a failing test.
- Levels: unit + Hypothesis property tests for maths; API tests with `TestClient`; Jest component tests; Playwright for journeys and the axe audit.
- Tests run offline: mock network at the adapter boundary. Use `data/synthetic/` only.
- DB tests need `TEST_DATABASE_URL` pointing at a throwaway database (they drop the `public` schema).
- While iterating, run only the affected file. Before finishing, lint, typecheck and the full relevant suites must pass.
- Never delete, skip or weaken a failing test to make the suite pass.

## Git workflow

The hooks in `.githooks/` and the PR title check enforce this; enable them once per clone with `bash scripts/setup-repo.sh`.

1. Branch per ticket from up-to-date `main`: `<type>/<ticket-id>-<short-name>`, e.g. `feat/web-006-holdings-export`, `fix/core-007-var-sign`. Ticket IDs are the spec ticket IDs lowercased; with no ticket, open a GitHub issue (`create-issue`) and use `issue-<n>`. Never commit to `main`.
2. Commits: `<type>(<optional scope>): <past-tense summary>`. Lowercase, no full stop, at most 72 characters. The summary starts with a past-tense verb.
   Types: `feat` `fix` `chore` `refactor` `test` `docs` `perf` `build` `ci` `style` `revert`.
   e.g. `feat: implemented fund overlap matrix`, `fix: fixed var sign error on negative returns`, `refactor(dag): extracted receipt hashing into module`
3. Optional body after a blank line: *why*, wrapped at 72. One logical change per commit; never mix a refactor with a feature.
4. Before committing: `git status -s` and `git diff --stat`; stage files by name (no `git add -A` unless every change is intended).
5. PR title uses the same format (it becomes the squash commit on `main`). PR body follows `.github/pull_request_template.md`: summary, why, how it was tested, risks. Nothing else.
6. Commits use the repository owner's identity. Don't change `git config user.name` / `user.email`.

**Authorship (non-negotiable).** Never reference an AI, agent, model or tool as an author anywhere: no `Co-authored-by:` trailers, no "Generated with …" lines, no session links, no robot emoji, no `noreply@anthropic.com` or similar, and no mention of Claude, ChatGPT, Copilot, Cursor, "AI", "agent" or "assistant" as an author in commits, PR titles or bodies, issues, reviews, code comments, docstrings, changelogs or file headers. AI *as a product feature* is fine (`feat: implemented import mapping assistant`).

## Boundaries

**Always:** run lint, typecheck and tests before calling a task done · use synthetic data and placeholders (`user@example.com`).

**Ask first:** pushing a branch or opening a PR · merging · adding a dependency (state the reason in the commit body) · any DB schema change · changes to auth, tenancy or `services/api/app/security.py` · a new external data source (needs a `data_licences` entry and an ADR) · anything in `infra/` or `.github/workflows/` · refactors touching more than ~5 files.

**Never:** commit secrets, `.env`, signing keys, real portfolio files, provider data or the spec · log holdings, values, emails or tokens · force-push, rewrite shared history, or amend commits you didn't create · push to `main` · skip hooks with `--no-verify` · disable a lint rule or test to make it pass.

## When unsure

| Situation | Do this |
|---|---|
| Requirement is ambiguous | Ask one specific question before writing code |
| Money, tax, licensing, security or anything irreversible | Ask; don't guess |
| Existing code contradicts this file | Follow this file and point out the conflict |
| A fix needs a new dependency | Propose it with the reason; don't install it |
| Task is bigger than expected | Stop, summarise a plan, wait for approval |
| Same approach failed 3 times | Stop, summarise what you tried and saw, and ask |

## Working efficiently

- Search (`rg -n`, `rg -l`) before opening files and read only the lines you need. Don't re-read a file you just wrote.
- Never open `node_modules/`, `.venv/`, `.next/`, build output, lockfiles or `data/` contents; for data files use `head -n 5` and `wc -l`.
- Keep output small: `tail -n 40`, grep logs for `error|fail`, `git diff --stat` before a targeted diff. Never print whole JSON payloads or DataFrames.
- Make targeted edits; don't reformat files you didn't otherwise change.
- For tasks touching more than 3 files, write a 3–6 line plan first. One task per session; don't spawn sub-agents unless asked.
- Final report: files changed, checks run with results, anything left undone or uncertain. No full files or diffs.

## Definition of done

- [ ] Tests added/updated and passing; hand-checked fixtures for any new maths
- [ ] Lint and type checks pass on changed files
- [ ] No unrelated changes in the diff
- [ ] Docs, ADR or `docs/methods/` updated if behaviour, API or conventions changed
- [ ] Commits and PR follow the Git workflow, with no tool attribution anywhere

## More detail

- Procedures (skills, in `.agents/skills/`; `.claude/skills` and `.github/skills` link there): `create-issue`, `ship-change`, `code-review`, `write-tests`, `ui-implementation`
- Design system: `docs/design-system.md`
- Nested guides: `apps/web/AGENTS.md`, `services/api/AGENTS.md`
