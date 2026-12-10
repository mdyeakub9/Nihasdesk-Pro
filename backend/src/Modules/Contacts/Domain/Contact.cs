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

    /// <summary>
    /// The workspace's own status within <see cref="LeadStatus"/> (ADR 0037), or null. Cleared whenever the
    /// group changes, because it belonged to the old group; the database clears it when the status is deleted.
    /// </summary>
    public Guid? CustomStatusId { get; private set; }

    /// <summary>
    /// A team member's custom status (ADR 0037 §3); it must be of the lead's current group. Null clears it.
    /// False when nothing changed.
    /// </summary>
    public bool SetCustomStatus(CustomLeadStatus? status)
    {
        if (status is not null && status.Group != LeadStatus)
        {
            throw new ArgumentException("A custom status must be of the lead's group.", nameof(status));
        }

        if (status?.Id == CustomStatusId)
        {
            return false;
        }

        CustomStatusId = status?.Id;
        return true;
    }

    /// <summary>The channel of the first message (<see cref="ChannelKind"/>); null for contacts from before ADR 0034 without one.</summary>
    public string? SourceChannel { get; private set; }

    public const int FollowUpNoteMaxLength = 500;

    /// <summary>The team member who follows the lead up (Issue #157 PR 2); apart from the conversation's assignee.</summary>
    public Guid? OwnerId { get; private set; }

    /// <summary>When to get back to the lead; a time in the past is overdue.</summary>
    public DateTimeOffset? FollowUpAt { get; private set; }

    public string? FollowUpNote { get; private set; }

    /// <summary>The customer's last message (or when the contact was created): the lead list's "recent" order.</summary>
    public DateTimeOffset LastActivityAt { get; private set; }

    public const int CurrencyLength = 3;

    /// <summary>Confirmed orders of the person (Issue #168), kept by Commerce through <see cref="ICustomerOrderStats"/>.</summary>
    public int OrdersCount { get; private set; }

    /// <summary>Sum of the confirmed orders' totals, in minor units (cents) of <see cref="SpentCurrency"/>.</summary>
    public long TotalSpent { get; private set; }

    /// <summary>The currency of the newest confirmed order; null before the first one.</summary>
    public string? SpentCurrency { get; private set; }

    /// <summary>When the newest order was confirmed; null before the first one.</summary>
    public DateTimeOffset? LastOrderAt { get; private set; }

    /// <param name="seenAt">The first message's time; contacts made without one (tests) start now.</param>
    public static Contact Create(Guid tenantId, string? name, string? sourceChannel = null, DateTimeOffset? seenAt = null) =>
        new(tenantId, Clean(name, NameMaxLength)) { SourceChannel = sourceChannel, LastActivityAt = seenAt ?? DateTimeOffset.UtcNow };

    /// <summary>Who follows the lead up; null clears it. The caller has checked the member is on this team. Null when nothing changed.</summary>
    public LeadChange? SetOwner(Guid? ownerId)
    {
        if (ownerId == OwnerId)
        {
            return null;
        }

        var change = new LeadChange(OwnerId?.ToString(), ownerId?.ToString(), null);
        OwnerId = ownerId;
        return change;
    }

    /// <summary>When to get back to the lead and why; a null time clears both. Null when nothing changed.</summary>
    public LeadChange? SetFollowUp(DateTimeOffset? at, string? note)
    {
        var cleanNote = at is null ? null : Clean(note, FollowUpNoteMaxLength);
        if (at == FollowUpAt && cleanNote == FollowUpNote)
        {
            return null;
        }

        var change = new LeadChange(Iso(FollowUpAt), Iso(at), null);
        FollowUpAt = at;
        FollowUpNote = cleanNote;
        return change;
    }

    private static string? Iso(DateTimeOffset? at) => at?.ToUniversalTime().ToString("O", System.Globalization.CultureInfo.InvariantCulture);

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
            CustomStatusId = null;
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
        CustomStatusId = null;
        return new LeadChange(from, target, reason);
    }

    /// <summary>Fills the name from the channel profile only when the team hasn't set one.</summary>
    public void SuggestName(string? name)
    {
        Name ??= Clean(name, NameMaxLength);
    }

    /// <summary>The email without case, for duplicate suggestions (ADR 0035 §2); set with the email.</summary>
    public string? EmailKey { get; private set; }

    /// <summary>The phone's last 9 digits when it has at least 9, for duplicate suggestions; set with the phone.</summary>
    public string? PhoneKey { get; private set; }

    /// <summary>The strongest status wins a merge (ADR 0035 §3); higher is stronger.</summary>
    private static int Strength(string status) => status switch
    {
        LeadStatuses.Customer => 7,
        LeadStatuses.Hot => 6,
        LeadStatuses.Warm => 5,
        LeadStatuses.Support => 4,
        LeadStatuses.Lost => 3,
        LeadStatuses.Spam => 2,
        _ => 1,
    };

    /// <summary>
    /// Takes in what the other contact of the same person knows (ADR 0035 §3): the stronger lead status with its
    /// reason, missing facts, owner and follow-up when this contact has none, joined notes, the earliest first
    /// channel and the latest activity. Order totals are counted again by Commerce. Returns the status change, if any.
    /// </summary>
    public LeadChange? Absorb(Contact other, DateTimeOffset now)
    {
        Name ??= other.Name;
        Phone ??= other.Phone;
        Email ??= other.Email;
        Language ??= other.Language;
        SetKeys();
        Notes = (Notes, other.Notes) switch
        {
            (null, var theirs) => theirs,
            (var mine, null) => mine,
            var (mine, theirs) => Clean(mine + "\n\n" + theirs, NotesMaxLength),
        };

        if (OwnerId is null && other.OwnerId is not null)
        {
            OwnerId = other.OwnerId;
        }

        if (FollowUpAt is null && other.FollowUpAt is not null)
        {
            FollowUpAt = other.FollowUpAt;
            FollowUpNote = other.FollowUpNote;
        }

        if (other.CreatedAt < CreatedAt && other.SourceChannel is not null)
        {
            SourceChannel = other.SourceChannel;
        }

        SourceChannel ??= other.SourceChannel;
        if (other.LastActivityAt > LastActivityAt)
        {
            LastActivityAt = other.LastActivityAt;
        }

        if (Strength(other.LeadStatus) <= Strength(LeadStatus))
        {
            return null;
        }

        var change = new LeadChange(LeadStatus, other.LeadStatus, other.LeadReason ?? other.LostReason);
        LeadStatus = other.LeadStatus;
        LeadReason = other.LeadReason;
        LeadReasonProductId = other.LeadReasonProductId;
        LeadReasonOrderId = other.LeadReasonOrderId;
        LeadReasonAt = other.LeadReasonAt;
        LostReason = other.LostReason;
        LeadStatusChangedAt = now;
        CustomStatusId = other.CustomStatusId;
        return change;
    }

    /// <summary>Replaces the order totals with the ones Commerce counted. False when nothing changed.</summary>
    public bool SetOrderStats(CustomerOrderStats stats)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(stats.Orders);
        ArgumentOutOfRangeException.ThrowIfNegative(stats.TotalSpent);
        var none = stats.Orders == 0;
        var code = none ? null : stats.Currency?.Trim().ToUpperInvariant();
        if (!none && code is not { Length: CurrencyLength })
        {
            throw new ArgumentException("A currency is a three-letter code.", nameof(stats));
        }

        var spent = none ? 0 : stats.TotalSpent;
        var last = none ? null : stats.LastOrderAt;
        if (stats.Orders == OrdersCount && spent == TotalSpent && code == SpentCurrency && last == LastOrderAt)
        {
            return false;
        }

        OrdersCount = stats.Orders;
        TotalSpent = spent;
        SpentCurrency = code;
        LastOrderAt = last;
        return true;
    }

    public void Update(string? name, string? phone, string? email, string? language, string? notes)
    {
        Name = Clean(name, NameMaxLength);
        Phone = Clean(phone, PhoneMaxLength);
        Email = Clean(email, EmailMaxLength);
        Language = Clean(language, LanguageMaxLength);
        Notes = Clean(notes, NotesMaxLength);
        SetKeys();
    }

    public const int PhoneKeyLength = 9;

    /// <summary>Keeps the duplicate keys in step with phone and email (ADR 0035 §2); the migration filled old rows the same way.</summary>
    private void SetKeys()
    {
        EmailKey = Email?.ToLowerInvariant();
        var digits = Phone is null ? string.Empty : string.Concat(Phone.Where(char.IsAsciiDigit));
        PhoneKey = digits.Length >= PhoneKeyLength ? digits[^PhoneKeyLength..] : null;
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
