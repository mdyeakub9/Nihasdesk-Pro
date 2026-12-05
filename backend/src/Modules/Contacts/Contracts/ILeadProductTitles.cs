namespace Nihasdesk.Modules.Contacts.Contracts;

/// <summary>
/// Names of active catalog products, for a lead's products of interest and timeline (Issue #157 PR 2).
/// Defined here and implemented by Commerce, so Contacts doesn't reference Commerce (CLAUDE.md rule 2).
/// Current workspace only; inactive or unknown products are missing from the result.
/// </summary>
public interface ILeadProductTitles
{
    Task<IReadOnlyDictionary<Guid, string>> TitlesAsync(IReadOnlyCollection<Guid> productIds, CancellationToken cancellationToken);
}
