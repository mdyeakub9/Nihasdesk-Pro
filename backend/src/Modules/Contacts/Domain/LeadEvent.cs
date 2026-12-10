using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Domain;

/// <summary>A lead change: from, to, and why (a code reason or the lost reason).</summary>
internal sealed record LeadChange(string? From, string? To, string? Reason);

/// <summary>What happened on a lead's timeline. Stored as this text.</summary>
internal static class LeadEventKind
{
    public const int MaxLength = 30;

    /// <summary>From and to: lead statuses.</summary>
    public const string StatusChanged = "status_changed";

    /// <summary>From and to: the team members' user IDs (empty = nobody).</summary>
    public const string OwnerChanged = "owner_changed";

    /// <summary>From and to: follow-up times (ISO 8601, UTC; empty = none).</summary>
    public const string FollowUpChanged = "follow_up_changed";

    /// <summary>To: the tag's name when it was added (kept if the tag is renamed or deleted).</summary>
    public const string TagAdded = "tag_added";

    /// <summary>From: the tag's name.</summary>
    public const string TagRemoved = "tag_removed";

    /// <summary>From and to: custom status names (ADR 0037; empty = none), kept if the status is renamed or deleted.</summary>
    public const string CustomStatusChanged = "custom_status_changed";

    /// <summary>From: the merged contact's name (ADR 0035); its own timeline entries moved here too.</summary>
    public const string Merged = "merged";
}

/// <summary>
/// One entry of a lead's timeline (ADR 0034 §3): who changed what and why. <see cref="UserId"/> is the
/// team member, null when code changed it. Deleted with the contact.
/// </summary>
internal sealed class LeadEvent : TenantEntity
{
    public const int ValueMaxLength = 40;

    private LeadEvent(Guid tenantId, Guid contactId, string kind, DateTimeOffset at)
        : base(tenantId)
    {
        ContactId = contactId;
        Kind = kind;
        At = at;
    }

    public Guid ContactId { get; private set; }

    /// <summary>One of <see cref="LeadEventKind"/>.</summary>
    public string Kind { get; private set; }

    public string? FromValue { get; private set; }

    public string? ToValue { get; private set; }

    /// <summary>A <c>LeadReasons</c> value when code changed it, a <c>LostReasons</c> value for a team's "lost".</summary>
    public string? Reason { get; private set; }

    public Guid? ProductId { get; private set; }

    public Guid? OrderId { get; private set; }

    public Guid? UserId { get; private set; }

    public DateTimeOffset At { get; private set; }

    public static LeadEvent StatusChanged(Guid tenantId, Guid contactId, LeadChange change, Guid? userId, Guid? productId, Guid? orderId, DateTimeOffset at) =>
        Of(tenantId, contactId, LeadEventKind.StatusChanged, change, userId, at, productId, orderId);

    /// <summary>A team member's change of owner, follow-up or tags.</summary>
    public static LeadEvent ByTeam(Guid tenantId, Guid contactId, string kind, LeadChange change, Guid userId, DateTimeOffset at) =>
        Of(tenantId, contactId, kind, change, userId, at, productId: null, orderId: null);

    private static LeadEvent Of(
        Guid tenantId, Guid contactId, string kind, LeadChange change, Guid? userId, DateTimeOffset at, Guid? productId, Guid? orderId)
    {
        if (contactId == Guid.Empty)
        {
            throw new ArgumentException("ContactId is required.", nameof(contactId));
        }

        return new LeadEvent(tenantId, contactId, kind, at)
        {
            FromValue = Fit(change.From),
            ToValue = Fit(change.To),
            Reason = change.Reason,
            ProductId = productId,
            OrderId = orderId,
            UserId = userId,
        };
    }

    private static string? Fit(string? value) => value is null || value.Length <= ValueMaxLength ? value : value[..ValueMaxLength];
}
