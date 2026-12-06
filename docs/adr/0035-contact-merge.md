# ADR 0035: Merging two contacts of one person

Date: 2026-12-07 · Status: Accepted (owner, Issue #168)

## Context
PRD 4.5 asks: "Merge contacts (manual; suggested merge when phone/email match)". A contact is made on each person's first message per channel identity (ADR 0016). So one person who writes on Messenger and on the website, or leaves a phone number in two chats, can end up as two contacts. Then they have two leads, two order histories and two timelines.

The contact's data is spread over modules. Contacts holds the identities, tags, interests and lead timeline. Inbox holds the conversations, unique per contact and channel. Commerce holds the orders and AiAgent the conversation memories and order drafts. Other modules reference Contacts, but Contacts references none of them.

## Decision

### 1. Who and how
- Only **Owner and Admin** merge, see duplicate suggestions and dismiss them (owner decision 2). A merge is audited as `contact.merged`.
- The team picks the contact to **keep**; the other contact is moved into it and then deleted. There is no undo.

### 2. Suggestions
- `GET /api/v1/customers/duplicates` lists pairs of contacts with the same **email** (case ignored) or the same **phone** (the last 9 digits, when there are at least 9). The two keys are columns on `contacts.contacts` (`email_key`, `phone_key`, indexed), kept by `Contact` whenever the email or phone changes. They are not PostgreSQL generated columns, because a generated column refuses explicit values on insert and breaks the Critical RLS check that copies a row with `INSERT … SELECT *`.
- "Not the same person" stores the pair in `contacts.duplicate_dismissals` (RLS), and the pair is not suggested again. Dismissing never blocks a manual merge.

### 3. What happens to the data
- **Contacts:** identities, lead timeline and tags move (up to the tag limit per contact). Products of interest move; when both contacts have the same product, the rows are joined (taps added, "wants it" kept, earliest first and newest last time).
- **Lead:** the stronger status wins: customer > hot > warm > support > lost > spam > new. On a tie the kept contact's status stays. The winner's reason and lost reason come with it. Owner and follow-up stay on the kept contact, or come from the other one when the kept contact has none.
- **Facts:** name, phone, email and language stay on the kept contact. Empty ones are filled from the other contact. The notes of both are joined. The earliest first channel and the latest activity are kept.
- The timeline gets a `merged` entry with the other contact's name and the member who merged.
- **Other modules** move their own rows through `IContactMergeStep` (Contacts.Contracts), so Contacts still references no module:
  - Inbox moves the conversations.
  - Commerce moves the orders and then counts the kept contact's order totals again (`ICustomerOrderStats`).
  - AiAgent moves conversation memories and order drafts.

### 4. When a merge is refused
- If both contacts have an identity on the **same channel**, the merge is refused with `customer.merge_same_channel` (owner decision 1). Inbox keeps one conversation per contact and channel, and replies go to that channel identity. Joining two conversations of one channel (messages, notes, media) is left for later.
- Each step may also refuse first (`CheckAsync`). Nothing is moved until every step agreed.

### 5. Failure halfway
The modules have separate DbContexts, so there is no single transaction. Every step only moves rows from the other contact to the kept one, so running it again does no harm. Contacts runs last, in one transaction, and deletes the other contact only then. If something fails, the other contact still exists and the same merge can simply be run again.

## Alternatives considered
- **Join conversations of the same channel now.** That means moving messages, notes, attachments and rich-message tokens, and choosing which identity replies go to. This is too risky for Phase 1, so those merges are refused instead.
- **Contacts calls every module's contract.** That needs references from Contacts to Inbox, Commerce and AiAgent, but those modules already reference Contacts, so it would be a cycle. The step interface reverses the direction.
- **Suggestions computed in memory.** That doesn't scale with large workspaces. The indexed keys keep the query in the database.

## Consequences
- An additive migration `AddContactMerge`: two key columns with indexes, filled from the existing emails and phones, and one new table with RLS.
- A new module that stores `contact_id` must add an `IContactMergeStep`, or its rows keep pointing at a contact that no longer exists.
