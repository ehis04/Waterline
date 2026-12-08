# Contributing Guide

## Setup

Once per clone, enable the git hooks (and the skill folder links):

```bash
bash scripts/setup-repo.sh
```

The hooks check commit messages, block attribution lines and secrets-like files, and stop pushes to `main` or from badly named branches. Never bypass them with `--no-verify`.

## Branches

One branch per ticket, named `<type>/<ticket-id>-<short-name>`, e.g. `feat/web-006-holdings-export`. Open a pull request into `main`; never push to `main` directly.

## Commit Message Format

Commit subjects and pull request titles follow `<type>(<optional scope>): <past-tense summary>`, e.g. `feat: implemented fund overlap matrix`.

Permitted types: `feat`, `fix`, `chore`, `refactor`, `test`, `docs`, `perf`, `build`, `ci`, `style`, `revert`.
Subjects are lowercase, at most 72 characters, start with a past-tense verb and have no trailing full stop. `scripts/check-subject.sh` holds these rules; the commit hook and the PR title check both run it.

## Pull Requests

Use the template: summary, why, how it was tested, risks. Use synthetic data from `data/synthetic/` in tests and screenshots, never real portfolios.

See `AGENTS.md` for the full working rules, commands and coding conventions.
