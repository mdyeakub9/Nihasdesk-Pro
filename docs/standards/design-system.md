# Design System

_Status: draft. Owner: Yeakub (UI/UX). Visual direction: ADR 0033._

- Source of truth: design tokens in `frontend/packages/ui/src/styles.css`. Figma variables are being updated to match them (ADR 0033), and later Figma → Style Dictionary → `packages/ui`.
- Base: Tailwind + shadcn/ui (Radix). All components documented in Storybook.
- Use only library components and tokens. No raw hex colors or ad-hoc spacing (enforced by lint).
- Accessibility: WCAG 2.2 AA. All text translatable via `packages/i18n`.

## Look (ADR 0033)

- **Colour:** Iris brand (`primary` `#7c3aed`, dark mode `#a78bfa`) on warm stone neutrals. Selected items use `bg-selected text-selected-foreground` (brand tint). Status colours (`success`, `info`, `warning`, `destructive`) and channel colours are separate tokens. Status is always text plus colour, never colour alone.
- **Gradient:** only the soft glow in the canvas background (`canvas-glow`) and the dark showcase panel beside the sign-in form (`showcase-glow`). Buttons, badges and panels are one solid colour.
- **Type:** Plus Jakarta Sans. Use the scale, never arbitrary sizes:
  | Class              | Size / line      | Use                           |
  | ------------------ | ---------------- | ----------------------------- |
  | `text-2xs`         | 11 / 16          | rail labels, counts, meta     |
  | `text-xs`          | 12 / 16          | secondary text, badges        |
  | `text-sm`          | 13 / 18          | body copy, controls (default) |
  | `text-base` and up | Tailwind default | headings                      |
- **Scrollbars:** only a thin rounded bar on a clear track (`--scrollbar`, darker `--scrollbar-hover` on hover), with no arrow buttons. They are set once in `packages/ui/src/styles.css`; don't style scrollbars per page.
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
- **Selects** (`Select`, design canvas "Dropdowns"): every choice from a list uses `Select`, never a native `<select>`, because the operating system draws that list.
  - Closed, it is a 32px field with the chosen option and a chevron. Open, it is the same card as the menus, with a brand ✓ on the chosen option.
  - Options are `{ value, label }`, with an optional `description` (a short line under the label) and `dot` (a colour class), as in "Select: status" on the product page.
  - An option may have the value `""` (e.g. "Use the main photo"). Otherwise `""` shows the `placeholder`.
  - In react-hook-form, wire it with `Controller`. Name it with a `Label htmlFor` or `aria-label`; it is a combobox to screen readers.
  - Popups we draw ourselves (the saved-reply list after `/`, the @mention list) use the same card: 12px corners, `shadow-popover`, `p-1.5`, rows on `bg-subtle` when active.
- **Dialogs** (`Dialog`, design canvas "Modals"): a dimmed page (`bg-overlay`) and a white card with 16px corners (`shadow-dialog`).
  - `DialogHeader` holds the title, description, an optional icon tile and the close button (`closeLabel`).
  - `DialogBody` holds the content. `DialogFooter` puts the buttons bottom right on a light strip: Cancel is `outline`, the main action solid.
  - Sizes: `sm` (400px) for confirmations, `md` (520px) for short forms, `lg` (640px) for orders.
  - A form wraps body and footer with `className="contents"`.
  - `bare` drops the card for content with its own frame (the photo viewer, `bg-overlay-strong`).
- **Tabs:** `TabsTrigger` has two looks. `pill` (default) is a brand-tint pill for switches inside content, like Reply / Note. `underline` is for tabs on a panel's edge, like Customer / AI assistant: 44px high, with a brand line under the chosen tab.
- **Customer avatars** (`ContactAvatar`): an illustrated face on a soft colour (`avatar-1` … `avatar-5` tokens), picked from the name, so the same customer always looks the same. It is decorative, so the name is always written next to it. `channel` adds the channel badge, and `ring` marks an unread conversation. Team members keep `Avatar` with initials.
- **Inbox** (design canvas "Inbox"):
  - The menu sits on the canvas: views, then Channels.
  - The list is a 320px panel. Its title is the chosen view, with "Newest first".
  - The open conversation is **one panel**: the header across the top (Take over / Return to AI, Done, ··· menu), then the chat and its details.
  - From 1536px wide, the details are always beside the chat. Narrower, the header's Details button opens them over the chat, so the chat keeps its width.
  - **Three voices** in the chat, told apart by avatar, label, badge and bubble, never by colour alone:
    - the customer on the left: illustrated avatar, grey bubble, time only;
    - the AI agent on the right: sparkle avatar, "Nihas AI" with an "AI agent" badge, white bubble with a brand border, "answered automatically";
    - a team member on the right: initials, name with a "Team" badge, brand-tinted bubble, delivery status.
  - Bubbles are at most three quarters of the chat's width. Days are a small centred pill.
  - The AI's handoff note is a centred event line marked "Only your team sees this".
  - The Details tab: avatar, name and "city · speaks …", the lead and channel chips, phone / email / first seen / last active, then Products of interest, Orders, Team notes and AI or person.
  - The AI assistant tab puts the suggested reply in a brand-tinted card with its actions.
