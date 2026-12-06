using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Contacts.Contracts;

namespace Nihasdesk.Modules.Contacts.Infrastructure;

/// <summary>
/// Keeps a contact's order totals (Issue #168). The tenant-scoped context means a contact of another
/// workspace is never found (CLAUDE.md rule 1, SEC-06).
/// </summary>
internal sealed class ContactOrderStats(ContactsDbContext db) : ICustomerOrderStats
{
    public async Task<bool> SetAsync(Guid contactId, CustomerOrderStats stats, CancellationToken cancellationToken)
    {
        var contact = await db.Contacts.SingleOrDefaultAsync(c => c.Id == contactId, cancellationToken);
        if (contact is null)
        {
            return false;
        }

        if (contact.SetOrderStats(stats))
        {
            await db.SaveChangesAsync(cancellationToken);
        }

        return true;
    }
}
