using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Inbox.Contracts;
using Nihasdesk.TestSupport;

namespace Nihasdesk.Api.Tests.Notifications;

/// <summary>
/// Alerts outside the app (ADR 0036 §9): browser push with VAPID to allowed push services only, the per-event
/// email, the escalation that breaks through quiet hours, and the daily summary. Payloads carry IDs and a
/// first name at most, never message text (SEC-05, SEC-06, SEC-11, SEC-19, SEC-28).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class NotificationPushTests(AuthFixture fixture)
{
    private const string Path = "/api/v1/notifications";
    private const string Push = "/api/v1/notifications/push";

    private NihasdeskApiFactory Api => fixture.Api;

    [Fact]
    public async Task Browsers_subscribe_only_to_real_push_services_and_each_member_manages_their_own()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, _) = await new InboxNotesTests(fixture).MemberOfAsync(owner);

        var key = await owner.Http.GetFromJsonAsync<JsonElement>($"{Push}/public-key");
        Assert.True(key.GetProperty("enabled").GetBoolean());
        Assert.Equal(FakePushHandler.VapidKeys.PublicKey, key.GetProperty("publicKey").GetString());
        // The private key is never handed out.
        Assert.DoesNotContain(FakePushHandler.VapidKeys.PrivateKey, key.GetRawText(), StringComparison.Ordinal);

        var (p256dh, auth) = FakePushHandler.BrowserKeys();
        foreach (var bad in new[]
        {
            "https://attacker.example/push/1", "http://fcm.googleapis.com/fcm/send/1", "https://fcm.googleapis.com:8443/fcm/send/1",
            "https://user@fcm.googleapis.com/fcm/send/1", "https://127.0.0.1/push", "not a url",
        })
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await SubscribeAsync(owner, bad, p256dh, auth)).StatusCode);
        }

        var endpoint = NewEndpoint();
        Assert.Equal(HttpStatusCode.BadRequest, (await SubscribeAsync(owner, endpoint, "AAAA", auth)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await SubscribeAsync(owner, endpoint, p256dh, "short")).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await SubscribeAsync(owner, endpoint, p256dh, auth, "Chrome on Mac")).StatusCode);
        // The same browser again updates, it doesn't add.
        Assert.Equal(HttpStatusCode.OK, (await SubscribeAsync(owner, endpoint, p256dh, auth, "Chrome")).StatusCode);
        var mozilla = $"https://updates.push.services.mozilla.com/wpush/v2/{Guid.NewGuid():N}";
        Assert.Equal(HttpStatusCode.OK, (await SubscribeAsync(owner, mozilla, p256dh, auth)).StatusCode);

        var browsers = await owner.Http.GetFromJsonAsync<JsonElement>($"{Push}/subscriptions");
        Assert.Equal(2, browsers.GetArrayLength());
        Assert.Contains(browsers.EnumerateArray(), b => b.GetProperty("label").GetString() == "Chrome");
        // The endpoint is a bearer address: it never comes back out (SEC-28).
        Assert.DoesNotContain("googleapis", browsers.GetRawText(), StringComparison.Ordinal);
        Assert.Equal(0, (await member.Http.GetFromJsonAsync<JsonElement>($"{Push}/subscriptions")).GetArrayLength());

        // Another member can't remove it; the owner can (SEC-06).
        var id = browsers.EnumerateArray().First().GetProperty("id").GetString();
        await member.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await member.Http.DeleteAsync($"{Push}/subscriptions/{id}")).StatusCode);
        await owner.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await owner.Http.DeleteAsync($"{Push}/subscriptions/{id}")).StatusCode);

        // Unsubscribing from the browser itself, by endpoint; another member's endpoint is left alone.
        var left = (await owner.Http.GetFromJsonAsync<JsonElement>($"{Push}/subscriptions")).EnumerateArray().Single();
        var leftEndpoint = left.GetProperty("label").GetString() == "Chrome" ? endpoint : mozilla;
        Assert.Equal(HttpStatusCode.NoContent, (await member.PostAsync($"{Push}/subscriptions/remove", new { endpoint = leftEndpoint })).StatusCode);
        Assert.Equal(1, await new PushProbe(Api).SubscriptionCountAsync(workspace));
        Assert.Equal(HttpStatusCode.NoContent, (await owner.PostAsync($"{Push}/subscriptions/remove", new { endpoint = leftEndpoint })).StatusCode);
        Assert.Equal(0, await new PushProbe(Api).SubscriptionCountAsync(workspace));
    }

    [Fact]
    public async Task A_handoff_is_pushed_with_ids_and_a_first_name_only_and_a_gone_browser_is_forgotten()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, memberId) = await new InboxNotesTests(fixture).MemberOfAsync(owner);
        var ownerId = await UserIdAsync(owner);
        var desk = NewEndpoint();
        var phone = NewEndpoint();
        await SubscribeOkAsync(owner, desk);
        await SubscribeOkAsync(owner, phone);
        await SubscribeOkAsync(member, NewEndpoint());
        Api.Push.Answer(phone, HttpStatusCode.Gone);

        var id = (await inbox.ReceiveAsync(workspace, "visitor-pu1", "SECRET-PUSH my card number is 4111", name: "Giulia Rossi")).ConversationId;
        await HandOffAsync(workspace, id);

        var queued = await new PushProbe(Api).QueuedAsync(workspace);
        Assert.Equal(2, queued.Count);
        var mine = queued.Single(q => q.UserId == ownerId);
        Assert.Contains(queued, q => q.UserId == Guid.Parse(memberId));
        Assert.True(mine.Urgent);
        Assert.Equal("handoff", mine.Payload.GetProperty("type").GetString());
        Assert.Equal(id.ToString(), mine.Payload.GetProperty("conversationId").GetString());
        Assert.Equal("Giulia", mine.Payload.GetProperty("name").GetString());
        Assert.DoesNotContain("Rossi", mine.Payload.GetRawText(), StringComparison.Ordinal);
        Assert.DoesNotContain("SECRET-", mine.Payload.GetRawText(), StringComparison.Ordinal);

        await Api.SendPushesAsync();
        Assert.Empty(await new PushProbe(Api).QueuedAsync(workspace));
        var sent = Assert.Single(Api.Push.CallsTo(desk));
        Assert.Equal("high", sent.Urgency);
        Assert.Equal("86400", sent.TimeToLive);
        Assert.Equal("vapid", sent.AuthScheme);
        Assert.Equal("aes128gcm", sent.ContentEncoding);

        // The push service said the phone is gone: it is forgotten.
        Assert.Single(Api.Push.CallsTo(phone));
        var browsers = await owner.Http.GetFromJsonAsync<JsonElement>($"{Push}/subscriptions");
        Assert.Equal(1, browsers.GetArrayLength());
        Assert.Equal(JsonValueKind.String, browsers[0].GetProperty("lastSuccessAt").ValueKind);

        // Sent once only.
        await Api.SendPushesAsync();
        Assert.Single(Api.Push.CallsTo(desk));
    }

    [Fact]
    public async Task Quiet_hours_do_not_disturb_and_switched_off_events_hold_back_push_and_email()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, memberId) = await new InboxNotesTests(fixture).MemberOfAsync(owner);
        var (admin, adminId) = await new InboxNotesTests(fixture).MemberOfAsync(owner, "admin");
        var ownerId = await UserIdAsync(owner);
        await SubscribeOkAsync(owner, NewEndpoint());
        await SubscribeOkAsync(member, NewEndpoint());
        await SubscribeOkAsync(admin, NewEndpoint());

        // The owner is in do not disturb; the member turned handoff push off but email on; the admin hides names.
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"{Path}/do-not-disturb", new { until = Api.Clock.GetUtcNow().AddHours(2) })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(member, $"{Path}/preferences", Preferences(handoffPush: false, handoffEmail: true))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(admin, $"{Path}/preferences", Preferences(showNamesOutside: false))).StatusCode);
        Assert.False((await admin.Http.GetFromJsonAsync<JsonElement>($"{Path}/preferences")).GetProperty("showNamesOutside").GetBoolean());

        var id = (await inbox.ReceiveAsync(workspace, "visitor-pu2", "Help please", name: "Marco Bianchi")).ConversationId;
        await HandOffAsync(workspace, id);

        var queued = await new PushProbe(Api).QueuedAsync(workspace);
        var only = Assert.Single(queued);
        Assert.Equal(Guid.Parse(adminId), only.UserId);
        Assert.Equal(JsonValueKind.Null, only.Payload.GetProperty("name").ValueKind);
        Assert.DoesNotContain(queued, q => q.UserId == ownerId || q.UserId == Guid.Parse(memberId));

        // The member's per-event email went out, with a link and without the customer's words.
        var memberEmail = await EmailAsync(member);
        var mail = Api.Emails.LastTo(memberEmail);
        Assert.Contains($"{NihasdeskApiFactory.DashboardUrl}/inbox/{id}", mail.HtmlBody, StringComparison.Ordinal);
        Assert.Contains("Marco", mail.TextBody, StringComparison.Ordinal);
        Assert.DoesNotContain("Help please", mail.TextBody, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Quiet_hours_hold_back_the_push_but_the_escalation_still_reaches_the_owner()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, _) = await new InboxNotesTests(fixture).MemberOfAsync(owner);
        var ownerId = await UserIdAsync(owner);
        var desk = NewEndpoint();
        await SubscribeOkAsync(owner, desk);

        // Quiet all day, every day, in the owner's own time zone.
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"{Path}/preferences", Preferences(quietAllDay: true))).StatusCode);
        var id = (await inbox.ReceiveAsync(workspace, "visitor-pu3", "Anyone?", name: "Sara")).ConversationId;
        await HandOffAsync(workspace, id);
        Assert.Empty(await new PushProbe(Api).QueuedAsync(workspace));

        Api.Clock.Advance(TimeSpan.FromMinutes(11));
        await Api.EscalateNotificationsAsync();
        var escalated = Assert.Single(await new PushProbe(Api).QueuedAsync(workspace));
        Assert.Equal(ownerId, escalated.UserId);
        Assert.True(escalated.Urgent);
        Assert.True(escalated.Payload.GetProperty("escalated").GetBoolean());
        await Api.SendPushesAsync();
        Assert.Single(Api.Push.CallsTo(desk));

        // "Missed something urgent": the owner by default, not a member who didn't ask for it.
        var ownerMail = Api.Emails.LastTo(await EmailAsync(owner));
        Assert.Contains($"/inbox/{id}", ownerMail.HtmlBody, StringComparison.Ordinal);
        var memberEmail = await EmailAsync(member);
        Assert.DoesNotContain(Api.Emails.Sent, m => string.Equals(m.To, memberEmail, StringComparison.OrdinalIgnoreCase) && m.HtmlBody.Contains($"/inbox/{id}", StringComparison.Ordinal));
    }

    [Fact]
    public async Task The_daily_summary_is_sent_once_a_day_with_counts_only()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, _) = await new InboxNotesTests(fixture).MemberOfAsync(owner);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"{Path}/preferences", Preferences(summaryAt: "00:00"))).StatusCode);
        var id = (await inbox.ReceiveAsync(workspace, "visitor-pu4", "SECRET-SUMMARY hi", name: "Paola Verdi")).ConversationId;
        await HandOffAsync(workspace, id);
        var ownerEmail = await EmailAsync(owner);
        var before = SummariesTo(ownerEmail);

        await Api.SendDailySummariesAsync();
        await Api.SendDailySummariesAsync();
        var summaries = SummariesTo(ownerEmail);
        Assert.Equal(before + 1, summaries);
        var summary = Api.Emails.LastTo(ownerEmail);
        Assert.Contains($"{NihasdeskApiFactory.DashboardUrl}/notifications", summary.HtmlBody, StringComparison.Ordinal);
        Assert.DoesNotContain("Paola", summary.TextBody, StringComparison.Ordinal);
        Assert.DoesNotContain("SECRET-", summary.TextBody, StringComparison.Ordinal);
        // A member is off by default.
        var memberEmail = await EmailAsync(member);
        Assert.DoesNotContain(Api.Emails.Sent, m => string.Equals(m.To, memberEmail, StringComparison.OrdinalIgnoreCase) && IsSummary(m));

        // The next day there is a new one.
        Api.Clock.Advance(TimeSpan.FromDays(1));
        var next = (await inbox.ReceiveAsync(workspace, "visitor-pu5", "Hello")).ConversationId;
        await HandOffAsync(workspace, next);
        await Api.SendDailySummariesAsync();
        Assert.Equal(before + 2, SummariesTo(ownerEmail));
    }

    [Fact]
    public async Task A_test_push_reaches_only_my_own_browsers()
    {
        var (owner, workspace) = await new InboxTests(fixture).OwnerAsync();
        var (member, _) = await new InboxNotesTests(fixture).MemberOfAsync(owner);
        var ownerId = await UserIdAsync(owner);

        Assert.Equal(0, (await (await owner.PostAsync($"{Push}/test")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("browsers").GetInt32());
        var desk = NewEndpoint();
        var other = NewEndpoint();
        await SubscribeOkAsync(owner, desk);
        await SubscribeOkAsync(member, other);

        var result = await owner.PostAsync($"{Push}/test");
        Assert.Equal(HttpStatusCode.OK, result.StatusCode);
        Assert.Equal(1, (await result.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("browsers").GetInt32());
        var queued = Assert.Single(await new PushProbe(Api).QueuedAsync(workspace));
        Assert.Equal(ownerId, queued.UserId);
        Assert.Equal("test", queued.Payload.GetProperty("type").GetString());

        await Api.SendPushesAsync();
        Assert.Single(Api.Push.CallsTo(desk));
        Assert.Empty(Api.Push.CallsTo(other));
    }

    private static string NewEndpoint() => $"https://fcm.googleapis.com/fcm/send/{Guid.NewGuid():N}";

    private int SummariesTo(string email) =>
        Api.Emails.Sent.Count(m => string.Equals(m.To, email, StringComparison.OrdinalIgnoreCase) && IsSummary(m));

    private static bool IsSummary(Nihasdesk.Infrastructure.Email.EmailMessage m) =>
        m.Subject is "Your Nihasdesk summary" or "Il tuo riepilogo di Nihasdesk";

    private static object Preferences(
        bool handoffPush = true, bool handoffEmail = false, bool quietAllDay = false, string summaryAt = "08:30", bool showNamesOutside = true) => new
    {
        events = new[] { new { type = "handoff", inApp = true, push = handoffPush, email = handoffEmail, sound = true } },
        quietHours = quietAllDay
            ? new { enabled = true, from = "00:00", to = "23:59", days = "every" }
            : new { enabled = false, from = "22:00", to = "08:00", days = "every" },
        timeZone = "Europe/Rome",
        missedUrgentEmail = true,
        dailySummaryEmail = true,
        dailySummaryAt = summaryAt,
        showNamesOutside,
    };

    private static async Task<HttpResponseMessage> SubscribeAsync(ApiClient client, string endpoint, string p256dh, string auth, string? label = null) =>
        await client.PostAsync($"{Push}/subscriptions", new { endpoint, keys = new { p256dh, auth }, label });

    private static async Task SubscribeOkAsync(ApiClient client, string endpoint)
    {
        var (p256dh, auth) = FakePushHandler.BrowserKeys();
        Assert.Equal(HttpStatusCode.OK, (await SubscribeAsync(client, endpoint, p256dh, auth)).StatusCode);
    }

    private static async Task<Guid> UserIdAsync(ApiClient client) =>
        Guid.Parse((await client.Http.GetFromJsonAsync<JsonElement>("/api/v1/me")).GetProperty("user").GetProperty("id").GetString()!);

    private static async Task<string> EmailAsync(ApiClient client) =>
        (await client.Http.GetFromJsonAsync<JsonElement>("/api/v1/me")).GetProperty("user").GetProperty("email").GetString()!;

    private async Task HandOffAsync(string workspace, Guid conversationId)
    {
        await using var scope = Api.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(Guid.Parse(workspace));
        await scope.ServiceProvider.GetRequiredService<IAiConversations>().HandOffAsync(conversationId, "Needs a person.", CancellationToken.None);
    }

    private static async Task<HttpResponseMessage> PutAsync(ApiClient client, string path, object body)
    {
        await client.RefreshCsrfAsync();
        return await client.Http.PutAsJsonAsync(path, body);
    }
}
