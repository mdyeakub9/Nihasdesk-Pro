using System.Buffers.Text;
using System.Globalization;
using System.Text;
using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Contacts.Domain;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Features.Leads;

/// <summary>
/// Query of <c>GET /api/v1/leads</c> and its CSV export. Every value is allow-listed by the validator (SEC-01, SEC-21).
/// </summary>
/// <param name="Status">Comma-separated lead statuses, e.g. <c>hot,warm</c>.</param>
/// <param name="Owner"><c>me</c>, <c>unassigned</c> or a member's user ID.</param>
/// <param name="Q">Name, phone or email contains this.</param>
/// <param name="FollowUpBefore">Only leads with a follow-up before this time (the dashboard sends the end of the user's today).</param>
/// <param name="Sort"><c>recent</c> (last activity, default), <c>newest</c> (created) or <c>follow_up</c> (soonest first, only leads with one).</param>
/// <param name="CustomStatus">Only leads with this custom status (ADR 0037).</param>
internal sealed record ListLeadsQuery(
    [FromQuery] string? Status,
    [FromQuery] string? Owner,
    [FromQuery] string? Channel,
    [FromQuery] Guid? Tag,
    [FromQuery] string? Q,
    [FromQuery] DateTimeOffset? FollowUpBefore,
    [FromQuery] string? Sort,
    [FromQuery] string? Cursor,
    [FromQuery] int? Limit,
    [FromQuery] Guid? CustomStatus = null);

internal sealed record LeadCountsQuery([FromQuery] DateTimeOffset? FollowUpBefore);

/// <param name="CustomStatusId">A custom status of the same group (ADR 0037), or null for the group alone.</param>
internal sealed record SetLeadStatusRequest(string? Status, string? LostReason, Guid? CustomStatusId = null);

/// <summary>A team member's user ID; null clears the owner.</summary>
internal sealed record SetLeadOwnerRequest(Guid? UserId);

/// <summary>A null time clears the follow-up and its note.</summary>
internal sealed record SetFollowUpRequest(DateTimeOffset? At, string? Note);

/// <summary>The lead's tags after the change (replaces them).</summary>
internal sealed record SetLeadTagsRequest(IReadOnlyList<Guid>? TagIds);

/// <summary>
/// One change for up to 100 leads. <see cref="Action"/>: <c>status</c> (with Status, LostReason, optional
/// CustomStatusId), <c>owner</c> (UserId, null clears), <c>add_tag</c> / <c>remove_tag</c> (TagId).
/// </summary>
internal sealed record BulkLeadsRequest(
    IReadOnlyList<Guid>? ContactIds,
    string? Action,
    string? Status = null,
    string? LostReason = null,
    Guid? UserId = null,
    Guid? TagId = null,
    Guid? CustomStatusId = null);

internal sealed record TagResponse(Guid Id, string Name);

internal sealed record LeadSummaryResponse(
    Guid Id,
    string? Name,
    string? Phone,
    string? Email,
    string Status,
    string? LostReason,
    Guid? CustomStatusId,
    Guid? OwnerId,
    string? SourceChannel,
    IReadOnlyList<string> Channels,
    IReadOnlyList<TagResponse> Tags,
    DateTimeOffset? FollowUpAt,
    string? FollowUpNote,
    DateTimeOffset LastActivityAt,
    DateTimeOffset? StatusChangedAt,
    DateTimeOffset CreatedAt);

internal sealed record LeadPageResponse(IReadOnlyList<LeadSummaryResponse> Items, string? NextCursor);

/// <summary>
/// Per status (every status, 0 included), per custom status (only those with leads), leads without an owner
/// among new/warm/hot, mine, and follow-ups due.
/// </summary>
internal sealed record LeadCountsResponse(
    IReadOnlyDictionary<string, int> ByStatus,
    int Unassigned,
    int Mine,
    int FollowUpsDue,
    IReadOnlyDictionary<Guid, int> ByCustomStatus);

/// <param name="Wanted">Tapped "Lo voglio" on it at least once.</param>
internal sealed record LeadInterestResponse(Guid ProductId, string Title, string LastAction, bool Wanted, int Taps, DateTimeOffset LastAt);

/// <summary>
/// One timeline entry. <see cref="Kind"/>: status_changed, owner_changed (from/to user IDs), follow_up_changed
/// (from/to ISO times), tag_added (to: name), tag_removed (from: name). <see cref="UserId"/> null = code.
/// </summary>
internal sealed record LeadEventResponse(
    Guid Id,
    string Kind,
    string? From,
    string? To,
    string? Reason,
    Guid? ProductId,
    string? ProductTitle,
    Guid? OrderId,
    Guid? UserId,
    DateTimeOffset At);

