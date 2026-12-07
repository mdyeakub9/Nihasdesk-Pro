using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Domain;

/// <summary>
/// "Not the same person" for one suggested pair (ADR 0035 §2): the pair isn't suggested again. The two IDs are
/// stored in order (smaller first) so a pair has one row. Deleted with either contact.
/// </summary>
internal sealed class DuplicateDismissal : TenantEntity
{
    private DuplicateDismissal(Guid tenantId, Guid firstContactId, Guid secondContactId, Guid userId)
        : base(tenantId)
    {
        FirstContactId = firstContactId;
        SecondContactId = secondContactId;
        UserId = userId;
    }

    public Guid FirstContactId { get; private set; }

    public Guid SecondContactId { get; private set; }

    /// <summary>The team member who dismissed it.</summary>
    public Guid UserId { get; private set; }

    public static DuplicateDismissal Create(Guid tenantId, Guid a, Guid b, Guid userId)
    {
        if (a == Guid.Empty || b == Guid.Empty || a == b)
        {
            throw new ArgumentException("Two different contacts are required.");
        }

        var (first, second) = Ordered(a, b);
        return new DuplicateDismissal(tenantId, first, second, userId);
    }

    public static (Guid First, Guid Second) Ordered(Guid a, Guid b) => a.CompareTo(b) < 0 ? (a, b) : (b, a);
}
