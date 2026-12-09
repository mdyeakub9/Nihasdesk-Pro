using System.Buffers.Text;
using System.Globalization;
using System.Text;
using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Nihasdesk.Modules.Notifications.Contracts;

namespace Nihasdesk.Modules.Notifications.Features.Notifications;

/// <summary>
/// <paramref name="View"/>: <c>open</c> (needs a person, not resolved, not snoozed), <c>snoozed</c> (snoozed by this
/// member, not resolved), <c>resolved</c> or <c>all</c> (default). <paramref name="Type"/>: one of
/// <see cref="NotificationTypes.All"/>. <paramref name="ForMe"/>: only the member's own, not the team's.
/// </summary>
internal sealed record ListNotificationsQuery(
    [FromQuery] string? View,
    [FromQuery] string? Type,
    [FromQuery] bool? Unread,
    [FromQuery] bool? ForMe,
    [FromQuery] string? Cursor,
    [FromQuery] int? Limit);

internal sealed record NotificationResponse(
    Guid Id,
    string Type,
    bool RequiresAction,
    // For this member alone; false = for the whole team.
    bool ForMe,
    Guid? ConversationId,
    Guid? ContactId,
    string? ContactName,
    Guid? OrderId,
    string? Channel,
    Guid? ActorUserId,
    string? ActorName,
    string? Detail,
    DateTimeOffset CreatedAt,
    DateTimeOffset? ReadAt,
    DateTimeOffset? SnoozedUntil,
    DateTimeOffset? ResolvedAt,
    Guid? ResolvedByUserId,
    string? ResolvedByName,
    // When the owner (or owner and admins) were alerted because nobody read it in time.
    DateTimeOffset? EscalatedAt);

internal sealed record NotificationPageResponse(IReadOnlyList<NotificationResponse> Items, string? NextCursor);

/// <summary>
/// The bell, the nav badge and the page's cards: unread for this member, open for the team, open for this member,
/// snoozed by this member, and resolved since midnight in the member's time zone.
/// </summary>
internal sealed record NotificationSummaryResponse(int Unread, int Open, int OpenForMe, int Snoozed, int ResolvedToday);

/// <summary>Mark <paramref name="Ids"/> read (or unread with <paramref name="Read"/> false), or everything read with <paramref name="All"/>.</summary>
internal sealed record MarkReadRequest(List<Guid>? Ids, bool? All, bool? Read);

internal sealed record ResolveNotificationsRequest(List<Guid>? Ids);

internal sealed record ResolveNotificationsResponse(int Resolved);

/// <summary><paramref name="Until"/> null ends the snooze.</summary>
internal sealed record SnoozeRequest(DateTimeOffset? Until);

internal static class NotificationValues
{
    public const int DefaultPageSize = 30;
    public const int MaxPageSize = 100;
    public const int MaxBatch = 100;
    public static readonly TimeSpan MaxSnooze = TimeSpan.FromDays(7);

    public static readonly IReadOnlySet<string> Views = new HashSet<string>(StringComparer.Ordinal) { "open", "snoozed", "resolved", "all" };
}

internal sealed class ListNotificationsValidator : AbstractValidator<ListNotificationsQuery>
{
    public ListNotificationsValidator()
    {
        RuleFor(q => q.View).Must(v => NotificationValues.Views.Contains(v!)).When(q => q.View is not null)
            .WithMessage("View must be open, snoozed, resolved or all.");
        RuleFor(q => q.Type).Must(t => NotificationTypes.All.Contains(t!)).When(q => q.Type is not null)
            .WithMessage("Unknown notification type.");
        RuleFor(q => q.Limit).InclusiveBetween(1, NotificationValues.MaxPageSize);
        RuleFor(q => q.Cursor).Must(c => NotificationCursor.TryDecode(c, out _)).When(q => q.Cursor is not null)
            .WithMessage("Invalid cursor.");
    }
}

internal sealed class MarkReadValidator : AbstractValidator<MarkReadRequest>
{
    public MarkReadValidator()
    {
        RuleFor(r => r).Must(r => (r.All == true) != (r.Ids is { Count: > 0 }))
            .WithName("ids").WithMessage("Give either ids or all, not both.");
        RuleFor(r => r.Ids).Must(ids => ids is null || ids.Count <= NotificationValues.MaxBatch)
            .WithMessage($"At most {NotificationValues.MaxBatch} notifications at once.");
        RuleFor(r => r.Read).Must(read => read != false).When(r => r.All == true)
            .WithMessage("Everything can only be marked read.");
    }
}

internal sealed class ResolveNotificationsValidator : AbstractValidator<ResolveNotificationsRequest>
{
    public ResolveNotificationsValidator()
    {
        RuleFor(r => r.Ids).NotEmpty().Must(ids => ids is null || ids.Count <= NotificationValues.MaxBatch)
            .WithMessage($"Give 1 to {NotificationValues.MaxBatch} notifications.");
    }
}

internal sealed class SnoozeValidator : AbstractValidator<SnoozeRequest>
{
    public SnoozeValidator(TimeProvider time)
    {
        RuleFor(r => r.Until)
            .Must(until => until is null || (until > time.GetUtcNow() && until <= time.GetUtcNow() + NotificationValues.MaxSnooze))
            .WithMessage("Snooze until a time in the next 7 days.");
    }
}

/// <summary>Newest first by (created, id); opaque to the client.</summary>
internal static class NotificationCursor
{
    public static string Encode(DateTimeOffset at, Guid id) =>
        Base64Url.EncodeToString(Encoding.UTF8.GetBytes(string.Create(CultureInfo.InvariantCulture, $"{at.UtcTicks}.{id:N}")));

    public static bool TryDecode(string? cursor, out (DateTimeOffset At, Guid Id) value)
    {
        value = default;
        if (string.IsNullOrEmpty(cursor) || cursor.Length > 100)
        {
            return false;
        }

        try
        {
            var parts = Encoding.UTF8.GetString(Base64Url.DecodeFromChars(cursor)).Split('.');
            if (parts.Length == 2
                && long.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out var ticks)
                && ticks is > 0 and <= 3155378975999999999
                && Guid.TryParseExact(parts[1], "N", out var id))
            {
                value = (new DateTimeOffset(ticks, TimeSpan.Zero), id);
                return true;
            }
        }
        catch (FormatException)
        {
        }

        return false;
    }
}
