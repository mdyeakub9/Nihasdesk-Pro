using System.Net;
using System.Net.Http.Json;
using System.Text;
using Nihasdesk.Api.Tests.Auth;
using Nihasdesk.Api.Tests.Inbox;
using Nihasdesk.Api.Tests.Team;

namespace Nihasdesk.Api.Tests.Contacts;

/// <summary>
/// The leads CSV (Issue #157 PR 2, owner decision 4): Owner and Admin only, audited, the list's filters apply,
/// only this workspace's leads, and cells a spreadsheet would run get a leading quote (SEC-10, SEC-23, SEC-47).
/// </summary>
[Collection(AuthTests.Name)]
public sealed class LeadExportTests(AuthFixture fixture)
{
    [Fact]
    public async Task Owner_and_admin_export_the_filtered_leads_as_safe_csv_and_it_is_audited()
    {
        var inbox = new InboxTests(fixture);
        var (owner, workspace) = await inbox.OwnerAsync();
        var (other, otherWorkspace) = await inbox.OwnerAsync("Bottega Blu");
        var team = new TeamTests(fixture);
        var (member, _) = await team.JoinAsync(owner, "member");
        var (admin, adminId) = await team.JoinAsync(owner, "admin");

        var giulia = await LeadListTests.LeadAsync(inbox, owner, workspace, "csv-1", "Giulia, \"la sarta\"");
        await LeadListTests.LeadAsync(inbox, owner, workspace, "csv-2", "=HYPERLINK(\"http://x\")");
        await LeadListTests.LeadAsync(inbox, other, otherWorkspace, "csv-3", "Straniero");
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(owner, $"/api/v1/leads/{giulia}/status", new { status = "hot" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await LeadListTests.PutAsync(owner, $"/api/v1/leads/{giulia}/owner", new { userId = adminId })).StatusCode);

        var response = await owner.Http.GetAsync("/api/v1/leads/export.csv");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/csv", response.Content.Headers.ContentType?.MediaType);
        Assert.False(response.Headers.Contains("X-Export-Truncated"));
        var bytes = await response.Content.ReadAsByteArrayAsync();
        Assert.Equal(Encoding.UTF8.GetPreamble(), bytes[..3]);
        var lines = Encoding.UTF8.GetString(bytes[3..]).Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries).ToList();

        Assert.StartsWith("Name,Phone,Email,Status,Custom status,Lost reason,Owner,Source,Channels,Tags,Follow-up (UTC)", lines[0]);
        Assert.Equal(3, lines.Count);
        Assert.Contains(lines, l => l.StartsWith("\"Giulia, \"\"la sarta\"\"\",,,hot,,,admin,website,website,", StringComparison.Ordinal));
        Assert.Contains(lines, l => l.StartsWith("\"'=HYPERLINK(\"\"http://x\"\")\"", StringComparison.Ordinal));
        Assert.DoesNotContain(lines, l => l.Contains("Straniero", StringComparison.Ordinal));

        // The list's filters apply.
        var hot = Encoding.UTF8.GetString(await admin.Http.GetByteArrayAsync("/api/v1/leads/export.csv?status=hot"));
        Assert.Contains("la sarta", hot, StringComparison.Ordinal);
        Assert.DoesNotContain("HYPERLINK", hot, StringComparison.Ordinal);

        Assert.Equal(HttpStatusCode.Forbidden, (await member.Http.GetAsync("/api/v1/leads/export.csv")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.Http.GetAsync("/api/v1/leads/export.csv?status=maybe")).StatusCode);

        var ownerId = Guid.Parse(await TeamTests.UserIdAsync(owner));
        Assert.Contains("leads.exported", (await fixture.AuditFor(ownerId)).Select(a => a.Action));
        Assert.Contains("leads.exported", (await fixture.AuditFor(Guid.Parse(adminId))).Select(a => a.Action));
    }
}
