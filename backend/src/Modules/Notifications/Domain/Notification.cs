using Nihasdesk.Modules.Notifications.Contracts;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Notifications.Domain;

/// <summary>
/// Something the team should know or do (PRD 4.10, ADR 0036). One row per event, for one member or the
/// whole team. Whether a member has read it is theirs (<see cref="NotificationState"/>); whether the work
/// is done is the team's (<see cref="ResolvedAt"/>). IDs and code-written facts only (SEC-37).
/// </summary>
internal sealed class Notification : TenantEntity
{
    public const int TypeMaxLength = 32;
    public const int SourceKeyMaxLength = 200;
    public const int ChannelMaxLength = 20;
    public const int DetailMaxLength = 200;

    private Notification(Guid tenantId, string type, string sourceKey)
        : base(tenantId)
    {
        Type = type;
        SourceKey = sourceKey;
    }

    /// <summary>One of <see cref="NotificationTypes.All"/>.</summary>
    public string Type { get; private set; }

    /// <summary>What it is about (<see cref="NotificationKeys"/>): no duplicate while open, resolved by the work itself.</summary>
    public string SourceKey { get; private set; }

    /// <summary>Stays open until resolved; false = only read (mention, assigned).</summary>
    public bool RequiresAction { get; private set; }

    /// <summary>One member; null = everyone in the workspace.</summary>
    public Guid? RecipientUserId { get; private set; }

    public Guid? ConversationId { get; private set; }

    public Guid? ContactId { get; private set; }

    public Guid? OrderId { get; private set; }

    /// <summary>The member who caused it (who mentioned, who assigned); null for the AI or the system.</summary>
    public Guid? ActorUserId { get; private set; }

    public string? Channel { get; private set; }

    /// <summary>Short facts written by code, never customer text or AI output.</summary>
    public string? Detail { get; private set; }

    public DateTimeOffset? ResolvedAt { get; private set; }

    /// <summary>Who resolved it; null when the system did.</summary>
    public Guid? ResolvedByUserId { get; private set; }

    /// <summary>
    /// When the owner (or owner and admins) were alerted because nobody read it in time (ADR 0036 §7).
    /// Set once, by the escalation job only.
    /// </summary>
    public DateTimeOffset? EscalatedAt { get; private set; }

    public static Notification Create(Guid tenantId, NewNotification n)
    {
        if (!NotificationTypes.All.Contains(n.Type))
        {
            throw new ArgumentException($"Unknown notification type '{n.Type}'.", nameof(n));
        }

        var detail = string.IsNullOrWhiteSpace(n.Detail) ? null : n.Detail.Trim();
        return new Notification(tenantId, n.Type, n.SourceKey)
        {
            RequiresAction = NotificationTypes.NeedAction.Contains(n.Type),
            RecipientUserId = n.RecipientUserId,
            ConversationId = n.ConversationId,
            ContactId = n.ContactId,
            OrderId = n.OrderId,
            ActorUserId = n.ActorUserId,
            Channel = n.Channel,
            Detail = detail is { Length: > DetailMaxLength } ? detail[..DetailMaxLength] : detail,
        };
    }

    public void Resolve(Guid? byUserId, DateTimeOffset at)
    {
        if (!RequiresAction || ResolvedAt is not null)
        {
            return;
        }

        ResolvedAt = at;
        ResolvedByUserId = byUserId;
    }
}

/// <summary>
/// One member's own view of one notification: read, or snoozed until a time. When this row exists its
/// <see cref="ReadAt"/> decides; without it, <see cref="MemberSettings.ReadAllAt"/> does.
/// </summary>
internal sealed class NotificationState : TenantEntity
{
    private NotificationState(Guid tenantId, Guid notificationId, Guid userId, DateTimeOffset? readAt)
        : base(tenantId)
    {
        NotificationId = notificationId;
        UserId = userId;
        ReadAt = readAt;
    }

