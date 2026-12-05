using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Api.Tests.Team;
using Nihasdesk.TestSupport;
using Npgsql;

namespace Nihasdesk.Api.Tests.Contacts;

/// <summary>
/// Tags (Issue #157 PR 2, owner decision 1): any member creates them and puts them on leads; only Owner and
/// Admin rename or delete. Names are unique per workspace, case ignored; another workspace's tags are not there
/// (SEC-06, SEC-10, SEC-11).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class LeadTagsTests(AuthFixture fixture)
{
    [Fact]
    public async Task Members_create_and_apply_tags_but_only_owner_and_admin_rename_or_delete_them()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var team = new TeamTests(fixture);
        var (member, _) = await team.JoinAsync(owner, "member");
        var (admin, _) = await team.JoinAsync(owner, "admin");
        var lead = await LeadListTests.LeadAsync(inbox, owner, workspace, "tag-1", "Anna");
        var other = await LeadListTests.LeadAsync(inbox, owner, workspace, "tag-2", "Paolo");

        var vip = await CreateAsync(member, "  VIP  ");
        Assert.Equal("VIP", vip.GetProperty("name").GetString());
        var wholesale = Guid.Parse((await CreateAsync(member, "Ingrosso")).GetProperty("id").GetString()!);
        var vipId = Guid.Parse(vip.GetProperty("id").GetString()!);

        var duplicate = await member.PostAsync("/api/v1/tags", new { name = "vip" });
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        Assert.Equal("tag.exists", await AuthFlowTests.CodeOf(duplicate));
        foreach (var bad in new object[] { new { name = "" }, new { name = "   " }, new { name = new string('x', 31) }, new { name = "a\nb" }, new { } })
        {
            var refused = await member.PostAsync("/api/v1/tags", bad);
            Assert.True(refused.StatusCode == HttpStatusCode.BadRequest, $"{JsonSerializer.Serialize(bad)} → {refused.StatusCode}");
        }

        // A member puts tags on a lead; the response and the list show them, and the filter finds them.
        var tagged = await LeadListTests.PutAsync(member, $"/api/v1/leads/{lead}/tags", new { tagIds = new[] { vipId, wholesale } });
        Assert.Equal(HttpStatusCode.OK, tagged.StatusCode);
        Assert.Equal(["Ingrosso", "VIP"], (await tagged.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("lead").GetProperty("tags").EnumerateArray().Select(t => t.GetProperty("name").GetString()));
        Assert.Equal([lead], await LeadListTests.IdsAsync(owner, $"?tag={vipId}"));
        Assert.Equal(1, Count(await ListAsync(owner), "VIP"));

        // Replacing the set records what was added and removed, by name.
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(member, $"/api/v1/leads/{lead}/tags", new { tagIds = new[] { vipId } })).StatusCode);
        var timeline = (await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads/{lead}")).GetProperty("timeline").EnumerateArray()
            .Select(e => $"{e.GetProperty("kind").GetString()}:{e.GetProperty("from").GetString()}→{e.GetProperty("to").GetString()}")
            .Order(StringComparer.Ordinal); // The two adds share one time, so their order is not fixed.
        Assert.Equal(["tag_added:→Ingrosso", "tag_added:→VIP", "tag_removed:Ingrosso→"], timeline);

        // Bulk add puts it on leads that don't have it yet.
        var bulk = await (await owner.PostAsync("/api/v1/leads/bulk", new { contactIds = new[] { lead, other }, action = "add_tag", tagId = vipId }))
            .Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1, bulk.GetProperty("changed").GetInt32());
        Assert.Equal(2, Count(await ListAsync(member), "VIP"));

        // Rename and delete: Owner and Admin only.
        Assert.Equal(HttpStatusCode.Forbidden, (await LeadListTests.PutAsync(member, $"/api/v1/tags/{vipId}", new { name = "Gold" })).StatusCode);
        await member.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await member.Http.DeleteAsync($"/api/v1/tags/{vipId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await LeadListTests.PutAsync(admin, $"/api/v1/tags/{vipId}", new { name = "INGROSSO" })).StatusCode);
        var renamed = await LeadListTests.PutAsync(admin, $"/api/v1/tags/{vipId}", new { name = "Gold" });
        Assert.Equal(HttpStatusCode.OK, renamed.StatusCode);
        Assert.Equal(2, (await renamed.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("leads").GetInt32());
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(admin, $"/api/v1/tags/{vipId}", new { name = "gold" })).StatusCode);

        await owner.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await owner.Http.DeleteAsync($"/api/v1/tags/{vipId}")).StatusCode);
        var detail = await owner.Http.GetFromJsonAsync<JsonElement>($"/api/v1/leads/{lead}");
        Assert.Empty(detail.GetProperty("lead").GetProperty("tags").EnumerateArray());
        Assert.Contains(detail.GetProperty("timeline").EnumerateArray(), e => e.GetProperty("to").GetString() == "VIP");
        Assert.Equal(HttpStatusCode.NotFound, (await LeadListTests.PutAsync(owner, $"/api/v1/leads/{lead}/tags", new { tagIds = new[] { vipId } })).StatusCode);

        var tooMany = await LeadListTests.PutAsync(owner, $"/api/v1/leads/{lead}/tags", new { tagIds = Enumerable.Range(0, 11).Select(_ => Guid.NewGuid()).ToArray() });
        Assert.Equal(HttpStatusCode.BadRequest, tooMany.StatusCode);
    }

    [Fact]
    public async Task Another_workspaces_tags_can_be_neither_seen_nor_used_and_rls_hides_their_rows()
    {
        var inbox = new InboxTests(fixture);
        var (ownerA, workspaceA) = await inbox.OwnerAsync("Almanaam");
        var (ownerB, workspaceB) = await inbox.OwnerAsync("Bottega Blu");
        var leadA = await LeadListTests.LeadAsync(inbox, ownerA, workspaceA, "tag-a", "Anna");
        var leadB = await LeadListTests.LeadAsync(inbox, ownerB, workspaceB, "tag-b", "Bruno");
        var tagA = Guid.Parse((await CreateAsync(ownerA, "VIP")).GetProperty("id").GetString()!);
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(ownerA, $"/api/v1/leads/{leadA}/tags", new { tagIds = new[] { tagA } })).StatusCode);

        // B may use the same name; A's tag is not in B's list and can't be used, renamed or deleted there.
        await CreateAsync(ownerB, "vip");
        Assert.DoesNotContain(await ListAsync(ownerB), t => t.GetProperty("id").GetString() == tagA.ToString());
        Assert.Equal(HttpStatusCode.NotFound, (await LeadListTests.PutAsync(ownerB, $"/api/v1/leads/{leadB}/tags", new { tagIds = new[] { tagA } })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ownerB.PostAsync("/api/v1/leads/bulk", new { contactIds = new[] { leadB }, action = "add_tag", tagId = tagA })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await LeadListTests.PutAsync(ownerB, $"/api/v1/tags/{tagA}", new { name = "Mine" })).StatusCode);
        await ownerB.RefreshCsrfAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await ownerB.Http.DeleteAsync($"/api/v1/tags/{tagA}")).StatusCode);
        Assert.Empty(await LeadListTests.IdsAsync(ownerB, $"?tag={tagA}"));
        Assert.Equal(1, Count(await ListAsync(ownerA), "VIP"));

        // Row-level security: B's connection sees none of A's tags or links and can't add any (SEC-11).
        await using var connection = new NpgsqlConnection(fixture.Database.AppConnectionString);
        await connection.OpenAsync();
        await using (var setTenant = new NpgsqlCommand("SELECT set_config('app.tenant_id', @t, false)", connection))
        {
            setTenant.Parameters.AddWithValue("t", workspaceB);
            await setTenant.ExecuteNonQueryAsync();
        }

        foreach (var table in new[] { "tags", "contact_tags" })
        {
            await using var count = new NpgsqlCommand($"SELECT count(*) FROM contacts.{table} WHERE tenant_id = @a", connection);
            count.Parameters.AddWithValue("a", Guid.Parse(workspaceA));
            Assert.Equal(0L, await count.ExecuteScalarAsync());
        }

        await using var insert = new NpgsqlCommand(
            """
            INSERT INTO contacts.contact_tags (id, tenant_id, contact_id, tag_id, created_at, updated_at)
            VALUES (@id, @a, @c, @t, now(), now())
            """,
            connection);
        insert.Parameters.AddWithValue("id", Guid.CreateVersion7());
        insert.Parameters.AddWithValue("a", Guid.Parse(workspaceA));
        insert.Parameters.AddWithValue("c", leadA);
        insert.Parameters.AddWithValue("t", tagA);
        var error = await Assert.ThrowsAsync<PostgresException>(() => insert.ExecuteNonQueryAsync());
        Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
    }

    private static async Task<JsonElement> CreateAsync(ApiClient client, string name)
    {
        var response = await client.PostAsync("/api/v1/tags", new { name });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static async Task<List<JsonElement>> ListAsync(ApiClient client) =>
        [.. (await client.Http.GetFromJsonAsync<JsonElement>("/api/v1/tags")).EnumerateArray()];

    private static int Count(List<JsonElement> tags, string name) =>
        tags.Single(t => t.GetProperty("name").GetString() == name).GetProperty("leads").GetInt32();
}
