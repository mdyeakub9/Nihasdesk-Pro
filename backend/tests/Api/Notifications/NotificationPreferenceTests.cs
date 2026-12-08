using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Inbox.Contracts;
using Nihasdesk.Modules.Notifications.Contracts;
using Nihasdesk.TestSupport;

namespace Nihasdesk.Api.Tests.Notifications;

/// <summary>
/// Alert settings and the timed work of the notification center (ADR 0036 §6–§8): each member's own
/// preferences, the workspace rules owner and admins set, waiting too long, escalation and retention
/// (SEC-06, SEC-10, SEC-11, SEC-21, SEC-22, SEC-44).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class NotificationPreferenceTests(AuthFixture fixture)
{
    private const string Path = "/api/v1/notifications";

    private NihasdeskApiFactory Api => fixture.Api;

    [Fact]
    public async Task Preferences_start_from_the_defaults_and_belong_to_the_member_alone()
    {
        var inbox = new InboxTests(fixture);
        var notes = new InboxNotesTests(fixture);
        var (owner, _) = await inbox.OwnerAsync();
        var (member, _) = await notes.MemberOfAsync(owner);

        var mine = await GetAsync(owner, "/preferences");
        var events = mine.GetProperty("events").EnumerateArray().ToList();
        Assert.Equal(NotificationTypes.All.Count, events.Count);
        var handoff = Event(mine, "handoff");
        Assert.True(handoff.GetProperty("inAppLocked").GetBoolean());
        Assert.True(handoff.GetProperty("push").GetBoolean());
        Assert.True(handoff.GetProperty("sound").GetBoolean());
        Assert.False(Event(mine, "mention").GetProperty("inAppLocked").GetBoolean());
        Assert.Equal("Europe/Rome", mine.GetProperty("timeZone").GetString());
        Assert.False(mine.GetProperty("quietHours").GetProperty("enabled").GetBoolean());
        Assert.Equal("22:00", mine.GetProperty("quietHours").GetProperty("from").GetString());
        // The owner gets the two emails by default, other members don't (owner decision 3).
        Assert.True(mine.GetProperty("missedUrgentEmail").GetBoolean());
        Assert.False((await GetAsync(member, "/preferences")).GetProperty("missedUrgentEmail").GetBoolean());

        var saved = await PutAsync(owner, $"{Path}/preferences", new
        {
            events = new[]
            {
                new { type = "handoff", inApp = false, push = false, email = true, sound = false },
                new { type = "mention", inApp = false, push = false, email = false, sound = false },
            },
            quietHours = new { enabled = true, from = "21:30", to = "07:15", days = "weekdays" },
            timeZone = "America/New_York",
            missedUrgentEmail = false,
            dailySummaryEmail = true,
            dailySummaryAt = "09:00",
        });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);

        mine = await GetAsync(owner, "/preferences");
        handoff = Event(mine, "handoff");
        // Work that needs a person never leaves the app.
        Assert.True(handoff.GetProperty("inApp").GetBoolean());
        Assert.False(handoff.GetProperty("push").GetBoolean());
        Assert.True(handoff.GetProperty("email").GetBoolean());
        Assert.False(Event(mine, "mention").GetProperty("inApp").GetBoolean());
        // Types left out keep what they had.
        Assert.True(Event(mine, "orderRequest").GetProperty("push").GetBoolean());
        Assert.Equal("weekdays", mine.GetProperty("quietHours").GetProperty("days").GetString());
        Assert.Equal("07:15", mine.GetProperty("quietHours").GetProperty("to").GetString());
        Assert.Equal("America/New_York", mine.GetProperty("timeZone").GetString());
        Assert.False(mine.GetProperty("missedUrgentEmail").GetBoolean());
        Assert.Equal("09:00", mine.GetProperty("dailySummaryAt").GetString());

        // The member's own settings didn't change.
        var theirs = await GetAsync(member, "/preferences");
        Assert.True(Event(theirs, "mention").GetProperty("inApp").GetBoolean());
        Assert.Equal("Europe/Rome", theirs.GetProperty("timeZone").GetString());
    }

    [Fact]
    public async Task Invalid_preferences_and_do_not_disturb_are_rejected()
    {
        var (owner, _) = await new InboxTests(fixture).OwnerAsync();
        var valid = new { enabled = true, from = "22:00", to = "08:00", days = "every" };

        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"{Path}/preferences", new
        {
            events = new[] { new { type = "spam", inApp = true, push = true, email = true, sound = true } },
            quietHours = valid, timeZone = "Europe/Rome", missedUrgentEmail = true, dailySummaryEmail = true, dailySummaryAt = "08:30",
        })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"{Path}/preferences", new
        {
            events = Array.Empty<object>(),
            quietHours = new { enabled = true, from = "25:00", to = "08:00", days = "sometimes" },
            timeZone = "Mars/Olympus", missedUrgentEmail = true, dailySummaryEmail = true, dailySummaryAt = "8.30",
        })).StatusCode);

        var now = Api.Clock.GetUtcNow();
        var dnd = await PutAsync(owner, $"{Path}/do-not-disturb", new { until = now.AddHours(1) });
        Assert.Equal(HttpStatusCode.OK, dnd.StatusCode);
        Assert.Equal(JsonValueKind.String, (await GetAsync(owner, "/preferences")).GetProperty("doNotDisturbUntil").ValueKind);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"{Path}/do-not-disturb", new { until = now.AddDays(8) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"{Path}/do-not-disturb", new { until = now.AddMinutes(-1) })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"{Path}/do-not-disturb", new { until = (DateTimeOffset?)null })).StatusCode);
        Assert.Equal(JsonValueKind.Null, (await GetAsync(owner, "/preferences")).GetProperty("doNotDisturbUntil").ValueKind);
    }

    [Fact]
    public async Task Owner_and_admins_set_the_workspace_rules_members_only_read_them()
    {
        var inbox = new InboxTests(fixture);
        var notes = new InboxNotesTests(fixture);
        var (owner, _) = await inbox.OwnerAsync();
        var (member, _) = await notes.MemberOfAsync(owner);
        var (admin, _) = await notes.MemberOfAsync(owner, "admin");
        var (otherOwner, _) = await inbox.OwnerAsync();

        var rules = await GetAsync(member, "/workspace-settings");
        Assert.Equal(15, rules.GetProperty("waitingTooLongMinutes").GetInt32());
        Assert.Equal("owner", rules.GetProperty("escalateTo").GetString());
        Assert.Equal(10, rules.GetProperty("escalateAfterMinutes").GetInt32());

        var denied = await PutAsync(member, $"{Path}/workspace-settings", new { waitingTooLongMinutes = 5, escalateTo = "nobody" });
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"{Path}/workspace-settings", new { waitingTooLongMinutes = 7, escalateTo = "owner" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"{Path}/workspace-settings", new { waitingTooLongMinutes = 15, escalateTo = "everyone" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(admin, $"{Path}/workspace-settings", new { waitingTooLongMinutes = 30, escalateTo = "ownerAndAdmins" })).StatusCode);

        rules = await GetAsync(member, "/workspace-settings");
        Assert.Equal(30, rules.GetProperty("waitingTooLongMinutes").GetInt32());
        Assert.Equal("ownerAndAdmins", rules.GetProperty("escalateTo").GetString());
        // Another workspace keeps its own rules (SEC-11).
        Assert.Equal(15, (await GetAsync(otherOwner, "/workspace-settings")).GetProperty("waitingTooLongMinutes").GetInt32());
    }

    [Fact]
    public async Task A_customer_waiting_past_the_limit_raises_one_notification_that_closes_when_answered()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var id = (await inbox.ReceiveAsync(workspace, "visitor-wt1", "SECRET-WAIT Is anyone there?", name: "Elena Ricci")).ConversationId;
        await HandOffAsync(workspace, id);

        Api.Clock.Advance(TimeSpan.FromMinutes(14));
        await Api.CheckWaitingAsync();
        Assert.Empty(Items(await ListAsync(owner, "?type=waitingTooLong")));

        Api.Clock.Advance(TimeSpan.FromMinutes(2));
        await Api.CheckWaitingAsync();
        await Api.CheckWaitingAsync();
        var waiting = Assert.Single(Items(await ListAsync(owner, "?type=waitingTooLong")));
        Assert.True(waiting.GetProperty("requiresAction").GetBoolean());
        Assert.Equal(id.ToString(), waiting.GetProperty("conversationId").GetString());
        Assert.Equal("Elena Ricci", waiting.GetProperty("contactName").GetString());
        // The detail is when the wait started, never the customer's words.
        Assert.True(DateTimeOffset.TryParse(waiting.GetProperty("detail").GetString(), out _));
        Assert.DoesNotContain("SECRET-", waiting.GetRawText(), StringComparison.Ordinal);

        // Resolved by hand while the customer still waits: not raised again for the same wait.
        Assert.Equal(1, (await (await owner.PostAsync($"{Path}/resolve", new { ids = new[] { waiting.GetProperty("id").GetString() } }))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("resolved").GetInt32());
        await Api.CheckWaitingAsync();
        Assert.Empty(Items(await ListAsync(owner, "?type=waitingTooLong&view=open")));

        // A new customer message is a new wait; a reply closes it.
        await inbox.ReceiveAsync(workspace, "visitor-wt1", "Hello?");
        Api.Clock.Advance(TimeSpan.FromMinutes(16));
        await Api.CheckWaitingAsync();
        Assert.Single(Items(await ListAsync(owner, "?type=waitingTooLong&view=open")));
        (await owner.PostAsync($"/api/v1/conversations/{id}/messages", new { text = "Sorry, here I am." })).EnsureSuccessStatusCode();
        Assert.Empty(Items(await ListAsync(owner, "?type=waitingTooLong&view=open")));
    }

    [Fact]
    public async Task The_workspace_limit_decides_when_a_customer_waits_too_long()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"{Path}/workspace-settings", new { waitingTooLongMinutes = 30, escalateTo = "owner" })).StatusCode);
        var id = (await inbox.ReceiveAsync(workspace, "visitor-wt2", "Ciao")).ConversationId;
        await HandOffAsync(workspace, id);

        Api.Clock.Advance(TimeSpan.FromMinutes(20));
        await Api.CheckWaitingAsync();
        Assert.Empty(Items(await ListAsync(owner, "?type=waitingTooLong")));

        Api.Clock.Advance(TimeSpan.FromMinutes(11));
        await Api.CheckWaitingAsync();
        Assert.Single(Items(await ListAsync(owner, "?type=waitingTooLong")));
    }

    [Fact]
    public async Task Unread_urgent_work_is_escalated_once_unless_someone_read_it_or_the_workspace_said_nobody()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var unread = (await inbox.ReceiveAsync(workspace, "visitor-es1", "Help")).ConversationId;
        var read = (await inbox.ReceiveAsync(workspace, "visitor-es2", "Help too")).ConversationId;
        await HandOffAsync(workspace, unread);
        await HandOffAsync(workspace, read);
        var readId = Items(await ListAsync(owner, "?view=open")).Single(n => n.GetProperty("conversationId").GetString() == read.ToString()).GetProperty("id").GetString();
        Assert.Equal(HttpStatusCode.NoContent, (await owner.PostAsync($"{Path}/read", new { ids = new[] { readId } })).StatusCode);

        Api.Clock.Advance(TimeSpan.FromMinutes(9));
        await Api.EscalateNotificationsAsync();
        Assert.All(Items(await ListAsync(owner, "?view=open")), n => Assert.Equal(JsonValueKind.Null, n.GetProperty("escalatedAt").ValueKind));

        Api.Clock.Advance(TimeSpan.FromMinutes(2));
        await Api.EscalateNotificationsAsync();
        var open = Items(await ListAsync(owner, "?view=open"));
        var escalated = open.Single(n => n.GetProperty("conversationId").GetString() == unread.ToString());
        Assert.Equal(JsonValueKind.String, escalated.GetProperty("escalatedAt").ValueKind);
        var first = escalated.GetProperty("escalatedAt").GetDateTimeOffset();
        Assert.Equal(JsonValueKind.Null, open.Single(n => n.GetProperty("id").GetString() == readId).GetProperty("escalatedAt").ValueKind);

        // Once only.
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        await Api.EscalateNotificationsAsync();
        Assert.Equal(first, Items(await ListAsync(owner, "?view=open"))
            .Single(n => n.GetProperty("conversationId").GetString() == unread.ToString()).GetProperty("escalatedAt").GetDateTimeOffset());

        // A workspace that chose "nobody" is never escalated.
        var (quiet, quietWorkspace) = await inbox.OwnerAsync();
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(quiet, $"{Path}/workspace-settings", new { waitingTooLongMinutes = 15, escalateTo = "nobody" })).StatusCode);
        var calm = (await inbox.ReceiveAsync(quietWorkspace, "visitor-es3", "Hi")).ConversationId;
        await HandOffAsync(quietWorkspace, calm);
        Api.Clock.Advance(TimeSpan.FromMinutes(11));
        await Api.EscalateNotificationsAsync();
        Assert.Equal(JsonValueKind.Null, Assert.Single(Items(await ListAsync(quiet, "?view=open"))).GetProperty("escalatedAt").ValueKind);
    }

    [Fact]
    public async Task Resolved_and_read_only_notifications_are_deleted_after_90_days_open_work_stays()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var userId = Guid.Parse((await owner.Http.GetFromJsonAsync<JsonElement>("/api/v1/me")).GetProperty("user").GetProperty("id").GetString()!);
        var oldOpen = Guid.NewGuid();
        var oldResolved = Guid.NewGuid();
        var recentResolved = Guid.NewGuid();

        // Only this test's notifications are old: the other tests' stay.
        Api.Clock.Advance(TimeSpan.FromDays(-91));
        try
        {
            await using var scope = Scope(workspace);
            var center = scope.ServiceProvider.GetRequiredService<INotificationCenter>();
            await center.NotifyAsync(new NewNotification(NotificationTypes.Handoff, NotificationKeys.Handoff(oldOpen), ConversationId: oldOpen), CancellationToken.None);
            await center.NotifyAsync(new NewNotification(NotificationTypes.Handoff, NotificationKeys.Handoff(oldResolved), ConversationId: oldResolved), CancellationToken.None);
            await center.ResolveAsync(NotificationKeys.Handoff(oldResolved), null, CancellationToken.None);
            await center.NotifyAsync(
                new NewNotification(NotificationTypes.Mention, NotificationKeys.Mention(Guid.NewGuid(), userId), RecipientUserId: userId, ConversationId: oldOpen),
                CancellationToken.None);
            await center.NotifyAsync(new NewNotification(NotificationTypes.Handoff, NotificationKeys.Handoff(recentResolved), ConversationId: recentResolved), CancellationToken.None);
        }
        finally
        {
            Api.Clock.Advance(TimeSpan.FromDays(91));
        }

        await using (var scope = Scope(workspace))
        {
            // Resolved just now: kept for another 90 days.
            await scope.ServiceProvider.GetRequiredService<INotificationCenter>()
                .ResolveAsync(NotificationKeys.Handoff(recentResolved), null, CancellationToken.None);
        }

        Assert.Equal(4, Items(await ListAsync(owner)).Count);
        Assert.True(await Api.PurgeOldNotificationsAsync() >= 2);
        Assert.Equal(0, await Api.PurgeOldNotificationsAsync());

        var left = Items(await ListAsync(owner)).Select(n => n.GetProperty("conversationId").GetString()).ToList();
        Assert.Equal(2, left.Count);
        Assert.Contains(oldOpen.ToString(), left);
        Assert.Contains(recentResolved.ToString(), left);
    }

    private async Task HandOffAsync(string workspace, Guid conversationId)
    {
        await using var scope = Scope(workspace);
        await scope.ServiceProvider.GetRequiredService<IAiConversations>().HandOffAsync(conversationId, "Needs a person.", CancellationToken.None);
    }

    private AsyncServiceScope Scope(string workspace)
    {
        var scope = Api.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(Guid.Parse(workspace));
        return scope;
    }

    private static JsonElement Event(JsonElement preferences, string type) =>
        preferences.GetProperty("events").EnumerateArray().Single(e => e.GetProperty("type").GetString() == type);

    private static async Task<JsonElement> GetAsync(ApiClient client, string path) =>
        await client.Http.GetFromJsonAsync<JsonElement>($"{Path}{path}");

    private static async Task<JsonElement> ListAsync(ApiClient client, string query = "") =>
        await client.Http.GetFromJsonAsync<JsonElement>($"{Path}{query}");

    private static List<JsonElement> Items(JsonElement page) => page.GetProperty("items").EnumerateArray().ToList();

    private static async Task<HttpResponseMessage> PutAsync(ApiClient client, string path, object body)
    {
        await client.RefreshCsrfAsync();
        return await client.Http.PutAsJsonAsync(path, body);
    }
}
