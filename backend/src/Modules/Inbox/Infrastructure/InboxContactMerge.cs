using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Contacts.Contracts;

namespace Nihasdesk.Modules.Inbox.Infrastructure;

/// <summary>
/// Inbox's part of a contact merge (ADR 0035): the conversations move to the kept contact. A conversation is
/// unique per contact and channel, so two conversations on one channel refuse the merge (ADR 0035 §4).
/// Tenant-scoped context only (CLAUDE.md rule 1).
/// </summary>
internal sealed class InboxContactMerge(InboxDbContext db) : IContactMergeStep
{
    public const string SameChannel = "customer.merge_same_channel";

    public async Task<string?> CheckAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken)
    {
        var kept = db.Conversations.Where(c => c.ContactId == keptId).Select(c => c.Channel);
        var clash = await db.Conversations.AnyAsync(c => c.ContactId == mergedId && kept.Contains(c.Channel), cancellationToken);
        return clash ? SameChannel : null;
    }

    public Task MoveAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken) =>
        db.Conversations.Where(c => c.ContactId == mergedId)
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.ContactId, keptId), cancellationToken);
}
