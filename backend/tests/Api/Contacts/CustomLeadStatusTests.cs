using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Commerce;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Api.Tests.Team;
using Nihasdesk.TestSupport;
using Npgsql;

namespace Nihasdesk.Api.Tests.Contacts;

/// <summary>
/// Custom lead statuses under the built-in groups (ADR 0037): Owner and Admin manage them, every member puts
/// them on leads, a custom status must match the lead's group and goes when the group changes, deleting one
/// sends its leads back to the group, and another workspace's are not there (SEC-06, SEC-10, SEC-11, SEC-21).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class CustomLeadStatusTests(AuthFixture fixture)
{
    [Fact]
    public async Task Owner_and_admin_manage_custom_statuses_and_members_only_read_them()
    {
        var inbox = new InboxTests(fixture);
        var (owner, _) = await inbox.OwnerAsync();
        var team = new TeamTests(fixture);
        var (member, _) = await team.JoinAsync(owner, "member");
        var (admin, _) = await team.JoinAsync(owner, "admin");

        Assert.Equal(HttpStatusCode.Forbidden, (await member.PostAsync("/api/v1/lead-statuses", new { name = "Paid", group = "hot", color = "green" })).StatusCode);

        var payment = await CreateAsync(owner, "  Payment   pending ", "hot", "amber");
        Assert.Equal("Payment pending", payment.GetProperty("name").GetString());
        Assert.Equal("hot", payment.GetProperty("group").GetString());
        Assert.Equal(0, payment.GetProperty("position").GetInt32());
        var returns = await CreateAsync(admin, "Return in progress", "support", "blue");
        Assert.Equal(1, returns.GetProperty("position").GetInt32());

        var duplicate = await owner.PostAsync("/api/v1/lead-statuses", new { name = "payment PENDING", group = "warm", color = "red" });
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        Assert.Equal("lead_status.exists", await AuthFlowTests.CodeOf(duplicate));
        foreach (var bad in new object[]
        {
            new { name = "", group = "hot", color = "red" },
            new { name = new string('x', 31), group = "hot", color = "red" },
            new { name = "a\nb", group = "hot", color = "red" },
            new { name = "X", group = "HOT", color = "red" },
            new { name = "X", group = "maybe", color = "red" },
            new { name = "X", group = "hot", color = "#ff0000" },
            new { name = "X", group = "hot" },
        })
        {
            var refused = await owner.PostAsync("/api/v1/lead-statuses", bad);
            Assert.True(refused.StatusCode == HttpStatusCode.BadRequest, $"{JsonSerializer.Serialize(bad)} → {refused.StatusCode}");
        }

        // Every member reads the list, in order.
        Assert.Equal(["Payment pending", "Return in progress"], Names(await ListAsync(member)));

        // Change name and colour; the group stays.
        var paymentId = IdOf(payment);
        var returnsId = IdOf(returns);
        Assert.Equal(HttpStatusCode.Forbidden, (await LeadListTests.PutAsync(member, $"/api/v1/lead-statuses/{paymentId}", new { name = "Paid", color = "green" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await LeadListTests.PutAsync(admin, $"/api/v1/lead-statuses/{paymentId}", new { name = "RETURN in progress", color = "green" })).StatusCode);
        var updated = await (await LeadListTests.PutAsync(admin, $"/api/v1/lead-statuses/{paymentId}", new { name = "Waiting for payment", color = "green" }))
            .Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("green", updated.GetProperty("color").GetString());
        Assert.Equal("hot", updated.GetProperty("group").GetString());

        // Reorder takes the whole list exactly once.
        Assert.Equal(HttpStatusCode.Forbidden, (await LeadListTests.PutAsync(member, "/api/v1/lead-statuses/order", new { ids = new[] { returnsId, paymentId } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await LeadListTests.PutAsync(owner, "/api/v1/lead-statuses/order", new { ids = new[] { returnsId } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await LeadListTests.PutAsync(owner, "/api/v1/lead-statuses/order", new { ids = new[] { returnsId, returnsId } })).StatusCode);
        var reordered = await LeadListTests.PutAsync(owner, "/api/v1/lead-statuses/order", new { ids = new[] { returnsId, paymentId } });
        Assert.Equal(HttpStatusCode.OK, reordered.StatusCode);
        Assert.Equal(["Return in progress", "Waiting for payment"], Names(await ListAsync(member)));

        await member.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await member.Http.DeleteAsync($"/api/v1/lead-statuses/{paymentId}")).StatusCode);
        await admin.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await admin.Http.DeleteAsync($"/api/v1/lead-statuses/{paymentId}")).StatusCode);
        Assert.Equal(["Return in progress"], Names(await ListAsync(owner)));
    }

    [Fact]
    public async Task A_member_puts_a_custom_status_of_the_same_group_on_a_lead_and_it_goes_with_the_group()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var team = new TeamTests(fixture);
        var (member, _) = await team.JoinAsync(owner, "member");
        var lead = await LeadListTests.LeadAsync(inbox, owner, workspace, "custom-1", "Anna");
        var other = await LeadListTests.LeadAsync(inbox, owner, workspace, "custom-2", "Paolo");
        var payment = IdOf(await CreateAsync(owner, "Payment pending", "hot", "amber"));
        var size = IdOf(await CreateAsync(owner, "Size confirmed", "hot", "blue"));
        var returns = IdOf(await CreateAsync(owner, "Return in progress", "support", "blue"));

        // A custom status of another group, or an unknown one, is refused.
        var mismatch = await LeadListTests.PutAsync(member, $"/api/v1/leads/{lead}/status", new { status = "warm", customStatusId = payment });
        Assert.Equal(HttpStatusCode.BadRequest, mismatch.StatusCode);
        Assert.Equal("lead_status.group_mismatch", await AuthFlowTests.CodeOf(mismatch));
        Assert.Equal(HttpStatusCode.NotFound, (await LeadListTests.PutAsync(member, $"/api/v1/leads/{lead}/status", new { status = "hot", customStatusId = Guid.NewGuid() })).StatusCode);

        // Group and custom status at once; then another custom status of the same group.
        var set = await LeadListTests.PutAsync(member, $"/api/v1/leads/{lead}/status", new { status = "hot", customStatusId = payment });
        Assert.Equal(HttpStatusCode.OK, set.StatusCode);
        var summary = (await set.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("lead");
        Assert.Equal("hot", summary.GetProperty("status").GetString());
        Assert.Equal(payment.ToString(), summary.GetProperty("customStatusId").GetString());
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(member, $"/api/v1/leads/{lead}/status", new { status = "hot", customStatusId = size })).StatusCode);

        // The list filters by it and the counts have it.
        Assert.Equal([lead], await LeadListTests.IdsAsync(owner, $"?customStatus={size}"));
        var counts = await owner.Http.GetFromJsonAsync<JsonElement>("/api/v1/leads/counts");
        Assert.Equal(1, counts.GetProperty("byCustomStatus").GetProperty(size.ToString()).GetInt32());

        // The same group without one clears it; another group clears it too.
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(member, $"/api/v1/leads/{lead}/status", new { status = "hot" })).StatusCode);
        Assert.Equal(JsonValueKind.Null, (await LeadAsync(owner, lead)).GetProperty("customStatusId").ValueKind);
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(member, $"/api/v1/leads/{lead}/status", new { status = "hot", customStatusId = payment })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(member, $"/api/v1/leads/{lead}/status", new { status = "warm" })).StatusCode);
        Assert.Equal(JsonValueKind.Null, (await LeadAsync(owner, lead)).GetProperty("customStatusId").ValueKind);

        // The timeline has the names, also after the status is renamed.
        await LeadListTests.PutAsync(owner, $"/api/v1/lead-statuses/{payment}", new { name = "Paid?", color = "red" });
        var timeline = (await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads/{lead}")).GetProperty("timeline").EnumerateArray()
            .Where(e => e.GetProperty("kind").GetString() == "custom_status_changed")
            .Select(e => $"{e.GetProperty("from").GetString()}→{e.GetProperty("to").GetString()}")
            .Reverse();
        Assert.Equal(["→Payment pending", "Payment pending→Size confirmed", "Size confirmed→", "→Payment pending", "Payment pending→"], timeline);

        // Bulk: group and custom status for both leads; mismatches refused.
        var bulkMismatch = await owner.PostAsync("/api/v1/leads/bulk", new { contactIds = new[] { lead, other }, action = "status", status = "hot", customStatusId = returns });
        Assert.Equal(HttpStatusCode.BadRequest, bulkMismatch.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsync("/api/v1/leads/bulk", new { contactIds = new[] { lead }, action = "owner", customStatusId = returns })).StatusCode);
        var bulk = await (await owner.PostAsync("/api/v1/leads/bulk", new { contactIds = new[] { lead, other }, action = "status", status = "support", customStatusId = returns }))
            .Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, bulk.GetProperty("changed").GetInt32());
        Assert.Equal([other, lead], (await LeadListTests.IdsAsync(owner, $"?customStatus={returns}")).OrderBy(id => id == lead));

        // The CSV names it.
        var csv = await owner.Http.GetStringAsync("/api/v1/leads/export.csv");
        Assert.Contains("Custom status", csv, StringComparison.Ordinal);
        Assert.Contains(",support,Return in progress,", csv, StringComparison.Ordinal);

        // Deleting it sends the leads back to their group.
        await owner.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await owner.Http.DeleteAsync($"/api/v1/lead-statuses/{returns}")).StatusCode);
        var back = await LeadAsync(owner, lead);
        Assert.Equal("support", back.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, back.GetProperty("customStatusId").ValueKind);
    }

    [Fact]
    public async Task A_confirmed_order_moves_the_group_and_clears_the_custom_status()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var bag = await OrdersTests.ProductAsync(owner, "Borsa blu", 5000, stock: 5);
        var zone = await OrdersTests.ZoneAsync(owner, price: 700);
        var conversation = (await inbox.ReceiveAsync(workspace, "custom-3", "Info")).ConversationId;
        var detail = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/conversations/{conversation}");
        var lead = Guid.Parse(detail.GetProperty("contact").GetProperty("id").GetString()!);
        var returns = IdOf(await CreateAsync(owner, "Return in progress", "support", "blue"));
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(owner, $"/api/v1/leads/{lead}/status", new { status = "support", customStatusId = returns })).StatusCode);

        await owner.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.Created, (await owner.Http.PostAsJsonAsync("/api/v1/orders", OrdersTests.Order(zone, (bag, 1), conversation))).StatusCode);
        var after = await LeadAsync(owner, lead);
        Assert.Equal("customer", after.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, after.GetProperty("customStatusId").ValueKind);
    }

    [Fact]
    public async Task Another_workspaces_custom_statuses_can_be_neither_seen_nor_used_and_rls_hides_their_rows()
    {
        var inbox = new InboxTests(fixture);
        var (ownerA, workspaceA) = await inbox.OwnerAsync("Almanaam");
        var (ownerB, workspaceB) = await inbox.OwnerAsync("Bottega Blu");
        var leadA = await LeadListTests.LeadAsync(inbox, ownerA, workspaceA, "custom-a", "Anna");
        var leadB = await LeadListTests.LeadAsync(inbox, ownerB, workspaceB, "custom-b", "Bruno");
        var statusA = IdOf(await CreateAsync(ownerA, "Payment pending", "hot", "amber"));
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(ownerA, $"/api/v1/leads/{leadA}/status", new { status = "hot", customStatusId = statusA })).StatusCode);

        // B may use the same name; A's status is not in B's list and can't be used, changed, reordered or deleted there.
        await CreateAsync(ownerB, "payment pending", "warm", "red");
        Assert.DoesNotContain(await ListAsync(ownerB), s => s.GetProperty("id").GetString() == statusA.ToString());
        Assert.Equal(HttpStatusCode.NotFound, (await LeadListTests.PutAsync(ownerB, $"/api/v1/leads/{leadB}/status", new { status = "hot", customStatusId = statusA })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ownerB.PostAsync("/api/v1/leads/bulk", new { contactIds = new[] { leadB }, action = "status", status = "hot", customStatusId = statusA })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await LeadListTests.PutAsync(ownerB, $"/api/v1/lead-statuses/{statusA}", new { name = "Mine", color = "red" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await LeadListTests.PutAsync(ownerB, "/api/v1/lead-statuses/order", new { ids = new[] { statusA } })).StatusCode);
        await ownerB.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await ownerB.Http.DeleteAsync($"/api/v1/lead-statuses/{statusA}")).StatusCode);
        Assert.Empty(await LeadListTests.IdsAsync(ownerB, $"?customStatus={statusA}"));
        Assert.Equal(statusA.ToString(), (await LeadAsync(ownerA, leadA)).GetProperty("customStatusId").GetString());

        // Row-level security: B's connection sees none of A's statuses and can't add one for A (SEC-11).
        await using var connection = new NpgsqlConnection(fixture.Database.AppConnectionString);
        await connection.OpenAsync();
        await using (var setTenant = new NpgsqlCommand("SELECT set_config('app.tenant_id', @t, false)", connection))
        {
            setTenant.Parameters.AddWithValue("t", workspaceB);
            await setTenant.ExecuteNonQueryAsync();
        }

        await using (var count = new NpgsqlCommand("SELECT count(*) FROM contacts.custom_lead_statuses WHERE tenant_id = @a", connection))
        {
            count.Parameters.AddWithValue("a", Guid.Parse(workspaceA));
            Assert.Equal(0L, await count.ExecuteScalarAsync());
        }

        await using var insert = new NpgsqlCommand(
            """
            INSERT INTO contacts.custom_lead_statuses (id, tenant_id, name, name_key, status_group, color, position, created_at, updated_at)
            VALUES (@id, @a, 'Sneaky', 'sneaky', 'hot', 'red', 9, now(), now())
            """,
            connection);
        insert.Parameters.AddWithValue("id", Guid.CreateVersion7());
        insert.Parameters.AddWithValue("a", Guid.Parse(workspaceA));
        var error = await Assert.ThrowsAsync<PostgresException>(() => insert.ExecuteNonQueryAsync());
        Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
    }

    private static async Task<JsonElement> CreateAsync(ApiClient client, string name, string group, string color)
    {
        var response = await client.PostAsync("/api/v1/lead-statuses", new { name, group, color });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static async Task<List<JsonElement>> ListAsync(ApiClient client) =>
        [.. (await client.Http.GetFromJsonAsync<JsonElement>("/api/v1/lead-statuses")).EnumerateArray()];

    private static async Task<JsonElement> LeadAsync(ApiClient client, Guid id) =>
        (await client.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads/{id}")).GetProperty("lead");

    private static Guid IdOf(JsonElement status) => Guid.Parse(status.GetProperty("id").GetString()!);

    private static List<string?> Names(List<JsonElement> statuses) => [.. statuses.Select(s => s.GetProperty("name").GetString())];
}
