using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Nihasdesk.Infrastructure.Tenancy;

namespace Nihasdesk.Modules.Notifications.Infrastructure.Push;

/// <summary>
/// Sends queued pushes from the Workers host (ADR 0036 §9). Each delivery is claimed by deleting it, so a push
/// is never sent twice; one that fails is not retried (a late alert is worse than none). Browsers the push
/// service no longer knows, or that failed too often, are forgotten. Logs carry IDs and error types only (SEC-19).
/// </summary>
internal sealed partial class PushDispatcher(
    IServiceScopeFactory scopes,
    TimeProvider time,
    ILogger<PushDispatcher> logger) : BackgroundService
{
    public const int BatchSize = 50;
    private static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(2);

    /// <summary>Handles one batch; returns how many deliveries were picked up. Tests call it directly.</summary>
    public async Task<int> ProcessOnceAsync(CancellationToken ct)
    {
        List<DueRow> due;
        await using (var lookup = scopes.CreateAsyncScope())
        {
            var db = lookup.ServiceProvider.GetRequiredService<NotificationsDbContext>();
            // SECURITY DEFINER lookup (migration NotificationPush): IDs only.
            due = await db.Database.SqlQuery<DueRow>($"SELECT tenant_id, delivery_id FROM notifications.due_push({BatchSize})").ToListAsync(ct);
        }

        foreach (var item in due)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(item.TenantId);
                await SendAsync(scope.ServiceProvider, item.DeliveryId, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogFailed(logger, item.DeliveryId, ex.GetType().Name);
            }
        }

        return due.Count;
    }

    private async Task SendAsync(IServiceProvider services, Guid deliveryId, CancellationToken ct)
    {
        var db = services.GetRequiredService<NotificationsDbContext>();
        var delivery = await db.PushDeliveries.AsNoTracking().SingleOrDefaultAsync(d => d.Id == deliveryId, ct);
        if (delivery is null || await db.PushDeliveries.Where(d => d.Id == deliveryId).ExecuteDeleteAsync(ct) == 0)
        {
            return;
        }

        var sender = services.GetRequiredService<PushSender>();
        if (!sender.IsConfigured)
        {
            return;
        }

        var protection = services.GetRequiredService<PushProtection>();
        var payload = protection.PayloadJson(delivery.ProtectedPayload);
        var browsers = await db.Subscriptions.Where(s => s.UserId == delivery.UserId).ToListAsync(ct);
        foreach (var browser in browsers)
        {
            var result = await sender.SendAsync(protection.Subscription(browser.ProtectedData), payload, delivery.Urgent, ct);
            if (result == PushResult.Sent)
            {
                browser.Delivered(time.GetUtcNow());
            }
            else if (result == PushResult.Gone || browser.Failed())
            {
                db.Subscriptions.Remove(browser);
                LogForgotten(logger, browser.Id, result == PushResult.Gone ? "gone" : "failed");
            }
        }

        await db.SaveChangesAsync(ct);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            var picked = 0;
            try
            {
                picked = await ProcessOnceAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                LogBatchFailed(logger, ex.GetType().Name);
            }

            if (picked < BatchSize)
            {
                await Task.Delay(PollInterval, time, stoppingToken);
            }
        }
    }

    private sealed record DueRow(Guid TenantId, Guid DeliveryId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Push delivery {DeliveryId} failed ({Error})")]
    private static partial void LogFailed(ILogger logger, Guid deliveryId, string error);

    [LoggerMessage(Level = LogLevel.Information, Message = "Forgot browser subscription {SubscriptionId} ({Reason})")]
    private static partial void LogForgotten(ILogger logger, Guid subscriptionId, string reason);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Push batch failed ({Error}); retrying later")]
    private static partial void LogBatchFailed(ILogger logger, string error);
}
