---
name: ship-change
description: Take a change from ticket to a review-ready pull request (branch, commits, checks, push, PR, follow-up after review). Use when starting implementation work on a ticket or issue, when work is complete and checks pass, or when the user says "open a PR", "ship this" or "push this".
---

# Ship a change

AGENTS.md (Git workflow) sets the branch and commit format; the hooks and the PR title check enforce it. This skill is the procedure that applies them.

## Phase 1: Start

1. Know the ticket ID (a spec ticket such as `WEB-006`) or create an issue with `create-issue` and use `issue-<n>`.
2. Make sure hooks are on: `git config core.hooksPath` prints `.githooks` (otherwise `bash scripts/setup-repo.sh`).
3. Sync main: `git switch main && git pull --ff-only`
4. Branch: `git switch -c <type>/<ticket-id>-<short-name>`, e.g. `feat/web-006-holdings-export`, `fix/issue-31-var-sign`.
   For a GitHub issue you can link it instead: `gh issue develop <n> --name <branch> --checkout`.

## Phase 2: Commit as you go

- Commit at each coherent, working step. No single giant commit at the end, no "wip" commits.
- Stage by name or with `git add -p`. Check `git status -s` before every commit for `.env` files, `.next/`, `test-results/`, the spec, and large data files.
- Run the fast checks for the files you touched (ruff + pyright, or eslint + `tsc --noEmit`, and the affected tests) before each commit.
- Subjects are past tense (see AGENTS.md); add a body wrapped at 72 explaining *why*.

  | Good | Bad |
  |---|---|
  | `fix: fixed var sign error on negative returns` | `fixed stuff` |
  | `feat(lookthrough): implemented residual buckets` | `feat: Implement residual buckets.` |
  | `test: added property tests for look-through sums` | `chore: fixed var bug` (a product bug is `fix:`) |

## Phase 3: Verify before pushing

1. Run the full relevant checks from AGENTS.md: `uv run pytest`, ruff and pyright on changed Python files, and for web changes `pnpm -C apps/web lint`, `pnpm -C apps/web exec tsc --noEmit`, `pnpm -C apps/web test`. DB or migration changes: also run the persistence tests with `TEST_DATABASE_URL` and `alembic ... check`.
   If a failure is unrelated to your change, stop and report it; open an issue rather than fixing it on this branch.
2. Self-review with `git diff main...HEAD`: remove debug output and commented-out code, turn TODOs into tickets, and check no number is computed outside the DAG.
3. If main has moved, `git fetch && git rebase origin/main`, only on your own unpushed or unshared branch.

## Phase 4: Open the PR (ask first)

Ask the user before pushing or opening the PR, unless they already said to ship it.

1. `git push -u origin HEAD`
2. Write the body to `/tmp/pr.md` from `.github/pull_request_template.md`: Summary (ticket ID, `Closes #<n>` if there's an issue), Why, How it was tested (commands and results), Risks. Delete the HTML comments. Nothing else goes in the body.
3. `gh pr create --base main --title "<type>: <past-tense summary>" --body-file /tmp/pr.md --assignee @me`
   Add `--draft` if it isn't ready. CI and the PR title check run on PRs to `main`.
4. Run the `code-review` skill on the new PR.

## Phase 5: After review

- Address each finding in a new commit. Don't force-push over reviewed commits; the squash merge tidies history.
- Reply to each review comment, saying what changed or why not.
- Merge only when CI passes, no blocking findings remain, and the user has said go ahead:
  `gh pr merge <n> --squash --delete-branch`

## Never

- Push or force-push to `main` or any shared branch.
- Skip hooks with `--no-verify`. If a hook rejects something, fix the message or rename the branch (`git branch -m <type>/<ticket-id>-<name>`).
- Add tool attribution, co-author trailers or "generated" lines to commits, the PR title or the PR body.
- Commit secrets or the spec. If one does get committed, stop and tell the user immediately: secrets must be rotated, because rewriting history alone isn't enough.
