namespace Nihasdesk.Modules.Contacts.Contracts;

/// <summary>A contact's lead status (PRD 4.5, ADR 0034). Stored as this text.</summary>
public static class LeadStatuses
{
    public const int MaxLength = 20;

    public const string New = "new";

    public const string Warm = "warm";

    public const string Hot = "hot";

    public const string Customer = "customer";

    public const string Lost = "lost";

    public const string Support = "support";

    public const string Spam = "spam";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        New, Warm, Hot, Customer, Lost, Support, Spam,
    };
}

/// <summary>Why code changed the lead status (ADR 0034 §2). Stored as this text; empty when the team set it.</summary>
public static class LeadReasons
{
    public const int MaxLength = 30;

    /// <summary>The customer tapped "Lo voglio" on a product card (ADR 0032 §6).</summary>
    public const string TappedBuy = "tapped_buy";

    /// <summary>An order request was created for the contact.</summary>
    public const string OrderRequested = "order_requested";

    /// <summary>An order of the contact was confirmed by a person.</summary>
    public const string OrderConfirmed = "order_confirmed";
}

/// <summary>Why the team marked a lead lost. Stored as this text.</summary>
public static class LostReasons
{
    public const int MaxLength = 30;

    public const string Price = "price";

    public const string NoStock = "no_stock";

    public const string NoReply = "no_reply";

    public const string BoughtElsewhere = "bought_elsewhere";

    public const string Other = "other";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Price, NoStock, NoReply, BoughtElsewhere, Other,
    };
}

/// <summary>
/// A contact's lead. <paramref name="Reason"/> is one of <see cref="LeadReasons"/> when code set the status,
/// null when the team did; <paramref name="LostReason"/> only with <see cref="LeadStatuses.Lost"/>.
/// </summary>
public sealed record LeadInfo(
    Guid ContactId,
    string Status,
    string? Reason,
    Guid? ReasonProductId,
    Guid? ReasonOrderId,
    DateTimeOffset? ReasonAt,
    string? LostReason,
    DateTimeOffset? StatusChangedAt);

/// <summary>
/// The lead of a contact (ADR 0034), current workspace only (CLAUDE.md rule 1): contacts of another
/// workspace are missing or ignored. Every change is written to the lead's timeline.
/// "Lo voglio" goes through <see cref="IContactInterest.RecordAsync"/>, which saves the interest and the hot lead together.
/// </summary>
public interface IContactLead
{
    /// <summary>Leads by contact ID; IDs of other workspaces are simply missing from the result.</summary>
    Task<IReadOnlyDictionary<Guid, LeadInfo>> GetAsync(IReadOnlyCollection<Guid> contactIds, CancellationToken cancellationToken);

    /// <summary>
    /// A team member's choice: any status wins and the code reason goes. <paramref name="lostReason"/> is kept
    /// only with <see cref="LeadStatuses.Lost"/>. False when the contact isn't in the current workspace.
    /// </summary>
    Task<bool> SetByTeamAsync(Guid contactId, string status, string? lostReason, Guid userId, CancellationToken cancellationToken);

    /// <summary>An order request was created: a new or warm lead becomes hot.</summary>
    Task OrderRequestedAsync(Guid contactId, Guid orderId, DateTimeOffset at, CancellationToken cancellationToken);

    /// <summary>A person confirmed an order (a team order, or an approved request): the contact is a customer.</summary>
    Task OrderConfirmedAsync(Guid contactId, Guid orderId, Guid userId, DateTimeOffset at, CancellationToken cancellationToken);
}
