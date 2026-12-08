using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Identity.Contracts;
using Nihasdesk.Modules.Identity.Infrastructure;

namespace Nihasdesk.Modules.Identity.Features.Team;

/// <summary>Reads memberships through the tenant-scoped context, so only this workspace's members are found.</summary>
internal sealed class TeamDirectory(IdentityModuleDbContext db, CurrentMember current) : ITeamDirectory
{
    private TeamMemberInfo? _current;

    public async Task<TeamMemberInfo?> CurrentAsync(CancellationToken cancellationToken)
    {
        var userId = current.UserId;
        if (userId == Guid.Empty)
        {
            return null;
        }

        // Once per request: the endpoint filter and the handler both ask.
        return _current ??= await FindAsync(userId, cancellationToken);
    }

    public async Task<TeamMemberInfo?> FindAsync(Guid userId, CancellationToken cancellationToken)
    {
        var row = await db.Memberships
            .Where(m => m.UserId == userId)
            .Join(db.Users, m => m.UserId, u => u.Id, (m, u) => new { u.Id, u.DisplayName, m.Role })
            .SingleOrDefaultAsync(cancellationToken);
        return row is null ? null : new TeamMemberInfo(row.Id, row.DisplayName, row.Role.ToString().ToLowerInvariant());
    }

    public async Task<IReadOnlyList<TeamMemberInfo>> MembersAsync(CancellationToken cancellationToken)
    {
        var rows = await db.Memberships
            .Join(db.Users, m => m.UserId, u => u.Id, (m, u) => new { u.Id, u.DisplayName, m.Role })
            .ToListAsync(cancellationToken);
        return rows.Select(r => new TeamMemberInfo(r.Id, r.DisplayName, r.Role.ToString().ToLowerInvariant())).ToList();
    }

    public async Task<IReadOnlyList<TeamMemberContact>> ContactsAsync(CancellationToken cancellationToken)
    {
        var rows = await db.Memberships
            .Join(db.Users, m => m.UserId, u => u.Id, (m, u) => new { u.Id, u.DisplayName, m.Role, u.Email, u.Language })
            .ToListAsync(cancellationToken);
        return rows
            .Where(r => !string.IsNullOrEmpty(r.Email))
            .Select(r => new TeamMemberContact(r.Id, r.DisplayName, r.Role.ToString().ToLowerInvariant(), r.Email!, r.Language))
            .ToList();
    }
}
