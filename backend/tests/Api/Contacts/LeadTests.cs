using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Commerce;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Commerce.Contracts;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.TestSupport;
using Npgsql;

namespace Nihasdesk.Api.Tests.Contacts;

/// <summary>
/// The lead lives on the contact (ADR 0034): the team sets it from the inbox, orders move it by code rules,
/// every change goes on the timeline, and another workspace can't read or move it (SEC-06, SEC-11, SEC-21).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class LeadTests(AuthFixture fixture)
{
    private NihasdeskApiFactory Api => fixture.Api;

    [Fact]
    public async Task The_team_sets_the_contacts_lead_with_a_lost_reason_and_each_change_is_on_the_timeline()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var id = (await inbox.ReceiveAsync(workspace, "visitor-l1", "Quanto costa?")).ConversationId;
        var detail = await DetailAsync(owner, id);
        Assert.Equal("new", detail.GetProperty("conversation").GetProperty("leadStatus").GetString());

        Assert.Equal(HttpStatusCode.OK, (await PatchAsync(owner, id, new { leadStatus = "warm" })).StatusCode);
        var list = await owner.Http.GetFromJsonAsync<JsonElement>("/api/v1/conversations");
        Assert.Equal("warm", list.GetProperty("items").EnumerateArray().Single(c => c.GetProperty("id").GetString() == id.ToString()).GetProperty("leadStatus").GetString());

        Assert.Equal(HttpStatusCode.OK, (await PatchAsync(owner, id, new { leadStatus = "lost", lostReason = "price" })).StatusCode);
        detail = await DetailAsync(owner, id);
        Assert.Equal("lost", detail.GetProperty("conversation").GetProperty("leadStatus").GetString());
        var lead = detail.GetProperty("lead");
        Assert.Equal("price", lead.GetProperty("lostReason").GetString());
        Assert.Equal(JsonValueKind.Null, lead.GetProperty("reason").ValueKind);
        Assert.NotEqual(JsonValueKind.Null, lead.GetProperty("statusChangedAt").ValueKind);

        // The same status again changes nothing; leaving lost drops the lost reason.
        Assert.Equal(HttpStatusCode.OK, (await PatchAsync(owner, id, new { leadStatus = "lost", lostReason = "price" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PatchAsync(owner, id, new { leadStatus = "hot" })).StatusCode);
        lead = (await DetailAsync(owner, id)).GetProperty("lead");
        Assert.Equal(JsonValueKind.Null, lead.GetProperty("lostReason").ValueKind);

        var contactId = ContactIdOf(detail);
        Assert.Equal(
            ["new→warm", "warm→lost:price", "lost→hot"],
            await TimelineAsync(workspace, contactId));

        // Unknown values and a lost reason without "lost" are refused (SEC-21).
        foreach (var bad in new object[]
        {
            new { leadStatus = "maybe" },
            new { leadStatus = "HOT" },
            new { leadStatus = "lost", lostReason = "too_far" },
            new { leadStatus = "hot", lostReason = "price" },
            new { lostReason = "price" },
        })
        {
            var response = await PatchAsync(owner, id, bad);
            Assert.True(response.StatusCode == HttpStatusCode.BadRequest, $"{JsonSerializer.Serialize(bad)} → {response.StatusCode}");
        }
    }

    [Fact]
    public async Task An_order_request_makes_a_new_lead_hot_and_approving_it_makes_a_customer()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var bag = await OrdersTests.ProductAsync(owner, "Borsa nera", 8900, stock: 5);
        var zone = await OrdersTests.ZoneAsync(owner, price: 700);
        var id = (await inbox.ReceiveAsync(workspace, "visitor-l2", "La prendo")).ConversationId;

        var order = await RequestAsync(workspace, id, bag, zone);
        var detail = await DetailAsync(owner, id);
        Assert.Equal("hot", detail.GetProperty("conversation").GetProperty("leadStatus").GetString());
        var lead = detail.GetProperty("lead");
        Assert.Equal("order_requested", lead.GetProperty("reason").GetString());
        Assert.Equal(order.ToString(), lead.GetProperty("reasonOrderId").GetString());

        await owner.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.OK, (await owner.Http.PostAsJsonAsync($"/api/v1/orders/{order}/approve", new { })).StatusCode);
        detail = await DetailAsync(owner, id);
        Assert.Equal("customer", detail.GetProperty("conversation").GetProperty("leadStatus").GetString());
        Assert.Equal("order_confirmed", detail.GetProperty("lead").GetProperty("reason").GetString());

        Assert.Equal(["new→hot:order_requested", "hot→customer:order_confirmed"], await TimelineAsync(workspace, ContactIdOf(detail)));
    }

    [Fact]
    public async Task A_request_never_moves_a_status_the_team_set_but_a_confirmed_team_order_makes_a_customer()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var bag = await OrdersTests.ProductAsync(owner, "Borsa rossa", 5000, stock: 5);
        var zone = await OrdersTests.ZoneAsync(owner, price: 700);
        var id = (await inbox.ReceiveAsync(workspace, "visitor-l3", "Info")).ConversationId;

        Assert.Equal(HttpStatusCode.OK, (await PatchAsync(owner, id, new { leadStatus = "support" })).StatusCode);
        await RequestAsync(workspace, id, bag, zone);
        Assert.Equal("support", (await DetailAsync(owner, id)).GetProperty("conversation").GetProperty("leadStatus").GetString());

        // A person confirming an order decides it: the contact is a customer.
        await owner.RefreshCsrfAsync();
        var created = await owner.Http.PostAsJsonAsync("/api/v1/orders", OrdersTests.Order(zone, (bag, 1), id));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var detail = await DetailAsync(owner, id);
        Assert.Equal("customer", detail.GetProperty("conversation").GetProperty("leadStatus").GetString());
        Assert.Equal("order_confirmed", detail.GetProperty("lead").GetProperty("reason").GetString());
    }

    [Fact]
    public async Task Another_workspace_can_neither_read_nor_move_a_lead_and_its_timeline_rows_are_hidden()
    {
        var inbox = new InboxTests(fixture);
        var (ownerA, workspaceA) = await inbox.OwnerAsync("Almanaam");
        var (ownerB, workspaceB) = await inbox.OwnerAsync("Bottega Blu");
        var id = (await inbox.ReceiveAsync(workspaceA, "visitor-l4", "Ciao")).ConversationId;
        Assert.Equal(HttpStatusCode.OK, (await PatchAsync(ownerA, id, new { leadStatus = "warm" })).StatusCode);
        var contactId = ContactIdOf(await DetailAsync(ownerA, id));

        Assert.Equal(HttpStatusCode.NotFound, (await PatchAsync(ownerB, id, new { leadStatus = "spam" })).StatusCode);

        // Through the contract in B's scope: A's contact is not there (CLAUDE.md rule 1).
        await using (var scope = Scope(workspaceB))
        {
            var leads = scope.ServiceProvider.GetRequiredService<IContactLead>();
            Assert.Empty(await leads.GetAsync([contactId], CancellationToken.None));
            Assert.False(await leads.SetByTeamAsync(contactId, LeadStatuses.Spam, null, Guid.NewGuid(), CancellationToken.None));
            await leads.OrderConfirmedAsync(contactId, Guid.NewGuid(), Guid.NewGuid(), Api.Clock.GetUtcNow(), CancellationToken.None);
            await scope.ServiceProvider.GetRequiredService<IContactInterest>()
                .RecordAsync(contactId, Guid.NewGuid(), InterestAction.Buy, Api.Clock.GetUtcNow(), CancellationToken.None);
        }

        Assert.Equal("warm", (await DetailAsync(ownerA, id)).GetProperty("conversation").GetProperty("leadStatus").GetString());
        Assert.Equal(["new→warm"], await TimelineAsync(workspaceA, contactId));

        // Row-level security: B's connection sees none of A's timeline and can't write to it (SEC-11).
        await using var connection = await ConnectionAsync(workspaceB);
        await using (var count = new NpgsqlCommand("SELECT count(*) FROM contacts.lead_events WHERE contact_id = @c", connection))
        {
            count.Parameters.AddWithValue("c", contactId);
            Assert.Equal(0L, await count.ExecuteScalarAsync());
        }

        await using var insert = new NpgsqlCommand(
            """
            INSERT INTO contacts.lead_events (id, tenant_id, contact_id, kind, at, created_at, updated_at)
            VALUES (@id, @a, @c, 'status_changed', now(), now(), now())
            """,
            connection);
        insert.Parameters.AddWithValue("id", Guid.CreateVersion7());
        insert.Parameters.AddWithValue("a", Guid.Parse(workspaceA));
        insert.Parameters.AddWithValue("c", contactId);
        var error = await Assert.ThrowsAsync<PostgresException>(() => insert.ExecuteNonQueryAsync());
        Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
    }

    private async Task<Guid> RequestAsync(string workspace, Guid conversation, OrdersTests.CreatedProduct product, string zone)
    {
        await using var scope = Scope(workspace);
        var result = await scope.ServiceProvider.GetRequiredService<IOrderRequests>().CreateAsync(
            conversation, [new OrderRequestLine(Guid.Parse(product.Id), Guid.Parse(product.VariantId), 1)], OrdersTests.Details(zone), CancellationToken.None);
        Assert.True(result.IsSuccess);
        return result.Value.OrderId;
    }

    /// <summary>The lead's timeline as "from→to[:reason]", oldest first, read in the workspace's own RLS scope.</summary>
    private async Task<List<string>> TimelineAsync(string workspace, Guid contactId)
    {
        await using var connection = await ConnectionAsync(workspace);
        await using var query = new NpgsqlCommand(
            "SELECT from_value, to_value, reason FROM contacts.lead_events WHERE contact_id = @c ORDER BY at, created_at", connection);
        query.Parameters.AddWithValue("c", contactId);
        var entries = new List<string>();
        await using var reader = await query.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            var entry = $"{reader.GetString(0)}→{reader.GetString(1)}";
            entries.Add(reader.IsDBNull(2) ? entry : $"{entry}:{reader.GetString(2)}");
        }

        return entries;
    }

    private async Task<NpgsqlConnection> ConnectionAsync(string workspace)
    {
        var connection = new NpgsqlConnection(fixture.Database.AppConnectionString);
        await connection.OpenAsync();
        await using var setTenant = new NpgsqlCommand("SELECT set_config('app.tenant_id', @t, false)", connection);
        setTenant.Parameters.AddWithValue("t", workspace);
        await setTenant.ExecuteNonQueryAsync();
        return connection;
    }

    private AsyncServiceScope Scope(string workspace)
    {
        var scope = Api.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(Guid.Parse(workspace));
        return scope;
    }

    private static Guid ContactIdOf(JsonElement detail) => Guid.Parse(detail.GetProperty("contact").GetProperty("id").GetString()!);

    private static async Task<JsonElement> DetailAsync(ApiClient client, Guid id) =>
        await client.Http.GetFromJsonAsync<JsonElement>($"/api/v1/conversations/{id}");

    private static async Task<HttpResponseMessage> PatchAsync(ApiClient client, Guid id, object body)
    {
        await client.RefreshCsrfAsync();
        return await client.Http.PatchAsJsonAsync($"/api/v1/conversations/{id}", body);
    }
}
