using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Nihasdesk.Infrastructure.Http;
using Nihasdesk.Infrastructure.Security;
using Nihasdesk.Modules.Identity.Contracts;

namespace Nihasdesk.Modules.Contacts.Features.Customers;

/// <summary>
/// <c>/api/v1/customers</c> (Issue #168): every member may list customers; the CSV export is for Owner and
/// Admin only, rate-limited and audited (docs/standards/permissions.md, SEC-10, SEC-47).
/// </summary>
internal static class CustomerEndpoints
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var customers = endpoints.MapGroup("/api/v1/customers")
            .RequireAuthorization()
            .AddEndpointFilter<RequireTeamMember>();

        customers.MapGet("/", async ([AsParameters] ListCustomersQuery query, CustomersHandler handler, CancellationToken ct) =>
                Results.Ok(await handler.ListAsync(query, ct)))
            .AddEndpointFilter<ValidationFilter<ListCustomersQuery>>();

        customers.MapGet("/counts", async (CustomersHandler handler, CancellationToken ct) =>
            Results.Ok(await handler.CountsAsync(ct)));

        customers.MapGet("/export.csv", async ([AsParameters] ListCustomersQuery query, CustomersHandler handler, IAuditTrail audit, HttpContext http, CancellationToken ct) =>
            {
                var (csv, truncated) = await handler.ExportAsync(query, ct);
                await audit.RecordAsync("customers.exported", ct);
                if (truncated)
                {
                    http.Response.Headers["X-Export-Truncated"] = "true";
                }

                return Results.File(csv, "text/csv; charset=utf-8", "nihasdesk-customers.csv");
            })
            .AddEndpointFilter(new RequireTeamRole("owner", "admin"))
            .AddEndpointFilter<ValidationFilter<ListCustomersQuery>>()
            .RequireRateLimiting(RatePolicies.Uploads);

        // Duplicates and merging (ADR 0035): Owner and Admin only; a merge can't be undone and is audited.
        var ownerOrAdmin = new RequireTeamRole("owner", "admin");
        customers.MapGet("/duplicates", async (ContactMergeHandler handler, CancellationToken ct) =>
                Results.Ok(await handler.DuplicatesAsync(ct)))
            .AddEndpointFilter(ownerOrAdmin);

        customers.MapPost("/duplicates/dismiss", async (DismissDuplicateRequest request, ContactMergeHandler handler, CancellationToken ct) =>
                await handler.DismissAsync(request, ct) is { IsSuccess: false } failed ? failed.Error.ToProblem() : Results.NoContent())
            .AddEndpointFilter(ownerOrAdmin)
            .AddEndpointFilter<ValidationFilter<DismissDuplicateRequest>>();

        customers.MapPost("/{id:guid}/merge", async (Guid id, MergeContactRequest request, ContactMergeHandler handler, IAuditTrail audit, CancellationToken ct) =>
            {
                var result = await handler.MergeAsync(id, request, ct);
                if (!result.IsSuccess)
                {
                    return result.Error.ToProblem();
                }

                await audit.RecordAsync("contact.merged", ct);
                return Results.Ok(result.Value);
            })
            .AddEndpointFilter(ownerOrAdmin)
            .AddEndpointFilter<ValidationFilter<MergeContactRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);

        customers.MapGet("/{id:guid}", async (Guid id, CustomersHandler handler, CancellationToken ct) =>
            await handler.GetAsync(id, ct) is { } customer ? Results.Ok(customer) : CustomerErrors.NotFound.ToProblem());
    }
}
