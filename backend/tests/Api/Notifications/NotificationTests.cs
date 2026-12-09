using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Commerce;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Commerce.Contracts;
using Nihasdesk.Modules.Inbox.Contracts;
using Nihasdesk.TestSupport;

namespace Nihasdesk.Api.Tests.Notifications;

/// <summary>
/// The notification center (PRD 4.10, ADR 0036): raised by the inbox and orders, resolved by the work itself,
/// read and snoozed per member, never seen by another member or workspace (SEC-06, SEC-10, SEC-11, SEC-21, SEC-37).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class NotificationTests(AuthFixture fixture)
{
    private const string Path = "/api/v1/notifications";

    private NihasdeskApiFactory Api => fixture.Api;

    [Fact]
    public async Task A_handoff_notifies_the_team_once_and_resolves_itself_when_a_member_answers()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var id = (await inbox.ReceiveAsync(workspace, "visitor-nt1", "I want a refund", name: "Sofia Conti")).ConversationId;

        await HandOffAsync(workspace, id, "SECRET-NOTE The customer wants a refund.");
        await HandOffAsync(workspace, id, "SECRET-NOTE Asked again.");

        var open = Items(await ListAsync(owner, "?view=open"));
        var handoff = Assert.Single(open);
        Assert.Equal("handoff", handoff.GetProperty("type").GetString());
        Assert.True(handoff.GetProperty("requiresAction").GetBoolean());
        Assert.False(handoff.GetProperty("forMe").GetBoolean());
        Assert.Equal(id.ToString(), handoff.GetProperty("conversationId").GetString());
        Assert.Equal("Sofia Conti", handoff.GetProperty("contactName").GetString());
        Assert.Equal("website", handoff.GetProperty("channel").GetString());
        // The AI's note and the customer's words never go into a notification (SEC-37).
        Assert.DoesNotContain("SECRET-", handoff.GetRawText(), StringComparison.Ordinal);
        Assert.Equal(JsonValueKind.Null, handoff.GetProperty("readAt").ValueKind);

        var summary = await SummaryAsync(owner);
        Assert.Equal(1, summary.GetProperty("unread").GetInt32());
        Assert.Equal(1, summary.GetProperty("open").GetInt32());
        Assert.Equal(0, summary.GetProperty("openForMe").GetInt32());

        (await owner.PostAsync($"/api/v1/conversations/{id}/messages", new { text = "Of course, I'll help." })).EnsureSuccessStatusCode();

        Assert.Empty(Items(await ListAsync(owner, "?view=open")));
        var resolved = Assert.Single(Items(await ListAsync(owner, "?view=resolved")));
        Assert.Equal(handoff.GetProperty("id").GetString(), resolved.GetProperty("id").GetString());
        Assert.Equal("Test Owner", resolved.GetProperty("resolvedByName").GetString());

        // A new handoff after the first was answered is a new notification.
        await HandOffAsync(workspace, id, "Needs a person again.");
        Assert.Single(Items(await ListAsync(owner, "?view=open")));
    }

    [Fact]
    public async Task A_handoff_on_an_assigned_conversation_goes_to_the_assignee_only()
    {
        var inbox = new InboxTests(fixture);
        var notes = new InboxNotesTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, memberId) = await notes.MemberOfAsync(owner);
        var id = (await inbox.ReceiveAsync(workspace, "visitor-nt2", "Ciao")).ConversationId;
        await owner.RefreshCsrfAsync();
        (await owner.Http.PutAsJsonAsync($"/api/v1/conversations/{id}/assignee", new { userId = memberId })).EnsureSuccessStatusCode();

        await HandOffAsync(workspace, id, "Please take this.");

        var mine = Items(await ListAsync(member));
        Assert.Contains(mine, n => n.GetProperty("type").GetString() == "handoff" && n.GetProperty("forMe").GetBoolean());
        var assigned = Assert.Single(mine, n => n.GetProperty("type").GetString() == "assigned");
        Assert.False(assigned.GetProperty("requiresAction").GetBoolean());
        Assert.Equal("Test Owner", assigned.GetProperty("actorName").GetString());
        Assert.Equal(1, (await SummaryAsync(member)).GetProperty("openForMe").GetInt32());
        // "For you": the member's own, not the team's.
        Assert.All(Items(await ListAsync(member, "?forMe=true")), n => Assert.True(n.GetProperty("forMe").GetBoolean()));
        Assert.Equal(2, Items(await ListAsync(member, "?forMe=true")).Count);

        // The owner neither sees the member's handoff nor their assignment.
        Assert.Empty(Items(await ListAsync(owner)));

        // Taking a conversation yourself is no news.
        await member.RefreshCsrfAsync();
        var other = (await inbox.ReceiveAsync(workspace, "visitor-nt2b", "Hello")).ConversationId;
        (await member.Http.PutAsJsonAsync($"/api/v1/conversations/{other}/assignee", new { userId = memberId })).EnsureSuccessStatusCode();
        Assert.Single(Items(await ListAsync(member, "?type=assigned")));
    }

    [Fact]
    public async Task A_mention_is_for_the_mentioned_member_only_without_the_note_text()
    {
        var inbox = new InboxTests(fixture);
        var notes = new InboxNotesTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, memberId) = await notes.MemberOfAsync(owner);
        var id = (await inbox.ReceiveAsync(workspace, "visitor-nt3", "Ciao")).ConversationId;

        var note = await owner.PostAsync($"/api/v1/conversations/{id}/notes", new { text = "SECRET-NOTE @Luca call her", mentionedUserIds = new[] { memberId } });
        Assert.Equal(HttpStatusCode.Created, note.StatusCode);

        var mention = Assert.Single(Items(await ListAsync(member, "?type=mention")));
        Assert.True(mention.GetProperty("forMe").GetBoolean());
        Assert.False(mention.GetProperty("requiresAction").GetBoolean());
        Assert.Equal("Test Owner", mention.GetProperty("actorName").GetString());
        Assert.DoesNotContain("SECRET-", mention.GetRawText(), StringComparison.Ordinal);
        Assert.Empty(Items(await ListAsync(owner, "?type=mention")));

        // Another member's notification can't be snoozed, read or resolved by the owner (SEC-06).
        var mentionId = mention.GetProperty("id").GetString();
        var snooze = await PutAsync(owner, $"{Path}/{mentionId}/snooze", new { until = Api.Clock.GetUtcNow().AddHours(1) });
        Assert.Equal(HttpStatusCode.NotFound, snooze.StatusCode);
        Assert.Equal("notification.not_found", await AuthFlowTests.CodeOf(snooze));
        Assert.Equal(HttpStatusCode.NoContent, (await owner.PostAsync($"{Path}/read", new { ids = new[] { mentionId } })).StatusCode);
        Assert.Equal(JsonValueKind.Null, Assert.Single(Items(await ListAsync(member, "?type=mention"))).GetProperty("readAt").ValueKind);

        // Mentions are read, not resolved.
        var resolve = await member.PostAsync($"{Path}/resolve", new { ids = new[] { mentionId } });
        Assert.Equal(0, (await resolve.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("resolved").GetInt32());
    }

    [Fact]
    public async Task An_order_request_notifies_the_team_and_resolves_itself_when_approved()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var bag = await OrdersTests.ProductAsync(owner, "Borsa nera", 8900, stock: 5);
        var zone = await OrdersTests.ZoneAsync(owner, price: 700);
        var conversation = (await inbox.ReceiveAsync(workspace, "visitor-nt4", "La prendo")).ConversationId;

        Guid orderId;
        await using (var scope = Scope(workspace))
        {
            var created = await scope.ServiceProvider.GetRequiredService<IOrderRequests>().CreateAsync(
                conversation,
                [new OrderRequestLine(Guid.Parse(bag.Id), Guid.Parse(bag.VariantId), 1)],
                OrdersTests.Details(zone),
                CancellationToken.None);
            Assert.True(created.IsSuccess);
            orderId = created.Value.OrderId;
        }

        var request = Assert.Single(Items(await ListAsync(owner, "?view=open&type=orderRequest")));
        Assert.Equal(orderId.ToString(), request.GetProperty("orderId").GetString());
        Assert.Equal(conversation.ToString(), request.GetProperty("conversationId").GetString());

        (await owner.PostAsync($"/api/v1/orders/{orderId}/approve")).EnsureSuccessStatusCode();

        Assert.Empty(Items(await ListAsync(owner, "?view=open")));
        Assert.Equal("Test Owner", Assert.Single(Items(await ListAsync(owner, "?view=resolved"))).GetProperty("resolvedByName").GetString());
    }

    [Fact]
    public async Task Read_unread_read_all_resolve_and_snooze_belong_to_the_member()
    {
        var inbox = new InboxTests(fixture);
        var notes = new InboxNotesTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, _) = await notes.MemberOfAsync(owner);
        var first = (await inbox.ReceiveAsync(workspace, "visitor-nt5a", "Uno")).ConversationId;
        var second = (await inbox.ReceiveAsync(workspace, "visitor-nt5b", "Due")).ConversationId;
        await HandOffAsync(workspace, first, "One");
        Api.Clock.Advance(TimeSpan.FromSeconds(1));
        await HandOffAsync(workspace, second, "Two");

        var items = Items(await ListAsync(owner));
        Assert.Equal(2, items.Count);
        Assert.Equal(second.ToString(), items[0].GetProperty("conversationId").GetString());
        var newest = items[0].GetProperty("id").GetString();
        var oldest = items[1].GetProperty("id").GetString();

        // Pages, newest first.
        var page = await ListAsync(owner, "?limit=1");
        Assert.Equal(newest, Items(page)[0].GetProperty("id").GetString());
        var next = page.GetProperty("nextCursor").GetString();
        Assert.Equal(oldest, Items(await ListAsync(owner, $"?limit=1&cursor={next}"))[0].GetProperty("id").GetString());

        // Read is per member.
        Assert.Equal(HttpStatusCode.NoContent, (await owner.PostAsync($"{Path}/read", new { ids = new[] { newest } })).StatusCode);
        Assert.Equal(1, (await SummaryAsync(owner)).GetProperty("unread").GetInt32());
        Assert.Equal(2, (await SummaryAsync(member)).GetProperty("unread").GetInt32());
        Assert.Equal(oldest, Assert.Single(Items(await ListAsync(owner, "?unread=true"))).GetProperty("id").GetString());

        (await owner.PostAsync($"{Path}/read", new { all = true })).EnsureSuccessStatusCode();
        Assert.Equal(0, (await SummaryAsync(owner)).GetProperty("unread").GetInt32());
        (await owner.PostAsync($"{Path}/read", new { ids = new[] { oldest }, read = false })).EnsureSuccessStatusCode();
        Assert.Equal(1, (await SummaryAsync(owner)).GetProperty("unread").GetInt32());

        // A snooze hides it from this member's open list until the time comes.
        var snoozed = await PutAsync(owner, $"{Path}/{newest}/snooze", new { until = Api.Clock.GetUtcNow().AddMinutes(10) });
        Assert.Equal(HttpStatusCode.OK, snoozed.StatusCode);
        Assert.NotEqual(JsonValueKind.Null, (await snoozed.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("readAt").ValueKind);
        Assert.Equal(oldest, Assert.Single(Items(await ListAsync(owner, "?view=open"))).GetProperty("id").GetString());
        Assert.Equal(1, (await SummaryAsync(owner)).GetProperty("open").GetInt32());
        Assert.Equal(2, (await SummaryAsync(member)).GetProperty("open").GetInt32());
        // The snoozed list and count are this member's alone.
        Assert.Equal(newest, Assert.Single(Items(await ListAsync(owner, "?view=snoozed"))).GetProperty("id").GetString());
        Assert.Equal(1, (await SummaryAsync(owner)).GetProperty("snoozed").GetInt32());
        Assert.Empty(Items(await ListAsync(member, "?view=snoozed")));
        // Short, so the session stays alive.
        Api.Clock.Advance(TimeSpan.FromMinutes(11));
        Assert.Equal(2, Items(await ListAsync(owner, "?view=open")).Count);
        Assert.Empty(Items(await ListAsync(owner, "?view=snoozed")));
        Assert.Equal(0, (await SummaryAsync(owner)).GetProperty("resolvedToday").GetInt32());

        // Resolving is the team's: everyone sees it resolved, by whom.
        var resolve = await member.PostAsync($"{Path}/resolve", new { ids = new[] { newest, oldest, newest } });
        Assert.Equal(2, (await resolve.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("resolved").GetInt32());
        Assert.Empty(Items(await ListAsync(owner, "?view=open")));
        Assert.All(Items(await ListAsync(owner, "?view=resolved")), n => Assert.Equal("Luca", n.GetProperty("resolvedByName").GetString()));
        Assert.Equal(2, (await SummaryAsync(owner)).GetProperty("resolvedToday").GetInt32());
    }

    [Fact]
    public async Task Requests_are_validated()
    {
        var inbox = new InboxTests(fixture);
        var (owner, _) = await inbox.OwnerAsync();

        Assert.Equal(HttpStatusCode.BadRequest, (await owner.Http.GetAsync($"{Path}?view=everything")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.Http.GetAsync($"{Path}?type=birthday")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.Http.GetAsync($"{Path}?limit=500")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.Http.GetAsync($"{Path}?cursor=not-a-cursor")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsync($"{Path}/read", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsync($"{Path}/read", new { ids = new[] { Guid.NewGuid() }, all = true })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsync($"{Path}/read", new { all = true, read = false })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsync($"{Path}/read", new { ids = Enumerable.Range(0, 101).Select(_ => Guid.NewGuid()) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsync($"{Path}/resolve", new { ids = Array.Empty<Guid>() })).StatusCode);
        var tooLong = await PutAsync(owner, $"{Path}/{Guid.NewGuid()}/snooze", new { until = Api.Clock.GetUtcNow().AddDays(8) });
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        var past = await PutAsync(owner, $"{Path}/{Guid.NewGuid()}/snooze", new { until = Api.Clock.GetUtcNow().AddMinutes(-1) });
        Assert.Equal(HttpStatusCode.BadRequest, past.StatusCode);

        using var anonymous = Api.CreateApiClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.Http.GetAsync(Path)).StatusCode);
    }

    [Fact]
    public async Task Another_workspace_sees_reads_snoozes_and_resolves_nothing()
    {
        var inbox = new InboxTests(fixture);
        var (ownerA, workspaceA) = await inbox.OwnerAsync();
        var (ownerB, _) = await inbox.OwnerAsync("Bottega Blu");
        var id = (await inbox.ReceiveAsync(workspaceA, "visitor-nt7", "Ciao")).ConversationId;
        await HandOffAsync(workspaceA, id, "Needs a person.");
        var notificationId = Assert.Single(Items(await ListAsync(ownerA))).GetProperty("id").GetString();

        Assert.Empty(Items(await ListAsync(ownerB)));
        Assert.Equal(0, (await SummaryAsync(ownerB)).GetProperty("unread").GetInt32());
        var snooze = await PutAsync(ownerB, $"{Path}/{notificationId}/snooze", new { until = Api.Clock.GetUtcNow().AddHours(1) });
        Assert.Equal(HttpStatusCode.NotFound, snooze.StatusCode);
        var resolve = await ownerB.PostAsync($"{Path}/resolve", new { ids = new[] { notificationId } });
        Assert.Equal(0, (await resolve.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("resolved").GetInt32());
        (await ownerB.PostAsync($"{Path}/read", new { ids = new[] { notificationId } })).EnsureSuccessStatusCode();

        var still = Assert.Single(Items(await ListAsync(ownerA, "?view=open")));
        Assert.Equal(JsonValueKind.Null, still.GetProperty("readAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, still.GetProperty("snoozedUntil").ValueKind);
    }

    private async Task HandOffAsync(string workspace, Guid conversationId, string note)
    {
        await using var scope = Scope(workspace);
        await scope.ServiceProvider.GetRequiredService<IAiConversations>().HandOffAsync(conversationId, note, CancellationToken.None);
    }

    private AsyncServiceScope Scope(string workspace)
    {
        var scope = Api.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(Guid.Parse(workspace));
        return scope;
    }

    private static async Task<JsonElement> ListAsync(ApiClient client, string query = "") =>
        await client.Http.GetFromJsonAsync<JsonElement>($"{Path}{query}");

    private static async Task<JsonElement> SummaryAsync(ApiClient client) =>
        await client.Http.GetFromJsonAsync<JsonElement>($"{Path}/summary");

    private static List<JsonElement> Items(JsonElement page) => page.GetProperty("items").EnumerateArray().ToList();

    private static async Task<HttpResponseMessage> PutAsync(ApiClient client, string path, object body)
    {
        await client.RefreshCsrfAsync();
        return await client.Http.PutAsJsonAsync(path, body);
    }
}
