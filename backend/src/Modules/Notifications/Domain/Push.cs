using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Notifications.Domain;

/// <summary>
/// One browser a member allowed to show push notifications (ADR 0036 §9). The push service address and keys
/// are stored encrypted (Data Protection, like channel tokens, SEC-28): together they let anyone push to that
/// browser. <see cref="EndpointHash"/> finds the same browser again without decrypting.
/// </summary>
internal sealed class BrowserSubscription : TenantEntity
{
    public const int LabelMaxLength = 60;
    public const int EndpointHashLength = 64;

    /// <summary>After this many failed sends in a row the browser is forgotten.</summary>
    public const int MaxFailures = 5;

    private BrowserSubscription(Guid tenantId, Guid userId, string endpointHash)
        : base(tenantId)
    {
        UserId = userId;
        EndpointHash = endpointHash;
    }

    public Guid UserId { get; private set; }

    /// <summary>SHA-256 of the endpoint, hex.</summary>
    public string EndpointHash { get; private set; }

    public byte[] ProtectedData { get; private set; } = [];

    /// <summary>What the member's browser called itself, e.g. "Chrome on Windows".</summary>
    public string? Label { get; private set; }

    public DateTimeOffset? LastSuccessAt { get; private set; }

    public int Failures { get; private set; }

    public static BrowserSubscription Create(Guid tenantId, Guid userId, string endpointHash) => new(tenantId, userId, endpointHash);

    /// <summary>Subscribed again (or by another member signing in on the same browser): it is theirs now.</summary>
    public void Update(Guid userId, byte[] protectedData, string? label)
    {
        UserId = userId;
        ProtectedData = protectedData;
        Label = label;
        Failures = 0;
    }

    public void Delivered(DateTimeOffset at)
    {
        LastSuccessAt = at;
        Failures = 0;
    }

    /// <returns>True when it failed too often and should be forgotten.</returns>
    public bool Failed() => ++Failures >= MaxFailures;
}

/// <summary>
/// A push waiting to be sent to all browsers of one member (ADR 0036 §9). The payload (type, IDs and at most
/// the customer's first name) is encrypted until the Workers host sends it; the row is deleted once handled.
/// </summary>
internal sealed class PushDelivery : TenantEntity
{
    private PushDelivery(Guid tenantId, Guid userId)
        : base(tenantId)
    {
        UserId = userId;
    }

    public Guid UserId { get; private set; }

    public Guid? NotificationId { get; private set; }

    public byte[] ProtectedPayload { get; private set; } = [];

    /// <summary>Handoffs, order requests and escalations ask the push service to deliver right away.</summary>
    public bool Urgent { get; private set; }

    public static PushDelivery Create(Guid tenantId, Guid userId, Guid? notificationId, byte[] protectedPayload, bool urgent) =>
        new(tenantId, userId) { NotificationId = notificationId, ProtectedPayload = protectedPayload, Urgent = urgent };
}