- **Home** (design canvas "Home", made livelier at the owner's request): one scrolling column, at most 1040px wide (`max-w-260`).
  - The header is a card with a soft brand glow (`hero-glow`, a background only; the button stays solid). It has the date, the greeting with the first name, one summary line, and New order.
    - The summary line says what waits ("1 chat waits for the team and 1 order needs approval"), or "All caught up", then how many chats the AI is handling.
    - It stays empty while the numbers load, so it never shows a wrong "All caught up".
  - **Today** comes next: four white tiles with a border and a tinted icon (open conversations, chats the AI is handling, order requests, hot leads).
    - The label is a link that covers the tile, so the whole tile opens the Inbox or Orders. Screen readers hear the label, the number and the note.
    - The tile shows a ring only for keyboard focus.
  - Each other section is a card (`HomeCard`). Its heading row is inside the border: the title, an optional count chip (with its meaning for screen readers), and a link at the end (Open inbox, View all, Manage). While a card loads it shows skeleton rows.
  - **Needs you:** the chats the AI handed to the team and the order requests a person must approve, newest first, at most five.
    - Each row has the customer's avatar (with the channel badge for chats), the name, a tag (Handoff or Order request), one line of detail, the time, and a small outline action (Open / Review). On phones the tag wraps under the name.
    - When nothing waits, a green check says "All caught up".
  - **Recent orders:** a table of the five newest orders.
    - Under the number: how long ago the order came in, plus an "AI" chip when the AI created it from a chat.
    - The customer has an avatar.
  - **Channels:** owners and admins see it beside Recent orders. Messenger shows its Page names and a green dot with "Connected" (or Connect); the others get a grey "Coming soon" pill.
  - Numbers come only from data the dashboard already loads; anything that needs a stats API (AI answers today, hot leads this week, mentions) waits for one.
- **Orders** (design canvas "Orders", "Order detail"):
  - The list fills its panel: the title with one line on what waits here, New order, then underline tabs All · Pending approval · Confirmed · Rejected, each with a count pill. All is the default.
  - The table has Order (with a "From the AI" badge), Customer, Items, Status, Created ("Today, 09:14", "Yesterday, …", then the day) and Total, then "Showing X of Y orders" and Load more.
  - A status is a round pill (`StatusPill`), always a word. AI requests carry the small uppercase `AiOrderBadge`.
  - The detail page has a header bar: back, "Order #N", the pills and the created time. A pending request has Reject (outline, red text), Edit (outline) and Approve (solid) on the right. Reject asks for the reason in a small dialog.
  - Under it: the AI hint (brand-tinted box) for a pending AI request, then the order lines with their totals on the left. On the right are cards for Customer (Open chat), Delivery address, Notes and History. The cards stack below 1280px.
  - Order lines have a neutral tile where the product photo will go once lines carry one.
- **Products** (design canvas "Products", "Product editor"):
  - The list works like Orders: the title with its line ("The AI answers prices and stock only from here."), Import CSV and Add product, underline tabs All · Active · Draft · Archived, and the search.
  - The table has Product (photo, name, brand · category), Status, Stock (red at 0), Variants and Price. Only Active is coloured; Draft and Archived are grey pills told apart by their word.
  - The editor has a header bar: "Products / name" breadcrumb, status, "Saved … ago", Discard (back to the saved product) and Save.
  - The main column has Photos (the main photo is a big tile, Add is the last tile), Product, Variants, then Stock and shipping. The side column has Customer preview, Organize and Status, and stacks below 1280px.
  - **Variants** starts with the options: one row each with its name, chips of the values in use and remove, then Add option (at most 3). The Track stock switch in the heading sets every variant.
  - The variant table has Variant (photo and name), SKU, Stock, Status, Price and Compare-at. Inputs in a row are named by column and variant ("Price of Black"). A product without options has one row, "Standard".
  - Status follows the server's rule: In stock (green), Out of stock (red), Keeps selling (amber, sold at 0) or On sale (green, not tracked). Stock says "Not tracked" when it is off.
  - **More** opens a row under the variant with the option values, Cost ("team only, never sent to the AI"), Margin (read only), Barcode, Weight, Currency, When out of stock, Track stock, Needs shipping and the photo. A new variant opens it, and so does an error inside it. Members see every row open.
  - **Stock and shipping** sets every variant at once: Stop selling · Keep selling (a segmented control with `aria-pressed`) and a Needs shipping switch. When variants differ it says "Differs per variant"; one variant changes under More.
  - **Customer preview** follows the server's card (RichRenderer), not the mockup. It shows the main photo, the name, then the price of the variants on sale ("from …" when they differ) or "Sold out", and the three buttons. It names variants that are out of stock.
  - The editor page has a light tint (`bg-subtle/60`) with a white header bar. Each part is a white bordered card (`rounded-lg border bg-surface p-4.5`) with a `text-sm font-bold` heading.
- **Notifications** (design canvas "Notifications"):
  - The header has the title, one line and Open inbox. Under it are three tiles: Action needed (`bg-warning/50`), Assigned to you (`bg-subtle`) and AI needs review (`bg-brand-softer`). Then come underline tabs Action needed · Resolved · All, with count pills.
  - The toolbar has the customer search, an "All types" select, then Select all and Resolve selected.
  - Each notification is its own card (`rounded-lg border`): checkbox, type pill (one width from `sm`, so titles line up), then the title and detail as one link, the age ("12m") and a solid Resolve. Resolved cards sit on `bg-subtle/60` with a green "Resolved".
  - Type pills: handoff amber, AI review and order request brand tint, hot lead `bg-destructive/10 text-destructive`.
  - There is no Notifications API yet, so the page shows its empty state outside tests.
- **Settings** (design canvas "Settings"):
  - A menu column (`md:w-60`, `bg-subtle/50`, border on its right) inside the page panel: the "Settings" title, then groups with a small uppercase heading. **Workspace:** Team, Channels, AI agent, Shop knowledge, Saved replies. **Your profile:** Security, Preferences. Channels and AI agent are hidden from Members (the API still decides).
  - Items are 32px rows with an icon. The current one is a white card, like the sidebar.
  - The canvas's Organization group (Organization, Plan and usage, Workspaces), General and Profile join the menu once they have a backend. There are no empty links.
  - Each section's page starts with a header: the group name, the title (`text-xl font-bold`) and one line on what it is for. Pages don't repeat their own title. Sub-pages (a source review) keep their own header.
  - The content is at most 820px wide (`max-w-205`) and scrolls on its own.
  - On phones the menu is one button with the current section that opens the same groups as a menu of links. It isn't a select, because moving through a select with the arrow keys would change the page.
  - Inside a page, parts are bordered white cards (`rounded-lg border bg-surface`) or lists with 12px rows. Their headings are `h3` (`text-sm font-semibold`), under the header's `h2`.
  - **Settings rows** (Security, Preferences): one card, one row per setting. The name and a line sit on the left, the state and actions on the right. What a row opens (the password form, the QR code, the devices) goes under it in the same row. Opening a form moves focus into it, and closing it puts focus back on its button.
  - **Team:** invite on one line (email, role, Invite; the labels are for screen readers). Then pending invitations (a dashed circle with a letter icon) and the members (initials, name, email · joined, and a grey role pill, or the role select for the owner).
  - **Channels:** one card per channel: the 32px logo, the name and one line, then a green "Connected" pill, Connect, or a grey "Coming soon". Messenger's connected Pages are listed in its card, each with Disconnect.
  - **Saved replies:** Add saved reply, then one list. Each row has the shortcut as a grey code chip, the title, and each text on one line (marked with its language), then Edit and Delete.
  - **Theme** is a segmented control: a grey track (`bg-subtle`) with the chosen side as a white card. Each button is `aria-pressed` and always shows its word.
  - **AI agent:** one card. The first row is "AI answers customers" with a line and the switch on the right. Under it come Tone, the guidance, and the first message (one line), then Save and "Test the AI".
    - "Test the AI" opens the test chat in a dialog. The focus goes to the message box, and back to the button when the dialog closes. The conversation is kept while the page is open, and "Start over" clears it.
    - Below the card, "Questions the AI couldn't answer" (with a count) and "Replies your team disliked" are cards with an icon and an `h3`. Each question is a row with Teach and Dismiss.
- **Sign in and other public pages** (design canvas "Sign in"):
  - A split screen on white. From 1024px the form column and the showcase panel share the width about half and half (both grow from 520px and 560px, as on the canvas), and the page is exactly as tall as the screen: it never scrolls as a whole. If a form is taller than the screen (sign-up on a short laptop), only the form column scrolls. On smaller screens the form takes the whole width and the page scrolls normally.
  - The form column: the logo and language at the top, the form in the middle (at most 380px), and "Customer data stored in the EU" at the foot. There is no theme switch here, and no Privacy / Terms / Help links until those pages exist.
  - On the right, from 1024px, a dark showcase panel (`showcase-glow`, `rounded-3xl`): a pill with the channel logos, the headline, one line, and three points at the foot. From 1280px it also shows a picture of channels → Nihasdesk → outcomes, drawn as one SVG. The picture takes only the height that is left between the headline and the points (at most 440px), so the panel always fits the screen. The picture is hidden from screen readers; one hidden sentence tells the same story. Its colours are the `showcase-*` tokens and stay the same in dark mode. Shopify and WooCommerce get a plain icon, not their logos.
  - Every public page uses `AuthCard`: the title (`text-3xl font-bold`), one line, then the form. Fields are 36px (`h-9`, a little taller than the dashboard's 32px) and the main button is the `lg` size (36px, full width). Links are brand-coloured (`authLinkClass`). The line under a form ("New to Nihasdesk? Create an account", "Back to sign in") sits behind a thin rule (`AuthFooter`).
  - Password fields (`PasswordField`) have an eye button that shows what was typed. It keeps one name, "Show password", and says whether it is on with `aria-pressed`. On sign-in, "Forgot password?" sits at the end of the label row, and a line under the button says the two-step code comes next.
