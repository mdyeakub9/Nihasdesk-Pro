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
`/api/v1/notifications` for every member: list (views open / snoozed / resolved / all, type, unread, `forMe`, keyset pages), summary (unread, open, open for me, snoozed, resolved since midnight in the member's time zone), mark read or unread (up to 100, or all), resolve (up to 100), snooze up to 7 days. Since PR 2 also `GET`/`PUT /preferences` (own settings), `PUT /do-not-disturb`, `GET /workspace-settings` (every member) and `PUT /workspace-settings` (owner and admin). Since PR 3 under `/push`: `GET /public-key`, `GET`/`POST /subscriptions`, `POST /subscriptions/remove` (by endpoint, from the browser), `DELETE /subscriptions/{id}`, `POST /test`; `/preferences` gains `showNamesOutside`. Each notification carries `escalatedAt`.

### 7. Timed work (PR 2)
One background job in the API (so its realtime pushes reach dashboards), once a minute, each workspace in its own scope with its tenant set:
- **Waiting too long.** A customer whose conversation waits for a person (status waiting) longer than the workspace limit (5, 15 default, 30 or 60 minutes) raises `waitingTooLong` for the assignee, else the team. The wait starts at the customer's last message. Once per wait: not again after someone resolved it while the customer still waits; a new customer message is a new wait. It resolves itself when a member answers, closes the chat or gives it back to the AI. Inbox finds waiting conversations of all workspaces for the module through the contract `IWaitingConversations` and the SECURITY DEFINER function `inbox.waiting_conversations` (IDs, channel, time; last 24 hours, newest first, 500 at most).
- **Escalation.** A handoff or order request nobody read (or snoozed) 10 minutes after it was raised is escalated once: `escalated_at` is set (claimed with a conditional update, so two hosts never escalate twice) and the owner's dashboards, or the owner's and admins', get `notificationCreated` again. No new notification: the owner already sees the team's. Workspaces that chose "nobody" are left out. Push and email for the escalation: §9. Found through `notifications.due_escalations` (IDs only).
- **Retention** (once a day, SEC-44, owner decision 6): resolved notifications 90 days after they were resolved, and read-only ones (mention, assigned) 90 days after they were created, through `notifications.purge_old`. Open work is never deleted.

### 8. Alert settings (PR 2)
Each member chooses, per type, in app / push / email / sound (`notifications.event_preferences`; no row = default). Work that needs a person always shows in the app. Defaults: push for everything except "AI not sure", sound for handoff, order request and waiting too long, no email per event (the "missed something urgent" email covers it, owner decision 3). On `member_settings`: quiet hours (on/off, from, to, every day / weekdays / weekends, IANA time zone, default Europe/Rome), do not disturb until a time (at most 7 days), "missed something urgent" email and daily summary email with its time (null = on for the owner, off for others). The workspace rules (`notifications.workspace_settings`): waiting-too-long limit and who is escalated to (owner, owner and admins, nobody); every member reads them, owner and admins change them. Push and email follow these settings (§9).

### 9. Push and email (PR 3)
- **Web push** (RFC 8291/8292, `Lib.Net.Http.WebPush`): VAPID keys only from the server's environment (`Notifications__Push__PublicKey`, `__PrivateKey`, `__Subject`); without them push is off and nothing else changes. A browser subscribes with `POST /api/v1/notifications/push/subscriptions`; the endpoint must be https on a known push service (FCM, Mozilla, Apple, Windows; default port, no user info, 2048 characters at most) and the keys must be a P-256 point and a 16-byte secret (SEC-05). Endpoint and keys are stored encrypted with Data Protection, found again by a SHA-256 hash, and never returned (SEC-28). The same browser again updates its row; a member removes only their own (SEC-06). `notifications.browser_subscriptions`, RLS.
- **Who gets what.** When a notification is created, every member who can see it, except the one who caused it, gets a push (if they have a browser) and an email (if they turned email on for that type) by their own settings; nothing during their quiet hours or do not disturb. Pushes are queued (`notifications.push_deliveries`, payload encrypted) in the same request and sent by the Workers host (`PushDispatcher`, `notifications.due_push`): claimed by delete, so never twice, and not retried — a late alert is worse than none. TTL one day; urgency high for handoff, order request, waiting too long and escalations. A browser the push service no longer knows (404/410) or that failed 5 times in a row is forgotten.
- **Content.** The payload carries the type, IDs, channel, the customer's first name at most and the member's language: never message text, notes or the AI's words (SEC-37). A member can hide names outside the app (`show_names_outside`); the email does the same.
- **Escalation** (owner decision 4): the push to the owner (or owner and admins) ignores quiet hours and do not disturb, since it exists for when nobody answered. The "missed something urgent" email goes to every member who can see it and has it on (owner by default).
- **Daily summary** (owner decision 3): at the member's chosen time in their time zone, once a day, counts only (open, new, resolved, escalated in the last 24 hours, of what they can see); no email on a day with nothing. Found through `notifications.active_workspaces`.
- **Email** goes through the module's own outbox (`notifications.email_outbox`, ADR 0013), delivered by the Workers host; Italian or English by the member's language; links to the dashboard only.
- `POST /push/test` queues a test push to the member's own browsers.

### 10. The screens (PR 5)
The sidebar's Notifications entry shows the unread count and opens the Notifications page, like every other entry (owner's decision 2026-12-11: no panel; the first version opened a popover with the latest 20). Do not disturb for an hour sits in the page header next to "Mark all as read". The page has four counts (needs a person, for you, unread, closed today), five views (needs a person, for you, mentions, all, resolved), a type filter, days, select / mark read / resolve, snooze (in an hour, this evening, tomorrow 09:00), a customer's open work as one row ("Marco · 3 updates", resolve all), the snoozed list and a read-only view of the member's alert settings. Opening a notification marks it read, never resolved. Handoff, waiting too long, hot lead and follow-up due also show a toast with "Open chat" and "Later" (snooze an hour), not in do not disturb; mentions and order requests keep their own alerts. The dashboard reads everything again after `notificationCreated` / `notificationsChanged`.

### 11. Later PRs of the same plan
The Settings screen, sound and browser push sign-up in PR 6 (design canvas: Notifications, Notifications bell, Settings · Notifications, approved 2026-12-08). Not built yet, because nothing raises them today: channel disconnected (no token-expiry detection yet), AI usage 80/100% (no metering yet), "AI not sure" (the AI gives no such signal yet). Hot lead and follow-up due are raised by the Leads work (Issue #157 PR 5a) through `INotificationCenter`.

## Alternatives considered
- **A recipient row per member for team notifications.** Needs the member list at creation time and misses members who join later; the read timestamp plus state rows do the same with fewer rows.
- **Its own hub.** A second WebSocket per dashboard for the same session; the contract keeps one.
- **Integration events (MassTransit).** The modules talk in-process through contracts today; a bus can come later without changing the contract.

## Consequences
- New tables `notifications.notifications`, `notification_states`, `member_settings`, `event_preferences`, `workspace_settings`, all with RLS (SEC-11). A Critical isolation test for the module is still to be added (the API tests cover wrong tenant and wrong member meanwhile).
- Contact merges move notifications to the kept contact (`IContactMergeStep`). Per-contact erasure (Issue #75) must delete a contact's notifications too.
