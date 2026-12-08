---
name: create-issue
description: Create a well-scoped GitHub issue with the gh CLI. Use when work has no spec ticket ID yet, when an out-of-scope bug, tech debt or follow-up is found mid-task, or when the user asks to log, track or ticket something.
---

# Create an issue

Most Waterline work already has a ticket ID from the private spec (e.g. `WEB-005`); that ID names the branch and no issue is needed. Use this skill for work without one, and for follow-ups found mid-task. Each issue is one outcome that one PR can close.

## Steps

1. **Check for duplicates:** `gh issue list --state all --search "<keywords>"`.
   If one matches, comment on it (or reopen it) instead of creating another.
2. **Pick the type.** It sets the title prefix and the label:

   | Type | Title example | Label |
   |---|---|---|
   | feature | `feat: holdings csv export on x-ray` | `enhancement` |
   | bug | `fix: var sign flips on all-negative returns` | `bug` |
   | accessibility | `fix: depth toggle not reachable by keyboard` | `bug`, `accessibility` |
   | refactor / chore | `refactor: receipt hashing split out of dag executor` | none (ask before creating a `chore` label) |
   | docs | `docs: local postgres setup for persistence tests` | `documentation` |

3. **Write the body** to `/tmp/issue.md` from the matching template (see Templates). Fill in every section; only delete one if it really doesn't apply.
4. **Create it:**
   `gh issue create --title "<title>" --body-file /tmp/issue.md --label <label> --assignee @me`
   Use only labels that exist (`gh label list`).
5. **Report back** with the issue number and URL. The branch for it is `<type>/issue-<n>-<short-name>`.

## Templates

Use the repo's templates as the body. Strip the `---` front matter and the HTML comments, then fill in each section:
- Feature, refactor, chore or docs: `.github/ISSUE_TEMPLATE/feature_request.md`
- Bug: `.github/ISSUE_TEMPLATE/bug_report.md`

Acceptance criteria must be observable and testable ("returns 422 when a holding has no ISIN"), not vague ("works properly"). New maths needs a hand-checked fixture and a property test in its criteria.

## Rules

- Titles: type prefix, lowercase, no full stop, at most 72 characters. Describe the outcome; tense is free.
- **Split** an issue with more than ~6 acceptance criteria, or one covering API and web work that could ship separately. Link the pieces with `Part of #<n>`.
- **Mid-task discoveries:** open an issue, list it under "Risks" in the current PR, and carry on with the original task. Don't fix it on the current branch.
- Don't open issues for trivial in-scope fixes; just make them.
- The repo is public. Never paste spec text, business details, secrets, holdings or real user data. Cite the spec ticket ID or section number only, and use synthetic portfolios and `user@example.com`.
- No tool attribution anywhere in the issue.
