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

        customers.MapGet("/{id:guid}", async (Guid id, CustomersHandler handler, CancellationToken ct) =>
            await handler.GetAsync(id, ct) is { } customer ? Results.Ok(customer) : CustomerErrors.NotFound.ToProblem());
    }
}
