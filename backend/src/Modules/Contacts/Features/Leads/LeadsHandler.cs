using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Contacts.Domain;
using Nihasdesk.Modules.Contacts.Features.CustomStatuses;
using Nihasdesk.Modules.Contacts.Infrastructure;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Features.Leads;

/// <summary>
/// The lead list and lead work for every team member (Issue #157 PR 2, ADR 0034). All reads go through
/// the tenant-scoped context, so another workspace's IDs are simply not found (SEC-06); every change is
/// saved with its timeline entry and the member who made it.
/// </summary>
internal sealed class LeadsHandler(
    ContactsDbContext db,
    ITeamDirectory team,
    ILeadProductTitles products,
    ITenantContext tenant,
    TimeProvider time)
{
    public async Task<LeadPageResponse> ListAsync(ListLeadsQuery query, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var leads = Sorted(Filter(db.Contacts.AsNoTracking(), query, me.UserId), query.Sort, query.Cursor);
        var limit = query.Limit ?? LeadValues.DefaultPageSize;
        var page = await leads.Take(limit + 1).ToListAsync(ct);
        var items = page.Take(limit).ToList();
        var next = page.Count > limit ? LeadCursor.Encode(SortKey(items[^1], query.Sort), items[^1].Id) : null;
        return new LeadPageResponse(await SummariesAsync(items, ct), next);
    }

    public async Task<LeadCountsResponse> CountsAsync(LeadCountsQuery query, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var contacts = db.Contacts.AsNoTracking();
        var byStatus = await contacts.GroupBy(c => c.LeadStatus).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
        var counts = LeadStatuses.All.ToDictionary(s => s, s => byStatus.SingleOrDefault(b => b.Key == s)?.Count ?? 0);
        var unassigned = await contacts.CountAsync(c => c.OwnerId == null && LeadValues.Open.Contains(c.LeadStatus), ct);
        var mine = await contacts.CountAsync(c => c.OwnerId == me.UserId, ct);
        var due = query.FollowUpBefore is { } before
            ? await contacts.CountAsync(c => c.FollowUpAt != null && c.FollowUpAt < before, ct)
            : 0;
        var byCustom = await contacts.Where(c => c.CustomStatusId != null)
            .GroupBy(c => c.CustomStatusId!.Value)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.Key, g => g.Count, ct);
        return new LeadCountsResponse(counts, unassigned, mine, due, byCustom);
    }

    public async Task<LeadDetailResponse?> GetAsync(Guid id, CancellationToken ct)
    {
        var contact = await db.Contacts.AsNoTracking().SingleOrDefaultAsync(c => c.Id == id, ct);
        if (contact is null)
        {
            return null;
        }

        var summary = (await SummariesAsync([contact], ct))[0];
        var interests = await db.ProductInterests.AsNoTracking()
            .Where(i => i.ContactId == id)
            .OrderByDescending(i => i.LastAt)
            .ThenBy(i => i.Id)
            .Take(IContactInterest.MaxListed)
            .ToListAsync(ct);
        var events = await db.LeadEvents.AsNoTracking()
            .Where(e => e.ContactId == id)
            .OrderByDescending(e => e.At)
            .ThenByDescending(e => e.Id)
            .Take(LeadValues.TimelineSize)
            .ToListAsync(ct);

        var productIds = interests.Select(i => i.ProductId)
            .Concat(events.Where(e => e.ProductId != null).Select(e => e.ProductId!.Value))
            .Concat(contact.LeadReasonProductId is { } reasonProduct ? [reasonProduct] : [])
            .ToHashSet();
        var titles = productIds.Count == 0 ? new Dictionary<Guid, string>() : await products.TitlesAsync(productIds, ct);

        return new LeadDetailResponse(
            summary,
            contact.LeadReason,
            contact.LeadReasonProductId,
            contact.LeadReasonProductId is { } p ? titles.GetValueOrDefault(p) : null,
            contact.LeadReasonOrderId,
            contact.LeadReasonAt,
            contact.Language,
            contact.Notes,
            [.. interests
                .Where(i => titles.ContainsKey(i.ProductId))
                .Select(i => new LeadInterestResponse(i.ProductId, titles[i.ProductId], i.LastAction, i.Wanted, i.Taps, i.LastAt))],
            [.. events.Select(e => new LeadEventResponse(
                e.Id, e.Kind, e.FromValue, e.ToValue, e.Reason, e.ProductId,
                e.ProductId is { } product ? titles.GetValueOrDefault(product) : null, e.OrderId, e.UserId, e.At))]);
    }

    public async Task<Result<LeadDetailResponse>> SetStatusAsync(Guid id, SetLeadStatusRequest request, CancellationToken ct)
    {
        var statuses = await CustomStatusesAsync(ct);
        if (CustomOf(statuses, request.Status!, request.CustomStatusId) is { } error)
        {
            return error;
        }

        return await ChangeAsync(
            id,
            (contact, me, now) => SetStatus(contact, request.Status!, request.LostReason, request.CustomStatusId, statuses, me, now),
            ct);
    }

    public async Task<Result<LeadDetailResponse>> SetOwnerAsync(Guid id, SetLeadOwnerRequest request, CancellationToken ct)
    {
        if (request.UserId is { } owner && await team.FindAsync(owner, ct) is null)
        {
            return LeadErrors.OwnerNotMember;
        }

        return await ChangeAsync(id, (contact, me, now) => SetOwner(contact, request.UserId, me, now), ct);
    }

    public Task<Result<LeadDetailResponse>> SetFollowUpAsync(Guid id, SetFollowUpRequest request, CancellationToken ct) =>
        ChangeAsync(
            id,
            (contact, me, now) => Record(contact, LeadEventKind.FollowUpChanged, contact.SetFollowUp(request.At?.ToUniversalTime(), request.Note), me, now),
            ct);

    public async Task<Result<LeadDetailResponse>> SetTagsAsync(Guid id, SetLeadTagsRequest request, CancellationToken ct)
    {
        var wanted = request.TagIds!.Distinct().ToList();
        var tags = await db.Tags.Where(t => wanted.Contains(t.Id)).ToDictionaryAsync(t => t.Id, ct);
        if (tags.Count != wanted.Count)
        {
            return LeadErrors.TagNotFound;
        }

        var contact = await db.Contacts.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (contact is null)
        {
            return LeadErrors.NotFound;
        }

        var me = await MeAsync(ct);
        var now = time.GetUtcNow();
        var current = await db.ContactTags.Where(t => t.ContactId == id).ToListAsync(ct);
        var names = await TagNamesAsync(current.Select(t => t.TagId), ct);
        foreach (var removed in current.Where(t => !wanted.Contains(t.TagId)))
        {
            db.ContactTags.Remove(removed);
            Record(contact, LeadEventKind.TagRemoved, new LeadChange(names.GetValueOrDefault(removed.TagId), null, null), me, now);
        }

        foreach (var added in wanted.Where(t => current.All(c => c.TagId != t)))
        {
            db.ContactTags.Add(ContactTag.Create(tenant.TenantId, id, added));
            Record(contact, LeadEventKind.TagAdded, new LeadChange(null, tags[added].Name, null), me, now);
        }

        await db.SaveChangesAsync(ct);
        return Result.Success((await GetAsync(id, ct))!);
    }

    /// <summary>One change for up to 100 leads; IDs of other workspaces are skipped like unknown ones (SEC-06).</summary>
    public async Task<Result<BulkLeadsResponse>> BulkAsync(BulkLeadsRequest request, CancellationToken ct)
    {
        if (request is { Action: LeadValues.BulkOwner, UserId: { } owner } && await team.FindAsync(owner, ct) is null)
        {
            return LeadErrors.OwnerNotMember;
        }

        Tag? tag = null;
        if (request.TagId is { } tagId && (tag = await db.Tags.SingleOrDefaultAsync(t => t.Id == tagId, ct)) is null)
        {
            return LeadErrors.TagNotFound;
        }

        var statuses = await CustomStatusesAsync(ct);
        if (request.Action == LeadValues.BulkStatus && CustomOf(statuses, request.Status!, request.CustomStatusId) is { } error)
        {
            return error;
        }

        var ids = request.ContactIds!.Distinct().ToList();
        var contacts = await db.Contacts.Where(c => ids.Contains(c.Id)).ToListAsync(ct);
        var me = await MeAsync(ct);
        var now = time.GetUtcNow();
        var changed = 0;
        if (tag is not null)
        {
            changed = await BulkTagAsync(contacts, tag, request.Action == LeadValues.BulkAddTag, me, now, ct);
        }
        else
        {
            foreach (var contact in contacts)
            {
                var done = request.Action == LeadValues.BulkStatus
                    ? SetStatus(contact, request.Status!, request.LostReason, request.CustomStatusId, statuses, me, now)
                    : SetOwner(contact, request.UserId, me, now);
                changed += done ? 1 : 0;
            }
        }

        await db.SaveChangesAsync(ct);
        return Result.Success(new BulkLeadsResponse(contacts.Count, changed));
    }

    /// <summary>The filtered leads as CSV for Owner and Admin (SEC-23: cells a spreadsheet would run get a leading quote).</summary>
    public async Task<(byte[] Csv, bool Truncated)> ExportAsync(ListLeadsQuery query, CancellationToken ct)
    {
        var me = await MeAsync(ct);
        var rows = await Sorted(Filter(db.Contacts.AsNoTracking(), query, me.UserId), query.Sort, cursor: null)
            .Take(LeadValues.MaxExportRows + 1)
            .ToListAsync(ct);
        var truncated = rows.Count > LeadValues.MaxExportRows;
        var leads = await SummariesAsync(rows.Take(LeadValues.MaxExportRows).ToList(), ct);

        var owners = new Dictionary<Guid, string>();
        foreach (var ownerId in leads.Where(l => l.OwnerId != null).Select(l => l.OwnerId!.Value).Distinct())
        {
            owners[ownerId] = (await team.FindAsync(ownerId, ct))?.DisplayName ?? string.Empty;
        }

        var custom = await CustomStatusesAsync(ct);
        var csv = new StringBuilder();
        csv.AppendLine(CsvLine.Of([
            "Name", "Phone", "Email", "Status", "Custom status", "Lost reason", "Owner", "Source", "Channels", "Tags",
            "Follow-up (UTC)", "Follow-up note", "Last activity (UTC)", "Created (UTC)",
        ]));
        foreach (var l in leads)
        {
            csv.AppendLine(CsvLine.Of([
                l.Name, l.Phone, l.Email, l.Status,
                l.CustomStatusId is { } s ? custom.GetValueOrDefault(s)?.Name : null,
                l.LostReason,
                l.OwnerId is { } o ? owners.GetValueOrDefault(o) : null,
                l.SourceChannel, string.Join(' ', l.Channels), string.Join("; ", l.Tags.Select(t => t.Name)),
                Iso(l.FollowUpAt), l.FollowUpNote, Iso(l.LastActivityAt), Iso(l.CreatedAt),
            ]));
        }

        // A BOM, so spreadsheet apps read the names' accents right.
        return ([.. Encoding.UTF8.GetPreamble(), .. Encoding.UTF8.GetBytes(csv.ToString())], truncated);
    }

    private async Task<int> BulkTagAsync(List<Contact> contacts, Tag tag, bool add, TeamMemberInfo me, DateTimeOffset now, CancellationToken ct)
    {
        var ids = contacts.Select(c => c.Id).ToList();
        var links = await db.ContactTags.Where(t => ids.Contains(t.ContactId)).ToListAsync(ct);
        var changed = 0;
        foreach (var contact in contacts)
        {
            var mine = links.Where(l => l.ContactId == contact.Id).ToList();
            var link = mine.SingleOrDefault(l => l.TagId == tag.Id);
            if (add && link is null && mine.Count < Tag.MaxPerContact)
            {
                db.ContactTags.Add(ContactTag.Create(tenant.TenantId, contact.Id, tag.Id));
                Record(contact, LeadEventKind.TagAdded, new LeadChange(null, tag.Name, null), me, now);
                changed++;
            }
            else if (!add && link is not null)
            {
                db.ContactTags.Remove(link);
                Record(contact, LeadEventKind.TagRemoved, new LeadChange(tag.Name, null, null), me, now);
                changed++;
            }
        }

        return changed;
    }

    /// <summary>
    /// The group first (it clears a custom status of another group), then the custom status, each with its
    /// timeline entry (ADR 0037 §3). <paramref name="customStatusId"/> was checked by <see cref="CustomOf"/>.
    /// </summary>
    private bool SetStatus(
        Contact contact,
        string status,
        string? lostReason,
        Guid? customStatusId,
        Dictionary<Guid, CustomLeadStatus> statuses,
        TeamMemberInfo me,
        DateTimeOffset now)
    {
        var oldCustom = contact.CustomStatusId;
        var changed = false;
        if (contact.SetLeadByTeam(status, lostReason, now) is { } change)
        {
            db.LeadEvents.Add(LeadEvent.StatusChanged(tenant.TenantId, contact.Id, change, me.UserId, productId: null, orderId: null, now));
            changed = true;
        }

        contact.SetCustomStatus(customStatusId is { } id ? statuses[id] : null);
        if (contact.CustomStatusId != oldCustom)
        {
            var from = oldCustom is { } before ? statuses.GetValueOrDefault(before)?.Name : null;
            var to = contact.CustomStatusId is { } after ? statuses[after].Name : null;
            Record(contact, LeadEventKind.CustomStatusChanged, new LeadChange(from, to, null), me, now);
            changed = true;
        }

        return changed;
    }

    /// <summary>The workspace's custom statuses (at most 30), to check and name them without a query per lead.</summary>
    private async Task<Dictionary<Guid, CustomLeadStatus>> CustomStatusesAsync(CancellationToken ct) =>
        await db.CustomStatuses.AsNoTracking().ToDictionaryAsync(s => s.Id, ct);

    /// <summary>Null when <paramref name="customStatusId"/> is empty, or a status of this workspace in <paramref name="group"/>.</summary>
    private static Error? CustomOf(Dictionary<Guid, CustomLeadStatus> statuses, string group, Guid? customStatusId)
    {
        if (customStatusId is not { } id)
        {
            return null;
        }

        if (!statuses.TryGetValue(id, out var custom))
        {
            return LeadStatusErrors.NotFound;
        }

        return custom.Group == group ? null : LeadStatusErrors.GroupMismatch;
    }

    private bool SetOwner(Contact contact, Guid? ownerId, TeamMemberInfo me, DateTimeOffset now) =>
        Record(contact, LeadEventKind.OwnerChanged, contact.SetOwner(ownerId), me, now);

    private bool Record(Contact contact, string kind, LeadChange? change, TeamMemberInfo me, DateTimeOffset now)
    {
        if (change is null)
        {
            return false;
        }

        db.LeadEvents.Add(LeadEvent.ByTeam(tenant.TenantId, contact.Id, kind, change, me.UserId, now));
        return true;
    }

    private async Task<Result<LeadDetailResponse>> ChangeAsync(Guid id, Func<Contact, TeamMemberInfo, DateTimeOffset, bool> change, CancellationToken ct)
    {
        var contact = await db.Contacts.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (contact is null)
        {
            return LeadErrors.NotFound;
        }

        if (change(contact, await MeAsync(ct), time.GetUtcNow()))
        {
            await db.SaveChangesAsync(ct);
        }

        return Result.Success((await GetAsync(id, ct))!);
    }

    private IQueryable<Contact> Filter(IQueryable<Contact> leads, ListLeadsQuery query, Guid me)
    {
        if (LeadValues.StatusesOf(query.Status) is { Length: > 0 } statuses)
        {
            leads = leads.Where(c => statuses.Contains(c.LeadStatus));
        }

        leads = query.Owner switch
        {
            null => leads,
            "me" => leads.Where(c => c.OwnerId == me),
            "unassigned" => leads.Where(c => c.OwnerId == null),
            var id => leads.Where(c => c.OwnerId == Guid.Parse(id)),
        };

        if (query.Channel is { } channel)
        {
            leads = leads.Where(c => db.Identities.Any(i => i.ContactId == c.Id && i.Channel == channel));
        }

        if (query.Tag is { } tag)
        {
            leads = leads.Where(c => db.ContactTags.Any(t => t.ContactId == c.Id && t.TagId == tag));
        }

        if (query.CustomStatus is { } custom)
        {
            leads = leads.Where(c => c.CustomStatusId == custom);
        }

        if (query.FollowUpBefore is { } before)
        {
            leads = leads.Where(c => c.FollowUpAt != null && c.FollowUpAt < before);
        }

        return leads.Matching(query.Q);
    }

    private static IQueryable<Contact> Sorted(IQueryable<Contact> leads, string? sort, string? cursor)
    {
        var hasCursor = LeadCursor.TryDecode(cursor, out var after);
        switch (sort ?? LeadValues.SortRecent)
        {
            case LeadValues.SortNewest:
                if (hasCursor)
                {
                    leads = leads.Where(c => EF.Functions.LessThan(ValueTuple.Create(c.CreatedAt, c.Id), ValueTuple.Create(after.At, after.Id)));
                }

                return leads.OrderByDescending(c => c.CreatedAt).ThenByDescending(c => c.Id);
            case LeadValues.SortFollowUp:
                leads = leads.Where(c => c.FollowUpAt != null);
                if (hasCursor)
                {
                    leads = leads.Where(c => EF.Functions.GreaterThan(ValueTuple.Create(c.FollowUpAt!.Value, c.Id), ValueTuple.Create(after.At, after.Id)));
                }

                return leads.OrderBy(c => c.FollowUpAt).ThenBy(c => c.Id);
            default:
                if (hasCursor)
                {
                    leads = leads.Where(c => EF.Functions.LessThan(ValueTuple.Create(c.LastActivityAt, c.Id), ValueTuple.Create(after.At, after.Id)));
                }

                return leads.OrderByDescending(c => c.LastActivityAt).ThenByDescending(c => c.Id);
        }
    }

    private static DateTimeOffset SortKey(Contact c, string? sort) => sort switch
    {
        LeadValues.SortNewest => c.CreatedAt,
        LeadValues.SortFollowUp => c.FollowUpAt!.Value,
        _ => c.LastActivityAt,
    };

    private async Task<List<LeadSummaryResponse>> SummariesAsync(IReadOnlyList<Contact> contacts, CancellationToken ct)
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

        return [.. contacts.Select(c => new LeadSummaryResponse(
            c.Id,
            c.Name,
            c.Phone,
            c.Email,
            c.LeadStatus,
            c.LostReason,
            c.CustomStatusId,
            c.OwnerId,
            c.SourceChannel,
            [.. channels[c.Id].Select(i => i.Channel).Order(StringComparer.Ordinal)],
            [.. tags[c.Id].OrderBy(t => t.Name, StringComparer.OrdinalIgnoreCase).Select(t => new TagResponse(t.Id, t.Name))],
            c.FollowUpAt,
            c.FollowUpNote,
            c.LastActivityAt,
            c.LeadStatusChangedAt,
            c.CreatedAt))];
    }

    private async Task<Dictionary<Guid, string>> TagNamesAsync(IEnumerable<Guid> ids, CancellationToken ct)
    {
        var list = ids.ToList();
        return list.Count == 0 ? [] : await db.Tags.Where(t => list.Contains(t.Id)).ToDictionaryAsync(t => t.Id, t => t.Name, ct);
    }

    private static string? Iso(DateTimeOffset? at) => at?.ToUniversalTime().ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture);

    /// <summary>The endpoint filter already checked membership; this returns the cached result.</summary>
    private async Task<TeamMemberInfo> MeAsync(CancellationToken ct) =>
        await team.CurrentAsync(ct) ?? throw new InvalidOperationException("Lead endpoints require a team member.");
}

/// <summary>A CSV line; cells that a spreadsheet would run as a formula get a leading <c>'</c> (SEC-23).</summary>
internal static class CsvLine
{
    public static string Of(IEnumerable<string?> cells) =>
        string.Join(',', cells.Select(cell =>
        {
            var value = cell ?? string.Empty;
            if (value.Length > 0 && value[0] is '=' or '+' or '-' or '@' or '\t' or '\r')
            {
                value = "'" + value;
            }

            return value.IndexOfAny([',', '"', '\n', '\r', ';']) >= 0 ? "\"" + value.Replace("\"", "\"\"", StringComparison.Ordinal) + "\"" : value;
        }));
}
