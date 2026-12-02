# ADR 0033: Dashboard visual redesign — indigo, compact, icon rail

Date: 2026-12-02 · Status: Accepted

## Context
The owner finds the dashboard (`frontend/apps/web`) plain and dated. After looking at SaaS references on Mobbin, they picked **Intercom**, **ClickUp** and **Plane** as the apps they like. What those three share: a narrow icon rail with short labels, the page's own menu next to it, a slim top bar, compact rows and one strong brand colour.

The old look used a lime primary from the first Figma "ND" variables, 14px body text, 36px controls and a 240px sidebar with every section in it.

## Decision
1. **Brand colour: indigo.** `--primary` is indigo-600 `#4f46e5` with white text (6.3:1). In dark mode it is indigo-400 `#818cf8` with indigo-950 text (5:1). `--selected` and `--ring` follow, and so does the `ai` badge tone. Lime goes away. Success, info, warning, destructive and channel colours stay as they are.
2. **Font and density: Inter, compact.** Body copy is `text-sm` = 13px / 18px. `text-xs` is 12/16, and a new `text-2xs` (11/16) is for rail labels, counts and meta text. Buttons and inputs are 32px high (`h-8`), small buttons 28px. Cards have a border and no shadow, with 20px padding. The radius stays at 8px. Feature code uses the scale classes, not arbitrary sizes like `text-[13px]`. Those are removed screen by screen.
3. **Navigation: icon rail + page menu.** A 72px rail holds Overview, Inbox, Notifications, Orders, Leads, Customers, Products and Analytics, with Settings at the bottom. Each entry shows an icon with a visible label under it, so the link name is always on screen, and open counts for Inbox and Notifications. Screens that need more navigation add their own menu column next to the rail, starting with the Inbox (Mine / Unassigned / AI / channels, as in Intercom) and Settings. On phones the rail is a drawer behind the menu button.
4. **Top bar:** 48px. Workspace on the left. On the right: on duty, language, theme, API status, and the signed-in person with sign out. The placeholder "Live" and "AI ↔ Human" labels are removed.
5. **Order of work:** one Issue → one PR each:
   1. tokens + shell (this ADR, Issue #109)
   2. UI primitives (Dialog, Menu, Tooltip, Select)
   3. Inbox
   4. Overview
   5. Orders
   6. Products
   7. Settings + notifications
   8. auth pages

   Marketing site and chat widget are out of scope; they have no UI yet.

## Consequences
- Because every component already reads tokens, the colour and density change reaches all screens in the first PR. Pages that still use arbitrary sizes or wide paddings look slightly mixed until their own PR lands.
- The Figma variables no longer match the code. The owner (UI/UX) updates Figma to these tokens, and until then `packages/ui/src/styles.css` is the source of truth.
- The rail's collapsed state needs no storage: it is always narrow. This keeps SEC-14 (no web storage for app data) simple.
- Accessibility stays at WCAG 2.2 AA. Light and dark contrast are checked for primary, selected and ring; the rail is a labelled `nav` with `aria-current` on the active page.
