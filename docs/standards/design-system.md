# Design System

_Status: draft. Owner: Yeakub (UI/UX). Visual direction: ADR 0033._

- Source of truth: design tokens in `frontend/packages/ui/src/styles.css`. Figma variables are being updated to match them (ADR 0033), and later Figma → Style Dictionary → `packages/ui`.
- Base: Tailwind + shadcn/ui (Radix). All components documented in Storybook.
- Use only library components and tokens. No raw hex colors or ad-hoc spacing (enforced by lint).
- Accessibility: WCAG 2.2 AA. All text translatable via `packages/i18n`.

## Look (ADR 0033)

- **Colour:** Iris brand (`primary` `#7c3aed`, dark mode `#a78bfa`) on warm stone neutrals. Selected items use `bg-selected text-selected-foreground` (brand tint). Status colours (`success`, `info`, `warning`, `destructive`) and channel colours are separate tokens. Status is always text plus colour, never colour alone.
- **Gradient:** only the soft glow in the canvas background (`canvas-glow`). Buttons, badges and panels are one solid colour.
- **Type:** Plus Jakarta Sans. Use the scale, never arbitrary sizes:
  | Class              | Size / line      | Use                           |
  | ------------------ | ---------------- | ----------------------------- |
  | `text-2xs`         | 11 / 16          | rail labels, counts, meta     |
  | `text-xs`          | 12 / 16          | secondary text, badges        |
  | `text-sm`          | 13 / 18          | body copy, controls (default) |
  | `text-base` and up | Tailwind default | headings                      |
- **Density: compact.** Controls are 32px (`h-8`), small 28px; list rows 32–36px. Cards inside a panel have a border and no shadow, with `p-5`. The radius is 8px (`rounded-lg`), 6px for controls, and 12px (`rounded-xl`) for page panels.
- **Layout: floating panels, no top bar.**
  - The canvas (`canvas-glow`: warm grey with a soft brand glow) holds the sidebar and page menus directly, with no white panel behind them. The sidebar is 232px with a border on its right and icon + label rows. It collapses to 56px icons only, with tooltips and screen-reader labels.
  - The sidebar's top has the NihasDesk logo (`Logo` component) and the workspace box.
  - The current item on the canvas is a white card.
  - Pages sit in white panels: `rounded-xl border bg-surface shadow-sm`, with 8px gaps.
  - The sidebar's foot has Settings and the account menu; the API status dot sits on the account avatar.
  - Language and theme are in Settings → Preferences.
  - On phones the rail is a drawer and a slim bar opens it.
  - On the canvas, use `text-secondary-foreground` (muted fails AA there).
- **Menus** (`DropdownMenu`, design canvas "Dropdowns"): one look everywhere.
  - A white card (`w-68`, 12px corners, `shadow-popover`) with 34px rows and a grey icon on the left.
  - `DropdownMenuShortcut` puts a key hint on the right, but only for keys that really work.
  - `DropdownMenuHint` puts the reason under a disabled item; link it with `aria-describedby`.
  - `DropdownMenuLabel` is a small uppercase group heading.
  - Never hand-build a menu: Radix gives the keys (arrows, Enter, Escape) and focus return.
- **Dialogs** (`Dialog`, design canvas "Modals"): a dimmed page (`bg-overlay`) and a white card with 16px corners (`shadow-dialog`).
  - `DialogHeader` holds the title, description, an optional icon tile and the close button (`closeLabel`).
  - `DialogBody` holds the content. `DialogFooter` puts the buttons bottom right on a light strip: Cancel is `outline`, the main action solid.
  - Sizes: `sm` (400px) for confirmations, `md` (520px) for short forms, `lg` (640px) for orders.
  - A form wraps body and footer with `className="contents"`.
  - `bare` drops the card for content with its own frame (the photo viewer, `bg-overlay-strong`).
