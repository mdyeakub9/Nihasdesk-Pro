using Nihasdesk.Modules.Notifications.Domain;

namespace Nihasdesk.Modules.Notifications.Infrastructure.Alerts;

/// <summary>Whether a member wants nothing outside the app right now: do not disturb, or their quiet hours (ADR 0036 §8).</summary>
internal static class AlertWindow
{
    public static bool IsQuiet(MemberSettings? settings, DateTimeOffset now)
    {
        if (settings is null)
        {
            return false;
        }

        if (settings.DoNotDisturbUntil > now)
        {
            return true;
        }

        if (!settings.QuietHoursOn || settings.QuietFrom is not { } from || settings.QuietTo is not { } to || from == to)
        {
            return false;
        }

        var local = TimeZoneInfo.ConvertTime(now, Zone(settings.TimeZone));
        var time = TimeOnly.FromTimeSpan(local.TimeOfDay);
        // A night window (22:00–08:00) belongs to the day it started on.
        var overnight = from > to;
        var inWindow = overnight ? time >= from || time < to : time >= from && time < to;
        if (!inWindow)
        {
            return false;
        }

        var day = overnight && time < to ? local.AddDays(-1).DayOfWeek : local.DayOfWeek;
        var weekend = day is DayOfWeek.Saturday or DayOfWeek.Sunday;
        return settings.QuietDays switch
        {
            QuietDays.Weekdays => !weekend,
            QuietDays.Weekends => weekend,
            _ => true,
        };
    }

    /// <summary>The member's time zone; the default when it is unknown on this server.</summary>
    public static TimeZoneInfo Zone(string? id) =>
        TimeZoneInfo.TryFindSystemTimeZoneById(id ?? AlertDefaults.TimeZone, out var zone)
            ? zone
            : TimeZoneInfo.FindSystemTimeZoneById(AlertDefaults.TimeZone);
}
