using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Contacts.Contracts;

namespace Nihasdesk.Modules.AiAgent.Infrastructure;

/// <summary>
/// AiAgent's part of a contact merge (ADR 0035): conversation memories and order drafts follow their
/// conversations to the kept contact. Tenant-scoped context only (CLAUDE.md rule 1).
/// </summary>
internal sealed class AiContactMerge(AiDbContext db) : IContactMergeStep
{
    public Task<string?> CheckAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken) => Task.FromResult<string?>(null);

    public async Task MoveAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken)
    {
        await db.Memory.Where(m => m.ContactId == mergedId)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.ContactId, keptId), cancellationToken);
        await db.Drafts.Where(d => d.ContactId == mergedId)
            .ExecuteUpdateAsync(s => s.SetProperty(d => d.ContactId, keptId), cancellationToken);
    }
}
