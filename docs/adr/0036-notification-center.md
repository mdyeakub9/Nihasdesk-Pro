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
`/api/v1/notifications` for every member: list (views open / resolved / all, type, unread, keyset pages), summary (unread, open, open for me), mark read or unread (up to 100, or all), resolve (up to 100), snooze up to 7 days.

### 7. Later PRs of the same plan
Preferences per event and channel, quiet hours and do-not-disturb, waiting-too-long and escalation jobs, channel-disconnected and usage alerts, the hot-lead and follow-up events from the Leads module, retention (resolved notifications deleted after 90 days), web push (VAPID) and email (missed urgent after 10 minutes, daily summary). Each comes with its own migration and tests.

## Alternatives considered
- **A recipient row per member for team notifications.** Needs the member list at creation time and misses members who join later; the read timestamp plus state rows do the same with fewer rows.
- **Its own hub.** A second WebSocket per dashboard for the same session; the contract keeps one.
- **Integration events (MassTransit).** The modules talk in-process through contracts today; a bus can come later without changing the contract.

## Consequences
- New tables `notifications.notifications`, `notification_states`, `member_settings`, all with RLS (SEC-11). A Critical isolation test for the module is still to be added (the API tests cover wrong tenant and wrong member meanwhile).
- Contact merges move notifications to the kept contact (`IContactMergeStep`). Per-contact erasure (Issue #75) must delete a contact's notifications too.
