using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Contacts.Domain;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Infrastructure;

/// <summary>
/// The lead of a contact (ADR 0034). Reads and writes go through the tenant-scoped context, so a contact
/// of another workspace is never found (CLAUDE.md rule 1, SEC-06). Each change is saved with its timeline entry.
/// </summary>
internal sealed class ContactLeads(ContactsDbContext db, ITenantContext tenant, TimeProvider time) : IContactLead
{
    public async Task<IReadOnlyDictionary<Guid, LeadInfo>> GetAsync(IReadOnlyCollection<Guid> contactIds, CancellationToken cancellationToken)
    {
        if (contactIds.Count == 0)
        {
            return new Dictionary<Guid, LeadInfo>();
        }

        return await db.Contacts
            .AsNoTracking()
            .Where(c => contactIds.Contains(c.Id))
            .Select(c => new LeadInfo(
                c.Id, c.LeadStatus, c.LeadReason, c.LeadReasonProductId, c.LeadReasonOrderId, c.LeadReasonAt, c.LostReason, c.LeadStatusChangedAt))
            .ToDictionaryAsync(l => l.ContactId, cancellationToken);
    }

    public async Task<bool> SetByTeamAsync(Guid contactId, string status, string? lostReason, Guid userId, CancellationToken cancellationToken)
    {
        var contact = await db.Contacts.SingleOrDefaultAsync(c => c.Id == contactId, cancellationToken);
        if (contact is null)
        {
            return false;
        }

        var now = time.GetUtcNow();
        if (contact.SetLeadByTeam(status, lostReason, now) is { } change)
        {
            db.LeadEvents.Add(LeadEvent.StatusChanged(tenant.TenantId, contactId, change, userId, productId: null, orderId: null, now));
            await db.SaveChangesAsync(cancellationToken);
        }

        return true;
    }

    public Task OrderRequestedAsync(Guid contactId, Guid orderId, DateTimeOffset at, CancellationToken cancellationToken) =>
        ApplyAsync(contactId, LeadReasons.OrderRequested, userId: null, productId: null, orderId, at, cancellationToken);

    public Task OrderConfirmedAsync(Guid contactId, Guid orderId, Guid userId, DateTimeOffset at, CancellationToken cancellationToken) =>
        ApplyAsync(contactId, LeadReasons.OrderConfirmed, userId, productId: null, orderId, at, cancellationToken);

    private async Task ApplyAsync(
        Guid contactId, string reason, Guid? userId, Guid? productId, Guid? orderId, DateTimeOffset at, CancellationToken ct)
    {
        var contact = await db.Contacts.SingleOrDefaultAsync(c => c.Id == contactId, ct);
        if (contact is not null && Apply(db, tenant.TenantId, contact, reason, userId, productId, orderId, at))
        {
            await db.SaveChangesAsync(ct);
        }
    }

    /// <summary>Applies a code rule and adds its timeline entry; the caller saves. False when the rule didn't apply.</summary>
    internal static bool Apply(
        ContactsDbContext db, Guid tenantId, Contact contact, string reason, Guid? userId, Guid? productId, Guid? orderId, DateTimeOffset at)
    {
        if (contact.ApplyLeadRule(reason, productId, orderId, at) is not { } change)
        {
            return false;
        }

        db.LeadEvents.Add(LeadEvent.StatusChanged(tenantId, contact.Id, change, userId, productId, orderId, at));
        return true;
    }
}
