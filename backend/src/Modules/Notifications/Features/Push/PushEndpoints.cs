using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Nihasdesk.Infrastructure.Http;
using Nihasdesk.Infrastructure.Security;
using Nihasdesk.Modules.Identity.Contracts;

namespace Nihasdesk.Modules.Notifications.Features.Push;

/// <summary>
/// <c>/api/v1/notifications/push</c> (ADR 0036 §9): every member manages the browsers that get their own pushes
/// (docs/standards/permissions.md, SEC-10). The public VAPID key is the only key that leaves the server (SEC-13).
/// </summary>
internal static class PushEndpoints
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var push = endpoints.MapGroup("/api/v1/notifications/push")
            .RequireAuthorization()
            .AddEndpointFilter<RequireTeamMember>();

        push.MapGet("/public-key", (PushHandler handler) => Results.Ok(handler.PublicKey()));

        push.MapGet("/subscriptions", async (PushHandler handler, CancellationToken ct) => Results.Ok(await handler.ListAsync(ct)));

        push.MapPost("/subscriptions", async (SubscribeRequest request, PushHandler handler, CancellationToken ct) =>
            {
                var result = await handler.SubscribeAsync(request, ct);
                return result.IsSuccess ? Results.Ok(result.Value) : result.Error.ToProblem();
            })
            .AddEndpointFilter<ValidationFilter<SubscribeRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);

        push.MapPost("/subscriptions/remove", async (UnsubscribeRequest request, PushHandler handler, CancellationToken ct) =>
            {
                await handler.UnsubscribeAsync(request, ct);
                return Results.NoContent();
            })
            .AddEndpointFilter<ValidationFilter<UnsubscribeRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);

        push.MapDelete("/subscriptions/{id:guid}", async (Guid id, PushHandler handler, CancellationToken ct) =>
            {
                var result = await handler.RemoveAsync(id, ct);
                return result.IsSuccess ? Results.NoContent() : result.Error.ToProblem();
            })
            .RequireRateLimiting(RatePolicies.Messages);

        push.MapPost("/test", async (PushHandler handler, CancellationToken ct) =>
            {
                var result = await handler.TestAsync(ct);
                return result.IsSuccess ? Results.Ok(result.Value) : result.Error.ToProblem();
            })
            .RequireRateLimiting(RatePolicies.Messages);
    }
}
