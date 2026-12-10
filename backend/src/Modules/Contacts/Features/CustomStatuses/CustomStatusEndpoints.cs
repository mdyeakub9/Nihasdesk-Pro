using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Nihasdesk.Infrastructure.Http;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Contacts.Domain;
using Nihasdesk.Modules.Contacts.Infrastructure;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.SharedKernel;
using Npgsql;

namespace Nihasdesk.Modules.Contacts.Features.CustomStatuses;

/// <param name="Group">One of the built-in statuses; only on create, it never changes (ADR 0037 §1).</param>
internal sealed record CreateLeadStatusRequest(string? Name, string? Group, string? Color);

internal sealed record UpdateLeadStatusRequest(string? Name, string? Color);

/// <summary>Every custom status ID of the workspace, in the new order.</summary>
internal sealed record ReorderLeadStatusesRequest(IReadOnlyList<Guid>? Ids);

/// <param name="Leads">How many leads have it now.</param>
internal sealed record LeadStatusResponse(Guid Id, string Name, string Group, string Color, int Position, int Leads);

internal static class LeadStatusErrors
{
    /// <summary>Also for other workspaces' IDs (SEC-06).</summary>
    public static readonly Error NotFound = Error.NotFound("lead_status.not_found", "Status not found.");

    public static readonly Error Exists = Error.Conflict("lead_status.exists", "A status with this name already exists.");

    public static readonly Error Limit = Error.Conflict(
        "lead_status.limit", $"A workspace can have at most {CustomLeadStatus.MaxPerWorkspace} custom statuses.");

    public static readonly Error GroupMismatch = Error.Validation(
        "lead_status.group_mismatch", "The custom status belongs to another group than the status.");

    public static readonly Error OrderMismatch = Error.Validation(
        "lead_status.order_mismatch", "Send every custom status of the workspace exactly once.");
}

internal static class LeadStatusRules
{
    public static void Name<T>(AbstractValidator<T> validator, System.Linq.Expressions.Expression<Func<T, string?>> name) =>
        validator.RuleFor(name).NotNull().Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Name is required.")
            .Must(n => n is null || Tag.CleanName(n).Length <= CustomLeadStatus.NameMaxLength)
            .WithMessage($"Name must be at most {CustomLeadStatus.NameMaxLength} characters.")
            .Must(n => n is null || !n.Any(char.IsControl)).WithMessage("Name can't contain control characters.");

    public static void Color<T>(AbstractValidator<T> validator, System.Linq.Expressions.Expression<Func<T, string?>> color) =>
        validator.RuleFor(color).NotNull().Must(c => CustomStatusColors.All.Contains(c!))
            .WithMessage("Color must be brand, blue, green, amber, red or gray.");
}

internal sealed class CreateLeadStatusValidator : AbstractValidator<CreateLeadStatusRequest>
{
    public CreateLeadStatusValidator()
    {
        LeadStatusRules.Name(this, r => r.Name);
        LeadStatusRules.Color(this, r => r.Color);
        RuleFor(r => r.Group).NotNull().Must(g => LeadStatuses.All.Contains(g!))
            .WithMessage("Group must be new, warm, hot, customer, lost, support or spam.");
    }
}

internal sealed class UpdateLeadStatusValidator : AbstractValidator<UpdateLeadStatusRequest>
{
    public UpdateLeadStatusValidator()
    {
        LeadStatusRules.Name(this, r => r.Name);
        LeadStatusRules.Color(this, r => r.Color);
    }
}

internal sealed class ReorderLeadStatusesValidator : AbstractValidator<ReorderLeadStatusesRequest>
{
    public ReorderLeadStatusesValidator()
    {
        RuleFor(r => r.Ids).NotNull();
        RuleFor(r => r.Ids!.Count).LessThanOrEqualTo(CustomLeadStatus.MaxPerWorkspace).When(r => r.Ids is not null)
            .WithName("Ids").WithMessage($"Send at most {CustomLeadStatus.MaxPerWorkspace} IDs.");
        RuleForEach(r => r.Ids).NotEqual(Guid.Empty);
    }
}

