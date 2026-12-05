# ADR 0034: The lead lives on the contact

Date: 2026-12-05 · Status: Accepted (owner, Issue #157)

## Context
PRD 4.5 asks for a lead classification (new lead, hot lead, customer, support, spam), a lead list and "who to follow up today" (user story 5). The brief's goal is that every conversation becomes a known lead or customer.

Until now the lead status was a column of each **conversation** (`inbox.conversations.lead_status`, with the "Lo voglio" reason from ADR 0032 §6). A contact is one person across channels (ADR 0016), so the same person could be "hot" on Messenger and "new" on Instagram, and a lead list would show them twice. An approved order didn't make anyone a customer, and nothing recorded who changed a status or why.

## Decision

### 1. One lead per contact, in the Contacts module
The lead fields move to `contacts.contacts`. No new module: CLAUDE.md fixes the module list, and a lead is a state of the contact, read wherever the contact is read.

| Column | Meaning |
|---|---|
| `lead_status` | `new`, `warm`, `hot`, `customer`, `lost`, `support`, `spam` (text, default `new`) |
| `lead_reason`, `lead_reason_product_id`, `lead_reason_order_id`, `lead_reason_at` | why code set the status (`tapped_buy`, `order_requested`, `order_confirmed`); empty when the team set it |
| `lost_reason` | only with `lost`: `price`, `no_stock`, `no_reply`, `bought_elsewhere`, `other` |
| `lead_status_changed_at` | when the status last changed |
| `source_channel` | the channel of the contact's first message |

Owner, follow-up date and note, tags, last activity and the score come with the PRs that use them (Issue #157 PR 2 and PR 5), each with its own additive migration.

### 2. Who may change the status
- **The team** may set any status (and the lost reason) from the inbox, later from the lead list. The code reason is cleared, because it explained the old status.
- **Code rules** only move a lead forward:
  - "Lo voglio" on a product card (ADR 0032 §6) and a new **order request** → `hot`, only from `new` or `warm`.
  - A **confirmed order** (a team order, or an approved request) → `customer` from any status: a person confirmed it, so it is the team's decision too.
  - `lost`, `support`, `spam` and `customer` are never changed by a tap or a request.
- **The AI** (PR 5, tool `create_lead`) may only suggest `warm`, `hot`, `support` or `spam`, under the same rule as code: never `customer` or `lost`, never over a status the team set. The model never sees or sends a tenant id (rule 1).

### 3. Every change is on the lead's timeline
`contacts.lead_events` (RLS, deleted with the contact for erasure, #75): kind (`status_changed` for now), from and to value, reason, product id, order id, the team member (empty for code), time. The lead list's timeline (PR 2) reads it together with products of interest and orders.

### 4. How other modules use it
A new contract `IContactLead` (in process, like `IContactInterest`, owner decision A of ADR 0032):
- `GetAsync(contactIds)` → status, reason, lost reason, changed at;
- `SetByTeamAsync(contactId, status, lostReason, userId)`;
- `OrderRequestedAsync` / `OrderConfirmedAsync(contactId, orderId, …)`, called by Commerce after the order is saved. Commerce now references Contacts' contracts (Contacts references neither Commerce nor Inbox, so there is no cycle). If recording the lead fails, the order stands and a warning is logged, as with interests.
- "Lo voglio" stays one call: `IContactInterest.RecordAsync(…, buy, …)` saves the interest and the hot lead in one transaction.
- `ContactSummary` gains `LeadStatus`, so the inbox list shows the contact's status without another query.

The inbox API keeps its shape: the conversation summary's `leadStatus` is now the contact's status, `PATCH /conversations/{id}` with `leadStatus` (and the new optional `lostReason`) changes the contact, and the detail's `lead` reads the contact's reason.

### 4b. Working the leads (PR 2)
`/api/v1/leads` and `/api/v1/tags` live in the Contacts module, because a lead is a contact:
- **Owner** (`owner_id`): the team member who follows the lead up. It is separate from the conversation assignee and the two are not synced (owner decision 3); only a current team member can be owner.
- **Follow-up** (`follow_up_at`, note up to 500 characters): one per lead; clearing the time clears the note. The reminder notification comes in PR 5 (owner decision 2).
- **Tags**: per workspace, up to 100, names up to 30 characters, unique ignoring case; up to 10 per lead. Any member creates and applies them, Owner and Admin rename and delete (owner decision 1).
- **Last activity** (`last_activity_at`): the newest customer message, kept by `IContactDirectory.FindOrCreateAsync` on every inbound message; the list is sorted by it by default (also by created, or by follow-up).
- Owner, follow-up and tag changes go on the timeline (`owner_changed`, `follow_up_changed`, `tag_added`, `tag_removed`; a tag's name is stored so the entry outlives a deleted tag).
- **Bulk** changes take up to 100 leads; IDs of another workspace are skipped like unknown ones.
- **CSV export**: Owner and Admin, the list's filters, at most 5000 rows (header `X-Export-Truncated` when cut), audited `leads.exported`, cells starting with `= + - @` get a leading `'` (SEC-23).
- Product names on the lead detail come through `Contacts.Contracts.ILeadProductTitles`, implemented by Commerce, so Contacts does not reference Commerce.
- The inbox list takes `contactId`, so the lead detail can list the person's conversations.

### 5. Moving the data: expand → migrate → contract
- **Expand (PR 1):** additive migration `AddLeadToContacts`: new nullable columns (status with default `new`), the `lead_events` table, and a backfill in the same migration. Each contact gets the strongest status of its conversations (`customer` > `hot` > `spam` > `support` > `new`) with the reason of that conversation, and `source_channel` from its first channel identity. The backfill reads `inbox.conversations` only when it exists (Contacts migrates before Inbox; a new database has no data to move).
- From PR 1 on, the Inbox no longer reads or writes `inbox.conversations.lead_status` and `lead_reason*`; the columns stay mapped so inserts keep working.
- **Contract (PR 6):** a later migration drops those columns, after PR 1 has run on every environment.

## Alternatives considered
- **Keep the status per conversation and show "the highest" in the list:** cheap, but the team would still change one channel and see another unchanged, and code rules would have to pick a conversation.
- **A new Leads module with its own schema:** cleaner name, but it would duplicate the contact (name, channels, merge, erasure) and need cross-module joins for every list; CLAUDE.md fixes the module list.
- **An integration event bus for order and tap signals:** right later (RabbitMQ is in the stack), but not wired yet; in-process contracts keep it testable now (as ADR 0032 decision A).

## Consequences
- Lead status is the same on every channel of a person; the inbox list and Overview count hot leads per person.
- Commerce depends on `Contacts.Contracts`.
- New table `contacts.lead_events` with RLS; tenant isolation tests cover it.
- The old inbox columns are dead weight until the contract step (PR 6).
