using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Domain;

/// <summary>The colours a custom status may have: design-system tokens, never a free colour (ADR 0037 §2).</summary>
internal static class CustomStatusColors
{
    public const int MaxLength = 10;

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        "brand", "blue", "green", "amber", "red", "gray",
    };
}

/// <summary>
/// A workspace's own lead status under one built-in group (ADR 0037), e.g. "Payment pending" under hot.
/// The group never changes after creation; code rules and the AI work on the group only.
/// </summary>
internal sealed class CustomLeadStatus : TenantEntity
{
    public const int NameMaxLength = 30;

    /// <summary>Per workspace, so the pickers stay usable.</summary>
    public const int MaxPerWorkspace = 30;

    private CustomLeadStatus(Guid tenantId, string name, string group, string color, int position)
        : base(tenantId)
    {
        Name = name;
        NameKey = Tag.KeyOf(name);
        Group = group;
        Color = color;
        Position = position;
    }

    public string Name { get; private set; }

    /// <summary>The name in lower case, for the unique index.</summary>
    public string NameKey { get; private set; }

    /// <summary>One of <see cref="LeadStatuses"/>.</summary>
    public string Group { get; private set; }

    /// <summary>One of <see cref="CustomStatusColors"/>.</summary>
    public string Color { get; private set; }

    public int Position { get; private set; }

    public static CustomLeadStatus Create(Guid tenantId, string name, string group, string color, int position)
    {
        if (!LeadStatuses.All.Contains(group))
        {
            throw new ArgumentException($"Unknown lead status group '{group}'.", nameof(group));
        }

        CheckColor(color);
        return new CustomLeadStatus(tenantId, Tag.CleanName(name), group, color, position);
    }

    public void Update(string name, string color)
    {
        CheckColor(color);
        Name = Tag.CleanName(name);
        NameKey = Tag.KeyOf(Name);
        Color = color;
    }

    public void MoveTo(int position) => Position = position;

    private static void CheckColor(string color)
    {
        if (!CustomStatusColors.All.Contains(color))
        {
            throw new ArgumentException($"Unknown colour '{color}'.", nameof(color));
        }
    }
}
