using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.Modules.Notifications.Contracts;
using Nihasdesk.Modules.Notifications.Domain;
using Nihasdesk.Modules.Notifications.Infrastructure;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Notifications.Features.Preferences;

/// <summary>
/// A member's own alert settings and the workspace's team rules (ADR 0036 §7–§8). The member is always
/// the signed-in one and the workspace the current one: nothing about whose settings comes from the body (SEC-22).
/// </summary>
internal sealed class PreferencesHandler(NotificationsDbContext db, ITeamDirectory team, ITenantContext tenant)
{
    public async Task<PreferencesResponse> GetAsync(CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var settings = await db.Members.AsNoTracking().SingleOrDefaultAsync(m => m.UserId == me.UserId, ct);
        var events = await db.EventPreferences.AsNoTracking().Where(p => p.UserId == me.UserId).ToListAsync(ct);
        return ToResponse(me, settings, events);
    }

    public async Task<PreferencesResponse> SaveAsync(PreferencesRequest request, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var settings = await SettingsAsync(me.UserId, ct);
        var quiet = request.QuietHours!;
        settings.SetQuietHours(quiet.Enabled, ClockTime.Parse(quiet.From), ClockTime.Parse(quiet.To), quiet.Days, request.TimeZone!);
        settings.SetEmails(request.MissedUrgentEmail!.Value, request.DailySummaryEmail!.Value, ClockTime.Parse(request.DailySummaryAt));
        if (request.ShowNamesOutside is { } show)
        {
            settings.SetShowNamesOutside(show);
        }

        var existing = await db.EventPreferences.Where(p => p.UserId == me.UserId).ToDictionaryAsync(p => p.Type, StringComparer.Ordinal, ct);
        foreach (var e in request.Events!)
        {
            if (!existing.TryGetValue(e.Type, out var preference))
            {
                preference = EventPreference.Create(tenant.TenantId, me.UserId, e.Type);
                db.EventPreferences.Add(preference);
                existing[e.Type] = preference;
            }

            preference.Set(e.InApp, e.Push, e.Email, e.Sound);
        }

        await db.SaveChangesAsync(ct);
        return ToResponse(me, settings, existing.Values.ToList());
    }

    public async Task<PreferencesResponse> DoNotDisturbAsync(DoNotDisturbRequest request, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var settings = await SettingsAsync(me.UserId, ct);
        settings.DoNotDisturb(request.Until);
        await db.SaveChangesAsync(ct);
        var events = await db.EventPreferences.AsNoTracking().Where(p => p.UserId == me.UserId).ToListAsync(ct);
        return ToResponse(me, settings, events);
    }

    public async Task<WorkspaceSettingsResponse> GetWorkspaceAsync(CancellationToken ct) =>
        ToResponse(await db.Workspace.AsNoTracking().SingleOrDefaultAsync(ct));

    public async Task<WorkspaceSettingsResponse> SaveWorkspaceAsync(WorkspaceSettingsRequest request, CancellationToken ct)
    {
        var settings = await db.Workspace.SingleOrDefaultAsync(ct);
        if (settings is null)
        {
            settings = WorkspaceNotificationSettings.Create(tenant.TenantId);
            db.Workspace.Add(settings);
        }

        settings.Set(request.WaitingTooLongMinutes!.Value, request.EscalateTo!);
        await db.SaveChangesAsync(ct);
        return ToResponse(settings);
    }

    private static WorkspaceSettingsResponse ToResponse(WorkspaceNotificationSettings? settings) =>
        new(
            settings?.WaitingTooLongMinutes ?? AlertDefaults.WaitingTooLongMinutes,
            settings?.EscalateTo ?? EscalateTo.Owner,
            (int)AlertDefaults.EscalateAfter.TotalMinutes);

    private static PreferencesResponse ToResponse(TeamMemberInfo me, MemberSettings? settings, IReadOnlyList<EventPreference> saved)
    {
        var byType = saved.ToDictionary(p => p.Type, StringComparer.Ordinal);
        var events = NotificationTypes.All.Order(StringComparer.Ordinal).Select(type =>
        {
            var locked = NotificationTypes.NeedAction.Contains(type);
            if (byType.TryGetValue(type, out var p))
            {
                return new EventPreferenceResponse(type, p.InApp, p.Push, p.Email, p.Sound, locked);
            }

            var d = AlertDefaults.For(type);
            return new EventPreferenceResponse(type, d.InApp, d.Push, d.Email, d.Sound, locked);
        }).ToList();
        var emailsOn = AlertDefaults.EmailsOnFor(me.Role);
        return new PreferencesResponse(
            events,
            new QuietHoursDto(
                settings?.QuietHoursOn ?? false,
                ClockTime.Format(settings?.QuietFrom ?? AlertDefaults.QuietFrom),
                ClockTime.Format(settings?.QuietTo ?? AlertDefaults.QuietTo),
                settings?.QuietDays ?? QuietDays.Every),
            settings?.TimeZone ?? AlertDefaults.TimeZone,
            settings?.DoNotDisturbUntil,
            settings?.MissedUrgentEmail ?? emailsOn,
            settings?.DailySummaryEmail ?? emailsOn,
            ClockTime.Format(settings?.DailySummaryAt ?? AlertDefaults.DailySummaryAt),
            settings?.ShowNamesOutside ?? true);
    }

    private async Task<MemberSettings> SettingsAsync(Guid userId, CancellationToken ct)
    {
        var settings = await db.Members.SingleOrDefaultAsync(m => m.UserId == userId, ct);
        if (settings is null)
        {
            settings = MemberSettings.Create(tenant.TenantId, userId);
            db.Members.Add(settings);
        }

        return settings;
    }

    /// <summary>The endpoint filter already checked membership; this returns the cached result.</summary>
    private async Task<TeamMemberInfo> MeAsync(CancellationToken ct) =>
        await team.CurrentAsync(ct) ?? throw new InvalidOperationException("Notification endpoints require a team member.");
}
