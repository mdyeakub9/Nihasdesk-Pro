# ADR 0037: Custom lead statuses under the built-in groups

Date: 2026-12-10 · Status: Accepted (owner, Issue #189)

## Context
ADR 0034 fixed seven lead statuses: `new`, `warm`, `hot`, `customer`, `lost`, `support`, `spam`. The owner asked to create statuses in Settings, like tags (Issue #185), because shops name their own steps ("Payment pending", "Size confirmed", "Return in progress").

The seven statuses carry rules that must keep working:
- code rules ("Lo voglio" and an order request → `hot`, a confirmed order → `customer`, ADR 0034 §2);
- the AI may only suggest some of them (ADR 0034 §2, lead score branch);
- merge keeps the stronger one (ADR 0035 §3);
- "Unassigned" counts only `new`, `warm`, `hot`; Home counts hot leads; filters and the CSV use them.

## Decision

### 1. Built-in statuses become groups; a workspace adds its own under a group
- The seven built-in statuses stay exactly as they are, and every rule keeps reading them. We call them **groups** in the UI.
- A workspace adds **custom statuses**, each under one group, chosen when it is created and never changed afterwards (a lead in "Payment pending" is always `hot`).
- A lead has its group (`lead_status`, as today) and at most one custom status of that group (`custom_status_id`, nullable).
- Built-in names are not renamed or hidden for now (they are translated in en and it).

### 2. Data
New table `contacts.custom_lead_statuses` (tenant-owned, RLS):

| Column | Meaning |
|---|---|
| `name`, `name_key` | up to 30 characters; unique per workspace ignoring case |
| `status_group` | one of the seven built-in statuses |
| `color` | one of `brand`, `blue`, `green`, `amber`, `red`, `gray` (design-system tokens, no free colours) |
| `position` | the order within the workspace's list |

Up to 30 per workspace. `contacts.contacts.custom_status_id` references it with `ON DELETE SET NULL`.

### 3. Rules
- **The team** sets a group with an optional custom status; the custom status must be of that group (else `lead_status.group_mismatch`). Setting a group without one clears it.
- **Code rules and merge**: whenever the group changes, the custom status is cleared (it belonged to the old group). A merge that keeps the other contact's status takes its custom status too.
- **The AI** never sets a custom status; it works on groups only.
- **Deleting** a custom status sends its leads back to their group (the column is cleared by the database). No timeline entry is written for that, as with deleted tags.
- Changes of the custom status go on the timeline as `custom_status_changed` with the names (from, to), so the entry outlives a rename or delete.

### 4. API
- `GET /api/v1/lead-statuses`: every member; ordered by position, with the number of leads in each.
- `POST /api/v1/lead-statuses` (name, group, color), `PUT /{id}` (name, color), `DELETE /{id}`, `PUT /order` (all ids in the new order): Owner and Admin (`RequireTeamRole`), new row in docs/standards/permissions.md.
- `PUT /api/v1/leads/{id}/status` and bulk `status` take an optional `customStatusId`.
- The lead summary gains `customStatusId`; the list takes `customStatus=<id>`; counts gain `byCustomStatus`; the CSV gains a "Custom status" column.
- The inbox API is unchanged: the inbox reads the lead through `/api/v1/leads/{contactId}`.

## Alternatives considered
- **Fully free statuses replacing the seven:** every rule above would need a mapping per workspace, the AI's allowed list would be per workspace, and counts on Home would mean nothing. Too much risk for the gain.
- **Rename the seven per workspace:** solves names, not extra steps; translations get harder. Can come later on top of this.
- **Tags instead of statuses:** tags already exist, but a lead can have ten tags and no order; the owner wants one current step.

## Consequences
- One additive migration (`AddCustomLeadStatuses`): a new table with RLS and one nullable column with a foreign key. Nothing changed or dropped.
- The Critical "every `tenant_id` table has RLS" test covers the new table; the new tenant tests live in `backend/tests/Api` until the owner says otherwise.
- The unmerged `feat/lead-ai-score` branch reads `LeadStatus`; it needs a rebase, and its AI path must clear the custom status when it changes the group (it goes through the same domain method, so this follows).
