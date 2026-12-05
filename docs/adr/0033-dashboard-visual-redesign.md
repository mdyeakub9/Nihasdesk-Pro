# ADR 0033: Dashboard visual redesign — Iris, compact, sidebar on the canvas

Date: 2026-12-02 · Status: Accepted · Amended 2026-12-05 (approved design canvas, see §6)

## Context

The owner finds the dashboard (`frontend/apps/web`) plain and dated. After looking at SaaS references on Mobbin, they picked **Intercom**, **ClickUp** and **Plane** as the apps they like. What those three share: a narrow icon rail with short labels, the page's own menu next to it, a slim top bar, compact rows and one strong brand colour.

The old look used a lime primary from the first Figma "ND" variables, 14px body text, 36px controls and a 240px sidebar with every section in it.

## Decision

1. **Brand colour** (amended in §6: Iris replaces indigo). Lime goes away. Success, info, warning, destructive and channel colours stay as they are.
2. **Font and density: compact** (font amended in §6: Plus Jakarta Sans replaces Inter). Body copy is `text-sm` = 13px / 18px. `text-xs` is 12/16, and a new `text-2xs` (11/16) is for rail labels, counts and meta text. Buttons and inputs are 32px high (`h-8`), small buttons 28px. Cards have a border and no shadow, with 20px padding. The radius stays at 8px. Feature code uses the scale classes, not arbitrary sizes like `text-[13px]`. Those are removed screen by screen.
3. **Navigation: icon rail + page menu.** A 72px rail holds Overview, Inbox, Notifications, Orders, Leads, Customers, Products and Analytics, with Settings at the bottom. Each entry shows an icon with a visible label under it, so the link name is always on screen, and open counts for Inbox and Notifications. Screens that need more navigation add their own menu column next to the rail, starting with the Inbox (Mine / Unassigned / AI / channels, as in Intercom) and Settings. On phones the rail is a drawer behind the menu button.
4. **No top bar; floating panels** (amended 2026-12-02, Issue #119). The owner found the first shell flat, all white, with an unattractive top bar. Intercom's layout is the model:
   - **Canvas:** `--background` is a light grey canvas (values in §6). The rail and page menus sit on it, and the current item is a small white card. Muted text fails AA on the canvas, so canvas text uses `secondary-foreground`.
   - **Panels:** every page sits in a white rounded panel (`rounded-xl border bg-surface shadow-sm`) with an 8px gap. The inbox route (`handle: { panels: true }`) lays out its own panels: the menu on the canvas, then the list, the conversation, and the details.
   - **Sidebar** (owner's request, same PR; it sits straight on the canvas since §6):
     - Expanded (232px), each entry is an icon and label in a row, with open counts.
     - A button collapses it to icons only (56px). The labels stay as screen-reader text, so link names don't change, and a Radix Tooltip shows them on hover and focus.
     - On phones it is a drawer and always expanded.
     - The collapsed state is kept for the session only.
   - **Sidebar top and foot:** the logo and the workspace on top (§6). At the foot: Settings and the **account menu**, whose avatar carries the API status dot (its state is also screen-reader text) (Radix DropdownMenu): name and role, on duty, Preferences, light/dark, sign out.
   - **Preferences:** language and theme move to **Settings → Preferences**. While the API is down, a banner with Retry shows above the page.
   - **Phones:** a slim bar with the menu button and the workspace name.
   - The placeholder "Live" and "AI ↔ Human" labels are gone.
5. **Order of work** (replaced by the build PRs A–I in §6): one Issue → one PR each:
   1. tokens + shell (this ADR, Issue #109)
   2. UI primitives (Dialog, Menu, Tooltip, Select)
   3. Inbox
   4. Overview
   5. Orders
   6. Products
   7. Settings + notifications
   8. auth pages

   Marketing site and chat widget are out of scope; they have no UI yet.

6. **Final look from the approved design canvas** (amended 2026-12-05). The owner reviewed every screen in a design canvas and approved it. It replaces the indigo/Inter look. Values live in `packages/ui/src/styles.css`:
   - **Brand: Iris.**
     - `--primary` is `#7c3aed` with white text (5.7:1).
     - Selected items are a brand tint (`--selected` `#f4eeff`) with dark brand text `#5b21b6` (7.9:1).
     - Two helpers for brand-tinted boxes: `--brand-soft-border` and `--brand-softer`.
     - Dark mode: primary `#a78bfa` with `#1c1033` text (6.6:1).
   - **Neutrals: warm stone.**
     - Canvas `#f3f2ef`, panels white, borders `#e6e4df`.
     - Text `#1c1b19`, secondary `#57544e` (6.7:1 on the canvas), muted `#76726b` (4.8:1 on white; still not for the canvas).
   - **Font: Plus Jakarta Sans** (`@fontsource-variable/plus-jakarta-sans`, self-hosted). The type scale and density from item 2 stay.
   - **One gradient only:** a soft Iris/pink glow in the canvas background (`canvas-glow` utility, `--glow`, `--glow-2`). Buttons, badges and panels are solid colours (owner's rule).
   - **Sidebar on the canvas:**
     - No white panel: a thin border on its right.
     - On top, the **NihasDesk logo** (`components/Logo.tsx`, a chat bubble with an N; the wordmark hides when collapsed) and the workspace box, which opens workspace settings until there are several workspaces to switch between.
     - The current page is a small white card.
     - At the foot is the account: avatar with the API status dot, name, and "role · On duty".
   - **Build PRs**, one Issue each:
     - A: foundation (tokens, font, logo, sidebar; Issue #119)
     - B: menus and dialogs kit
     - C: Inbox (chat and details in one panel, customer/AI/team told apart by avatar, badge and bubble)
     - D: Home
     - E: Orders and order detail
     - F: Products and the Shopify-style product editor
     - G: Notifications
     - H: Settings as one grouped menu (Organization / Workspace / Your profile)
     - I: split-screen sign-in

     Data the canvas shows but the API does not have yet goes to separate backend Issues.

   - **Inbox (PR C):**
     - The open conversation is one panel: the header across the top, then the chat and its details.
     - From 1536px wide the details are always shown. Narrower, a Details button in the header opens them over the chat. This fixes the squeezed chat at 1280px. The choice is kept for the session only, like the sidebar's.
     - Customers get illustrated avatars (`ContactAvatar`), picked from the name.

## Consequences

- Because every component already reads tokens, the colour and density change reaches all screens in the first PR. Pages that still use arbitrary sizes or wide paddings look slightly mixed until their own PR lands.
- The Figma variables no longer match the code. The owner (UI/UX) updates Figma to these tokens, and until then `packages/ui/src/styles.css` is the source of truth.
- The sidebar's collapsed state is kept for the session only, with no web storage, which keeps SEC-14 (no web storage for app data) simple.
- Accessibility stays at WCAG 2.2 AA. Light and dark contrast are checked for primary, selected, secondary text and ring; the rail is a labelled `nav` with `aria-current` on the active page.
