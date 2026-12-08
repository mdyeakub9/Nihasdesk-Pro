using System.Collections.Concurrent;
using System.Net;
using System.Security.Cryptography;

namespace Nihasdesk.TestSupport;

/// <summary>Stands in for browser push services (FCM, Mozilla, Apple), so tests never call the internet.</summary>
public sealed class FakePushHandler : HttpMessageHandler
{
    private readonly ConcurrentQueue<PushCall> _calls = new();
    private readonly ConcurrentDictionary<string, HttpStatusCode> _answers = new(StringComparer.Ordinal);

    /// <summary>A test-only VAPID key pair, made at run time so no key-like text sits in the repo.</summary>
    public static (string PublicKey, string PrivateKey) VapidKeys { get; } = NewKeyPair();

    public IReadOnlyList<PushCall> Calls => [.. _calls];

    /// <summary>Makes the push service answer this status for one browser, e.g. 410 when it unsubscribed.</summary>
    public void Answer(string endpoint, HttpStatusCode status) => _answers[endpoint] = status;

    public IReadOnlyList<PushCall> CallsTo(string endpoint) => [.. _calls.Where(c => c.Endpoint == endpoint)];

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        var endpoint = request.RequestUri!.ToString();
        _calls.Enqueue(new PushCall(
            endpoint,
            Header(request, "TTL"),
            Header(request, "Urgency"),
            request.Headers.Authorization?.Scheme,
            request.Content?.Headers.ContentEncoding.FirstOrDefault()));
        var status = _answers.TryGetValue(endpoint, out var answer) ? answer : HttpStatusCode.Created;
        return Task.FromResult(new HttpResponseMessage(status) { RequestMessage = request });
    }

    /// <summary>A browser subscription as a browser would send it: P-256 public key and 16-byte secret.</summary>
    public static (string P256dh, string Auth) BrowserKeys()
    {
        using var key = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
        var p = key.ExportParameters(false).Q;
        return (Base64Url([0x04, .. p.X!, .. p.Y!]), Base64Url(RandomNumberGenerator.GetBytes(16)));
    }

    private static string? Header(HttpRequestMessage request, string name) =>
        request.Headers.TryGetValues(name, out var values) ? values.FirstOrDefault() : null;

    private static (string, string) NewKeyPair()
    {
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var p = key.ExportParameters(true);
        return (Base64Url([0x04, .. p.Q.X!, .. p.Q.Y!]), Base64Url(p.D!));
    }

    private static string Base64Url(byte[] bytes) => Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}

/// <summary>One request a push service received; the encrypted body itself is unreadable by design.</summary>
public sealed record PushCall(string Endpoint, string? TimeToLive, string? Urgency, string? AuthScheme, string? ContentEncoding);