internal sealed record LeadDetailResponse(
    LeadSummaryResponse Lead,
    string? Reason,
    Guid? ReasonProductId,
    string? ReasonProductTitle,
    Guid? ReasonOrderId,
    DateTimeOffset? ReasonAt,
    string? Language,
    string? Notes,
    IReadOnlyList<LeadInterestResponse> Interests,
    IReadOnlyList<LeadEventResponse> Timeline);

internal sealed record BulkLeadsResponse(int Found, int Changed);

internal static class LeadValues
{
    public const int DefaultPageSize = 30;
    public const int MaxPageSize = 100;
    public const int MaxBulk = 100;
    public const int MaxExportRows = 5000;
    public const int TimelineSize = 50;
    public const int SearchMaxLength = 100;

    public const string SortRecent = "recent";
    public const string SortNewest = "newest";
    public const string SortFollowUp = "follow_up";

    public static readonly IReadOnlySet<string> Sorts = new HashSet<string>(StringComparer.Ordinal) { SortRecent, SortNewest, SortFollowUp };

    public const string BulkStatus = "status";
    public const string BulkOwner = "owner";
    public const string BulkAddTag = "add_tag";
    public const string BulkRemoveTag = "remove_tag";

    public static readonly IReadOnlySet<string> BulkActions = new HashSet<string>(StringComparer.Ordinal)
    {
        BulkStatus, BulkOwner, BulkAddTag, BulkRemoveTag,
    };

    /// <summary>Statuses that are still a sale to win: "unassigned" counts only these.</summary>
    public static readonly string[] Open = [LeadStatuses.New, LeadStatuses.Warm, LeadStatuses.Hot];

    public static string[] StatusesOf(string? status) =>
        status is null ? [] : status.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}

internal static class LeadErrors
{
    /// <summary>Also for other workspaces' IDs (SEC-06).</summary>
    public static readonly Error NotFound = Error.NotFound("lead.not_found", "Lead not found.");

    public static readonly Error OwnerNotMember = Error.Validation("lead.owner_not_member", "Leads can be given to team members only.");

    public static readonly Error TagNotFound = Error.NotFound("tag.not_found", "Tag not found.");

    public static readonly Error TooManyTags = Error.Validation("lead.too_many_tags", $"A lead can have at most {Tag.MaxPerContact} tags.");

    public static readonly Error TagExists = Error.Conflict("tag.exists", "A tag with this name already exists.");

    public static readonly Error TagLimit = Error.Conflict("tag.limit", $"A workspace can have at most {Tag.MaxPerWorkspace} tags.");
}

/// <summary>Opaque keyset cursor: a timestamp and an ID.</summary>
internal static class LeadCursor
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

internal sealed class ListLeadsValidator : AbstractValidator<ListLeadsQuery>
{
    public ListLeadsValidator()
    {
        RuleFor(q => q.Status)
            .Must(s => LeadValues.StatusesOf(s) is { Length: > 0 and <= 7 } all && all.All(LeadStatuses.All.Contains))
            .When(q => q.Status is not null)
            .WithMessage("Status must be one or more of new, warm, hot, customer, lost, support, spam, separated by commas.");
        RuleFor(q => q.Owner).Must(o => o is "me" or "unassigned" || (Guid.TryParse(o, out var id) && id != Guid.Empty))
            .When(q => q.Owner is not null)
            .WithMessage("Owner must be me, unassigned or a user ID.");
        RuleFor(q => q.Channel).Must(c => ChannelKind.All.Contains(c!)).When(q => q.Channel is not null).WithMessage("Unknown channel.");
        RuleFor(q => q.Tag).NotEqual(Guid.Empty).When(q => q.Tag is not null);
        RuleFor(q => q.CustomStatus).NotEqual(Guid.Empty).When(q => q.CustomStatus is not null);
        RuleFor(q => q.Q).MaximumLength(LeadValues.SearchMaxLength);
        RuleFor(q => q.Sort).Must(s => LeadValues.Sorts.Contains(s!)).When(q => q.Sort is not null)
            .WithMessage("Sort must be recent, newest or follow_up.");
        RuleFor(q => q.Cursor).Must(c => LeadCursor.TryDecode(c, out _)).When(q => q.Cursor is not null).WithMessage("Invalid cursor.");
        RuleFor(q => q.Limit).InclusiveBetween(1, LeadValues.MaxPageSize);
    }
}

