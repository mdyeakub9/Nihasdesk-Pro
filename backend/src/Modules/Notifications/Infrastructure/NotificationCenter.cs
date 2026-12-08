using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Notifications.Contracts;
using Nihasdesk.Modules.Notifications.Domain;
using Nihasdesk.Modules.Notifications.Infrastructure.Alerts;
using Nihasdesk.SharedKernel;
using Npgsql;

namespace Nihasdesk.Modules.Notifications.Infrastructure;

/// <summary>
/// Stores notifications of the current workspace and tells open dashboards (ADR 0036). Tenant from the
/// request or job only (CLAUDE.md rule 1). A failure here is logged with IDs only (SEC-19) and never
/// breaks the work that raised it: a handoff or an order request matters more than its notification.
/// </summary>
internal sealed partial class NotificationCenter(
    NotificationsDbContext db,
    ITenantContext tenant,
    IEnumerable<INotificationRealtime> realtime,
    AlertRouter alerts,
    TimeProvider time,
    ILogger<NotificationCenter> logger) : INotificationCenter
{
    public async Task NotifyAsync(NewNotification notification, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(notification);
        try
        {
            var item = Notification.Create(tenant.TenantId, notification);
            if (item.RequiresAction
                && await db.Notifications.AnyAsync(n => n.SourceKey == item.SourceKey && n.RequiresAction && n.ResolvedAt == null, cancellationToken))
            {
                // Still open: the team already knows (e.g. a second handoff before anyone answered).
                return;
            }

            db.Notifications.Add(item);
            await db.SaveChangesAsync(cancellationToken);
            foreach (var push in realtime)
            {
                await push.CreatedAsync(tenant.TenantId, item.RecipientUserId, item.Id, item.Type, cancellationToken);
            }

            await AlertOutsideAsync(item, cancellationToken);
        }
        catch (DbUpdateException e) when (e.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Two raised the same open notification at once: one is enough.
            db.ChangeTracker.Clear();
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            LogNotifyFailed(logger, e, notification.Type, tenant.TenantId);
            db.ChangeTracker.Clear();
        }
    }

    public async Task ResolveAsync(string sourceKey, Guid? byUserId, CancellationToken cancellationToken)
    {
        try
        {
            var now = time.GetUtcNow();
            var resolved = await db.Notifications
                .Where(n => n.SourceKey == sourceKey && n.RequiresAction && n.ResolvedAt == null)
                .ExecuteUpdateAsync(
                    s => s.SetProperty(n => n.ResolvedAt, now)
                        .SetProperty(n => n.ResolvedByUserId, byUserId)
                        .SetProperty(n => n.UpdatedAt, now),
                    cancellationToken);
            if (resolved > 0)
            {
                foreach (var push in realtime)
                {
                    await push.ChangedAsync(tenant.TenantId, cancellationToken);
                }
            }
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            LogResolveFailed(logger, e, tenant.TenantId);
        }
    }

    /// <summary>Push and email by the members' settings (ADR 0036 §9); the notification itself is already saved.</summary>
    private async Task AlertOutsideAsync(Notification item, CancellationToken cancellationToken)
    {
        try
        {
            await alerts.CreatedAsync(item, cancellationToken);
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            LogAlertFailed(logger, e, item.Id);
            db.ChangeTracker.Clear();
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Push and email for notification {NotificationId} could not be queued.")]
    private static partial void LogAlertFailed(ILogger logger, Exception exception, Guid notificationId);

    [LoggerMessage(Level = LogLevel.Error, Message = "Notification {Type} for tenant {TenantId} could not be stored or announced.")]
    private static partial void LogNotifyFailed(ILogger logger, Exception exception, string type, Guid tenantId);

    [LoggerMessage(Level = LogLevel.Error, Message = "Notifications of tenant {TenantId} could not be resolved.")]
    private static partial void LogResolveFailed(ILogger logger, Exception exception, Guid tenantId);
}

/// <summary>The notifications' part of a contact merge (ADR 0035): they follow the kept contact.</summary>
internal sealed class NotificationsContactMerge(NotificationsDbContext db) : IContactMergeStep
{
    public Task<string?> CheckAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken) => Task.FromResult<string?>(null);

    public Task MoveAsync(Guid keptId, Guid mergedId, CancellationToken cancellationToken) =>
        db.Notifications.Where(n => n.ContactId == mergedId)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.ContactId, keptId), cancellationToken);
}
