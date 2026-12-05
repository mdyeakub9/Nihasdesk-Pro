using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Nihasdesk.Infrastructure.Http;
using Nihasdesk.Modules.Contacts.Domain;
using Nihasdesk.Modules.Contacts.Features.Leads;
using Nihasdesk.Modules.Contacts.Infrastructure;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.SharedKernel;
using Npgsql;

namespace Nihasdesk.Modules.Contacts.Features.Tags;

internal sealed record TagRequest(string? Name);

/// <param name="Leads">How many leads carry it.</param>
internal sealed record TagListItemResponse(Guid Id, string Name, int Leads);

internal sealed class TagValidator : AbstractValidator<TagRequest>
{
    public TagValidator()
    {
        RuleFor(r => r.Name).NotNull().Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Name is required.")
            .Must(n => n is null || Tag.CleanName(n).Length <= Tag.NameMaxLength).WithMessage($"Name must be at most {Tag.NameMaxLength} characters.")
            .Must(n => n is null || !n.Any(char.IsControl)).WithMessage("Name can't contain control characters.");
    }
}

/// <summary>
/// <c>/api/v1/tags</c> (Issue #157 PR 2, owner decision 1): every member sees and creates tags (and puts them
/// on leads); renaming and deleting is for Owner and Admin. Tenant-scoped, so another workspace's tag is not found (SEC-06).
/// </summary>
internal static class TagEndpoints
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var tags = endpoints.MapGroup("/api/v1/tags")
            .RequireAuthorization()
            .AddEndpointFilter<RequireTeamMember>();
        var manage = new RequireTeamRole("owner", "admin");

        tags.MapGet("/", async (ContactsDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Tags.AsNoTracking()
                .OrderBy(t => t.NameKey)
                .Select(t => new TagListItemResponse(t.Id, t.Name, db.ContactTags.Count(link => link.TagId == t.Id)))
                .ToListAsync(ct)));

        tags.MapPost("/", async (TagRequest request, ContactsDbContext db, ITenantContext tenant, CancellationToken ct) =>
            {
                if (await db.Tags.CountAsync(ct) >= Tag.MaxPerWorkspace)
                {
                    return LeadErrors.TagLimit.ToProblem();
                }

                var tag = Tag.Create(tenant.TenantId, request.Name!);
                if (await db.Tags.AnyAsync(t => t.NameKey == tag.NameKey, ct))
                {
                    return LeadErrors.TagExists.ToProblem();
                }

                db.Tags.Add(tag);
                return await SaveAsync(db, ct) is { } error
                    ? error.ToProblem()
                    : Results.Created($"/api/v1/tags/{tag.Id}", new TagListItemResponse(tag.Id, tag.Name, 0));
            })
            .AddEndpointFilter<ValidationFilter<TagRequest>>();

        tags.MapPut("/{id:guid}", async (Guid id, TagRequest request, ContactsDbContext db, CancellationToken ct) =>
            {
                var tag = await db.Tags.SingleOrDefaultAsync(t => t.Id == id, ct);
                if (tag is null)
                {
                    return LeadErrors.TagNotFound.ToProblem();
                }

                var key = Tag.KeyOf(Tag.CleanName(request.Name!));
                if (await db.Tags.AnyAsync(t => t.Id != id && t.NameKey == key, ct))
                {
                    return LeadErrors.TagExists.ToProblem();
                }

                tag.Rename(request.Name!);
                return await SaveAsync(db, ct) is { } error
                    ? error.ToProblem()
                    : Results.Ok(new TagListItemResponse(tag.Id, tag.Name, await db.ContactTags.CountAsync(link => link.TagId == id, ct)));
            })
            .AddEndpointFilter(manage)
            .AddEndpointFilter<ValidationFilter<TagRequest>>();

        // Removes it from every lead; the timeline keeps the name it had.
        tags.MapDelete("/{id:guid}", async (Guid id, ContactsDbContext db, CancellationToken ct) =>
            {
                var tag = await db.Tags.SingleOrDefaultAsync(t => t.Id == id, ct);
                if (tag is null)
                {
                    return LeadErrors.TagNotFound.ToProblem();
                }

                db.Tags.Remove(tag);
                await db.SaveChangesAsync(ct);
                return Results.NoContent();
            })
            .AddEndpointFilter(manage);
    }

    /// <summary>Two creates or renames to the same name at once: the unique index answers.</summary>
    private static async Task<Error?> SaveAsync(ContactsDbContext db, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
            return null;
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return LeadErrors.TagExists;
        }
    }
}
