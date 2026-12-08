using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Nihasdesk.Infrastructure.Http;
using Nihasdesk.Infrastructure.Security;
using Nihasdesk.Modules.Identity.Contracts;

namespace Nihasdesk.Modules.Notifications.Features.Notifications;

/// <summary>
/// <c>/api/v1/notifications</c> (PRD 4.10, ADR 0036): every member reads, marks read, snoozes and resolves
/// their own and the team's notifications (docs/standards/permissions.md, SEC-10).
/// </summary>
internal static class NotificationEndpoints
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var notifications = endpoints.MapGroup("/api/v1/notifications")
            .RequireAuthorization()
            .AddEndpointFilter<RequireTeamMember>();

        notifications.MapGet("/", async ([AsParameters] ListNotificationsQuery query, NotificationsHandler handler, CancellationToken ct) =>
                Results.Ok(await handler.ListAsync(query, ct)))
            .AddEndpointFilter<ValidationFilter<ListNotificationsQuery>>();

        notifications.MapGet("/summary", async (NotificationsHandler handler, CancellationToken ct) =>
            Results.Ok(await handler.SummaryAsync(ct)));

        notifications.MapPost("/read", async (MarkReadRequest request, NotificationsHandler handler, CancellationToken ct) =>
            {
                await handler.MarkReadAsync(request, ct);
                return Results.NoContent();
            })
            .AddEndpointFilter<ValidationFilter<MarkReadRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);

        notifications.MapPost("/resolve", async (ResolveNotificationsRequest request, NotificationsHandler handler, CancellationToken ct) =>
                Results.Ok(await handler.ResolveAsync(request, ct)))
            .AddEndpointFilter<ValidationFilter<ResolveNotificationsRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);

        notifications.MapPut("/{id:guid}/snooze", async (Guid id, SnoozeRequest request, NotificationsHandler handler, CancellationToken ct) =>
            {
                var result = await handler.SnoozeAsync(id, request, ct);
                return result.IsSuccess ? Results.Ok(result.Value) : result.Error.ToProblem();
            })
            .AddEndpointFilter<ValidationFilter<SnoozeRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);
    }
}
