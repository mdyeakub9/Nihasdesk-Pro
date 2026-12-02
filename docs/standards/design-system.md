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
- **Density: compact.** Controls are 32px (`h-8`), small 28px; list rows 32–36px. Cards have a border and no shadow, with `p-5`. The radius is 8px (`rounded-lg`), and 6px for controls.
- **Layout:** a 72px icon rail (icon + visible label) on the left, a slim 48px top bar, and a page menu column only where a screen needs one (Inbox, Settings). On phones the rail is a drawer.