    public Guid NotificationId { get; private set; }

    public Guid UserId { get; private set; }

    public DateTimeOffset? ReadAt { get; private set; }

    public DateTimeOffset? SnoozedUntil { get; private set; }

    /// <param name="readAt">When the member already counts as having read it (by "mark all as read"), else null.</param>
    public static NotificationState Create(Guid tenantId, Guid notificationId, Guid userId, DateTimeOffset? readAt) =>
        new(tenantId, notificationId, userId, readAt);

    public void SetRead(bool read, DateTimeOffset now) => ReadAt = read ? ReadAt ?? now : null;

    public void Snooze(DateTimeOffset? until) => SnoozedUntil = until;
}

/// <summary>
/// One member's notification settings in one workspace. <see cref="ReadAllAt"/> = "mark all as read":
/// everything created before it counts as read. The rest is how the member wants to be alerted (ADR 0036 §8):
/// quiet hours in their own time zone, do not disturb, and the two emails. Null = the default for their role.
/// </summary>
internal sealed class MemberSettings : TenantEntity
{
    public const int TimeZoneMaxLength = 64;
    public const int QuietDaysMaxLength = 10;

    private MemberSettings(Guid tenantId, Guid userId)
        : base(tenantId)
    {
        UserId = userId;
    }

    public Guid UserId { get; private set; }

    public DateTimeOffset? ReadAllAt { get; private set; }

    public bool QuietHoursOn { get; private set; }

    public TimeOnly? QuietFrom { get; private set; }

    public TimeOnly? QuietTo { get; private set; }

    /// <summary>One of <see cref="QuietDays"/>.</summary>
    public string QuietDays { get; private set; } = Domain.QuietDays.Every;

    /// <summary>IANA name; null = <see cref="AlertDefaults.TimeZone"/>.</summary>
    public string? TimeZone { get; private set; }

    public DateTimeOffset? DoNotDisturbUntil { get; private set; }

    public bool? MissedUrgentEmail { get; private set; }

    public bool? DailySummaryEmail { get; private set; }

    public TimeOnly? DailySummaryAt { get; private set; }

    /// <summary>Push and email show the customer's first name; false = only what happened (owner decision 4).</summary>
    public bool ShowNamesOutside { get; private set; } = true;

    /// <summary>The member's local date of the last daily summary, so it goes once a day.</summary>
    public DateOnly? LastDailySummaryOn { get; private set; }

    public static MemberSettings Create(Guid tenantId, Guid userId) => new(tenantId, userId);

    public void ReadAll(DateTimeOffset now) => ReadAllAt = now;

    public void SetQuietHours(bool on, TimeOnly from, TimeOnly to, string days, string timeZone)
    {
        QuietHoursOn = on;
        QuietFrom = from;
        QuietTo = to;
        QuietDays = days;
        TimeZone = timeZone;
    }

    public void SetEmails(bool missedUrgent, bool dailySummary, TimeOnly dailySummaryAt)
    {
        MissedUrgentEmail = missedUrgent;
        DailySummaryEmail = dailySummary;
        DailySummaryAt = dailySummaryAt;
    }

    public void DoNotDisturb(DateTimeOffset? until) => DoNotDisturbUntil = until;

    public void SetShowNamesOutside(bool show) => ShowNamesOutside = show;

    public void DailySummarySent(DateOnly localDate) => LastDailySummaryOn = localDate;
}

/// <summary>Which days quiet hours apply, in the member's time zone.</summary>
internal static class QuietDays
{
    public const string Every = "every";
    public const string Weekdays = "weekdays";
    public const string Weekends = "weekends";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal) { Every, Weekdays, Weekends };
}

/// <summary>
/// One member's choice for one notification type: shown in the app, sent as push or email, with a sound.
/// No row = <see cref="AlertDefaults.For"/>. Work that needs a person is always shown in the app.
/// </summary>
internal sealed class EventPreference : TenantEntity
{
    private EventPreference(Guid tenantId, Guid userId, string type)
        : base(tenantId)
    {
        UserId = userId;
        Type = type;
    }

