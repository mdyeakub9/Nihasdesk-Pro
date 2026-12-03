# Design System

_Status: draft. Owner: Yeakub (UI/UX). Visual direction: ADR 0033._

- Source of truth: design tokens in `frontend/packages/ui/src/styles.css`. Figma variables are being updated to match them (ADR 0033), and later Figma → Style Dictionary → `packages/ui`.
- Base: Tailwind + shadcn/ui (Radix). All components documented in Storybook.
- Use only library components and tokens. No raw hex colors or ad-hoc spacing (enforced by lint).
- Accessibility: WCAG 2.2 AA. All text translatable via `packages/i18n`.

## Look (ADR 0033)
- **Colour:** indigo brand (`primary` indigo-600, dark mode indigo-400) on slate neutrals. Status colours (`success`, `info`, `warning`, `destructive`) and channel colours are separate tokens. Status is always text plus colour, never colour alone.
- **Type:** Inter. Use the scale, never arbitrary sizes:
  | Class | Size / line | Use |
  |---|---|---|
  | `text-2xs` | 11 / 16 | rail labels, counts, meta |
  | `text-xs` | 12 / 16 | secondary text, badges |
  | `text-sm` | 13 / 18 | body copy, controls (default) |
  | `text-base` and up | Tailwind default | headings |
- **Density: compact.** Controls are 32px (`h-8`), small 28px; list rows 32–36px. Cards inside a panel have a border and no shadow, with `p-5`. The radius is 8px (`rounded-lg`), 6px for controls, and 12px (`rounded-xl`) for page panels.
- **Layout: floating panels, no top bar.**
  - The canvas (`bg-background`, light grey) holds page menus and the floating sidebar panel. The sidebar is 240px with icon + label rows, and collapses to 56px icons only, with tooltips and screen-reader labels.
  - The current item on the canvas is a white card.
  - Pages sit in white panels: `rounded-xl border bg-surface shadow-sm`, with 8px gaps.
  - The rail's foot has Settings, the API status dot and the account menu.
  - Language and theme are in Settings → Preferences.
  - On phones the rail is a drawer and a slim bar opens it.
  - On the canvas, use `text-secondary-foreground` (muted fails AA there).
