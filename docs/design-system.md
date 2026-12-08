# Design system

Source of truth for UI decisions in `apps/web`. Tokens are defined in `apps/web/src/tokens.ts` and `apps/web/src/app/globals.css`; screens use the matching Tailwind CSS 4 classes listed here. This file describes them; the code defines them. If you need a value that isn't here, ask rather than inventing one.

## Principles

1. **Every number is checkable.** Figures that come from the DAG sit next to a `ReceiptChip`, and risk figures say how often they happen (`FrequencyStatement`), not only a percentage.
2. **Honest about gaps.** Missing data is shown as missing, with coverage, never as zero.
3. **Accessible by default.** WCAG 2.2 AA is the minimum; the Playwright axe audit must stay clean.
4. **Calm and dense.** A dark, low-contrast-chrome workspace where the data carries the colour.

## Colour

Dark theme only; there is no light mode.

| Token (`tokens.ts`) | Value | Tailwind class | Use |
|---|---|---|---|
| `background` | `#0f172a` | `bg-slate-900` | Page background, header |
| `surface` | `#1e293b` | `bg-slate-800` | Cards, panels, chips, toggles |
| `border` | `#334155` | `border-slate-700` | Control and chip borders; `border-slate-800` for card and section dividers |
| `text` | `#f8fafc` | `text-slate-50` | Primary text; `text-slate-100`–`300` for headings and table text |
| `textMuted` | `#94a3b8` | `text-slate-400` | Secondary text, captions, labels |
| `primary` | `#10b981` | `bg-emerald-500`, `border-emerald-500`, `ring-emerald-500` | Primary actions, active state, focus ring, brand; `text-emerald-400` for accent text and hashes |
| `warning` | `#fbbf24` | `text-amber-400`, `bg-amber-500`, `border-amber-500` | Partial coverage, stale data |
| `danger` | `#f43f5e` | `text-rose-400`, `bg-rose-500`, `border-rose-500` | Losses past a threshold, errors |

- Status colours are always paired with text or an icon; never colour alone.
- No arbitrary colour values (`bg-[#…]`) and no other Tailwind hues without updating this table and `tokens.ts`.

## Typography

Font: Inter via `next/font` (`--font-inter`), falling back to `ui-sans-serif, system-ui, sans-serif`. Receipt hashes and identifiers use `font-mono`.

| Class | Use |
|---|---|
| `text-xs` | Chips, toggles, table meta, badges |
| `text-sm` | Body copy, table cells, captions |
| `text-base` | App name in the header, lead text |
| `text-lg` | Card and section titles |
| `text-xl` | Sub-page titles |
| `text-2xl` | Page titles (h1) and headline figures |

## Spacing, radius, elevation

- Spacing: Tailwind's 4px scale (`gap-1` … `gap-6`, `px-3 py-1` for chips and toggle buttons, `px-4` page gutters).
- Radius: `rounded-md` (buttons, toggle segments), `rounded-lg` (cards, panels, grouped controls), `rounded-full` (chips, pills).
- Elevation: none. Separate surfaces with `bg-slate-800` and borders, not shadows.

## Layout and breakpoints

Tailwind defaults. Content is centred in `max-w-6xl` with `px-4`; the body has `min-w-[320px]`.

| Name | Min width | Notes |
|---|---|---|
| (base) | 0 | Header stacks; nav scrolls horizontally |
| `sm` | 640px | Header switches to a single row |
| `md` | 768px | |
| `lg` | 1024px | Multi-column dashboards |

## Navigation

Top navigation (`aria-label="Main navigation"`) with tabs: Home, X-Ray, Stress, Risk Diff, Receipts, Overlap, Methods. New screens get a tab only if they're a top-level journey.

## Components

Location: `apps/web/src/components/`. Use these before building anything new.

| Component | Use for | Notes |
|---|---|---|
| `ReceiptChip` | Showing the receipt hash behind a figure | Copies the full hash; accessible name includes the hash |
| `FrequencyStatement` | Saying how often a loss level is expected | Renders as muted `text-sm` |
| `DepthToggle` | Switching look-through depth | `role="group"` of `aria-pressed` buttons |

Buttons, tables and form controls are currently styled inline per screen; follow the nearest existing screen until shared primitives exist.

## Voice and tone

- Plain, precise, calm. Address the user as "you".
- Say what a number means and how often it happens; avoid jargon without a link to `/methods`.
- Buttons say what they do ("Verify receipt", not "Submit").
- Errors say what happened and what to do next. No exclamation marks.
- Sentence case for headings and buttons. UK/Irish English (colour, behaviour, analyse).
- Never imply a guarantee or give investment advice.

## Accessibility

Target: WCAG 2.2 AA. Focus is shown with `focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500`. See the checklist in `.agents/skills/ui-implementation/SKILL.md`, and run the axe e2e audit (`apps/web/e2e/a11y.spec.ts`) for new screens.
