using System.Globalization;
using FluentValidation;
using Nihasdesk.Modules.Notifications.Contracts;
using Nihasdesk.Modules.Notifications.Domain;

namespace Nihasdesk.Modules.Notifications.Features.Preferences;

/// <summary>How one type reaches the member. <paramref name="InApp"/> is always true for work that needs a person.</summary>
internal sealed record EventPreferenceDto(string Type, bool InApp, bool Push, bool Email, bool Sound);

internal sealed record EventPreferenceResponse(string Type, bool InApp, bool Push, bool Email, bool Sound, bool InAppLocked);

/// <summary>Times as <c>HH:mm</c> in the member's time zone; <paramref name="Days"/>: every, weekdays or weekends.</summary>
internal sealed record QuietHoursDto(bool Enabled, string From, string To, string Days);

internal sealed record PreferencesResponse(
    IReadOnlyList<EventPreferenceResponse> Events,
    QuietHoursDto QuietHours,
    string TimeZone,
    DateTimeOffset? DoNotDisturbUntil,
    bool MissedUrgentEmail,
    bool DailySummaryEmail,
    string DailySummaryAt,
    // Push and email show the customer's first name (owner decision 4).
    bool ShowNamesOutside);

/// <summary>
/// The member's own alert settings (ADR 0036 §8). Types left out of <paramref name="Events"/> keep their
/// setting; everything else is replaced. Never another member's: the member comes from the session (SEC-22).
/// </summary>
internal sealed record PreferencesRequest(
    List<EventPreferenceDto>? Events,
    QuietHoursDto? QuietHours,
    string? TimeZone,
    bool? MissedUrgentEmail,
    bool? DailySummaryEmail,
    string? DailySummaryAt,
    // Optional: left out keeps the current choice.
    bool? ShowNamesOutside = null);

/// <summary><paramref name="Until"/> null ends do not disturb.</summary>
internal sealed record DoNotDisturbRequest(DateTimeOffset? Until);

internal sealed record WorkspaceSettingsRequest(int? WaitingTooLongMinutes, string? EscalateTo);

internal sealed record WorkspaceSettingsResponse(int WaitingTooLongMinutes, string EscalateTo, int EscalateAfterMinutes);

internal static class ClockTime
{
    public static string Format(TimeOnly time) => time.ToString("HH:mm", CultureInfo.InvariantCulture);

    /// <summary>For values the validator already checked.</summary>
    public static TimeOnly Parse(string? text) => TimeOnly.ParseExact(text!, "HH:mm", CultureInfo.InvariantCulture);

    public static bool TryParse(string? text, out TimeOnly time) =>
        TimeOnly.TryParseExact(text, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out time);

    public static bool IsTimeZone(string? id) =>
        !string.IsNullOrWhiteSpace(id) && id.Length <= MemberSettings.TimeZoneMaxLength
        && TimeZoneInfo.TryFindSystemTimeZoneById(id, out var zone) && zone.HasIanaId;
}

internal sealed class PreferencesValidator : AbstractValidator<PreferencesRequest>
{
    public PreferencesValidator()
    {
        RuleFor(r => r.Events).NotNull();
        RuleFor(r => r.Events)
            .Must(e => e!.Count <= NotificationTypes.All.Count && e.Select(x => x.Type).Distinct(StringComparer.Ordinal).Count() == e.Count)
            .When(r => r.Events is not null)
            .WithMessage("Give each notification type at most once.");
        RuleForEach(r => r.Events).ChildRules(e =>
            e.RuleFor(x => x.Type).Must(t => NotificationTypes.All.Contains(t)).WithMessage("Unknown notification type."));
        RuleFor(r => r.QuietHours).NotNull();
        RuleFor(r => r.QuietHours!.From).Must(t => ClockTime.TryParse(t, out _)).When(r => r.QuietHours is not null)
            .WithName("quietHours.from").WithMessage("Use a time like 22:00.");
        RuleFor(r => r.QuietHours!.To).Must(t => ClockTime.TryParse(t, out _)).When(r => r.QuietHours is not null)
            .WithName("quietHours.to").WithMessage("Use a time like 08:00.");
        RuleFor(r => r.QuietHours!.Days).Must(d => QuietDays.All.Contains(d)).When(r => r.QuietHours is not null)
            .WithName("quietHours.days").WithMessage("Days must be every, weekdays or weekends.");
        RuleFor(r => r.TimeZone).Must(ClockTime.IsTimeZone).WithMessage("Unknown time zone.");
        RuleFor(r => r.MissedUrgentEmail).NotNull();
        RuleFor(r => r.DailySummaryEmail).NotNull();
        RuleFor(r => r.DailySummaryAt).Must(t => ClockTime.TryParse(t, out _)).WithMessage("Use a time like 08:30.");
    }
}

internal sealed class DoNotDisturbValidator : AbstractValidator<DoNotDisturbRequest>
{
    public DoNotDisturbValidator(TimeProvider time)
    {
        RuleFor(r => r.Until)
            .Must(until => until is null || (until > time.GetUtcNow() && until <= time.GetUtcNow() + AlertDefaults.MaxDoNotDisturb))
            .WithMessage("Do not disturb until a time in the next 7 days.");
    }
}

internal sealed class WorkspaceSettingsValidator : AbstractValidator<WorkspaceSettingsRequest>
{
    public WorkspaceSettingsValidator()
    {
        RuleFor(r => r.WaitingTooLongMinutes).NotNull()
            .Must(m => m is null || AlertDefaults.WaitingTooLongChoices.Contains(m.Value))
            .WithMessage("Choose 5, 15, 30 or 60 minutes.");
        RuleFor(r => r.EscalateTo).NotNull()
            .Must(e => e is null || EscalateTo.All.Contains(e))
            .WithMessage("Escalate to owner, ownerAndAdmins or nobody.");
    }
}
