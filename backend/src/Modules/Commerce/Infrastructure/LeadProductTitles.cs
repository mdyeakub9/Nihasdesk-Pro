using Nihasdesk.Modules.Commerce.Contracts;
using Nihasdesk.Modules.Contacts.Contracts;

namespace Nihasdesk.Modules.Commerce.Infrastructure;

/// <summary>Active product names for the lead list (Issue #157 PR 2), from the tenant-scoped catalog.</summary>
internal sealed class LeadProductTitles(ICatalog catalog) : ILeadProductTitles
{
    public Task<IReadOnlyDictionary<Guid, string>> TitlesAsync(IReadOnlyCollection<Guid> productIds, CancellationToken cancellationToken) =>
        catalog.TitlesAsync(productIds, cancellationToken);
}
