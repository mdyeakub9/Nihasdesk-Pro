using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Nihasdesk.Infrastructure.Http;
using Nihasdesk.Infrastructure.Security;
using Nihasdesk.Modules.Identity.Contracts;

namespace Nihasdesk.Modules.Notifications.Features.Preferences;

/// <summary>
/// Alert settings (ADR 0036 §7–§8, docs/standards/permissions.md): every member reads and changes their own
/// under <c>/preferences</c>; every member reads the workspace rules, owner and admins change them (SEC-10).
/// </summary>
internal static class PreferenceEndpoints
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/v1/notifications")
            .RequireAuthorization()
            .AddEndpointFilter<RequireTeamMember>();

        group.MapGet("/preferences", async (PreferencesHandler handler, CancellationToken ct) =>
            Results.Ok(await handler.GetAsync(ct)));

        group.MapPut("/preferences", async (PreferencesRequest request, PreferencesHandler handler, CancellationToken ct) =>
                Results.Ok(await handler.SaveAsync(request, ct)))
            .AddEndpointFilter<ValidationFilter<PreferencesRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);

        group.MapPut("/do-not-disturb", async (DoNotDisturbRequest request, PreferencesHandler handler, CancellationToken ct) =>
                Results.Ok(await handler.DoNotDisturbAsync(request, ct)))
            .AddEndpointFilter<ValidationFilter<DoNotDisturbRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);

        group.MapGet("/workspace-settings", async (PreferencesHandler handler, CancellationToken ct) =>
            Results.Ok(await handler.GetWorkspaceAsync(ct)));

        group.MapPut("/workspace-settings", async (WorkspaceSettingsRequest request, PreferencesHandler handler, CancellationToken ct) =>
                Results.Ok(await handler.SaveWorkspaceAsync(request, ct)))
            .AddEndpointFilter(new RequireTeamRole("owner", "admin"))
            .AddEndpointFilter<ValidationFilter<WorkspaceSettingsRequest>>()
            .RequireRateLimiting(RatePolicies.Messages);
    }
}
