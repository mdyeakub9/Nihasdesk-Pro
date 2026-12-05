using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Domain;

/// <summary>A workspace's own label for leads ("VIP", "Wholesale"); unique by name, ignoring case.</summary>
internal sealed class Tag : TenantEntity
{
    public const int NameMaxLength = 30;

    /// <summary>Per workspace, so the filter list stays usable.</summary>
    public const int MaxPerWorkspace = 100;

    /// <summary>Per lead.</summary>
    public const int MaxPerContact = 10;

    private Tag(Guid tenantId, string name)
        : base(tenantId)
    {
        Name = name;
        NameKey = KeyOf(name);
    }

    public string Name { get; private set; }

    /// <summary>The name in lower case, for the unique index.</summary>
    public string NameKey { get; private set; }

    public static Tag Create(Guid tenantId, string name) => new(tenantId, CleanName(name));

    public void Rename(string name)
    {
        Name = CleanName(name);
        NameKey = KeyOf(Name);
    }

    public static string KeyOf(string name) => name.Trim().ToLowerInvariant();

    /// <summary>Trimmed, inner whitespace collapsed; the validator has checked the length.</summary>
    public static string CleanName(string name) =>
        string.Join(' ', name.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries));
}

/// <summary>A tag on a lead. Deleted with the contact or the tag.</summary>
internal sealed class ContactTag : TenantEntity
{
    private ContactTag(Guid tenantId, Guid contactId, Guid tagId)
        : base(tenantId)
    {
        ContactId = contactId;
        TagId = tagId;
    }

    public Guid ContactId { get; private set; }

    public Guid TagId { get; private set; }

    public static ContactTag Create(Guid tenantId, Guid contactId, Guid tagId) => new(tenantId, contactId, tagId);
}
