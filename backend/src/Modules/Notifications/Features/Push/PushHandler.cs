using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.Modules.Notifications.Domain;
using Nihasdesk.Modules.Notifications.Infrastructure;
using Nihasdesk.Modules.Notifications.Infrastructure.Alerts;
using Nihasdesk.Modules.Notifications.Infrastructure.Push;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Notifications.Features.Push;

/// <summary>
/// The member's own browsers for push (ADR 0036 §9). Always the signed-in member's: another member's browsers
/// are not found (SEC-06), and the address and keys are stored encrypted and never returned (SEC-28).
/// </summary>
internal sealed class PushHandler(
    NotificationsDbContext db,
    ITeamDirectory team,
    ITenantContext tenant,
    PushProtection protection,
    AlertRouter router,
    IOptions<PushOptions> options)
{
    private static readonly Error NotFound = Error.NotFound("push.not_found", "Browser not found.");
    private static readonly Error NotConfigured = Error.Conflict("push.not_configured", "Push notifications aren't set up on this server.");

    public PushKeyResponse PublicKey() =>
        options.Value.IsConfigured ? new PushKeyResponse(true, options.Value.PublicKey) : new PushKeyResponse(false, null);

    public async Task<IReadOnlyList<BrowserResponse>> ListAsync(CancellationToken ct)
    {
        var me = await MeAsync(ct);
        return await db.Subscriptions.AsNoTracking()
            .Where(s => s.UserId == me.UserId)
            .OrderBy(s => s.CreatedAt)
            .Select(s => new BrowserResponse(s.Id, s.Label, s.CreatedAt, s.LastSuccessAt))
            .ToListAsync(ct);
    }

    public async Task<Result<BrowserResponse>> SubscribeAsync(SubscribeRequest request, CancellationToken ct)
    {
        if (!options.Value.IsConfigured)
        {
            return NotConfigured;
        }

        var me = await MeAsync(ct);
        var hash = PushServiceHosts.Hash(request.Endpoint!);
        var browser = await db.Subscriptions.SingleOrDefaultAsync(s => s.EndpointHash == hash, ct);
        if (browser is null)
        {
            browser = BrowserSubscription.Create(tenant.TenantId, me.UserId, hash);
            db.Subscriptions.Add(browser);
        }

        var label = string.IsNullOrWhiteSpace(request.Label) ? null : request.Label.Trim();
        browser.Update(me.UserId, protection.Protect(new SubscriptionData(request.Endpoint!, request.Keys!.P256dh!, request.Keys.Auth!)), label);
        await db.SaveChangesAsync(ct);
        return Result.Success(new BrowserResponse(browser.Id, browser.Label, browser.CreatedAt, browser.LastSuccessAt));
    }

    public async Task UnsubscribeAsync(UnsubscribeRequest request, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var hash = PushServiceHosts.Hash(request.Endpoint!);
        await db.Subscriptions.Where(s => s.EndpointHash == hash && s.UserId == me.UserId).ExecuteDeleteAsync(ct);
    }

    public async Task<Result> RemoveAsync(Guid id, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var removed = await db.Subscriptions.Where(s => s.Id == id && s.UserId == me.UserId).ExecuteDeleteAsync(ct);
        return removed == 0 ? Result.Failure(NotFound) : Result.Success();
    }

    public async Task<Result<TestPushResponse>> TestAsync(CancellationToken ct)
    {
        if (!options.Value.IsConfigured)
        {
            return NotConfigured;
        }

        var userId = (await MeAsync(ct)).UserId;
        var me = (await team.ContactsAsync(ct)).Single(m => m.UserId == userId);
        return Result.Success(new TestPushResponse(await router.TestAsync(me, ct)));
    }

    /// <summary>The endpoint filter already checked membership; this returns the cached result.</summary>
    private async Task<TeamMemberInfo> MeAsync(CancellationToken ct) =>
        await team.CurrentAsync(ct) ?? throw new InvalidOperationException("Notification endpoints require a team member.");
}
