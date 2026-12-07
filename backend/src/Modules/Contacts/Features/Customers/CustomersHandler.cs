using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Contacts.Domain;
using Nihasdesk.Modules.Contacts.Features.Leads;
using Nihasdesk.Modules.Contacts.Infrastructure;

namespace Nihasdesk.Modules.Contacts.Features.Customers;

/// <summary>
/// The customer list (Issue #168): every person who wrote, with what they bought. All reads go through the
/// tenant-scoped context, so another workspace's people are simply not there (SEC-06, SEC-11). The order
/// totals are kept on the contact by Commerce (<see cref="Contracts.ICustomerOrderStats"/>), so the list never
/// reads another module's tables.
/// </summary>
internal sealed class CustomersHandler(ContactsDbContext db)
{
    public async Task<CustomerPageResponse> ListAsync(ListCustomersQuery query, CancellationToken ct)
    {
        var sort = CustomerValues.SortOf(query);
        var customers = Sorted(Filter(db.Contacts.AsNoTracking(), query), sort, query.Cursor);
        var limit = query.Limit ?? CustomerValues.DefaultPageSize;
        var page = await customers.Take(limit + 1).ToListAsync(ct);
        var items = page.Take(limit).ToList();
        var next = page.Count > limit ? CustomerCursor.Encode(SortKey(items[^1], sort), items[^1].Id) : null;
        return new CustomerPageResponse(await SummariesAsync(items, ct), next);
    }

    public async Task<CustomerCountsResponse> CountsAsync(CancellationToken ct)
    {
        var contacts = db.Contacts.AsNoTracking();
        return new CustomerCountsResponse(
            await contacts.CountAsync(ct),
            await contacts.CountAsync(c => c.OrdersCount > 0, ct),
            await contacts.CountAsync(c => c.OrdersCount > 1, ct));
    }

    public async Task<CustomerSummaryResponse?> GetAsync(Guid id, CancellationToken ct)
    {
        var contact = await db.Contacts.AsNoTracking().SingleOrDefaultAsync(c => c.Id == id, ct);
        return contact is null ? null : (await SummariesAsync([contact], ct))[0];
    }

    /// <summary>The filtered customers as CSV for Owner and Admin (SEC-23 through <see cref="CsvLine"/>).</summary>
    public async Task<(byte[] Csv, bool Truncated)> ExportAsync(ListCustomersQuery query, CancellationToken ct)
    {
        var rows = await Sorted(Filter(db.Contacts.AsNoTracking(), query), CustomerValues.SortOf(query), cursor: null)
            .Take(CustomerValues.MaxExportRows + 1)
            .ToListAsync(ct);
        var truncated = rows.Count > CustomerValues.MaxExportRows;
        var customers = await SummariesAsync(rows.Take(CustomerValues.MaxExportRows).ToList(), ct);

        var csv = new StringBuilder();
        csv.AppendLine(CsvLine.Of([
            "Name", "Phone", "Email", "Language", "Lead status", "Channels", "Tags",
            "Orders", "Total spent", "Currency", "Last order (UTC)", "Last activity (UTC)", "Created (UTC)",
        ]));
        foreach (var c in customers)
        {
            csv.AppendLine(CsvLine.Of([
                c.Name, c.Phone, c.Email, c.Language, c.LeadStatus, string.Join(' ', c.Channels),
                string.Join("; ", c.Tags.Select(t => t.Name)),
                c.OrdersCount.ToString(CultureInfo.InvariantCulture),
                (c.TotalSpent / 100m).ToString("0.00", CultureInfo.InvariantCulture),
                c.Currency, Iso(c.LastOrderAt), Iso(c.LastActivityAt), Iso(c.CreatedAt),
            ]));
        }

        // A BOM, so spreadsheet apps read the names' accents right.
        return ([.. Encoding.UTF8.GetPreamble(), .. Encoding.UTF8.GetBytes(csv.ToString())], truncated);
    }

    private IQueryable<Contact> Filter(IQueryable<Contact> contacts, ListCustomersQuery query)
    {
        contacts = CustomerValues.TabOf(query.Tab) switch
        {
            CustomerValues.TabCustomers => contacts.Where(c => c.OrdersCount > 0),
            CustomerValues.TabRepeat => contacts.Where(c => c.OrdersCount > 1),
            _ => contacts,
        };

        if (query.Channel is { } channel)
        {
            contacts = contacts.Where(c => db.Identities.Any(i => i.ContactId == c.Id && i.Channel == channel));
        }

        if (query.Tag is { } tag)
        {
            contacts = contacts.Where(c => db.ContactTags.Any(t => t.ContactId == c.Id && t.TagId == tag));
        }

        if (query.Language is { } language)
        {
            // The validator allows only letters, digits and '-', so the pattern has no wildcards: an exact match without case.
            contacts = contacts.Where(c => c.Language != null && EF.Functions.ILike(c.Language, language));
        }

        return contacts.Matching(query.Q);
    }

