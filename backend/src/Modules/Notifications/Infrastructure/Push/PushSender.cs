using System.Net;
using Lib.Net.Http.WebPush;
using Lib.Net.Http.WebPush.Authentication;
using Microsoft.Extensions.Options;

namespace Nihasdesk.Modules.Notifications.Infrastructure.Push;

internal enum PushResult
{
    Sent,

    /// <summary>The browser unsubscribed or the subscription expired: forget it.</summary>
    Gone,

    Failed,
}

/// <summary>Sends one encrypted push with VAPID through the named <see cref="HttpClientName"/> client.</summary>
internal sealed class PushSender(IHttpClientFactory httpClients, IOptions<PushOptions> options)
{
    public const string HttpClientName = "webpush";

    /// <summary>A push nobody could deliver within a day is no longer worth showing.</summary>
    private const int TimeToLiveSeconds = 24 * 60 * 60;

    public bool IsConfigured => options.Value.IsConfigured;

    public async Task<PushResult> SendAsync(SubscriptionData subscription, string payloadJson, bool urgent, CancellationToken ct)
    {
        // Checked again at send time: only browser push services are ever called (SEC-05).
        if (!PushServiceHosts.IsAllowed(subscription.Endpoint))
        {
            return PushResult.Gone;
        }

        var o = options.Value;
        var client = new PushServiceClient(httpClients.CreateClient(HttpClientName))
        {
            DefaultAuthentication = new VapidAuthentication(o.PublicKey, o.PrivateKey) { Subject = o.Subject },
        };
        var target = new PushSubscription { Endpoint = subscription.Endpoint };
        target.SetKey(PushEncryptionKeyName.P256DH, subscription.P256dh);
        target.SetKey(PushEncryptionKeyName.Auth, subscription.Auth);
        var message = new PushMessage(payloadJson)
        {
            TimeToLive = TimeToLiveSeconds,
            Urgency = urgent ? PushMessageUrgency.High : PushMessageUrgency.Normal,
        };

        try
        {
            await client.RequestPushMessageDeliveryAsync(target, message, ct);
            return PushResult.Sent;
        }
        catch (PushServiceClientException e) when (e.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone)
        {
            return PushResult.Gone;
        }
        catch (Exception e) when (e is PushServiceClientException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            return PushResult.Failed;
        }
    }
}
