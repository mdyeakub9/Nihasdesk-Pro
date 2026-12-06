namespace Nihasdesk.Modules.Contacts.Contracts;

/// <summary>
/// A person's confirmed orders as Commerce counts them (Issue #168). <paramref name="TotalSpent"/> is in minor
/// units (cents) of <paramref name="Currency"/>, the currency of the newest order; both are ignored when
/// <paramref name="Orders"/> is 0.
/// </summary>
public sealed record CustomerOrderStats(int Orders, long TotalSpent, string? Currency, DateTimeOffset? LastOrderAt);

/// <summary>
/// The order totals shown on the customer list (Issue #168), current workspace only (CLAUDE.md rule 1).
/// Commerce sends the whole count after each confirmed order, so a repeated call never counts twice.
/// </summary>
public interface ICustomerOrderStats
{
    /// <summary>Replaces the contact's totals. False when the contact isn't in the current workspace.</summary>
    Task<bool> SetAsync(Guid contactId, CustomerOrderStats stats, CancellationToken cancellationToken);
}
