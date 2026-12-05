using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Nihasdesk.Infrastructure.Http;
using Nihasdesk.Infrastructure.Security;
using Nihasdesk.Modules.Identity.Contracts;

namespace Nihasdesk.Modules.Contacts.Features.Leads;

/// <summary>
/// <c>/api/v1/leads</c> (Issue #157 PR 2): every member may list and work leads; the CSV export is for
/// Owner and Admin only, rate-limited and audited (docs/standards/permissions.md, SEC-10, SEC-47).
/// </summary>
internal static class LeadEndpoints
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var leads = endpoints.MapGroup("/api/v1/leads")
            .RequireAuthorization()
            .AddEndpointFilter<RequireTeamMember>();

        leads.MapGet("/", async ([AsParameters] ListLeadsQuery query, LeadsHandler handler, CancellationToken ct) =>
                Results.Ok(await handler.ListAsync(query, ct)))
            .AddEndpointFilter<ValidationFilter<ListLeadsQuery>>();

        leads.MapGet("/counts", async ([AsParameters] LeadCountsQuery query, LeadsHandler handler, CancellationToken ct) =>
            Results.Ok(await handler.CountsAsync(query, ct)));

        leads.MapGet("/export.csv", async ([AsParameters] ListLeadsQuery query, LeadsHandler handler, IAuditTrail audit, HttpContext http, CancellationToken ct) =>
            {
                var (csv, truncated) = await handler.ExportAsync(query, ct);
                await audit.RecordAsync("leads.exported", ct);
                if (truncated)
                {
                    http.Response.Headers["X-Export-Truncated"] = "true";
                }

                return Results.File(csv, "text/csv; charset=utf-8", "nihasdesk-leads.csv");
            })
            .AddEndpointFilter(new RequireTeamRole("owner", "admin"))
            .AddEndpointFilter<ValidationFilter<ListLeadsQuery>>()
            .RequireRateLimiting(RatePolicies.Uploads);

        leads.MapPost("/bulk", async (BulkLeadsRequest request, LeadsHandler handler, CancellationToken ct) =>
                ToResult(await handler.BulkAsync(request, ct)))
            .AddEndpointFilter<ValidationFilter<BulkLeadsRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);

        leads.MapGet("/{id:guid}", async (Guid id, LeadsHandler handler, CancellationToken ct) =>
            await handler.GetAsync(id, ct) is { } lead ? Results.Ok(lead) : LeadErrors.NotFound.ToProblem());

        leads.MapPut("/{id:guid}/status", async (Guid id, SetLeadStatusRequest request, LeadsHandler handler, CancellationToken ct) =>
                ToResult(await handler.SetStatusAsync(id, request, ct)))
            .AddEndpointFilter<ValidationFilter<SetLeadStatusRequest>>();

        leads.MapPut("/{id:guid}/owner", async (Guid id, SetLeadOwnerRequest request, LeadsHandler handler, CancellationToken ct) =>
                ToResult(await handler.SetOwnerAsync(id, request, ct)))
            .AddEndpointFilter<ValidationFilter<SetLeadOwnerRequest>>();

        leads.MapPut("/{id:guid}/follow-up", async (Guid id, SetFollowUpRequest request, LeadsHandler handler, CancellationToken ct) =>
                ToResult(await handler.SetFollowUpAsync(id, request, ct)))
            .AddEndpointFilter<ValidationFilter<SetFollowUpRequest>>();

        leads.MapPut("/{id:guid}/tags", async (Guid id, SetLeadTagsRequest request, LeadsHandler handler, CancellationToken ct) =>
                ToResult(await handler.SetTagsAsync(id, request, ct)))
            .AddEndpointFilter<ValidationFilter<SetLeadTagsRequest>>();
    }

    private static IResult ToResult<T>(SharedKernel.Result<T> result) =>
        result.IsSuccess ? Results.Ok(result.Value) : result.Error.ToProblem();
}
