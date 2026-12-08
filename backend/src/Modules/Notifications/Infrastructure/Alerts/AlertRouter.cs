using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Nihasdesk.Infrastructure.Email.Outbox;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.Modules.Notifications.Contracts;
using Nihasdesk.Modules.Notifications.Domain;
using Nihasdesk.Modules.Notifications.Infrastructure.Push;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Notifications.Infrastructure.Alerts;

/// <summary>
/// Decides who hears about a notification outside the app, and queues it (ADR 0036 §9): push to their browsers
/// and email, by each member's settings, never during their quiet hours or do not disturb — except the
/// escalation, which is exactly for when nobody answered. The Workers host sends what is queued here. Nothing is
/// sent to the member who caused it, or to a member who can't see the notification (SEC-06).
/// </summary>
internal sealed class AlertRouter(
    NotificationsDbContext db,
    ITeamDirectory team,
    IContactDirectory contacts,
    ITenantContext tenant,
    PushProtection protection,
    PushSender sender,
    IEmailOutbox<NotificationsDbContext> email,
    IConfiguration configuration,
    TimeProvider time)
{
    private static readonly HashSet<string> UrgentTypes = new(StringComparer.Ordinal)
    {
        NotificationTypes.Handoff, NotificationTypes.OrderRequest, NotificationTypes.WaitingTooLong,
    };

    public async Task CreatedAsync(Notification notification, CancellationToken ct)
    {
        var now = time.GetUtcNow();
        var recipients = (await team.ContactsAsync(ct))
            .Where(m => CanSee(notification, m.UserId) && m.UserId != notification.ActorUserId)
            .ToList();
        if (recipients.Count == 0)
        {
            return;
        }

        var ids = recipients.Select(r => r.UserId).ToList();
        var settings = await SettingsAsync(ids, ct);
        var preferences = await db.EventPreferences.AsNoTracking()
            .Where(p => ids.Contains(p.UserId) && p.Type == notification.Type)
            .ToDictionaryAsync(p => p.UserId, ct);
        var browsers = await BrowsersAsync(ids, ct);
        var name = await FirstNameAsync(notification, ct);

        foreach (var member in recipients)
        {
            var mine = settings.GetValueOrDefault(member.UserId);
            if (AlertWindow.IsQuiet(mine, now))
            {
                continue;
            }

            var (_, push, mail, _) = preferences.TryGetValue(member.UserId, out var p)
                ? (p.InApp, p.Push, p.Email, p.Sound)
                : AlertDefaults.For(notification.Type);
            var shown = mine?.ShowNamesOutside ?? true ? name : null;
            if (push && browsers.Contains(member.UserId))
            {
                Queue(notification, member, shown, escalated: false);
            }

            if (mail)
            {
                await email.EnqueueAsync(
                    NotificationEmails.New(member.Email, member.Language, notification.Type, shown, notification.Channel, Link(notification)), ct);
            }
        }

        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Nobody read it in time: push to <paramref name="targets"/> (owner, or owner and admins) even in quiet hours,
    /// and the "missed something urgent" email to every member who can see it and wants that email.
    /// </summary>
    public async Task EscalatedAsync(Notification notification, IReadOnlyCollection<Guid> targets, CancellationToken ct)
    {
        var members = (await team.ContactsAsync(ct)).Where(m => CanSee(notification, m.UserId) || targets.Contains(m.UserId)).ToList();
        var ids = members.Select(m => m.UserId).ToList();
        var settings = await SettingsAsync(ids, ct);
        var browsers = await BrowsersAsync(ids, ct);
        var name = await FirstNameAsync(notification, ct);

        foreach (var member in members)
        {
            var mine = settings.GetValueOrDefault(member.UserId);
            var shown = mine?.ShowNamesOutside ?? true ? name : null;
            if (targets.Contains(member.UserId) && browsers.Contains(member.UserId))
            {
                Queue(notification, member, shown, escalated: true);
            }

            if (CanSee(notification, member.UserId) && (mine?.MissedUrgentEmail ?? AlertDefaults.EmailsOnFor(member.Role)))
            {
                await email.EnqueueAsync(
                    NotificationEmails.MissedUrgent(
                        member.Email,
                        member.Language,
                        notification.Type,
                        shown,
                        notification.Channel,
                        (int)AlertDefaults.EscalateAfter.TotalMinutes,
                        Link(notification)),
                    ct);
            }
        }

        await db.SaveChangesAsync(ct);
    }

    /// <summary>A test push to the member's own browsers ("Send a test" in Settings).</summary>
    public async Task<int> TestAsync(TeamMemberContact me, CancellationToken ct)
    {
        var browsers = await db.Subscriptions.CountAsync(s => s.UserId == me.UserId, ct);
        if (browsers > 0)
        {
            var payload = new PushPayload("test", null, null, null, null, null, false, me.Language);
            db.PushDeliveries.Add(PushDelivery.Create(tenant.TenantId, me.UserId, null, protection.Protect(payload), urgent: true));
            await db.SaveChangesAsync(ct);
        }

        return browsers;
    }

    public string NotificationsLink() => Base() + "/notifications";

    private void Queue(Notification n, TeamMemberContact member, string? name, bool escalated)
    {
        var payload = new PushPayload(n.Type, n.Id, n.ConversationId, n.OrderId, name, n.Channel, escalated, member.Language);
        db.PushDeliveries.Add(PushDelivery.Create(
            tenant.TenantId, member.UserId, n.Id, protection.Protect(payload), urgent: escalated || UrgentTypes.Contains(n.Type)));
    }

    private static bool CanSee(Notification n, Guid userId) => n.RecipientUserId is null || n.RecipientUserId == userId;

    private async Task<Dictionary<Guid, MemberSettings>> SettingsAsync(List<Guid> ids, CancellationToken ct) =>
        await db.Members.AsNoTracking().Where(m => ids.Contains(m.UserId)).ToDictionaryAsync(m => m.UserId, ct);

    private async Task<HashSet<Guid>> BrowsersAsync(List<Guid> ids, CancellationToken ct) =>
        sender.IsConfigured
            ? (await db.Subscriptions.AsNoTracking().Where(s => ids.Contains(s.UserId)).Select(s => s.UserId).Distinct().ToListAsync(ct)).ToHashSet()
            : [];

    /// <summary>The customer's first name only (owner decision 4).</summary>
    private async Task<string?> FirstNameAsync(Notification n, CancellationToken ct)
    {
        if (n.ContactId is not { } contactId)
        {
            return null;
        }

        var name = (await contacts.GetAsync([contactId], ct)).GetValueOrDefault(contactId)?.Name;
        var first = name?.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries).FirstOrDefault();
        return first is { Length: > 40 } ? first[..40] : first;
    }

    private string Link(Notification n) =>
        n.ConversationId is { } c ? $"{Base()}/inbox/{c}"
        : n.OrderId is { } o ? $"{Base()}/orders/{o}"
        : NotificationsLink();

    private string Base() => (configuration["App:DashboardUrl"] ?? string.Empty).TrimEnd('/');
}
