<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Frontend (apps/web/)

Applies to everything under `apps/web/`. The root AGENTS.md still applies; this section adds frontend specifics. Keep it outside the generated block above.

## Commands (run from repo root)

| Task | Command |
|---|---|
| Dev server | `pnpm -C apps/web dev` (http://localhost:3000; API at :8000) |
| Test one file | `pnpm -C apps/web test src/__tests__/ReceiptChip.test.tsx` |
| Typecheck | `pnpm -C apps/web exec tsc --noEmit` (never a bare `tsc`) |
| e2e + axe audit | `pnpm -C apps/web build && pnpm -C apps/web e2e` |

## Conventions

- Routes live in `src/app/<screen>/page.tsx`; shared components in `src/components/` (one per file, PascalCase, named exports); helpers in `src/lib/`.
- Figures come from the API with their receipt hash; never compute risk numbers in the browser.
- Styling: Tailwind classes from `docs/design-system.md` only. Use the `ui-implementation` skill for UI work.
- Tests: Jest + Testing Library in `src/__tests__/`, querying by role or label; no `data-testid` unless there's no accessible alternative. Mock `fetch` at the boundary with synthetic data.

## Don't

- Add UI, chart or state libraries, icon sets or fonts without asking.
- Hard-code real portfolios, ISINs from real holdings, or API secrets.
