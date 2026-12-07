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
/// everything created before it counts as read. Preferences and quiet hours come in PR 2 (ADR 0036).
/// </summary>
internal sealed class MemberSettings : TenantEntity
{
    private MemberSettings(Guid tenantId, Guid userId)
        : base(tenantId)
    {
        UserId = userId;
    }

    public Guid UserId { get; private set; }

    public DateTimeOffset? ReadAllAt { get; private set; }

    public static MemberSettings Create(Guid tenantId, Guid userId) => new(tenantId, userId);

    public void ReadAll(DateTimeOffset now) => ReadAllAt = now;
}
