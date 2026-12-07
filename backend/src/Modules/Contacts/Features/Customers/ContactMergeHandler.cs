using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Contacts.Domain;
using Nihasdesk.Modules.Contacts.Infrastructure;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Features.Customers;

/// <summary>The contact to move into the one in the URL; it is deleted afterwards.</summary>
internal sealed record MergeContactRequest(Guid? MergeId);

/// <summary>"Not the same person" for two suggested contacts.</summary>
internal sealed record DismissDuplicateRequest(IReadOnlyList<Guid>? ContactIds);

/// <summary>
/// A suggested pair (ADR 0035 §2). <see cref="Keep"/> is the older contact, the suggested one to keep;
/// <see cref="Matches"/> says what is the same: <c>email</c>, <c>phone</c> or both.
/// </summary>
internal sealed record DuplicatePairResponse(CustomerSummaryResponse Keep, CustomerSummaryResponse Merge, IReadOnlyList<string> Matches);

internal sealed record DuplicatesResponse(IReadOnlyList<DuplicatePairResponse> Items);

internal static class MergeErrors
{
    public static readonly Error SameContact = Error.Validation("customer.merge_same", "A contact can't be merged into itself.");

    public static readonly Error SameChannel = Error.Conflict(
        "customer.merge_same_channel",
        "Both contacts have a conversation on the same channel; these can't be merged yet.");

    public static Error StepRefused(string code) => Error.Conflict(code, "This merge can't be done.");
}

internal sealed class MergeContactValidator : AbstractValidator<MergeContactRequest>
{
    public MergeContactValidator()
    {
        RuleFor(r => r.MergeId).NotNull().NotEqual(Guid.Empty);
    }
}

internal sealed class DismissDuplicateValidator : AbstractValidator<DismissDuplicateRequest>
{
    public DismissDuplicateValidator()
    {
        RuleFor(r => r.ContactIds).NotNull()
            .Must(ids => ids!.Count == 2 && ids[0] != ids[1] && ids.All(id => id != Guid.Empty))
            .WithMessage("Send two different contact IDs.");
    }
}

