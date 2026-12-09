using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.Modules.Notifications.Contracts;
using Nihasdesk.Modules.Notifications.Domain;
using Nihasdesk.Modules.Notifications.Infrastructure;
using Nihasdesk.Modules.Notifications.Infrastructure.Alerts;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Notifications.Features.Notifications;

/// <summary>
/// The member's notifications (PRD 4.10, ADR 0036). A member sees the team's notifications and their own,
/// never another member's: everything goes through <see cref="Visible"/> on the tenant-scoped context,
/// so other workspaces' and other members' IDs are simply not found (SEC-06).
/// </summary>
internal sealed class NotificationsHandler(
    NotificationsDbContext db,
    IContactDirectory contacts,
    ITeamDirectory team,
    ITenantContext tenant,
    IEnumerable<INotificationRealtime> realtime,
    TimeProvider time)
{
    private static readonly Error NotFound = Error.NotFound("notification.not_found", "Notification not found.");

    public async Task<NotificationPageResponse> ListAsync(ListNotificationsQuery query, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var now = time.GetUtcNow();
        var rows = await RowsAsync(me, ct);

        rows = (query.View ?? "all") switch
        {
            "open" => rows.Where(r => r.Notification.RequiresAction && r.Notification.ResolvedAt == null
                && (r.SnoozedUntil == null || r.SnoozedUntil <= now)),
            "snoozed" => rows.Where(r => r.Notification.ResolvedAt == null && r.SnoozedUntil > now),
            "resolved" => rows.Where(r => r.Notification.ResolvedAt != null),
            _ => rows,
        };

        if (query.Type is { } type)
        {
            rows = rows.Where(r => r.Notification.Type == type);
        }

        if (query.ForMe == true)
        {
            rows = rows.Where(r => r.Notification.RecipientUserId == me);
        }

        if (query.Unread is { } unread)
        {
            rows = unread ? rows.Where(r => r.ReadAt == null) : rows.Where(r => r.ReadAt != null);
        }

        if (NotificationCursor.TryDecode(query.Cursor, out var cursor))
        {
            rows = rows.Where(r => EF.Functions.LessThan(
                ValueTuple.Create(r.Notification.CreatedAt, r.Notification.Id), ValueTuple.Create(cursor.At, cursor.Id)));
        }

        var limit = query.Limit ?? NotificationValues.DefaultPageSize;
        var page = await rows
            .OrderByDescending(r => r.Notification.CreatedAt)
            .ThenByDescending(r => r.Notification.Id)
            .Take(limit + 1)
            .ToListAsync(ct);
        var items = page.Take(limit).ToList();
        var next = page.Count > limit ? NotificationCursor.Encode(items[^1].Notification.CreatedAt, items[^1].Notification.Id) : null;
        return new NotificationPageResponse(await ToResponsesAsync(items, me, ct), next);
    }

    public async Task<NotificationSummaryResponse> SummaryAsync(CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var now = time.GetUtcNow();
        var rows = await RowsAsync(me, ct);
        var awake = rows.Where(r => r.SnoozedUntil == null || r.SnoozedUntil <= now);
        var unread = await awake.CountAsync(r => r.ReadAt == null, ct);
        var open = awake.Where(r => r.Notification.RequiresAction && r.Notification.ResolvedAt == null);
        var zone = AlertWindow.Zone((await db.Members.AsNoTracking().SingleOrDefaultAsync(m => m.UserId == me, ct))?.TimeZone);
        var local = TimeZoneInfo.ConvertTime(now, zone);
        // Npgsql writes timestamptz in UTC only.
        var midnight = new DateTimeOffset(local.Date, zone.GetUtcOffset(local.Date)).ToUniversalTime();
        return new NotificationSummaryResponse(
            unread,
            await open.CountAsync(ct),
            await open.CountAsync(r => r.Notification.RecipientUserId == me, ct),
            await rows.CountAsync(r => r.Notification.ResolvedAt == null && r.SnoozedUntil > now, ct),
            await rows.CountAsync(r => r.Notification.ResolvedAt >= midnight, ct));
    }

    public async Task MarkReadAsync(MarkReadRequest request, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var now = time.GetUtcNow();
        if (request.All == true)
        {
            var settings = await SettingsAsync(me, ct);
            settings.ReadAll(now);
            await db.SaveChangesAsync(ct);
            await db.States.Where(s => s.UserId == me && s.ReadAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.ReadAt, now).SetProperty(x => x.UpdatedAt, now), ct);
            return;
        }

        var read = request.Read ?? true;
        var ids = request.Ids!.Distinct().ToList();
        // Unknown IDs (another member's, another workspace's) are skipped like already-read ones.
        var visible = await Visible(me).Where(n => ids.Contains(n.Id)).Select(n => n.Id).ToListAsync(ct);
        var states = await db.States.Where(s => s.UserId == me && visible.Contains(s.NotificationId)).ToDictionaryAsync(s => s.NotificationId, ct);
        foreach (var id in visible)
        {
            if (!states.TryGetValue(id, out var state))
            {
                db.States.Add(NotificationState.Create(tenant.TenantId, id, me, read ? now : null));
            }
            else
            {
                state.SetRead(read, now);
            }
        }

        await db.SaveChangesAsync(ct);
    }

    public async Task<ResolveNotificationsResponse> ResolveAsync(ResolveNotificationsRequest request, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var now = time.GetUtcNow();
        var ids = request.Ids!.Distinct().ToList();
        var open = await Visible(me)
            .Where(n => ids.Contains(n.Id) && n.RequiresAction && n.ResolvedAt == null)
            .ToListAsync(ct);
        foreach (var notification in open)
        {
            notification.Resolve(me, now);
        }

        await db.SaveChangesAsync(ct);
        if (open.Count > 0)
        {
            foreach (var push in realtime)
            {
                await push.ChangedAsync(tenant.TenantId, ct);
            }
        }

        return new ResolveNotificationsResponse(open.Count);
    }

    public async Task<Result<NotificationResponse>> SnoozeAsync(Guid id, SnoozeRequest request, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var notification = await Visible(me).SingleOrDefaultAsync(n => n.Id == id, ct);
        if (notification is null)
        {
            return NotFound;
        }

        var state = await db.States.SingleOrDefaultAsync(s => s.UserId == me && s.NotificationId == id, ct);
        if (state is null)
        {
            // Keep what "mark all as read" already says about it.
            var readAll = (await db.Members.AsNoTracking().SingleOrDefaultAsync(m => m.UserId == me, ct))?.ReadAllAt;
            state = NotificationState.Create(tenant.TenantId, id, me, readAll >= notification.CreatedAt ? readAll : null);
            db.States.Add(state);
        }

        state.Snooze(request.Until);
        await db.SaveChangesAsync(ct);
        var row = await (await RowsAsync(me, ct)).SingleAsync(r => r.Notification.Id == id, ct);
        return Result.Success((await ToResponsesAsync([row], me, ct))[0]);
    }

    /// <summary>The team's notifications and the member's own (ADR 0036 §2).</summary>
    private IQueryable<Notification> Visible(Guid me) =>
        db.Notifications.Where(n => n.RecipientUserId == null || n.RecipientUserId == me);

    /// <summary>Visible notifications with this member's read and snooze state.</summary>
    private async Task<IQueryable<Row>> RowsAsync(Guid me, CancellationToken ct)
    {
        var readAll = (await db.Members.AsNoTracking().SingleOrDefaultAsync(m => m.UserId == me, ct))?.ReadAllAt;
        return from n in Visible(me).AsNoTracking()
               join s in db.States.AsNoTracking().Where(s => s.UserId == me) on n.Id equals s.NotificationId into states
               from s in states.DefaultIfEmpty()
               select new Row
               {
                   Notification = n,
                   ReadAt = s != null ? s.ReadAt : (readAll != null && n.CreatedAt <= readAll ? readAll : null),
                   SnoozedUntil = s != null ? s.SnoozedUntil : null,
               };
    }

    private async Task<MemberSettings> SettingsAsync(Guid me, CancellationToken ct)
    {
        var settings = await db.Members.SingleOrDefaultAsync(m => m.UserId == me, ct);
        if (settings is null)
        {
            settings = MemberSettings.Create(tenant.TenantId, me);
            db.Members.Add(settings);
        }

        return settings;
    }

    private async Task<List<NotificationResponse>> ToResponsesAsync(IReadOnlyList<Row> rows, Guid me, CancellationToken ct)
    {
        var contactIds = rows.Select(r => r.Notification.ContactId).OfType<Guid>().Distinct().ToList();
        var names = contactIds.Count == 0 ? new Dictionary<Guid, ContactSummary>() : await contacts.GetAsync(contactIds, ct);
        var members = new Dictionary<Guid, string?>();
        foreach (var userId in rows.SelectMany(r => new[] { r.Notification.ActorUserId, r.Notification.ResolvedByUserId }).OfType<Guid>().Distinct())
        {
            // A member who left keeps no name here.
            members[userId] = (await team.FindAsync(userId, ct))?.DisplayName;
        }

        return rows.Select(r =>
        {
            var n = r.Notification;
            return new NotificationResponse(
                n.Id,
                n.Type,
                n.RequiresAction,
                n.RecipientUserId == me,
                n.ConversationId,
                n.ContactId,
                n.ContactId is { } c ? names.GetValueOrDefault(c)?.Name : null,
                n.OrderId,
                n.Channel,
                n.ActorUserId,
                n.ActorUserId is { } a ? members.GetValueOrDefault(a) : null,
                n.Detail,
                n.CreatedAt,
                r.ReadAt,
                r.SnoozedUntil,
                n.ResolvedAt,
                n.ResolvedByUserId,
                n.ResolvedByUserId is { } b ? members.GetValueOrDefault(b) : null,
                n.EscalatedAt);
        }).ToList();
    }

    /// <summary>The endpoint filter already checked membership; this returns the cached result.</summary>
    private async Task<Guid> MeAsync(CancellationToken ct) =>
        (await team.CurrentAsync(ct) ?? throw new InvalidOperationException("Notification endpoints require a team member.")).UserId;

    internal sealed class Row
    {
        public required Notification Notification { get; init; }

        public DateTimeOffset? ReadAt { get; init; }

        public DateTimeOffset? SnoozedUntil { get; init; }
    }
}
