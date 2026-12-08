namespace Nihasdesk.Modules.Notifications.Contracts;

/// <summary>
/// What the team is notified about (PRD 4.10, ADR 0036). Stored and sent as this text; the dashboard
/// writes the sentence in the member's language.
/// </summary>
public static class NotificationTypes
{
    /// <summary>The AI handed a conversation to the team. Needs a person.</summary>
    public const string Handoff = "handoff";

    /// <summary>The AI created an order request that waits for approval (ADR 0025). Needs a person.</summary>
    public const string OrderRequest = "orderRequest";

    /// <summary>The AI wasn't sure about an answer and asks the team to check it. Needs a person.</summary>
    public const string AiReview = "aiReview";

    /// <summary>A contact became a hot lead (ADR 0034). Needs a person.</summary>
    public const string HotLead = "hotLead";

    /// <summary>A lead's follow-up time came. Needs a person.</summary>
    public const string FollowUpDue = "followUpDue";

    /// <summary>A customer waited too long for the team. Needs a person.</summary>
    public const string WaitingTooLong = "waitingTooLong";

    /// <summary>A member was @mentioned in a team note. For one member; read, not resolved.</summary>
    public const string Mention = "mention";

    /// <summary>A conversation was assigned to a member by someone else. For one member; read, not resolved.</summary>
    public const string Assigned = "assigned";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Handoff, OrderRequest, AiReview, HotLead, FollowUpDue, WaitingTooLong, Mention, Assigned,
    };

    /// <summary>Types that stay open until someone (or the work itself) resolves them; the rest are only read.</summary>
    public static readonly IReadOnlySet<string> NeedAction = new HashSet<string>(StringComparer.Ordinal)
    {
        Handoff, OrderRequest, AiReview, HotLead, FollowUpDue, WaitingTooLong,
    };
}

/// <summary>
/// Source keys: what a notification is about, so the same thing isn't announced twice while it is open,
/// and the work that finishes it can resolve it (ADR 0036 §3).
/// </summary>
public static class NotificationKeys
{
    public static string Handoff(Guid conversationId) => $"handoff:{conversationId:N}";

    public static string OrderRequest(Guid orderId) => $"order:{orderId:N}";

    public static string Mention(Guid noteId, Guid userId) => $"mention:{noteId:N}:{userId:N}";

    public static string Assigned(Guid conversationId, Guid userId, DateTimeOffset at) =>
        $"assigned:{conversationId:N}:{userId:N}:{at.UtcTicks}";

    public static string WaitingTooLong(Guid conversationId) => $"waiting:{conversationId:N}";
}

/// <summary>A conversation whose customer waits for a person, as the waiting-too-long job sees it. IDs only.</summary>
/// <param name="WaitingSince">The customer's last message, which nobody on the team has answered yet.</param>
public sealed record WaitingConversation(
    Guid TenantId,
    Guid ConversationId,
    Guid ContactId,
    Guid? AssigneeId,
    string Channel,
    DateTimeOffset WaitingSince);

/// <summary>
/// Conversations whose customer waits for the team, across all workspaces (ADR 0036 §6). Implemented by
/// the module that owns conversations (Inbox) through a narrow database function: IDs, channel and time only.
/// </summary>
public interface IWaitingConversations
{
    /// <summary>Waiting since at or before <paramref name="before"/> and after <paramref name="after"/>, newest first.</summary>
    Task<IReadOnlyList<WaitingConversation>> WaitingAsync(DateTimeOffset before, DateTimeOffset after, int limit, CancellationToken cancellationToken);
}

/// <summary>
/// A new notification. IDs and code-written facts only (SEC-37, GDPR minimization): never message text
/// or AI output. <paramref name="RecipientUserId"/> null means the whole team of the current workspace.
/// </summary>
public sealed record NewNotification(
    string Type,
    string SourceKey,
    Guid? RecipientUserId = null,
    Guid? ConversationId = null,
    Guid? ContactId = null,
    Guid? OrderId = null,
    Guid? ActorUserId = null,
    string? Channel = null,
    string? Detail = null);

/// <summary>
/// The notification center of the current workspace (tenant from the request or job, CLAUDE.md rule 1).
/// Calls never fail the caller's work: a notification that can't be stored is logged and dropped.
/// </summary>
public interface INotificationCenter
{
    /// <summary>Stores and announces a notification, unless one for the same source is still open.</summary>
    Task NotifyAsync(NewNotification notification, CancellationToken cancellationToken);

    /// <summary>
    /// The work behind <paramref name="sourceKey"/> is done (order decided, customer answered): its open
    /// notification resolves itself. <paramref name="byUserId"/> is the member whose work it was, if any.
    /// </summary>
    Task ResolveAsync(string sourceKey, Guid? byUserId, CancellationToken cancellationToken);
}

/// <summary>
/// Stands in where the Notifications module isn't hosted (e.g. a test host with only some modules):
/// modules that raise notifications register it with <c>TryAdd</c>; the module replaces it.
/// </summary>
public sealed class NoNotificationCenter : INotificationCenter
{
    public Task NotifyAsync(NewNotification notification, CancellationToken cancellationToken) => Task.CompletedTask;

    public Task ResolveAsync(string sourceKey, Guid? byUserId, CancellationToken cancellationToken) => Task.CompletedTask;
}

/// <summary>
/// Pushes notification changes to open dashboards, IDs only (ADR 0016). Implemented by the module that
/// owns the realtime connection (Inbox), so the dashboard keeps one connection (ADR 0036 §5).
/// </summary>
public interface INotificationRealtime
{
    /// <summary>A new notification for <paramref name="recipientUserId"/>, or for the whole team when null.</summary>
    Task CreatedAsync(Guid tenantId, Guid? recipientUserId, Guid notificationId, string type, CancellationToken cancellationToken);

    /// <summary>Notifications were resolved: every open dashboard of the workspace reloads its list and counts.</summary>
    Task ChangedAsync(Guid tenantId, CancellationToken cancellationToken);
}