/// <summary>
/// Duplicate suggestions and merging two contacts of one person (ADR 0035), for Owner and Admin. Every read
/// goes through the tenant-scoped context, so another workspace's contacts are never found (SEC-06). Other
/// modules move their rows through <see cref="IContactMergeStep"/>; Contacts moves its own last, in one
/// transaction, and only then deletes the merged contact, so a merge that fails halfway can be run again.
/// </summary>
internal sealed class ContactMergeHandler(
    ContactsDbContext db,
    CustomersHandler customers,
    IEnumerable<IContactMergeStep> steps,
    ITeamDirectory team,
    ITenantContext tenant,
    TimeProvider time)
{
    public const int MaxPairs = 50;
    private const int MaxKeys = 100;

    public async Task<DuplicatesResponse> DuplicatesAsync(CancellationToken ct)
    {
        var emails = await db.Contacts.Where(c => c.EmailKey != null)
            .GroupBy(c => c.EmailKey!)
            .Where(g => g.Count() > 1)
            .Select(g => g.Key)
            .Take(MaxKeys)
            .ToListAsync(ct);
        var phones = await db.Contacts.Where(c => c.PhoneKey != null)
            .GroupBy(c => c.PhoneKey!)
            .Where(g => g.Count() > 1)
            .Select(g => g.Key)
            .Take(MaxKeys)
            .ToListAsync(ct);
        if (emails.Count == 0 && phones.Count == 0)
        {
            return new DuplicatesResponse([]);
        }

        var contacts = await db.Contacts.AsNoTracking()
            .Where(c => (c.EmailKey != null && emails.Contains(c.EmailKey)) || (c.PhoneKey != null && phones.Contains(c.PhoneKey)))
            .OrderBy(c => c.CreatedAt)
            .ThenBy(c => c.Id)
            .ToListAsync(ct);
        var ids = contacts.Select(c => c.Id).ToList();
        var dismissed = (await db.DuplicateDismissals.AsNoTracking()
                .Where(d => ids.Contains(d.FirstContactId))
                .Select(d => new { d.FirstContactId, d.SecondContactId })
                .ToListAsync(ct))
            .Select(d => (d.FirstContactId, d.SecondContactId))
            .ToHashSet();

        // Each group's oldest contact is the one to keep; the pair is listed once with every match.
        var pairs = new Dictionary<(Guid, Guid), (Contact Keep, Contact Merge, SortedSet<string> Matches)>();
        void Add(IEnumerable<IGrouping<string, Contact>> groups, string match)
        {
            foreach (var group in groups)
            {
                var oldest = group.First();
                foreach (var other in group.Skip(1))
                {
                    var key = DuplicateDismissal.Ordered(oldest.Id, other.Id);
                    if (dismissed.Contains(key))
                    {
                        continue;
                    }

                    if (!pairs.TryGetValue(key, out var pair))
                    {
                        pair = (oldest, other, new SortedSet<string>(StringComparer.Ordinal));
                        pairs[key] = pair;
                    }

                    pair.Matches.Add(match);
                }
            }
        }

        Add(contacts.Where(c => c.EmailKey != null).GroupBy(c => c.EmailKey!), "email");
        Add(contacts.Where(c => c.PhoneKey != null).GroupBy(c => c.PhoneKey!), "phone");

        var chosen = pairs.Values.OrderByDescending(p => p.Merge.LastActivityAt).Take(MaxPairs).ToList();
        var summaries = (await customers.SummariesAsync([.. chosen.SelectMany(p => new[] { p.Keep, p.Merge }).DistinctBy(c => c.Id)], ct))
            .ToDictionary(s => s.Id);
        return new DuplicatesResponse([.. chosen.Select(p => new DuplicatePairResponse(summaries[p.Keep.Id], summaries[p.Merge.Id], [.. p.Matches]))]);
    }

    public async Task<Result<bool>> DismissAsync(DismissDuplicateRequest request, CancellationToken ct)
    {
        var (first, second) = DuplicateDismissal.Ordered(request.ContactIds![0], request.ContactIds[1]);
        if (await db.Contacts.CountAsync(c => c.Id == first || c.Id == second, ct) != 2)
        {
            return CustomerErrors.NotFound;
        }

        if (!await db.DuplicateDismissals.AnyAsync(d => d.FirstContactId == first && d.SecondContactId == second, ct))
        {
            db.DuplicateDismissals.Add(DuplicateDismissal.Create(tenant.TenantId, first, second, await MeAsync(ct)));
            await db.SaveChangesAsync(ct);
        }

        return Result.Success(true);
    }

    public async Task<Result<CustomerSummaryResponse>> MergeAsync(Guid keptId, MergeContactRequest request, CancellationToken ct)
    {
        var mergedId = request.MergeId!.Value;
        if (mergedId == keptId)
        {
            return MergeErrors.SameContact;
        }

        if (await db.Contacts.CountAsync(c => c.Id == keptId || c.Id == mergedId, ct) != 2)
        {
            return CustomerErrors.NotFound;
        }

        // One identity per channel per contact (ADR 0035 §4); then every module may refuse before anything moves.
        var keptChannels = db.Identities.Where(i => i.ContactId == keptId).Select(i => i.Channel);
        if (await db.Identities.AnyAsync(i => i.ContactId == mergedId && keptChannels.Contains(i.Channel), ct))
        {
            return MergeErrors.SameChannel;
        }

        foreach (var step in steps)
        {
            if (await step.CheckAsync(keptId, mergedId, ct) is { } refused)
            {
                return refused == MergeErrors.SameChannel.Code ? MergeErrors.SameChannel : MergeErrors.StepRefused(refused);
            }
        }

        foreach (var step in steps)
        {
            await step.MoveAsync(keptId, mergedId, ct);
        }

        var me = await MeAsync(ct);
        var now = time.GetUtcNow();
        await using (var transaction = await db.Database.BeginTransactionAsync(ct))
        {
            var kept = await db.Contacts.SingleAsync(c => c.Id == keptId, ct);
            var merged = await db.Contacts.SingleAsync(c => c.Id == mergedId, ct);

            await MoveTagsAsync(keptId, mergedId, ct);
            await JoinInterestsAsync(keptId, mergedId, ct);
            await db.SaveChangesAsync(ct);

            await db.Identities.Where(i => i.ContactId == mergedId).ExecuteUpdateAsync(s => s.SetProperty(i => i.ContactId, keptId), ct);
            await db.ProductInterests.Where(i => i.ContactId == mergedId).ExecuteUpdateAsync(s => s.SetProperty(i => i.ContactId, keptId), ct);
            await db.LeadEvents.Where(e => e.ContactId == mergedId).ExecuteUpdateAsync(s => s.SetProperty(e => e.ContactId, keptId), ct);

            if (kept.Absorb(merged, now) is { } change)
            {
                db.LeadEvents.Add(LeadEvent.StatusChanged(tenant.TenantId, keptId, change, me, productId: null, orderId: null, now));
            }

            db.LeadEvents.Add(LeadEvent.ByTeam(tenant.TenantId, keptId, LeadEventKind.Merged, new LeadChange(merged.Name ?? merged.Phone ?? merged.Email, null, null), me, now));
            db.Contacts.Remove(merged);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }

        return Result.Success((await customers.GetAsync(keptId, ct))!);
    }

    /// <summary>The merged contact's tags join the kept one's, up to <see cref="Tag.MaxPerContact"/>; its own links go with it.</summary>
    private async Task MoveTagsAsync(Guid keptId, Guid mergedId, CancellationToken ct)
    {
        var links = await db.ContactTags.Where(t => t.ContactId == keptId || t.ContactId == mergedId).ToListAsync(ct);
        var have = links.Where(l => l.ContactId == keptId).Select(l => l.TagId).ToHashSet();
        foreach (var link in links.Where(l => l.ContactId == mergedId))
        {
            if (have.Count < Tag.MaxPerContact && have.Add(link.TagId))
            {
                db.ContactTags.Add(ContactTag.Create(tenant.TenantId, keptId, link.TagId));
            }

            db.ContactTags.Remove(link);
        }
    }

    /// <summary>The same product on both contacts becomes one row on the kept contact; the rest move afterwards.</summary>
    private async Task JoinInterestsAsync(Guid keptId, Guid mergedId, CancellationToken ct)
    {
        var interests = await db.ProductInterests.Where(i => i.ContactId == keptId || i.ContactId == mergedId).ToListAsync(ct);
        var kept = interests.Where(i => i.ContactId == keptId).ToDictionary(i => i.ProductId);
        foreach (var other in interests.Where(i => i.ContactId == mergedId && kept.ContainsKey(i.ProductId)))
        {
            kept[other.ProductId].Absorb(other);
            db.ProductInterests.Remove(other);
        }
    }

    private async Task<Guid> MeAsync(CancellationToken ct) =>
        (await team.CurrentAsync(ct) ?? throw new InvalidOperationException("Merging requires a team member.")).UserId;
}
