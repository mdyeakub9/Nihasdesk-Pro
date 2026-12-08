namespace Nihasdesk.Modules.Notifications.Infrastructure.Push;

/// <summary>
/// VAPID keys for web push (RFC 8292, ADR 0036 §9), from the server's environment only (SEC-13):
/// <c>Notifications__Push__PublicKey</c>, <c>__PrivateKey</c>, <c>__Subject</c>. Without both keys push is off
/// and everything else works as before. The public key is the only part a browser ever sees.
/// </summary>
internal sealed class PushOptions
{
    public const string SectionName = "Notifications:Push";

    /// <summary>P-256 public key, uncompressed point, base64url.</summary>
    public string? PublicKey { get; set; }

    /// <summary>P-256 private key (32 bytes), base64url. Never logged or returned.</summary>
    public string? PrivateKey { get; set; }

    /// <summary>How push services can reach the sender: a mailto: or https: address.</summary>
    public string Subject { get; set; } = "mailto:support@nihasdesk.com";

    public bool IsConfigured => !string.IsNullOrWhiteSpace(PublicKey) && !string.IsNullOrWhiteSpace(PrivateKey);
}