    private static IQueryable<Contact> Sorted(IQueryable<Contact> contacts, string sort, string? cursor)
    {
        var hasCursor = CustomerCursor.TryDecode(cursor, out var after);
        var at = hasCursor && after.Key is > 0 and <= 3155378975999999999 ? new DateTimeOffset(after.Key, TimeSpan.Zero) : DateTimeOffset.MinValue;
        switch (sort)
        {
            case CustomerValues.SortLastOrder:
                contacts = contacts.Where(c => c.LastOrderAt != null);
                if (hasCursor)
                {
                    contacts = contacts.Where(c => EF.Functions.LessThan(ValueTuple.Create(c.LastOrderAt!.Value, c.Id), ValueTuple.Create(at, after.Id)));
                }

                return contacts.OrderByDescending(c => c.LastOrderAt).ThenByDescending(c => c.Id);
            case CustomerValues.SortNewest:
                if (hasCursor)
                {
                    contacts = contacts.Where(c => EF.Functions.LessThan(ValueTuple.Create(c.CreatedAt, c.Id), ValueTuple.Create(at, after.Id)));
                }

                return contacts.OrderByDescending(c => c.CreatedAt).ThenByDescending(c => c.Id);
            case CustomerValues.SortTotalSpent:
                if (hasCursor)
                {
                    contacts = contacts.Where(c => EF.Functions.LessThan(ValueTuple.Create(c.TotalSpent, c.Id), ValueTuple.Create(after.Key, after.Id)));
                }

                return contacts.OrderByDescending(c => c.TotalSpent).ThenByDescending(c => c.Id);
            case CustomerValues.SortOrders:
                if (hasCursor)
                {
                    var orders = (int)Math.Min(after.Key, int.MaxValue);
                    contacts = contacts.Where(c => EF.Functions.LessThan(ValueTuple.Create(c.OrdersCount, c.Id), ValueTuple.Create(orders, after.Id)));
                }

                return contacts.OrderByDescending(c => c.OrdersCount).ThenByDescending(c => c.Id);
            default:
                if (hasCursor)
                {
                    contacts = contacts.Where(c => EF.Functions.LessThan(ValueTuple.Create(c.LastActivityAt, c.Id), ValueTuple.Create(at, after.Id)));
                }

                return contacts.OrderByDescending(c => c.LastActivityAt).ThenByDescending(c => c.Id);
        }
    }

    private static long SortKey(Contact c, string sort) => sort switch
    {
        CustomerValues.SortLastOrder => c.LastOrderAt!.Value.UtcTicks,
        CustomerValues.SortNewest => c.CreatedAt.UtcTicks,
        CustomerValues.SortTotalSpent => c.TotalSpent,
        CustomerValues.SortOrders => c.OrdersCount,
        _ => c.LastActivityAt.UtcTicks,
    };

    internal async Task<List<CustomerSummaryResponse>> SummariesAsync(IReadOnlyList<Contact> contacts, CancellationToken ct)
    {
        var ids = contacts.Select(c => c.Id).ToList();
        var tags = (await db.ContactTags.AsNoTracking()
                .Where(link => ids.Contains(link.ContactId))
                .Join(db.Tags, link => link.TagId, t => t.Id, (link, t) => new { link.ContactId, t.Id, t.Name })
                .ToListAsync(ct))
            .ToLookup(t => t.ContactId);
        var channels = (await db.Identities.AsNoTracking()
                .Where(i => ids.Contains(i.ContactId))
                .Select(i => new { i.ContactId, i.Channel })
                .Distinct()
                .ToListAsync(ct))
            .ToLookup(i => i.ContactId);

        return [.. contacts.Select(c => new CustomerSummaryResponse(
            c.Id,
            c.Name,
            c.Phone,
            c.Email,
            c.Language,
            c.LeadStatus,
            [.. channels[c.Id].Select(i => i.Channel).Order(StringComparer.Ordinal)],
            [.. tags[c.Id].OrderBy(t => t.Name, StringComparer.OrdinalIgnoreCase).Select(t => new TagResponse(t.Id, t.Name))],
            c.OrdersCount,
            c.TotalSpent,
            c.SpentCurrency,
            c.LastOrderAt,
            c.LastActivityAt,
            c.CreatedAt))];
    }

    private static string? Iso(DateTimeOffset? at) => at?.ToUniversalTime().ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture);
}
