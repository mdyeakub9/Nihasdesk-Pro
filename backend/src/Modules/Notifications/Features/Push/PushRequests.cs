using FluentValidation;
using Nihasdesk.Modules.Notifications.Domain;
using Nihasdesk.Modules.Notifications.Infrastructure.Push;

namespace Nihasdesk.Modules.Notifications.Features.Push;

/// <summary>What the browser's <c>PushSubscription.toJSON()</c> gives, plus a label like "Chrome on Windows".</summary>
internal sealed record SubscribeRequest(string? Endpoint, PushKeysDto? Keys, string? Label);

internal sealed record PushKeysDto(string? P256dh, string? Auth);

/// <summary>The browser unsubscribing itself: it knows its endpoint, not our ID.</summary>
internal sealed record UnsubscribeRequest(string? Endpoint);

/// <summary><paramref name="PublicKey"/> null = push is not set up on this server.</summary>
internal sealed record PushKeyResponse(bool Enabled, string? PublicKey);

/// <summary>A browser of the member's. The address and keys never leave the server.</summary>
internal sealed record BrowserResponse(Guid Id, string? Label, DateTimeOffset CreatedAt, DateTimeOffset? LastSuccessAt);

internal sealed record TestPushResponse(int Browsers);

internal sealed class SubscribeValidator : AbstractValidator<SubscribeRequest>
{
    public SubscribeValidator()
    {
        RuleFor(r => r.Endpoint).Must(PushServiceHosts.IsAllowed)
            .WithMessage("Not a browser push service address.");
        RuleFor(r => r.Keys).NotNull();
        RuleFor(r => r.Keys).Must(k => PushServiceHosts.AreValidKeys(k!.P256dh, k.Auth)).When(r => r.Keys is not null)
            .WithMessage("Invalid push keys.");
        RuleFor(r => r.Label).MaximumLength(BrowserSubscription.LabelMaxLength);
    }
}

internal sealed class UnsubscribeValidator : AbstractValidator<UnsubscribeRequest>
{
    public UnsubscribeValidator()
    {
        RuleFor(r => r.Endpoint).NotEmpty().MaximumLength(PushServiceHosts.MaxEndpointLength);
    }
}
