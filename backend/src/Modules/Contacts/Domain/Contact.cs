using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Domain;

/// <summary>One person who wrote to the workspace, across all their channels (PRD 4.5).</summary>
internal sealed class Contact : TenantEntity
{
    public const int NameMaxLength = 200;
    public const int PhoneMaxLength = 50;
    public const int EmailMaxLength = 254;
    public const int LanguageMaxLength = 10;
    public const int NotesMaxLength = 2000;

    private Contact(Guid tenantId, string? name)
        : base(tenantId)
    {
        Name = name;
    }

    public string? Name { get; private set; }

    public string? Phone { get; private set; }

    public string? Email { get; private set; }

    public string? Language { get; private set; }

    public string? Notes { get; private set; }

    /// <summary>One of <see cref="LeadStatuses"/>; the same on every channel of the person (ADR 0034).</summary>
    public string LeadStatus { get; private set; } = LeadStatuses.New;

    /// <summary>Why code set the status (one of <see cref="LeadReasons"/>); null when the team set it.</summary>
    public string? LeadReason { get; private set; }

    public Guid? LeadReasonProductId { get; private set; }

    public Guid? LeadReasonOrderId { get; private set; }

    public DateTimeOffset? LeadReasonAt { get; private set; }

    /// <summary>One of <see cref="LostReasons"/>, only while the status is lost.</summary>
    public string? LostReason { get; private set; }

    public DateTimeOffset? LeadStatusChangedAt { get; private set; }

    /// <summary>The channel of the first message (<see cref="ChannelKind"/>); null for contacts from before ADR 0034 without one.</summary>
    public string? SourceChannel { get; private set; }

    public static Contact Create(Guid tenantId, string? name, string? sourceChannel = null) =>
        new(tenantId, Clean(name, NameMaxLength)) { SourceChannel = sourceChannel };

    /// <summary>
    /// A team member's choice wins over everything (ADR 0034 §2); the code reason explained the old status,
    /// so it goes. Null when nothing changed.
    /// </summary>
    public LeadChange? SetLeadByTeam(string status, string? lostReason, DateTimeOffset now)
    {
        if (!LeadStatuses.All.Contains(status))
        {
            throw new ArgumentException($"Unknown lead status '{status}'.", nameof(status));
        }

        if (lostReason is not null && !LostReasons.All.Contains(lostReason))
        {
            throw new ArgumentException($"Unknown lost reason '{lostReason}'.", nameof(lostReason));
        }

        var lost = status == LeadStatuses.Lost ? lostReason : null;
        if (status == LeadStatus && lost == LostReason)
        {
            return null;
        }

        var from = LeadStatus;
        LeadStatus = status;
        LostReason = lost;
        LeadReason = null;
        LeadReasonProductId = null;
        LeadReasonOrderId = null;
        LeadReasonAt = null;
        if (from != status)
        {
            LeadStatusChangedAt = now;
        }

        return new LeadChange(from, status, lost);
    }

    /// <summary>
    /// A code rule (ADR 0034 §2): "Lo voglio" and an order request make a new or warm lead hot; a confirmed
    /// order makes anyone a customer. Lost, support, spam and customer are never changed by a tap or a request.
    /// Null when the rule doesn't apply.
    /// </summary>
    public LeadChange? ApplyLeadRule(string reason, Guid? productId, Guid? orderId, DateTimeOffset at)
    {
        var target = reason switch
        {
            LeadReasons.TappedBuy or LeadReasons.OrderRequested =>
                LeadStatus is LeadStatuses.New or LeadStatuses.Warm ? LeadStatuses.Hot : null,
            LeadReasons.OrderConfirmed => LeadStatus != LeadStatuses.Customer ? LeadStatuses.Customer : null,
            _ => throw new ArgumentException($"Unknown lead reason '{reason}'.", nameof(reason)),
        };
        if (target is null)
        {
            return null;
        }

        var from = LeadStatus;
        LeadStatus = target;
        LostReason = null;
        LeadReason = reason;
        LeadReasonProductId = productId;
        LeadReasonOrderId = orderId;
        LeadReasonAt = at;
        LeadStatusChangedAt = at;
        return new LeadChange(from, target, reason);
    }

    /// <summary>Fills the name from the channel profile only when the team hasn't set one.</summary>
    public void SuggestName(string? name)
    {
        Name ??= Clean(name, NameMaxLength);
    }

    public void Update(string? name, string? phone, string? email, string? language, string? notes)
    {
        Name = Clean(name, NameMaxLength);
        Phone = Clean(phone, PhoneMaxLength);
        Email = Clean(email, EmailMaxLength);
        Language = Clean(language, LanguageMaxLength);
        Notes = Clean(notes, NotesMaxLength);
    }

    private static string? Clean(string? value, int maxLength)
    {
        var trimmed = value?.Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return null;
        }

        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
    }
}

/// <summary>A contact's address on one channel, e.g. a Messenger PSID or a widget visitor ID.</summary>
internal sealed class ContactIdentity : TenantEntity
{
    public const int ChannelMaxLength = 20;
    public const int ExternalIdMaxLength = 200;

    private ContactIdentity(Guid tenantId, Guid contactId, string channel, string externalId)
        : base(tenantId)
    {
        ContactId = contactId;
        Channel = channel;
        ExternalId = externalId;
    }

    public Guid ContactId { get; private set; }

    public string Channel { get; private set; }

    public string ExternalId { get; private set; }

    public static ContactIdentity Create(Guid tenantId, Guid contactId, string channel, string externalId)
    {
        if (contactId == Guid.Empty)
        {
            throw new ArgumentException("ContactId is required.", nameof(contactId));
        }

        if (string.IsNullOrWhiteSpace(externalId) || externalId.Length > ExternalIdMaxLength)
        {
            throw new ArgumentException("External ID is required and at most 200 characters.", nameof(externalId));
        }

        return new ContactIdentity(tenantId, contactId, channel, externalId);
    }
}
