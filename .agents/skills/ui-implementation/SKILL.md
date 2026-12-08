---
name: ui-implementation
description: Build or change user-facing UI in apps/web (pages, components, forms, layouts, styling) so it matches Waterline's design system and is accessible. Use for any frontend visual or interaction work, including implementing a design or mockup.
---

# UI implementation

The design rules live in `docs/design-system.md`; read it before starting. This skill is the procedure. Next.js 16 differs from older versions: follow `apps/web/AGENTS.md` and check `node_modules/next/dist/docs/` before using a Next API you're unsure of.

## 1. Before writing code

1. Read `docs/design-system.md`.
2. Check `apps/web/src/components/` and reuse or extend `ReceiptChip`, `FrequencyStatement` or `DepthToggle` before creating anything new.
3. Find the most similar screen in `apps/web/src/app/` (x-ray, stress, risk-diff, receipts, overlap, methods) and follow its layout, spacing and state handling.
4. List the states you'll need before coding: loading, empty, error, partial coverage, success, disabled, long content/overflow.

## 2. Build

- **Design tokens only:** the Tailwind classes in the design system's tables. No arbitrary values (`bg-[#…]`, `p-[13px]`) and no new hues. If a value isn't there, ask.
- **Numbers come from the API, never the browser.** Don't compute risk figures in components; show what the receipt-backed endpoint returns, with its `ReceiptChip`. Format ratios as percentages or bp only at display time.
- **Semantic HTML first:** `button` for actions, `a`/`Link` for navigation, real `label` elements, headings in order, landmarks (`main`, `nav`, `header`), `table` with `th scope` for tabular data.
- **Every state handled:** loading, empty (with a next action), error (what happened and how to recover), and partial coverage shown in amber with text.
- **Responsive:** mobile-first, no horizontal page scroll at 320px (wide tables scroll inside their own container).
- **Copy:** follow voice and tone; sentence case; UK/Irish English; no investment advice.
- New components get a Jest + Testing Library test in `apps/web/src/__tests__/` (see `write-tests`); new screens get an axe check in `apps/web/e2e/`.

## 3. Accessibility checklist (WCAG 2.2 AA)

- [ ] Everything works with the keyboard alone, in a logical tab order, with the visible emerald focus ring
- [ ] Every interactive element has an accessible name (visible label; `aria-label` only when there's no visible text)
- [ ] Text contrast at least 4.5:1 (3:1 for large text and UI parts); status isn't conveyed by colour alone
- [ ] Form errors are tied to their fields (`aria-describedby`) and announced
- [ ] Charts have a text or table alternative
- [ ] Images have meaningful `alt` text, or `alt=""` if decorative
- [ ] Touch targets at least 24×24px
- [ ] Respects `prefers-reduced-motion`
- [ ] Dialogs trap focus, return it on close, and close on Escape

## 4. Verify

- `pnpm -C apps/web lint`, `pnpm -C apps/web exec tsc --noEmit`, `pnpm -C apps/web test`.
- For new screens or journeys: `pnpm -C apps/web build && pnpm -C apps/web e2e` (includes the axe audit).
- If you can view the page, check it at 320px and at `lg`, in each state. Before/after screenshots go under "How it was tested" in the PR, using synthetic portfolios only.

## Rules

- Don't add a UI library, chart library, icon set or font without asking.
- Don't change a shared component's behaviour without checking its uses (`rg -n "<ReceiptChip" apps/web/src`).
- If the design system and a mockup disagree, follow the design system and flag the difference.
