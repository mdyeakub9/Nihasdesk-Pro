using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Commerce;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Api.Tests.Team;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Commerce.Contracts;
using Nihasdesk.TestSupport;

namespace Nihasdesk.Api.Tests.Contacts;

/// <summary>
/// <c>/api/v1/customers</c> (Issue #168): every member lists the people with their confirmed orders, totals
/// follow each confirmed order (never a pending request), filters are allow-listed, the CSV is for Owner and
/// Admin and audited, and another workspace's people are not there (SEC-06, SEC-10, SEC-21, SEC-23, SEC-47).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class CustomerListTests(AuthFixture fixture)
{
    private NihasdeskApiFactory Api => fixture.Api;

    [Fact]
    public async Task Confirmed_orders_make_customers_with_totals_tabs_sorts_and_counts()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (member, _) = await new TeamTests(fixture).JoinAsync(owner, "member");
        var bag = await OrdersTests.ProductAsync(owner, "Borsa nera", 8900, stock: 20);
        var zone = await OrdersTests.ZoneAsync(owner, price: 700);

        var giulia = await ChatAsync(inbox, owner, workspace, "cust-a", "Giulia Rossi");
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var marco = await ChatAsync(inbox, owner, workspace, "cust-b", "Marco Bianchi");
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var sara = await ChatAsync(inbox, owner, workspace, "cust-c", "Sara Verdi");

        // Giulia buys twice (9600 + 18500 cents), Marco once; Sara only asks.
        await OrderAsync(owner, zone, bag, 1, giulia.Conversation);
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        await OrderAsync(owner, zone, bag, 1, marco.Conversation);
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var beforeThird = Api.Clock.GetUtcNow();
        await OrderAsync(owner, zone, bag, 2, giulia.Conversation);

        // A pending AI request is no purchase yet.
        var request = await RequestAsync(workspace, sara.Conversation, bag, zone);
        Assert.Equal(0, (await GetAsync(owner, sara.Contact)).GetProperty("ordersCount").GetInt32());

        // A plain member sees the list too; the default tab is customers, newest order first.
        Assert.Equal([giulia.Contact, marco.Contact], await IdsAsync(member, ""));
        Assert.Equal([giulia.Contact], await IdsAsync(owner, "?tab=repeat"));
        Assert.Equal([sara.Contact, marco.Contact, giulia.Contact], await IdsAsync(owner, "?tab=all&sort=newest"));
        Assert.Equal([giulia.Contact, marco.Contact, sara.Contact], await IdsAsync(owner, "?tab=all&sort=total_spent"));
        Assert.Equal([giulia.Contact, marco.Contact, sara.Contact], await IdsAsync(owner, "?tab=all&sort=orders"));
        Assert.Equal([marco.Contact], await IdsAsync(owner, "?q=bianchi"));
        Assert.Equal([giulia.Contact, marco.Contact], await IdsAsync(owner, "?channel=website"));
        Assert.Empty(await IdsAsync(owner, "?channel=whatsapp"));

        var g = await GetAsync(owner, giulia.Contact);
        Assert.Equal(2, g.GetProperty("ordersCount").GetInt32());
        Assert.Equal(9600 + 18500, g.GetProperty("totalSpent").GetInt64());
        Assert.Equal("EUR", g.GetProperty("currency").GetString());
        Assert.InRange(g.GetProperty("lastOrderAt").GetDateTimeOffset(), beforeThird.AddMilliseconds(-1), Api.Clock.GetUtcNow());
        Assert.Equal("customer", g.GetProperty("leadStatus").GetString());
        Assert.Equal(["website"], g.GetProperty("channels").EnumerateArray().Select(c => c.GetString()));
        var s = await GetAsync(owner, sara.Contact);
        Assert.Equal(JsonValueKind.Null, s.GetProperty("currency").ValueKind);
        Assert.Equal(JsonValueKind.Null, s.GetProperty("lastOrderAt").ValueKind);

        // Approving the request counts it.
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        await owner.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.OK, (await owner.Http.PostAsJsonAsync($"/api/v1/orders/{request}/approve", new { })).StatusCode);
        Assert.Equal(1, (await GetAsync(owner, sara.Contact)).GetProperty("ordersCount").GetInt32());
        Assert.Equal(sara.Contact, (await IdsAsync(owner, ""))[0]);

        // The language filter matches without case.
        await LeadListTests.PutAsync(owner, $"/api/v1/contacts/{marco.Contact}", new { name = "Marco Bianchi", language = "IT" });
        Assert.Equal([marco.Contact], await IdsAsync(owner, "?language=it"));

        var counts = await owner.Http.GetFromJsonAsync<JsonElement>("/api/v1/customers/counts");
        Assert.Equal(3, counts.GetProperty("all").GetInt32());
        Assert.Equal(3, counts.GetProperty("customers").GetInt32());
        Assert.Equal(1, counts.GetProperty("repeat").GetInt32());

        // Pages of one follow the same order with no repeats, on a cents sort too.
        foreach (var sort in new[] { "total_spent", "last_order", "orders" })
        {
            var seen = new List<Guid>();
            string? cursor = null;
            do
            {
                var page = await owner.Http.GetFromJsonAsync<JsonElement>(
                    $"/api/v1/customers?sort={sort}&limit=1{(cursor is null ? "" : $"&cursor={Uri.EscapeDataString(cursor)}")}");
                seen.AddRange(page.GetProperty("items").EnumerateArray().Select(i => Guid.Parse(i.GetProperty("id").GetString()!)));
                cursor = page.GetProperty("nextCursor").GetString();
            }
            while (cursor is not null);
            Assert.Equal(await IdsAsync(owner, $"?sort={sort}"), seen);
        }

        foreach (var bad in new[] { "?tab=vip", "?sort=name", "?limit=0", "?limit=101", "?cursor=nope", "?channel=fax", "?language=it%25", "?q=" + new string('x', 101) })
        {
            var response = await owner.Http.GetAsync($"/api/v1/customers{bad}");
            Assert.True(response.StatusCode == HttpStatusCode.BadRequest, $"{bad} → {response.StatusCode}");
        }

        Assert.Equal(HttpStatusCode.NotFound, (await owner.Http.GetAsync($"/api/v1/customers/{Guid.NewGuid()}")).StatusCode);
    }

    [Fact]
    public async Task Another_workspace_sees_none_of_the_customers()
    {
        var inbox = new InboxTests(fixture);
        var (ownerA, workspaceA) = await inbox.OwnerAsync("Almanaam");
        var (ownerB, _) = await inbox.OwnerAsync("Bottega Blu");
        var bag = await OrdersTests.ProductAsync(ownerA, "Borsa rossa", 5000, stock: 5);
        var zone = await OrdersTests.ZoneAsync(ownerA, price: 700);
        var buyer = await ChatAsync(inbox, ownerA, workspaceA, "cust-x", "Lucia");
        await OrderAsync(ownerA, zone, bag, 1, buyer.Conversation);

        Assert.Equal([buyer.Contact], await IdsAsync(ownerA, ""));
        Assert.Empty(await IdsAsync(ownerB, "?tab=all"));
        Assert.Equal(HttpStatusCode.NotFound, (await ownerB.Http.GetAsync($"/api/v1/customers/{buyer.Contact}")).StatusCode);
        var counts = await ownerB.Http.GetFromJsonAsync<JsonElement>("/api/v1/customers/counts");
        Assert.Equal(0, counts.GetProperty("all").GetInt32());
        Assert.DoesNotContain("Lucia", Encoding.UTF8.GetString(await ownerB.Http.GetByteArrayAsync("/api/v1/customers/export.csv?tab=all")), StringComparison.Ordinal);

        using var anonymous = Api.CreateApiClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.Http.GetAsync("/api/v1/customers")).StatusCode);
    }

    [Fact]
    public async Task Owner_and_admin_export_safe_csv_and_it_is_audited()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var team = new TeamTests(fixture);
        var (member, _) = await team.JoinAsync(owner, "member");
        var (admin, adminId) = await team.JoinAsync(owner, "admin");
        var bag = await OrdersTests.ProductAsync(owner, "Borsa blu", 8900, stock: 5);
        var zone = await OrdersTests.ZoneAsync(owner, price: 700);
        var buyer = await ChatAsync(inbox, owner, workspace, "csv-c1", "=HYPERLINK(\"http://x\")");
        await ChatAsync(inbox, owner, workspace, "csv-c2", "Solo domande");
        await OrderAsync(owner, zone, bag, 1, buyer.Conversation);

        var response = await owner.Http.GetAsync("/api/v1/customers/export.csv");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/csv", response.Content.Headers.ContentType?.MediaType);
        var bytes = await response.Content.ReadAsByteArrayAsync();
        Assert.Equal(Encoding.UTF8.GetPreamble(), bytes[..3]);
        var lines = Encoding.UTF8.GetString(bytes[3..]).Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries).ToList();
        Assert.StartsWith("Name,Phone,Email,Language,Lead status,Channels,Tags,Orders,Total spent,Currency,Last order (UTC)", lines[0]);
        Assert.Equal(2, lines.Count); // The customers tab: the one who asked only is not there.
        Assert.StartsWith("\"'=HYPERLINK(\"\"http://x\"\")\",,,,customer,website,,1,96.00,EUR,", lines[1], StringComparison.Ordinal);

        var all = Encoding.UTF8.GetString(await admin.Http.GetByteArrayAsync("/api/v1/customers/export.csv?tab=all"));
        Assert.Contains("Solo domande", all, StringComparison.Ordinal);

        Assert.Equal(HttpStatusCode.Forbidden, (await member.Http.GetAsync("/api/v1/customers/export.csv")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.Http.GetAsync("/api/v1/customers/export.csv?tab=vip")).StatusCode);

        var ownerId = Guid.Parse(await TeamTests.UserIdAsync(owner));
        Assert.Contains("customers.exported", (await fixture.AuditFor(ownerId)).Select(a => a.Action));
        Assert.Contains("customers.exported", (await fixture.AuditFor(Guid.Parse(adminId))).Select(a => a.Action));
    }

    private sealed record Chat(Guid Conversation, Guid Contact);

    private static async Task<Chat> ChatAsync(InboxTests inbox, ApiClient owner, string workspace, string from, string name)
    {
        var conversation = (await inbox.ReceiveAsync(workspace, from, "Ciao", name: name)).ConversationId;
        var detail = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/conversations/{conversation}");
        return new Chat(conversation, Guid.Parse(detail.GetProperty("contact").GetProperty("id").GetString()!));
    }

    private static async Task OrderAsync(ApiClient owner, string zone, OrdersTests.CreatedProduct product, int quantity, Guid conversation)
    {
        await owner.RefreshCsrfAsync();
        var created = await owner.Http.PostAsJsonAsync("/api/v1/orders", OrdersTests.Order(zone, (product, quantity), conversation));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
    }

    private async Task<Guid> RequestAsync(string workspace, Guid conversation, OrdersTests.CreatedProduct product, string zone)
    {
        await using var scope = Api.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetTenant(Guid.Parse(workspace));
        var result = await scope.ServiceProvider.GetRequiredService<IOrderRequests>().CreateAsync(
            conversation, [new OrderRequestLine(Guid.Parse(product.Id), Guid.Parse(product.VariantId), 1)], OrdersTests.Details(zone), CancellationToken.None);
        Assert.True(result.IsSuccess);
        return result.Value.OrderId;
    }

    private static Task<JsonElement> GetAsync(ApiClient client, Guid id) =>
        client.Http.GetFromJsonAsync<JsonElement>($"/api/v1/customers/{id}");

    private static async Task<List<Guid>> IdsAsync(ApiClient client, string query) =>
        [.. (await client.Http.GetFromJsonAsync<JsonElement>($"/api/v1/customers{query}")).GetProperty("items").EnumerateArray()
            .Select(i => Guid.Parse(i.GetProperty("id").GetString()!))];
}