/// <summary>
/// <c>/api/v1/lead-statuses</c> (ADR 0037): every member reads the workspace's custom statuses (to put them
/// on leads); Owner and Admin create, change, reorder and delete them. Tenant-scoped, so another
/// workspace's status is not found (SEC-06).
/// </summary>
internal static class CustomStatusEndpoints
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var statuses = endpoints.MapGroup("/api/v1/lead-statuses")
            .RequireAuthorization()
            .AddEndpointFilter<RequireTeamMember>();
        var manage = new RequireTeamRole("owner", "admin");

        statuses.MapGet("/", async (ContactsDbContext db, CancellationToken ct) => Results.Ok(await ListAsync(db, ct)));

        statuses.MapPost("/", async (CreateLeadStatusRequest request, ContactsDbContext db, ITenantContext tenant, CancellationToken ct) =>
            {
                var count = await db.CustomStatuses.CountAsync(ct);
                if (count >= CustomLeadStatus.MaxPerWorkspace)
                {
                    return LeadStatusErrors.Limit.ToProblem();
                }

                var last = count == 0 ? -1 : await db.CustomStatuses.MaxAsync(s => s.Position, ct);
                var status = CustomLeadStatus.Create(tenant.TenantId, request.Name!, request.Group!, request.Color!, last + 1);
                if (await db.CustomStatuses.AnyAsync(s => s.NameKey == status.NameKey, ct))
                {
                    return LeadStatusErrors.Exists.ToProblem();
                }

                db.CustomStatuses.Add(status);
                return await SaveAsync(db, ct) is { } error
                    ? error.ToProblem()
                    : Results.Created($"/api/v1/lead-statuses/{status.Id}", Response(status, 0));
            })
            .AddEndpointFilter(manage)
            .AddEndpointFilter<ValidationFilter<CreateLeadStatusRequest>>();

        // The whole list, so two people reordering at once can't leave gaps or duplicates.
        statuses.MapPut("/order", async (ReorderLeadStatusesRequest request, ContactsDbContext db, CancellationToken ct) =>
            {
                var all = await db.CustomStatuses.ToListAsync(ct);
                var positions = request.Ids!.Select((id, index) => (id, index)).DistinctBy(p => p.id).ToDictionary(p => p.id, p => p.index);
                if (positions.Count != request.Ids!.Count || positions.Count != all.Count || !all.All(s => positions.ContainsKey(s.Id)))
                {
                    return LeadStatusErrors.OrderMismatch.ToProblem();
                }

                foreach (var status in all)
                {
                    status.MoveTo(positions[status.Id]);
                }

                await db.SaveChangesAsync(ct);
                return Results.Ok(await ListAsync(db, ct));
            })
            .AddEndpointFilter(manage)
            .AddEndpointFilter<ValidationFilter<ReorderLeadStatusesRequest>>();

        statuses.MapPut("/{id:guid}", async (Guid id, UpdateLeadStatusRequest request, ContactsDbContext db, CancellationToken ct) =>
            {
                var status = await db.CustomStatuses.SingleOrDefaultAsync(s => s.Id == id, ct);
                if (status is null)
                {
                    return LeadStatusErrors.NotFound.ToProblem();
                }

                var key = Tag.KeyOf(Tag.CleanName(request.Name!));
                if (await db.CustomStatuses.AnyAsync(s => s.Id != id && s.NameKey == key, ct))
                {
                    return LeadStatusErrors.Exists.ToProblem();
                }

                status.Update(request.Name!, request.Color!);
                return await SaveAsync(db, ct) is { } error
                    ? error.ToProblem()
                    : Results.Ok(Response(status, await db.Contacts.CountAsync(c => c.CustomStatusId == id, ct)));
            })
            .AddEndpointFilter(manage)
            .AddEndpointFilter<ValidationFilter<UpdateLeadStatusRequest>>();

        // Its leads go back to their group (ON DELETE SET NULL); the timeline keeps the name it had.
        statuses.MapDelete("/{id:guid}", async (Guid id, ContactsDbContext db, CancellationToken ct) =>
            {
                var status = await db.CustomStatuses.SingleOrDefaultAsync(s => s.Id == id, ct);
                if (status is null)
                {
                    return LeadStatusErrors.NotFound.ToProblem();
                }

                db.CustomStatuses.Remove(status);
                await db.SaveChangesAsync(ct);
                return Results.NoContent();
            })
            .AddEndpointFilter(manage);
    }

    private static async Task<List<LeadStatusResponse>> ListAsync(ContactsDbContext db, CancellationToken ct) =>
        await db.CustomStatuses.AsNoTracking()
            .OrderBy(s => s.Position)
            .ThenBy(s => s.NameKey)
            .Select(s => new LeadStatusResponse(
                s.Id, s.Name, s.Group, s.Color, s.Position, db.Contacts.Count(c => c.CustomStatusId == s.Id)))
            .ToListAsync(ct);

    private static LeadStatusResponse Response(CustomLeadStatus s, int leads) =>
        new(s.Id, s.Name, s.Group, s.Color, s.Position, leads);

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
            return LeadStatusErrors.Exists;
        }
    }
}
