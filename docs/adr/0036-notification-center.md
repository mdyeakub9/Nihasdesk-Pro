# ADR 0036: The notification center

Date: 2026-12-08 · Status: Accepted (owner, Issue #175)

## Context
PRD 4.10 asks for in-app notifications, email and web push for handoffs, order requests and hot leads, a daily summary email, and per-member on/off per event type. Until now the dashboard had a Notifications page without an API, and the inbox hub sent `mentioned` and `orderRequested` events that nobody stored: a member whose browser was closed missed them.

Competitors (Intercom, Zendesk, respond.io, Trengo, Crisp) all have a bell with unread counts, sound, desktop or mobile push, email when offline, per-member settings, mentions and "assigned to you". Most of them only clear notifications by hand. Nihasdesk adds business events (order request, hot lead, follow-up due) and lets the work itself close a notification.

## Decision

### 1. A module of its own
`Notifications` is a new module with schema `notifications`. Other modules raise and resolve notifications through `Contracts/INotificationCenter`; the module references only Identity's and Contacts' contracts, so Inbox and Commerce can reference it without a cycle. Its calls never fail the caller: a handoff or an order request matters more than its notification, so a failure is logged with IDs only (SEC-19) and dropped.

### 2. Who sees what
A notification is for **one member** (`recipient_user_id`) or for **the whole team** (null). A member sees the team's and their own, never another member's; another member's or another workspace's ID is "not found" (SEC-06). Team notifications need no list of members, so new members see what is still open.
- Handoff: the conversation's assignee, else the team.
- Order request: the team.
- Mention and "assigned to you": that member.

### 3. Read is personal, resolved is the team's
- **Read / unread** and **snooze** are per member (`notification_states`). "Mark all as read" is one timestamp per member (`member_settings.read_all_at`), not a row per notification; a state row, when present, wins over it.
- **Resolved** is for the team, and only for types that need a person (handoff, order request, AI review, hot lead, follow-up due, waiting too long). Mentions and assignments are only read.
- Each notification has a **source key** (e.g. `handoff:<conversation>`, `order:<order>`). At most one open notification per source key (partial unique index), so a second handoff before anyone answered is not announced again.
- **Auto-resolve:** the work that finishes it resolves it, with the member whose work it was. A handoff resolves when the customer no longer waits (a member replied, closed the chat or gave it back to the AI); an order request when it is approved or rejected. A member can also resolve by hand, as before.

### 4. Content
IDs, the type, the channel and short facts written by code. Never message text, note text or AI output (SEC-37, GDPR minimization). The dashboard writes the sentence in the member's language and loads the contact's name through Contacts' contract when listing.

### 5. Realtime on the existing hub
The module defines `INotificationRealtime`; Inbox implements it on `InboxHub`, so the dashboard keeps one connection. Events carry IDs and the type only: `notificationCreated` `{ notificationId, type }` to the member or the workspace, and `notificationsChanged` `{}` to the workspace after a resolve.

### 6. API
`/api/v1/notifications` for every member: list (views open / resolved / all, type, unread, keyset pages), summary (unread, open, open for me), mark read or unread (up to 100, or all), resolve (up to 100), snooze up to 7 days. Since PR 2 also `GET`/`PUT /preferences` (own settings), `PUT /do-not-disturb`, `GET /workspace-settings` (every member) and `PUT /workspace-settings` (owner and admin). Each notification carries `escalatedAt`.

### 7. Timed work (PR 2)
One background job in the API (so its realtime pushes reach dashboards), once a minute, each workspace in its own scope with its tenant set:
- **Waiting too long.** A customer whose conversation waits for a person (status waiting) longer than the workspace limit (5, 15 default, 30 or 60 minutes) raises `waitingTooLong` for the assignee, else the team. The wait starts at the customer's last message. Once per wait: not again after someone resolved it while the customer still waits; a new customer message is a new wait. It resolves itself when a member answers, closes the chat or gives it back to the AI. Inbox finds waiting conversations of all workspaces for the module through the contract `IWaitingConversations` and the SECURITY DEFINER function `inbox.waiting_conversations` (IDs, channel, time; last 24 hours, newest first, 500 at most).
- **Escalation.** A handoff or order request nobody read (or snoozed) 10 minutes after it was raised is escalated once: `escalated_at` is set (claimed with a conditional update, so two hosts never escalate twice) and the owner's dashboards, or the owner's and admins', get `notificationCreated` again. No new notification: the owner already sees the team's. Workspaces that chose "nobody" are left out. Push and email for the escalation come with PR 3. Found through `notifications.due_escalations` (IDs only).
- **Retention** (once a day, SEC-44, owner decision 6): resolved notifications 90 days after they were resolved, and read-only ones (mention, assigned) 90 days after they were created, through `notifications.purge_old`. Open work is never deleted.

### 8. Alert settings (PR 2)
Each member chooses, per type, in app / push / email / sound (`notifications.event_preferences`; no row = default). Work that needs a person always shows in the app. Defaults: push for everything except "AI not sure", sound for handoff, order request and waiting too long, no email per event (the "missed something urgent" email covers it, owner decision 3). On `member_settings`: quiet hours (on/off, from, to, every day / weekdays / weekends, IANA time zone, default Europe/Rome), do not disturb until a time (at most 7 days), "missed something urgent" email and daily summary email with its time (null = on for the owner, off for others). The workspace rules (`notifications.workspace_settings`): waiting-too-long limit and who is escalated to (owner, owner and admins, nobody); every member reads them, owner and admins change them. PR 3 sends push and email by these settings.

### 9. Later PRs of the same plan
Web push (VAPID) and email (missed urgent after 10 minutes, daily summary) in PR 3; the screens in PR 5 and 6 (design canvas: Notifications, Notifications bell, Settings · Notifications, approved 2026-12-08). Not built yet, because nothing raises them today: channel disconnected (no token-expiry detection yet), AI usage 80/100% (no metering yet), "AI not sure" (the AI gives no such signal yet). Hot lead and follow-up due are raised by the Leads work (Issue #157 PR 5a) through `INotificationCenter`.

## Alternatives considered
- **A recipient row per member for team notifications.** Needs the member list at creation time and misses members who join later; the read timestamp plus state rows do the same with fewer rows.
- **Its own hub.** A second WebSocket per dashboard for the same session; the contract keeps one.
- **Integration events (MassTransit).** The modules talk in-process through contracts today; a bus can come later without changing the contract.

## Consequences
- New tables `notifications.notifications`, `notification_states`, `member_settings`, `event_preferences`, `workspace_settings`, all with RLS (SEC-11). A Critical isolation test for the module is still to be added (the API tests cover wrong tenant and wrong member meanwhile).
- Contact merges move notifications to the kept contact (`IContactMergeStep`). Per-contact erasure (Issue #75) must delete a contact's notifications too.
