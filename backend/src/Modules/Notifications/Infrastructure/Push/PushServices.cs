using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;

namespace Nihasdesk.Modules.Notifications.Infrastructure.Push;

/// <summary>A browser's push address and keys, as the browser gave them.</summary>
internal sealed record SubscriptionData(string Endpoint, string P256dh, string Auth);

/// <summary>
/// What a push carries (ADR 0036 §9): the type, IDs for the link, the member's language, and the customer's
/// first name only when the member allows it (owner decision 4). Never message text (SEC-37).
/// </summary>
internal sealed record PushPayload(
    string Type,
    Guid? NotificationId,
    Guid? ConversationId,
    Guid? OrderId,
    string? Name,
    string? Channel,
    bool Escalated,
    string Lang);

/// <summary>
/// Only the browsers' own push services are ever called, so a subscription can't point the server at any
/// other address (SEC-05): Google (Chrome, Edge on Android), Mozilla, Microsoft (Edge on Windows) and Apple.
/// </summary>
internal static class PushServiceHosts
{
    private static readonly string[] Exact = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"];
    private static readonly string[] Suffixes = [".push.services.mozilla.com", ".notify.windows.com", ".push.apple.com"];

    public const int MaxEndpointLength = 2048;

    public static bool IsAllowed(string? endpoint)
    {
        if (string.IsNullOrEmpty(endpoint) || endpoint.Length > MaxEndpointLength
            || !Uri.TryCreate(endpoint, UriKind.Absolute, out var uri)
            || uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort || !string.IsNullOrEmpty(uri.UserInfo))
        {
            return false;
        }

        var host = uri.IdnHost.ToLowerInvariant();
        return Exact.Contains(host) || Suffixes.Any(s => host.EndsWith(s, StringComparison.Ordinal));
    }

    /// <summary>A P-256 public key (65 bytes, uncompressed) and a 16-byte secret, base64url, as browsers send them.</summary>
    public static bool AreValidKeys(string? p256dh, string? auth) =>
        DecodedLength(p256dh) == 65 && Base64Url.DecodeFromChars(p256dh!)[0] == 0x04 && DecodedLength(auth) == 16;

    public static string Hash(string endpoint) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(endpoint)));

    private static int DecodedLength(string? value)
    {
        if (string.IsNullOrEmpty(value) || value.Length > 200 || !Base64Url.IsValid(value))
        {
            return -1;
        }

        return Base64Url.DecodeFromChars(value).Length;
    }
}

/// <summary>Encrypts subscriptions and payloads at rest with the shared Data Protection key ring (SEC-28).</summary>
internal sealed class PushProtection(IDataProtectionProvider provider)
{
    private readonly IDataProtector _subscriptions = provider.CreateProtector("Nihasdesk.Notifications.PushSubscription");
    private readonly IDataProtector _payloads = provider.CreateProtector("Nihasdesk.Notifications.PushPayload");

    public byte[] Protect(SubscriptionData data) => _subscriptions.Protect(JsonSerializer.SerializeToUtf8Bytes(data));

    public SubscriptionData Subscription(byte[] data) =>
        JsonSerializer.Deserialize<SubscriptionData>(_subscriptions.Unprotect(data)) ?? throw new InvalidOperationException("Empty subscription.");

    public byte[] Protect(PushPayload payload) => _payloads.Protect(JsonSerializer.SerializeToUtf8Bytes(payload, Json));

    /// <summary>The JSON the browser's service worker receives.</summary>
    public string PayloadJson(byte[] data) => Encoding.UTF8.GetString(_payloads.Unprotect(data));

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
}
