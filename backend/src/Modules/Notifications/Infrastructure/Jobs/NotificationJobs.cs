using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.Modules.Notifications.Contracts;
using Nihasdesk.Modules.Notifications.Domain;
using Nihasdesk.Modules.Notifications.Infrastructure.Alerts;

namespace Nihasdesk.Modules.Notifications.Infrastructure.Jobs;

/// <summary>
/// The notification center's timed work (ADR 0036 §6–§7, SEC-44), once a minute in the API (so the
/// realtime pushes reach dashboards, like the AI reply processor):
/// <list type="bullet">
/// <item>waiting too long: a customer waits for a person longer than the workspace allows;</item>
/// <item>escalation: a handoff or order request nobody read in 10 minutes alerts the owner (or owner and admins);</item>
/// <item>daily summary: an email at each member's chosen local time, counts only;</item>
/// <item>retention, once a day: resolved notifications, and read-only ones, older than 90 days are deleted.</item>
/// </list>
/// Each workspace runs in its own scope with its tenant set; one failure never stops the others. Running on
/// two hosts at once is safe: open notifications are unique per source and an escalation is claimed once.
/// Tests call the <c>…OnceAsync</c> methods directly.
/// </summary>
internal sealed partial class NotificationJobs(
    IServiceScopeFactory scopes,
    TimeProvider time,
    ILogger<NotificationJobs> logger) : BackgroundService
{
    public const int BatchSize = 100;
    public const int WaitingLookupLimit = 500;
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan RetentionInterval = TimeSpan.FromDays(1);
    private static readonly TimeSpan SummaryWindow = TimeSpan.FromDays(1);

    /// <summary>Older waits were missed or are handled by the daily summary; never announce them late.</summary>
    private static readonly TimeSpan WaitingLookBack = TimeSpan.FromDays(1);

    /// <summary>Raises "waiting too long" where due; returns how many conversations were checked.</summary>
    public async Task<int> CheckWaitingOnceAsync(CancellationToken ct)
    {
        var now = time.GetUtcNow();
        IReadOnlyList<WaitingConversation> waiting;
        await using (var lookup = scopes.CreateAsyncScope())
        {
            // The shortest limit a workspace can choose; each workspace's own is applied below.
            var shortest = TimeSpan.FromMinutes(AlertDefaults.WaitingTooLongChoices.Min());
            waiting = await lookup.ServiceProvider.GetRequiredService<IWaitingConversations>()
                .WaitingAsync(now - shortest, now - WaitingLookBack, WaitingLookupLimit, ct);
        }

        foreach (var workspace in waiting.GroupBy(w => w.TenantId))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(workspace.Key);
                var db = scope.ServiceProvider.GetRequiredService<NotificationsDbContext>();
                var center = scope.ServiceProvider.GetRequiredService<INotificationCenter>();
                var minutes = (await db.Workspace.AsNoTracking().SingleOrDefaultAsync(ct))?.WaitingTooLongMinutes
                    ?? AlertDefaults.WaitingTooLongMinutes;
                var limit = now - TimeSpan.FromMinutes(minutes);
                foreach (var conversation in workspace.Where(w => w.WaitingSince <= limit))
                {
                    var key = NotificationKeys.WaitingTooLong(conversation.ConversationId);
                    // Once per wait: not again after someone resolved it while the customer still waits.
                    if (await db.Notifications.AnyAsync(n => n.SourceKey == key && n.CreatedAt >= conversation.WaitingSince, ct))
                    {
                        continue;
                    }

                    await center.NotifyAsync(
                        new NewNotification(
                            NotificationTypes.WaitingTooLong,
                            key,
                            RecipientUserId: conversation.AssigneeId,
                            ConversationId: conversation.ConversationId,
                            ContactId: conversation.ContactId,
                            Channel: conversation.Channel,
                            // When the wait started, so the dashboard can say "has waited 18 minutes".
                            Detail: conversation.WaitingSince.UtcDateTime.ToString("O", CultureInfo.InvariantCulture)),
                        ct);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogWorkspaceFailed(logger, "waiting", workspace.Key, ex.GetType().Name);
            }
        }

        return waiting.Count;
    }

    /// <summary>Alerts the owner (or owner and admins) about unread urgent work; returns how many were escalated.</summary>
    public async Task<int> EscalateOnceAsync(CancellationToken ct)
    {
        var now = time.GetUtcNow();
        var before = now - AlertDefaults.EscalateAfter;
        List<DueRow> due;
        await using (var lookup = scopes.CreateAsyncScope())
        {
            var db = lookup.ServiceProvider.GetRequiredService<NotificationsDbContext>();
            // SECURITY DEFINER lookup (migration NotificationPreferences): IDs only.
            due = await db.Database
                .SqlQuery<DueRow>($"SELECT tenant_id, notification_id FROM notifications.due_escalations({before}, {before - WaitingLookBack}, {BatchSize})")
                .ToListAsync(ct);
        }

        var escalated = 0;
        foreach (var item in due)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(item.TenantId);
                var db = scope.ServiceProvider.GetRequiredService<NotificationsDbContext>();
                var claimed = await db.Notifications
                    .Where(n => n.Id == item.NotificationId && n.EscalatedAt == null && n.ResolvedAt == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(n => n.EscalatedAt, now).SetProperty(n => n.UpdatedAt, now), ct);
                if (claimed == 0)
                {
                    continue;
                }

                escalated++;
                var notification = await db.Notifications.AsNoTracking().SingleAsync(n => n.Id == item.NotificationId, ct);
                var escalateTo = (await db.Workspace.AsNoTracking().SingleOrDefaultAsync(ct))?.EscalateTo ?? EscalateTo.Owner;
                var roles = escalateTo == EscalateTo.OwnerAndAdmins ? new[] { "owner", "admin" } : ["owner"];
                var members = await scope.ServiceProvider.GetRequiredService<ITeamDirectory>().MembersAsync(ct);
                var targets = members.Where(m => roles.Contains(m.Role, StringComparer.Ordinal)).Select(m => m.UserId).ToList();
                foreach (var push in scope.ServiceProvider.GetServices<INotificationRealtime>())
                {
                    foreach (var target in targets)
                    {
                        // Their dashboards alert again.
                        await push.CreatedAsync(item.TenantId, target, notification.Id, notification.Type, ct);
                    }

                    await push.ChangedAsync(item.TenantId, ct);
                }

                // Push to the owner (or owner and admins) even in quiet hours, and the "missed something urgent" email.
                await scope.ServiceProvider.GetRequiredService<AlertRouter>().EscalatedAsync(notification, targets, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogWorkspaceFailed(logger, "escalation", item.TenantId, ex.GetType().Name);
            }
        }

        return escalated;
    }

    /// <summary>
    /// Sends each member who wants it the daily summary once their local time passes the time they chose
    /// (ADR 0036 §9). Counts only, never names. Returns how many summaries were queued.
    /// </summary>
    public async Task<int> SendDailySummariesOnceAsync(CancellationToken ct)
    {
        var now = time.GetUtcNow();
        List<Guid> workspaces;
        await using (var lookup = scopes.CreateAsyncScope())
        {
            var db = lookup.ServiceProvider.GetRequiredService<NotificationsDbContext>();
            // SECURITY DEFINER lookup (migration NotificationPush): workspaces with recent or open notifications.
            workspaces = await db.Database.SqlQuery<Guid>($"SELECT notifications.active_workspaces({now - SummaryWindow}) AS \"Value\"").ToListAsync(ct);
        }

        var sent = 0;
        foreach (var workspace in workspaces)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(workspace);
                sent += await SummariesForWorkspaceAsync(scope.ServiceProvider, now, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogWorkspaceFailed(logger, "summary", workspace, ex.GetType().Name);
            }
        }

        return sent;
    }

    private static async Task<int> SummariesForWorkspaceAsync(IServiceProvider services, DateTimeOffset now, CancellationToken ct)
    {
        var db = services.GetRequiredService<NotificationsDbContext>();
        var router = services.GetRequiredService<AlertRouter>();
        var outbox = services.GetRequiredService<Nihasdesk.Infrastructure.Email.Outbox.IEmailOutbox<NotificationsDbContext>>();
        var tenant = services.GetRequiredService<TenantContext>().TenantId;
        var members = await services.GetRequiredService<ITeamDirectory>().ContactsAsync(ct);
        var settings = await db.Members.ToDictionaryAsync(m => m.UserId, ct);
        var since = now - SummaryWindow;
        var sent = 0;
        foreach (var member in members)
        {
            var mine = settings.GetValueOrDefault(member.UserId);
            if (!(mine?.DailySummaryEmail ?? AlertDefaults.EmailsOnFor(member.Role)))
            {
                continue;
            }

            var local = TimeZoneInfo.ConvertTime(now, AlertWindow.Zone(mine?.TimeZone));
            var today = DateOnly.FromDateTime(local.DateTime);
            if (TimeOnly.FromTimeSpan(local.TimeOfDay) < (mine?.DailySummaryAt ?? AlertDefaults.DailySummaryAt) || mine?.LastDailySummaryOn >= today)
            {
                continue;
            }

            var visible = db.Notifications.AsNoTracking().Where(n => n.RecipientUserId == null || n.RecipientUserId == member.UserId);
            var counts = new DailyCounts(
                await visible.CountAsync(n => n.RequiresAction && n.ResolvedAt == null, ct),
                await visible.CountAsync(n => n.CreatedAt >= since, ct),
                await visible.CountAsync(n => n.ResolvedAt >= since, ct),
                await visible.CountAsync(n => n.EscalatedAt >= since, ct));
            if (mine is null)
            {
                mine = MemberSettings.Create(tenant, member.UserId);
                db.Members.Add(mine);
            }

            mine.DailySummarySent(today);
            // A quiet day sends nothing, but still counts as today's summary.
            if (!counts.IsEmpty)
            {
                await outbox.EnqueueAsync(NotificationEmails.DailySummary(member.Email, member.Language, counts, router.NotificationsLink()), ct);
                sent++;
            }

            await db.SaveChangesAsync(ct);
        }

        return sent;
    }

    /// <summary>Deletes notifications past retention in every workspace; returns how many.</summary>
    public async Task<int> PurgeOnceAsync(CancellationToken ct)
    {
        var before = time.GetUtcNow() - AlertDefaults.Retention;
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<NotificationsDbContext>();
        return await db.Database
            .SqlQuery<int>($"SELECT notifications.purge_old({before}) AS \"Value\"")
            .SingleAsync(ct);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        DateTimeOffset? purgedAt = null;
        while (!stoppingToken.IsCancellationRequested)
        {
            await RunAsync("waiting", CheckWaitingOnceAsync, stoppingToken);
            await RunAsync("escalation", EscalateOnceAsync, stoppingToken);
            await RunAsync("summary", SendDailySummariesOnceAsync, stoppingToken);
            if (purgedAt is null || time.GetUtcNow() - purgedAt >= RetentionInterval)
            {
                purgedAt = time.GetUtcNow();
                await RunAsync("retention", async ct =>
                {
                    var purged = await PurgeOnceAsync(ct);
                    LogPurged(logger, purged);
                    return purged;
                }, stoppingToken);
            }

            await Task.Delay(Interval, time, stoppingToken);
        }
    }

    private async Task RunAsync(string job, Func<CancellationToken, Task<int>> run, CancellationToken ct)
    {
        try
        {
            await run(ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            LogJobFailed(logger, job, ex.GetType().Name);
        }
    }

    private sealed record DueRow(Guid TenantId, Guid NotificationId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Notification job {Job} failed for tenant {TenantId} ({Error})")]
    private static partial void LogWorkspaceFailed(ILogger logger, string job, Guid tenantId, string error);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Notification job {Job} failed ({Error}); retrying later")]
    private static partial void LogJobFailed(ILogger logger, string job, string error);

    [LoggerMessage(Level = LogLevel.Information, Message = "Removed {Count} notifications past retention")]
    private static partial void LogPurged(ILogger logger, int count);
}
