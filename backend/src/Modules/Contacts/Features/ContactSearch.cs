using Microsoft.EntityFrameworkCore;
using Nihasdesk.Modules.Contacts.Domain;

namespace Nihasdesk.Modules.Contacts.Features;

/// <summary>The search box of the lead and customer lists.</summary>
internal static class ContactSearch
{
    public const int MaxLength = 100;

    /// <summary>Name, phone or email contains <paramref name="text"/>; a parameterized ILIKE where the user's % and _ are matched literally (SEC-01).</summary>
    public static IQueryable<Contact> Matching(this IQueryable<Contact> contacts, string? text)
    {
        var trimmed = text?.Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            return contacts;
        }

        var pattern = "%" + trimmed
            .Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal) + "%";
        return contacts.Where(c =>
            (c.Name != null && EF.Functions.ILike(c.Name, pattern, @"\"))
            || (c.Phone != null && EF.Functions.ILike(c.Phone, pattern, @"\"))
            || (c.Email != null && EF.Functions.ILike(c.Email, pattern, @"\")));
    }
}
