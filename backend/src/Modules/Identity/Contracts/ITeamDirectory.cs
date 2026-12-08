namespace Nihasdesk.Modules.Identity.Contracts;

/// <summary>A member of the current workspace, as other modules may see it.</summary>
public sealed record TeamMemberInfo(Guid UserId, string DisplayName, string Role);

/// <summary>Where and in which language to reach a member (notification emails, ADR 0036 §9). Never shown to other members.</summary>
public sealed record TeamMemberContact(Guid UserId, string DisplayName, string Role, string Email, string Language);

/// <summary>
/// Who is on the team of the current workspace (tenant from the request or job). Other modules
/// use this instead of Identity's tables (CLAUDE.md rule 2).
/// </summary>
public interface ITeamDirectory
{
    /// <summary>The signed-in user, or null when they are not (or no longer) a member here.</summary>
    Task<TeamMemberInfo?> CurrentAsync(CancellationToken cancellationToken);

    /// <summary>A member of the current workspace, or null for anyone else (also other workspaces' users).</summary>
    Task<TeamMemberInfo?> FindAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Every member of the current workspace.</summary>
    Task<IReadOnlyList<TeamMemberInfo>> MembersAsync(CancellationToken cancellationToken);

    /// <summary>Every member of the current workspace with email and language, for alerts sent outside the app.</summary>
    Task<IReadOnlyList<TeamMemberContact>> ContactsAsync(CancellationToken cancellationToken);
}
