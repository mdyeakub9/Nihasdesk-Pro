using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Commerce;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Api.Tests.Team;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Inbox.Contracts;
using Nihasdesk.TestSupport;

namespace Nihasdesk.Api.Tests.Contacts;

/// <summary>
/// Duplicate suggestions and merging contacts (ADR 0035): Owner and Admin only, everything of the merged
/// contact moves to the kept one across modules, same-channel merges are refused, dismissed pairs stay
/// hidden, and another workspace's contacts are never found (SEC-06, SEC-10, SEC-21, SEC-47).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class ContactMergeTests(AuthFixture fixture)
{
    private NihasdeskApiFactory Api => fixture.Api;

    [Fact]
    public async Task A_merge_moves_conversations_orders_lead_and_tags_and_deletes_the_other_contact()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var team = new TeamTests(fixture);
        var (member, _) = await team.JoinAsync(owner, "member");
        var (admin, _) = await team.JoinAsync(owner, "admin");
        var me = Guid.Parse(await TeamTests.UserIdAsync(owner));

        var web = await ChatAsync(owner, workspace, "website", "merge-web", "Giulia Rossi");
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var fb = await ChatAsync(owner, workspace, "messenger", "merge-fb", "Giulia R.");
        await PutAsync(owner, $"/api/v1/contacts/{web.Contact}", new { name = "Giulia Rossi", phone = "+39 333 123 4567", notes = "Taglia M" });
        await PutAsync(owner, $"/api/v1/contacts/{fb.Contact}", new { name = "Giulia R.", phone = "333-1234567", email = "Giulia@Example.it", notes = "Preferisce nero" });

        // Same last 9 digits of the phone: suggested, the older contact to keep. Members don't see it.
        var pair = (await owner.Http.GetFromJsonAsync<JsonElement>("/api/v1/customers/duplicates")).GetProperty("items").EnumerateArray().Single();
        Assert.Equal(web.Contact.ToString(), pair.GetProperty("keep").GetProperty("id").GetString());
        Assert.Equal(fb.Contact.ToString(), pair.GetProperty("merge").GetProperty("id").GetString());
        Assert.Equal(["phone"], pair.GetProperty("matches").EnumerateArray().Select(m => m.GetString()));
        Assert.Equal(HttpStatusCode.Forbidden, (await member.Http.GetAsync("/api/v1/customers/duplicates")).StatusCode);

        // The Messenger contact is hot, tagged and has bought; the website one has an owner.
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"/api/v1/leads/{web.Contact}/owner", new { userId = me })).StatusCode);
        var tag = await (await PostAsync(owner, "/api/v1/tags", new { name = "VIP" })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(owner, $"/api/v1/leads/{fb.Contact}/tags", new { tagIds = new[] { tag.GetProperty("id").GetString() } })).StatusCode);
        var bag = await OrdersTests.ProductAsync(owner, "Borsa nera", 8900, stock: 5);
        var zone = await OrdersTests.ZoneAsync(owner, price: 700);
        Assert.Equal(HttpStatusCode.Created, (await PostAsync(owner, "/api/v1/orders", OrdersTests.Order(zone, (bag, 1), fb.Conversation))).StatusCode);

        Assert.Equal(HttpStatusCode.Forbidden, (await PostAsync(member, $"/api/v1/customers/{web.Contact}/merge", new { mergeId = fb.Contact })).StatusCode);
        var merged = await PostAsync(admin, $"/api/v1/customers/{web.Contact}/merge", new { mergeId = fb.Contact });
        Assert.Equal(HttpStatusCode.OK, merged.StatusCode);
        var kept = await merged.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Giulia Rossi", kept.GetProperty("name").GetString());
        Assert.Equal("+39 333 123 4567", kept.GetProperty("phone").GetString());
        Assert.Equal("Giulia@Example.it", kept.GetProperty("email").GetString());
        Assert.Equal("customer", kept.GetProperty("leadStatus").GetString());
        Assert.Equal(1, kept.GetProperty("ordersCount").GetInt32());
        Assert.Equal(9600, kept.GetProperty("totalSpent").GetInt64());
        Assert.Equal(["messenger", "website"], kept.GetProperty("channels").EnumerateArray().Select(c => c.GetString()));
        Assert.Equal(["VIP"], kept.GetProperty("tags").EnumerateArray().Select(t => t.GetProperty("name").GetString()));

        Assert.Equal(HttpStatusCode.NotFound, (await owner.Http.GetAsync($"/api/v1/customers/{fb.Contact}")).StatusCode);
        var lead = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads/{web.Contact}");
        Assert.Equal(me.ToString(), lead.GetProperty("lead").GetProperty("ownerId").GetString());
        Assert.Equal("Taglia M\n\nPreferisce nero", lead.GetProperty("notes").GetString());
        var kinds = lead.GetProperty("timeline").EnumerateArray().Select(e => e.GetProperty("kind").GetString()).ToList();
        Assert.Contains("merged", kinds);
        Assert.Equal(2, kinds.Take(2).Count(k => k is "merged" or "status_changed")); // new → customer, from the merged contact.
        Assert.Contains("tag_added", kinds); // The Messenger contact's own history came along.

        var conversations = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/conversations?contactId={web.Contact}");
        Assert.Equal(2, conversations.GetProperty("items").GetArrayLength());
        var orders = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/orders?contactId={web.Contact}");
        Assert.Single(orders.GetProperty("items").EnumerateArray());

        // A new Messenger message lands on the kept contact.
        await ChatAsync(owner, workspace, "messenger", "merge-fb", "Giulia R.");
        Assert.Equal(2, (await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/conversations?contactId={web.Contact}")).GetProperty("items").GetArrayLength());

        Assert.Empty((await owner.Http.GetFromJsonAsync<JsonElement>("/api/v1/customers/duplicates")).GetProperty("items").EnumerateArray());
        var adminId = Guid.Parse(await TeamTests.UserIdAsync(admin));
        Assert.Contains("contact.merged", (await fixture.AuditFor(adminId)).Select(a => a.Action));
    }

    [Fact]
    public async Task Same_channel_self_and_other_workspace_merges_are_refused()
    {
        var inbox = new InboxTests(fixture);
        var (ownerA, workspaceA) = await inbox.OwnerAsync("Almanaam");
        var (ownerB, workspaceB) = await inbox.OwnerAsync("Bottega Blu");
        var first = await ChatAsync(ownerA, workspaceA, "website", "refuse-1", "Uno");
        var second = await ChatAsync(ownerA, workspaceA, "website", "refuse-2", "Due");
        var foreign = await ChatAsync(ownerB, workspaceB, "messenger", "refuse-3", "Tre");

        var clash = await PostAsync(ownerA, $"/api/v1/customers/{first.Contact}/merge", new { mergeId = second.Contact });
        Assert.Equal(HttpStatusCode.Conflict, clash.StatusCode);
        Assert.Equal("customer.merge_same_channel", await AuthFlowTests.CodeOf(clash));
        Assert.Equal(HttpStatusCode.OK, (await ownerA.Http.GetAsync($"/api/v1/customers/{second.Contact}")).StatusCode);

        var self = await PostAsync(ownerA, $"/api/v1/customers/{first.Contact}/merge", new { mergeId = first.Contact });
        Assert.Equal(HttpStatusCode.BadRequest, self.StatusCode);
        Assert.Equal("customer.merge_same", await AuthFlowTests.CodeOf(self));
        Assert.Equal(HttpStatusCode.BadRequest, (await PostAsync(ownerA, $"/api/v1/customers/{first.Contact}/merge", new { })).StatusCode);

        // Another workspace's contact is not found, either way round (SEC-06).
        Assert.Equal(HttpStatusCode.NotFound, (await PostAsync(ownerA, $"/api/v1/customers/{first.Contact}/merge", new { mergeId = foreign.Contact })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await PostAsync(ownerB, $"/api/v1/customers/{foreign.Contact}/merge", new { mergeId = first.Contact })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await ownerB.Http.GetAsync($"/api/v1/customers/{foreign.Contact}")).StatusCode);
    }

    [Fact]
    public async Task A_dismissed_pair_is_not_suggested_again_and_other_workspaces_are_never_mixed()
    {
        var inbox = new InboxTests(fixture);
        var (ownerA, workspaceA) = await inbox.OwnerAsync("Almanaam");
        var (ownerB, workspaceB) = await inbox.OwnerAsync("Bottega Blu");
        var (member, _) = await new TeamTests(fixture).JoinAsync(ownerA, "member");
        var a1 = await ChatAsync(ownerA, workspaceA, "website", "dismiss-1", "Anna");
        var a2 = await ChatAsync(ownerA, workspaceA, "messenger", "dismiss-2", "Anna B");
        var b1 = await ChatAsync(ownerB, workspaceB, "website", "dismiss-3", "Anna C");
        foreach (var (owner, id) in new[] { (ownerA, a1.Contact), (ownerA, a2.Contact), (ownerB, b1.Contact) })
        {
            await PutAsync(owner, $"/api/v1/contacts/{id}", new { email = "anna@example.it" });
        }

        var pairs = (await ownerA.Http.GetFromJsonAsync<JsonElement>("/api/v1/customers/duplicates")).GetProperty("items").EnumerateArray().ToList();
        var pair = Assert.Single(pairs);
        Assert.Equal(["email"], pair.GetProperty("matches").EnumerateArray().Select(m => m.GetString()));
        Assert.Empty((await ownerB.Http.GetFromJsonAsync<JsonElement>("/api/v1/customers/duplicates")).GetProperty("items").EnumerateArray());

        Assert.Equal(HttpStatusCode.Forbidden, (await PostAsync(member, "/api/v1/customers/duplicates/dismiss", new { contactIds = new[] { a1.Contact, a2.Contact } })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await PostAsync(ownerA, "/api/v1/customers/duplicates/dismiss", new { contactIds = new[] { a1.Contact, b1.Contact } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PostAsync(ownerA, "/api/v1/customers/duplicates/dismiss", new { contactIds = new[] { a1.Contact, a1.Contact } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await PostAsync(ownerA, "/api/v1/customers/duplicates/dismiss", new { contactIds = new[] { a1.Contact } })).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await PostAsync(ownerA, "/api/v1/customers/duplicates/dismiss", new { contactIds = new[] { a2.Contact, a1.Contact } })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await PostAsync(ownerA, "/api/v1/customers/duplicates/dismiss", new { contactIds = new[] { a1.Contact, a2.Contact } })).StatusCode);
        Assert.Empty((await ownerA.Http.GetFromJsonAsync<JsonElement>("/api/v1/customers/duplicates")).GetProperty("items").EnumerateArray());

        // Dismissing never blocks a manual merge.
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(ownerA, $"/api/v1/customers/{a1.Contact}/merge", new { mergeId = a2.Contact })).StatusCode);
    }

    private sealed record Chat(Guid Conversation, Guid Contact);

    private async Task<Chat> ChatAsync(ApiClient owner, string workspace, string channel, string from, string name)
    {
        Guid conversation;
        await using (var scope = Api.Services.CreateAsyncScope())
        {
            scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(Guid.Parse(workspace));
            var ingest = scope.ServiceProvider.GetRequiredService<IInboxIngest>();
            conversation = (await ingest.ReceiveAsync(new InboundMessage(channel, from, name, "Ciao", null, Api.Clock.GetUtcNow()), CancellationToken.None)).ConversationId;
        }

        var detail = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/conversations/{conversation}");
        return new Chat(conversation, Guid.Parse(detail.GetProperty("contact").GetProperty("id").GetString()!));
    }

    private static Task<HttpResponseMessage> PutAsync(ApiClient client, string path, object body) => LeadListTests.PutAsync(client, path, body);

    private static async Task<HttpResponseMessage> PostAsync(ApiClient client, string path, object body)
    {
        await client.RefreshCsrfAsync();
        return await client.Http.PostAsJsonAsync(path, body);
    }
}
