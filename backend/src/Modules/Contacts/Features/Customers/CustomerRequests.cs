using System.Buffers.Text;
using System.Globalization;
using System.Text;
using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Contacts.Features.Leads;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Features.Customers;

/// <summary>
/// Query of <c>GET /api/v1/customers</c> and its CSV export (Issue #168). Every value is allow-listed by the validator (SEC-01, SEC-21).
/// </summary>
/// <param name="Tab"><c>customers</c> (at least one confirmed order, default), <c>repeat</c> (two or more) or <c>all</c>.</param>
/// <param name="Language">A language code such as <c>it</c>; matched without case.</param>
/// <param name="Q">Name, phone or email contains this.</param>
/// <param name="Sort">
/// <c>last_order</c> (newest order first, only people with one; default on the order tabs), <c>recent</c> (last
/// message; default on <c>all</c>), <c>newest</c> (created), <c>total_spent</c> or <c>orders</c> (most first).
/// </param>
internal sealed record ListCustomersQuery(
    [FromQuery] string? Tab,
    [FromQuery] string? Channel,
    [FromQuery] Guid? Tag,
    [FromQuery] string? Language,
    [FromQuery] string? Q,
    [FromQuery] string? Sort,
    [FromQuery] string? Cursor,
    [FromQuery] int? Limit);

/// <summary>
/// One person on the customer list. <see cref="TotalSpent"/> is in minor units (cents) of <see cref="Currency"/>;
/// <see cref="Currency"/> and <see cref="LastOrderAt"/> are null before the first confirmed order.
/// </summary>
internal sealed record CustomerSummaryResponse(
    Guid Id,
    string? Name,
    string? Phone,
    string? Email,
    string? Language,
    string LeadStatus,
    IReadOnlyList<string> Channels,
    IReadOnlyList<TagResponse> Tags,
    int OrdersCount,
    long TotalSpent,
    string? Currency,
    DateTimeOffset? LastOrderAt,
    DateTimeOffset LastActivityAt,
    DateTimeOffset CreatedAt);

internal sealed record CustomerPageResponse(IReadOnlyList<CustomerSummaryResponse> Items, string? NextCursor);

/// <summary>The three tabs: everyone, people with a confirmed order, people with two or more.</summary>
internal sealed record CustomerCountsResponse(int All, int Customers, int Repeat);

internal static class CustomerValues
{
    public const int DefaultPageSize = 30;
    public const int MaxPageSize = 100;
    public const int MaxExportRows = 5000;

    public const string TabCustomers = "customers";
    public const string TabRepeat = "repeat";
    public const string TabAll = "all";

    public static readonly IReadOnlySet<string> Tabs = new HashSet<string>(StringComparer.Ordinal) { TabCustomers, TabRepeat, TabAll };

    public const string SortLastOrder = "last_order";
    public const string SortRecent = "recent";
    public const string SortNewest = "newest";
    public const string SortTotalSpent = "total_spent";
    public const string SortOrders = "orders";

    public static readonly IReadOnlySet<string> Sorts = new HashSet<string>(StringComparer.Ordinal)
    {
        SortLastOrder, SortRecent, SortNewest, SortTotalSpent, SortOrders,
    };

    public static string TabOf(string? tab) => tab ?? TabCustomers;

    public static string SortOf(ListCustomersQuery query) =>
        query.Sort ?? (TabOf(query.Tab) == TabAll ? SortRecent : SortLastOrder);
}

internal static class CustomerErrors
{
    /// <summary>Also for other workspaces' IDs (SEC-06).</summary>
    public static readonly Error NotFound = Error.NotFound("customer.not_found", "Customer not found.");
}

/// <summary>Opaque keyset cursor: the sort value (ticks, cents or a count) and an ID.</summary>
internal static class CustomerCursor
{
    public static string Encode(long key, Guid id) =>
        Base64Url.EncodeToString(Encoding.UTF8.GetBytes(string.Create(CultureInfo.InvariantCulture, $"{key}.{id:N}")));

    public static bool TryDecode(string? cursor, out (long Key, Guid Id) value)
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
                && long.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out var key)
                && Guid.TryParseExact(parts[1], "N", out var id))
            {
                value = (key, id);
                return true;
            }
        }
        catch (FormatException)
        {
        }

        return false;
    }
}

internal sealed class ListCustomersValidator : AbstractValidator<ListCustomersQuery>
{
    public ListCustomersValidator()
    {
        RuleFor(q => q.Tab).Must(t => CustomerValues.Tabs.Contains(t!)).When(q => q.Tab is not null)
            .WithMessage("Tab must be customers, repeat or all.");
        RuleFor(q => q.Channel).Must(c => ChannelKind.All.Contains(c!)).When(q => q.Channel is not null).WithMessage("Unknown channel.");
        RuleFor(q => q.Tag).NotEqual(Guid.Empty).When(q => q.Tag is not null);
        RuleFor(q => q.Language).Matches("^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})?$").When(q => q.Language is not null)
            .WithMessage("Language must be a code such as it or en-GB.");
        RuleFor(q => q.Q).MaximumLength(ContactSearch.MaxLength);
        RuleFor(q => q.Sort).Must(s => CustomerValues.Sorts.Contains(s!)).When(q => q.Sort is not null)
            .WithMessage("Sort must be last_order, recent, newest, total_spent or orders.");
        RuleFor(q => q.Cursor).Must(c => CustomerCursor.TryDecode(c, out _)).When(q => q.Cursor is not null).WithMessage("Invalid cursor.");
        RuleFor(q => q.Limit).InclusiveBetween(1, CustomerValues.MaxPageSize);
    }
}
