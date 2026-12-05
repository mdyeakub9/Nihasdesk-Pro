using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Api.Tests.Team;
using Nihasdesk.TestSupport;

namespace Nihasdesk.Api.Tests.Contacts;

/// <summary>
/// <c>/api/v1/leads</c> (Issue #157 PR 2): every member lists and works leads, filters and pages are
/// allow-listed, each change goes on the timeline, and another workspace's leads are not there (SEC-06, SEC-21).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class LeadListTests(AuthFixture fixture)
{
    private NihasdeskApiFactory Api => fixture.Api;

    [Fact]
    public async Task Leads_are_listed_by_last_activity_filtered_paged_and_counted()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var me = Guid.Parse(await TeamTests.UserIdAsync(owner));

        var giulia = await LeadAsync(inbox, owner, workspace, "lead-a", "Giulia Rossi");
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var marco = await LeadAsync(inbox, owner, workspace, "lead-b", "Marco 100%");
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var sara = await LeadAsync(inbox, owner, workspace, "lead-c", "Sara Bianchi");

        // A new message moves Giulia to the top.
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        await inbox.ReceiveAsync(workspace, "lead-a", "Ci sono ancora?");
        Assert.Equal([giulia, sara, marco], await IdsAsync(owner, ""));
        Assert.Equal([sara, marco, giulia], await IdsAsync(owner, "?sort=newest"));

        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"/api/v1/leads/{giulia}/status", new { status = "hot" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"/api/v1/leads/{marco}/status", new { status = "lost", lostReason = "no_reply" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"/api/v1/leads/{sara}/owner", new { userId = me })).StatusCode);
        var due = Api.Clock.GetUtcNow().AddHours(2);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"/api/v1/leads/{sara}/follow-up", new { at = due, note = "Richiamare" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"/api/v1/leads/{giulia}/follow-up", new { at = due.AddDays(3) })).StatusCode);

        Assert.Equal([giulia], await IdsAsync(owner, "?status=hot"));
        Assert.Equal([giulia, marco], await IdsAsync(owner, "?status=hot,lost"));
        Assert.Equal([sara], await IdsAsync(owner, "?owner=me"));
        Assert.Equal([sara], await IdsAsync(owner, $"?owner={me}"));
        Assert.Equal([giulia, marco], await IdsAsync(owner, "?owner=unassigned"));
        Assert.Equal([sara, giulia], await IdsAsync(owner, "?sort=follow_up"));
        Assert.Equal([sara], await IdsAsync(owner, $"?followUpBefore={Uri.EscapeDataString(due.AddHours(1).ToString("O"))}"));
        Assert.Equal([giulia, sara, marco], await IdsAsync(owner, "?channel=website"));
        Assert.Empty(await IdsAsync(owner, "?channel=whatsapp"));

        // Search matches name, phone and email; the user's % is matched literally (SEC-01).
        Assert.Equal([sara], await IdsAsync(owner, "?q=bianchi"));
        Assert.Equal([marco], await IdsAsync(owner, "?q=100%25"));
        Assert.Empty(await IdsAsync(owner, "?q=%25%25"));

        // Pages of one follow the same order with no repeats.
        var seen = new List<Guid>();
        string? cursor = null;
        do
        {
            var page = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads?limit=1{(cursor is null ? "" : $"&cursor={Uri.EscapeDataString(cursor)}")}");
            seen.AddRange(page.GetProperty("items").EnumerateArray().Select(i => Guid.Parse(i.GetProperty("id").GetString()!)));
            cursor = page.GetProperty("nextCursor").GetString();
        }
        while (cursor is not null);
        Assert.Equal([giulia, sara, marco], seen);

        var lead = (await owner.Http.GetFromJsonAsync<JsonElement>("/api/v1/leads?status=new")).GetProperty("items").EnumerateArray().Single();
        Assert.Equal("Richiamare", lead.GetProperty("followUpNote").GetString());
        Assert.Equal(me.ToString(), lead.GetProperty("ownerId").GetString());
        Assert.Equal("website", lead.GetProperty("sourceChannel").GetString());
        Assert.Equal(["website"], lead.GetProperty("channels").EnumerateArray().Select(c => c.GetString()));

        var counts = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads/counts?followUpBefore={Uri.EscapeDataString(due.AddHours(1).ToString("O"))}");
        var byStatus = counts.GetProperty("byStatus");
        Assert.Equal(1, byStatus.GetProperty("new").GetInt32());
        Assert.Equal(1, byStatus.GetProperty("hot").GetInt32());
        Assert.Equal(1, byStatus.GetProperty("lost").GetInt32());
        Assert.Equal(0, byStatus.GetProperty("customer").GetInt32());
        Assert.Equal(1, counts.GetProperty("unassigned").GetInt32()); // Giulia; lost Marco is not a sale to win.
        Assert.Equal(1, counts.GetProperty("mine").GetInt32());
        Assert.Equal(1, counts.GetProperty("followUpsDue").GetInt32());

        foreach (var bad in new[] { "?status=maybe", "?status=HOT", "?owner=someone", "?sort=name", "?limit=0", "?limit=101", "?cursor=nope", "?channel=fax" })
        {
            var response = await owner.Http.GetAsync($"/api/v1/leads{bad}");
            Assert.True(response.StatusCode == HttpStatusCode.BadRequest, $"{bad} → {response.StatusCode}");
        }
    }

    [Fact]
    public async Task The_detail_shows_the_timeline_of_status_owner_and_follow_up_and_the_contacts_conversations()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, memberId) = await new TeamTests(fixture).JoinAsync(owner, "member");
        var id = await LeadAsync(inbox, owner, workspace, "lead-d", "Luca");

        // A plain member works leads too (owner decision 1).
        await member.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(member, $"/api/v1/leads/{id}/status", new { status = "warm" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(member, $"/api/v1/leads/{id}/owner", new { userId = memberId })).StatusCode);
        var at = new DateTimeOffset(2027, 1, 15, 9, 30, 0, TimeSpan.FromHours(1));
        var set = await PutAsync(member, $"/api/v1/leads/{id}/follow-up", new { at, note = "  Preventivo  " });
        Assert.Equal(HttpStatusCode.OK, set.StatusCode);
        var detail = await set.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(at.ToUniversalTime(), detail.GetProperty("lead").GetProperty("followUpAt").GetDateTimeOffset());
        Assert.Equal("Preventivo", detail.GetProperty("lead").GetProperty("followUpNote").GetString());

        // Clearing the follow-up drops its note; the same owner again changes nothing.
        detail = await (await PutAsync(member, $"/api/v1/leads/{id}/follow-up", new { at = (DateTimeOffset?)null })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, detail.GetProperty("lead").GetProperty("followUpNote").ValueKind);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(member, $"/api/v1/leads/{id}/owner", new { userId = memberId })).StatusCode);

        detail = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads/{id}");
        var timeline = detail.GetProperty("timeline").EnumerateArray()
            .Select(e => $"{e.GetProperty("kind").GetString()}:{e.GetProperty("from").GetString()}→{e.GetProperty("to").GetString()}")
            .Reverse()
            .ToList();
        Assert.Equal(
            ["status_changed:new→warm", $"owner_changed:→{memberId}", "follow_up_changed:→2027-01-15T08:30:00.0000000+00:00", "follow_up_changed:2027-01-15T08:30:00.0000000+00:00→"],
            timeline);
        Assert.All(detail.GetProperty("timeline").EnumerateArray(), e => Assert.Equal(memberId, e.GetProperty("userId").GetString()));

        // Only team members can own a lead; bad values are refused (SEC-21).
        var stranger = await PutAsync(owner, $"/api/v1/leads/{id}/owner", new { userId = Guid.NewGuid() });
        Assert.Equal(HttpStatusCode.BadRequest, stranger.StatusCode);
        Assert.Equal("lead.owner_not_member", await AuthFlowTests.CodeOf(stranger));
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"/api/v1/leads/{id}/status", new { status = "hot", lostReason = "price" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"/api/v1/leads/{id}/status", new { status = "won" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"/api/v1/leads/{id}/follow-up", new { note = "no time" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(owner, $"/api/v1/leads/{id}/follow-up", new { at, note = new string('x', 501) })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await owner.Http.GetAsync($"/api/v1/leads/{Guid.NewGuid()}")).StatusCode);

        // The lead drawer lists this contact's conversations.
        await inbox.ReceiveAsync(workspace, "lead-other", "Altro cliente");
        var conversations = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/conversations?contactId={id}");
        Assert.Single(conversations.GetProperty("items").EnumerateArray());
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.Http.GetAsync("/api/v1/conversations?contactId=nope")).StatusCode);
    }

    [Fact]
    public async Task Bulk_changes_reach_only_this_workspaces_leads()
    {
        var inbox = new InboxTests(fixture);
        var (ownerA, workspaceA) = await inbox.OwnerAsync("Almanaam");
        var (ownerB, workspaceB) = await inbox.OwnerAsync("Bottega Blu");
        var a1 = await LeadAsync(inbox, ownerA, workspaceA, "bulk-1", "Uno");
        var a2 = await LeadAsync(inbox, ownerA, workspaceA, "bulk-2", "Due");
        var b1 = await LeadAsync(inbox, ownerB, workspaceB, "bulk-3", "Tre");

        var response = await ownerA.PostAsync("/api/v1/leads/bulk", new { contactIds = new[] { a1, a2, b1 }, action = "status", status = "warm" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, result.GetProperty("found").GetInt32());
        Assert.Equal(2, result.GetProperty("changed").GetInt32());
        Assert.Equal("new", (await ownerB.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads/{b1}")).GetProperty("lead").GetProperty("status").GetString());

        var meA = await TeamTests.UserIdAsync(ownerA);
        result = await (await ownerA.PostAsync("/api/v1/leads/bulk", new { contactIds = new[] { a1, a2 }, action = "owner", userId = meA }))
            .Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, result.GetProperty("changed").GetInt32());

        // A's owner is no member of B; B's leads are invisible to A's list and detail.
        var foreign = await ownerB.PostAsync("/api/v1/leads/bulk", new { contactIds = new[] { b1 }, action = "owner", userId = meA });
        Assert.Equal("lead.owner_not_member", await AuthFlowTests.CodeOf(foreign));
        Assert.DoesNotContain(b1, await IdsAsync(ownerA, ""));
        Assert.Equal(HttpStatusCode.NotFound, (await ownerA.Http.GetAsync($"/api/v1/leads/{b1}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await PutAsync(ownerA, $"/api/v1/leads/{b1}/status", new { status = "spam" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await PutAsync(ownerA, $"/api/v1/leads/{b1}/follow-up", new { at = Api.Clock.GetUtcNow().AddDays(1) })).StatusCode);

        foreach (var bad in new object[]
        {
            new { contactIds = Array.Empty<Guid>(), action = "status", status = "warm" },
            new { contactIds = Enumerable.Range(0, 101).Select(_ => Guid.NewGuid()).ToArray(), action = "status", status = "warm" },
            new { contactIds = new[] { a1 }, action = "delete" },
            new { contactIds = new[] { a1 }, action = "status" },
            new { contactIds = new[] { a1 }, action = "add_tag" },
        })
        {
            var refused = await ownerA.PostAsync("/api/v1/leads/bulk", bad);
            Assert.True(refused.StatusCode == HttpStatusCode.BadRequest, $"{JsonSerializer.Serialize(bad)} → {refused.StatusCode}");
        }
    }

    /// <summary>A customer writes once; returns their contact (= lead) ID.</summary>
    internal static async Task<Guid> LeadAsync(InboxTests inbox, ApiClient owner, string workspace, string from, string name)
    {
        var conversation = (await inbox.ReceiveAsync(workspace, from, "Ciao", name: name)).ConversationId;
        var detail = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/conversations/{conversation}");
        return Guid.Parse(detail.GetProperty("contact").GetProperty("id").GetString()!);
    }

    internal static async Task<List<Guid>> IdsAsync(ApiClient client, string query) =>
        [.. (await client.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads{query}")).GetProperty("items").EnumerateArray()
            .Select(i => Guid.Parse(i.GetProperty("id").GetString()!))];

    internal static async Task<HttpResponseMessage> PutAsync(ApiClient client, string path, object body)
    {
        await client.RefreshCsrfAsync();
        return await client.Http.PutAsJsonAsync(path, body);
    }
}
