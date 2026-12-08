using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Notifications.Contracts;

namespace Nihasdesk.Modules.Inbox.Infrastructure;

/// <summary>
/// Conversations whose customer waits for the team, in every workspace, for the waiting-too-long job
/// (ADR 0036 §6). Through the SECURITY DEFINER function <c>inbox.waiting_conversations</c>
/// (migration AddWaitingConversations): IDs, channel and time only, never message text (SEC-37).
/// </summary>
internal sealed class WaitingConversations(InboxDbContext db) : IWaitingConversations
{
    public const int MaxLimit = 500;

    public async Task<IReadOnlyList<WaitingConversation>> WaitingAsync(
        DateTimeOffset before, DateTimeOffset after, int limit, CancellationToken cancellationToken)
    {
        var rows = await db.Database
            .SqlQuery<WaitingRow>($"SELECT tenant_id, conversation_id, contact_id, assignee_id, channel, waiting_since FROM inbox.waiting_conversations({before}, {after}, {Math.Clamp(limit, 0, MaxLimit)})")
            .ToListAsync(cancellationToken);
        return rows.Select(r => new WaitingConversation(r.TenantId, r.ConversationId, r.ContactId, r.AssigneeId, r.Channel, r.WaitingSince)).ToList();
    }

    private sealed record WaitingRow(Guid TenantId, Guid ConversationId, Guid ContactId, Guid? AssigneeId, string Channel, DateTimeOffset WaitingSince);
}
