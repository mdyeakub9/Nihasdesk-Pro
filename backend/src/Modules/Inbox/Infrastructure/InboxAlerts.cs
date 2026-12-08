using Nihasdesk.Modules.Inbox.Domain;
using Nihasdesk.Modules.Notifications.Contracts;

namespace Nihasdesk.Modules.Inbox.Infrastructure;

/// <summary>
/// What the inbox tells the notification center (PRD 4.10, ADR 0036): IDs and the channel only, never
/// message text (SEC-37). Call after the inbox's own change is saved; the center never fails the caller.
/// </summary>
internal sealed class InboxAlerts(INotificationCenter center)
{
    /// <summary>The AI handed the conversation over: its assignee, or the whole team when nobody has it.</summary>
    public Task HandedOffAsync(Conversation conversation, CancellationToken ct) =>
        center.NotifyAsync(
            new NewNotification(
                NotificationTypes.Handoff,
                NotificationKeys.Handoff(conversation.Id),
                RecipientUserId: conversation.AssigneeId,
                ConversationId: conversation.Id,
                ContactId: conversation.ContactId,
                Channel: conversation.Channel),
            ct);

    /// <summary>
    /// A member worked the conversation (replied, closed it, gave it back to the AI): once the customer no
    /// longer waits, the handoff is done and its notification resolves itself, and so does "waiting too long".
    /// </summary>
    public async Task WorkedOnAsync(Conversation conversation, Guid byUserId, CancellationToken ct)
    {
        if (conversation.Status == ConversationStatus.Waiting)
        {
            return;
        }

        await center.ResolveAsync(NotificationKeys.Handoff(conversation.Id), byUserId, ct);
        await center.ResolveAsync(NotificationKeys.WaitingTooLong(conversation.Id), byUserId, ct);
    }

    /// <summary>Someone else gave the conversation to <paramref name="userId"/>.</summary>
    public Task AssignedAsync(Conversation conversation, Guid userId, Guid byUserId, DateTimeOffset at, CancellationToken ct) =>
        userId == byUserId
            ? Task.CompletedTask
            : center.NotifyAsync(
                new NewNotification(
                    NotificationTypes.Assigned,
                    NotificationKeys.Assigned(conversation.Id, userId, at),
                    RecipientUserId: userId,
                    ConversationId: conversation.Id,
                    ContactId: conversation.ContactId,
                    ActorUserId: byUserId,
                    Channel: conversation.Channel),
                ct);

    /// <summary>Each mentioned member gets their own notification (ADR 0021), without the note's text.</summary>
    public async Task MentionedAsync(Conversation conversation, Guid noteId, IEnumerable<Guid> userIds, Guid byUserId, CancellationToken ct)
    {
        foreach (var userId in userIds)
        {
            await center.NotifyAsync(
                new NewNotification(
                    NotificationTypes.Mention,
                    NotificationKeys.Mention(noteId, userId),
                    RecipientUserId: userId,
                    ConversationId: conversation.Id,
                    ContactId: conversation.ContactId,
                    ActorUserId: byUserId,
                    Channel: conversation.Channel),
                ct);
        }
    }

    /// <summary>The AI created an order request (ADR 0025): the whole team, until someone approves or rejects it.</summary>
    public Task OrderRequestedAsync(Conversation conversation, Guid orderId, CancellationToken ct) =>
        center.NotifyAsync(
            new NewNotification(
                NotificationTypes.OrderRequest,
                NotificationKeys.OrderRequest(orderId),
                ConversationId: conversation.Id,
                ContactId: conversation.ContactId,
                OrderId: orderId,
                Channel: conversation.Channel),
            ct);
}
