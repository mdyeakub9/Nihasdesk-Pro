using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Notifications.Infrastructure;
using Nihasdesk.Modules.Notifications.Infrastructure.Push;

namespace Nihasdesk.TestSupport;

/// <summary>Reads pushes queued for a workspace before the Workers job sends them (ADR 0036 §9).</summary>
public sealed class PushProbe(NihasdeskApiFactory api)
{
    /// <summary>Queued pushes: who gets it, whether it is urgent, and the decrypted payload.</summary>
    public async Task<IReadOnlyList<QueuedPush>> QueuedAsync(string workspaceId)
    {
        await using var scope = api.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(Guid.Parse(workspaceId));
        var db = scope.ServiceProvider.GetRequiredService<NotificationsDbContext>();
        var protection = scope.ServiceProvider.GetRequiredService<PushProtection>();
        var rows = await db.PushDeliveries.AsNoTracking().OrderBy(d => d.CreatedAt).ToListAsync();
        return [.. rows.Select(r => new QueuedPush(r.UserId, r.Urgent, JsonDocument.Parse(protection.PayloadJson(r.ProtectedPayload)).RootElement.Clone()))];
    }

    /// <summary>Stored browsers of a workspace.</summary>
    public async Task<int> SubscriptionCountAsync(string workspaceId)
    {
        await using var scope = api.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(Guid.Parse(workspaceId));
        return await scope.ServiceProvider.GetRequiredService<NotificationsDbContext>().Subscriptions.CountAsync();
    }
}

public sealed record QueuedPush(Guid UserId, bool Urgent, JsonElement Payload);
