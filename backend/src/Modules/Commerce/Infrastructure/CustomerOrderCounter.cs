using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Commerce.Domain;
using Nihasdesk.Modules.Contacts.Contracts;

namespace Nihasdesk.Modules.Commerce.Infrastructure;

/// <summary>
/// Counts a person's confirmed orders and sends the whole count to Contacts (Issue #168), after a confirmed
/// order and after a contact merge. A repeated call never counts twice.
/// </summary>
internal sealed class CustomerOrderCounter(CommerceDbContext db, ICustomerOrderStats customers)
{
    public async Task RecountAsync(Guid contactId, CancellationToken ct)
    {
        var confirmed = db.Orders.AsNoTracking().Where(o => o.ContactId == contactId && o.Status == OrderStatus.Confirmed);
        var count = await confirmed.CountAsync(ct);
        var total = await confirmed.SumAsync(o => o.Total, ct);
        // Phase 1 sells in one currency per shop; the newest order's currency labels the sum.
        var newest = await confirmed
            .OrderByDescending(o => o.DecidedAt)
            .ThenByDescending(o => o.Number)
            .Select(o => new { o.Currency, o.DecidedAt })
            .FirstOrDefaultAsync(ct);
        await customers.SetAsync(contactId, new CustomerOrderStats(count, total, newest?.Currency, newest?.DecidedAt), ct);
    }
}

/// <summary>Commerce's part of a contact merge (ADR 0035): the orders move, then the kept contact's totals are counted again.</summary>
internal sealed class CommerceContactMerge(CommerceDbContext db, CustomerOrderCounter counter) : IContactMergeStep
{
    public Task<string?> CheckAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken) => Task.FromResult<string?>(null);

    public async Task MoveAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken)
    {
        await db.Orders.Where(o => o.ContactId == mergedId)
            .ExecuteUpdateAsync(s => s.SetProperty(o => o.ContactId, keptId), cancellationToken);
        await counter.RecountAsync(keptId, cancellationToken);
    }
}