internal sealed class SetLeadStatusValidator : AbstractValidator<SetLeadStatusRequest>
{
    public SetLeadStatusValidator()
    {
        RuleFor(r => r.Status).NotNull().Must(s => LeadStatuses.All.Contains(s!))
            .WithMessage("Status must be new, warm, hot, customer, lost, support or spam.");
        LeadRules.LostReason(this, r => r.Status, r => r.LostReason);
        RuleFor(r => r.CustomStatusId).NotEqual(Guid.Empty).When(r => r.CustomStatusId is not null);
    }
}

internal sealed class SetLeadOwnerValidator : AbstractValidator<SetLeadOwnerRequest>
{
    public SetLeadOwnerValidator()
    {
        RuleFor(r => r.UserId).NotEqual(Guid.Empty).When(r => r.UserId is not null);
    }
}

internal sealed class SetFollowUpValidator : AbstractValidator<SetFollowUpRequest>
{
    private static readonly DateTimeOffset Earliest = new(2020, 1, 1, 0, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Latest = new(2100, 1, 1, 0, 0, 0, TimeSpan.Zero);

    public SetFollowUpValidator()
    {
        RuleFor(r => r.At).InclusiveBetween(Earliest, Latest).When(r => r.At is not null);
        RuleFor(r => r.Note).MaximumLength(Contact.FollowUpNoteMaxLength);
        RuleFor(r => r.Note).Null().When(r => r.At is null).WithMessage("A note needs a follow-up time.");
    }
}

internal sealed class SetLeadTagsValidator : AbstractValidator<SetLeadTagsRequest>
{
    public SetLeadTagsValidator()
    {
        RuleFor(r => r.TagIds).NotNull();
        RuleFor(r => r.TagIds!.Distinct().Count()).LessThanOrEqualTo(Tag.MaxPerContact).When(r => r.TagIds is not null)
            .WithName("TagIds").WithMessage($"A lead can have at most {Tag.MaxPerContact} tags.");
        RuleForEach(r => r.TagIds).NotEqual(Guid.Empty);
    }
}

internal sealed class BulkLeadsValidator : AbstractValidator<BulkLeadsRequest>
{
    public BulkLeadsValidator()
    {
        RuleFor(r => r.ContactIds).NotEmpty();
        RuleFor(r => r.ContactIds!.Count).LessThanOrEqualTo(LeadValues.MaxBulk).When(r => r.ContactIds is not null)
            .WithName("ContactIds").WithMessage($"Send at most {LeadValues.MaxBulk} leads at once.");
        RuleForEach(r => r.ContactIds).NotEqual(Guid.Empty);
        RuleFor(r => r.Action).NotNull().Must(a => LeadValues.BulkActions.Contains(a!))
            .WithMessage("Action must be status, owner, add_tag or remove_tag.");
        RuleFor(r => r.Status).NotNull().Must(s => LeadStatuses.All.Contains(s!)).When(r => r.Action == LeadValues.BulkStatus)
            .WithMessage("Status must be new, warm, hot, customer, lost, support or spam.");
        RuleFor(r => r.Status).Null().When(r => r.Action != LeadValues.BulkStatus);
        LeadRules.LostReason(this, r => r.Status, r => r.LostReason);
        RuleFor(r => r.UserId).NotEqual(Guid.Empty).When(r => r.UserId is not null);
        RuleFor(r => r.UserId).Null().When(r => r.Action != LeadValues.BulkOwner);
        RuleFor(r => r.TagId).NotNull().NotEqual(Guid.Empty).When(r => r.Action is LeadValues.BulkAddTag or LeadValues.BulkRemoveTag);
        RuleFor(r => r.TagId).Null().When(r => r.Action is not (LeadValues.BulkAddTag or LeadValues.BulkRemoveTag));
        RuleFor(r => r.CustomStatusId).NotEqual(Guid.Empty).When(r => r.CustomStatusId is not null);
        RuleFor(r => r.CustomStatusId).Null().When(r => r.Action != LeadValues.BulkStatus);
    }
}

internal static class LeadRules
{
    /// <summary>A known lost reason, and only together with status lost.</summary>
    public static void LostReason<T>(AbstractValidator<T> validator, Func<T, string?> status, System.Linq.Expressions.Expression<Func<T, string?>> lostReason)
    {
        var read = lostReason.Compile();
        validator.RuleFor(lostReason).Must(s => LostReasons.All.Contains(s!)).When(r => read(r) is not null)
            .WithMessage("Lost reason must be price, no_stock, no_reply, bought_elsewhere or other.");
        validator.RuleFor(lostReason).Null().When(r => status(r) != LeadStatuses.Lost)
            .WithMessage("A lost reason goes only with status lost.");
    }
}
