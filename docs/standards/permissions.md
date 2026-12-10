# Permissions

_Status: Phase 1. Roles: ADR 0011. Enforcement: SEC-10._

The API checks every permission on the server, reading the member's **current** role from the database on each request (a role change applies immediately). The dashboard only hides what a role can't do; that is never the security.

| Permission | Owner | Admin | Member |
|---|:-:|:-:|:-:|
| `team.view` — see members | ✅ | ✅ | ✅ |
| `team.invite` — invite, resend, revoke invitations (role Member) | ✅ | ✅ | ❌ |
| `team.invite_admin` — invite with role Admin | ✅ | ❌ | ❌ |
| `team.change_role` — Admin ⇄ Member | ✅ | ❌ | ❌ |
| `team.remove_member` — remove a Member | ✅ | ✅ | ❌ |
| `team.remove_admin` — remove an Admin | ✅ | ❌ | ❌ |
| Inbox work (read, reply, take over / return to AI, notes, status, assign, edit contacts) | ✅ | ✅ | ✅ |
| Orders — see, create (confirmed), edit, approve and reject order requests (ADR 0025; audited) | ✅ | ✅ | ✅ |
| Leads work — list and filter leads, set status, owner and follow-up, create tags and put them on leads, bulk changes (ADR 0034) | ✅ | ✅ | ✅ |
| Rename and delete tags (deleting removes the tag from every lead) | ✅ | ✅ | ❌ |
| See custom lead statuses and put them on leads (ADR 0037) | ✅ | ✅ | ✅ |
| Create, rename, recolour, reorder and delete custom lead statuses (deleting sends their leads back to the group; ADR 0037) | ✅ | ✅ | ❌ |
| `leads.export` — download leads as CSV (the list's filters, at most 5000 rows; audited — it contains customers' contact details) | ✅ | ✅ | ❌ |
| Customers — list customers with their order totals, filter and search (Issue #168) | ✅ | ✅ | ✅ |
| `customers.export` — download customers as CSV (the list's filters, at most 5000 rows; audited — it contains customers' contact details) | ✅ | ✅ | ❌ |
| Merge contacts — see duplicate suggestions, dismiss them, merge two contacts of one person (ADR 0035; no undo, audited) | ✅ | ✅ | ❌ |
| Notifications — list, mark read or unread, snooze (own state), resolve the team's and their own (ADR 0036); another member's are never visible | ✅ | ✅ | ✅ |
| Notifications — own alert settings (preferences, quiet hours, do not disturb), own browsers for push (add, list, remove, test) and read the workspace rules (ADR 0036 §8, §9); another member's browsers are never visible | ✅ | ✅ | ✅ |
| Notifications — change the workspace rules: waiting-too-long limit, who is escalated to (ADR 0036 §7) | ✅ | ✅ | ❌ |
| `channels.manage` — connect and disconnect channels (Facebook Pages) | ✅ | ✅ | ❌ |
| `catalog.view` — see products, variants, prices, stock and photos | ✅ | ✅ | ✅ |
| `catalog.manage` — create and edit products and their photos, CSV import (ADR 0018, 0031) | ✅ | ✅ | ❌ |
| `ai.view` — see the questions the AI couldn't answer and the taught answers | ✅ | ✅ | ✅ |
| `ai.teach` — answer those questions, add and edit taught answers (ADR 0019) | ✅ | ✅ | ❌ |
| `ai.trace` — "Why this answer" for an AI reply, and 👍/👎 on AI replies (own rating; ADR 0026 §6) | ✅ | ✅ | ✅ |
| `ai.feedback.export` — download 👎 replies as eval cases (they contain customers' words) | ✅ | ✅ | ❌ |
| `knowledge.view` — see shipping zones, shop policies, the FAQ and knowledge sources (Settings → Shop knowledge) | ✅ | ✅ | ✅ |
| `knowledge.manage` — change shipping zones and shop policies (ADR 0020), add, delete, review and use knowledge sources for the AI, test a question (ADR 0029); the FAQ follows `ai.teach` | ✅ | ✅ | ❌ |
| `inbox.saved_replies.manage` — create, edit and delete saved replies (ADR 0022); every member uses them with `/` | ✅ | ✅ | ❌ |
| Delete a team note — own notes for everyone; any note for Owner and Admin (ADR 0021) | ✅ | ✅ | own |
| Settings, AI settings _(with those modules)_ | ✅ | ✅ | ❌ |
| Billing, workspace deletion, ownership transfer _(later)_ | ✅ | ❌ | ❌ |

## Rules
- A workspace has **exactly one Owner**. The Owner can't be removed, demoted or invited; ownership transfer comes later.
- Invitations carry the role **Admin** or **Member** only.
- Removing a member deletes their membership and signs out all their sessions for that workspace.
- Resources of another workspace answer **404**, never 403 (SEC-06).
- Team changes are audited (SEC-47) and will require re-authentication once it exists (ADR 0010, PR 3b).

## In code
`Nihasdesk.Modules.Identity.Domain.RolePermissions` holds this table; endpoints declare the permission they need (`RequirePermission`). Change both together, with a test per role. Work every role may do (inbox, contacts) uses `Identity.Contracts.RequireTeamMember`: the user must still be a member of the workspace.