    public Guid UserId { get; private set; }

    /// <summary>One of <see cref="NotificationTypes.All"/>.</summary>
    public string Type { get; private set; }

    public bool InApp { get; private set; }

    public bool Push { get; private set; }

    public bool Email { get; private set; }

    public bool Sound { get; private set; }

    public static EventPreference Create(Guid tenantId, Guid userId, string type) => new(tenantId, userId, type);

    public void Set(bool inApp, bool push, bool email, bool sound)
    {
        // Nothing that needs a person may disappear from the app (ADR 0036 §8).
        InApp = inApp || NotificationTypes.NeedAction.Contains(Type);
        Push = push;
        Email = email;
        Sound = sound;
    }
}

/// <summary>The workspace's rules for the whole team (owner and admins change them, ADR 0036 §7).</summary>
internal sealed class WorkspaceNotificationSettings : TenantEntity
{
    public const int EscalateToMaxLength = 20;

    private WorkspaceNotificationSettings(Guid tenantId)
        : base(tenantId)
    {
    }

    /// <summary>A customer waiting for a person this long raises "waiting too long".</summary>
    public int WaitingTooLongMinutes { get; private set; } = AlertDefaults.WaitingTooLongMinutes;

    /// <summary>One of <see cref="EscalateTo"/>.</summary>
    public string EscalateTo { get; private set; } = Domain.EscalateTo.Owner;

    public static WorkspaceNotificationSettings Create(Guid tenantId) => new(tenantId);

    public void Set(int waitingTooLongMinutes, string escalateTo)
    {
        WaitingTooLongMinutes = waitingTooLongMinutes;
        EscalateTo = escalateTo;
    }
}

/// <summary>Who is alerted when a handoff or order request stays unread (ADR 0036 §7).</summary>
internal static class EscalateTo
{
    public const string Owner = "owner";
    public const string OwnerAndAdmins = "ownerAndAdmins";
    public const string Nobody = "nobody";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal) { Owner, OwnerAndAdmins, Nobody };
}

/// <summary>Defaults while a member or workspace hasn't chosen (ADR 0036, owner decisions 2026-12-08).</summary>
internal static class AlertDefaults
{
    public const string TimeZone = "Europe/Rome";
    public const int WaitingTooLongMinutes = 15;
    public static readonly IReadOnlyList<int> WaitingTooLongChoices = [5, 15, 30, 60];
    public static readonly TimeSpan EscalateAfter = TimeSpan.FromMinutes(10);
    public static readonly TimeSpan Retention = TimeSpan.FromDays(90);
    public static readonly TimeOnly QuietFrom = new(22, 0);
    public static readonly TimeOnly QuietTo = new(8, 0);
    public static readonly TimeOnly DailySummaryAt = new(8, 30);
    public static readonly TimeSpan MaxDoNotDisturb = TimeSpan.FromDays(7);

    /// <summary>
    /// In app, push, email, sound. Email per event starts off everywhere: the "missed something urgent"
    /// email covers what matters without a mail for every event (owner decision 3).
    /// </summary>
    public static (bool InApp, bool Push, bool Email, bool Sound) For(string type) => type switch
    {
        NotificationTypes.Handoff or NotificationTypes.OrderRequest => (true, true, false, true),
        NotificationTypes.WaitingTooLong => (true, true, false, true),
        NotificationTypes.HotLead or NotificationTypes.FollowUpDue => (true, true, false, false),
        NotificationTypes.AiReview => (true, false, false, false),
        _ => (true, true, false, false),
    };

    /// <summary>The owner gets the "missed something urgent" email and the daily summary unless they turn them off.</summary>
    public static bool EmailsOnFor(string role) => role == "owner";
}
