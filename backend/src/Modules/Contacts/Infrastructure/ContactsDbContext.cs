using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Nihasdesk.Infrastructure.Persistence;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Contacts.Domain;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Contacts.Infrastructure;

/// <summary>Contacts module data in schema <c>contacts</c>; every table is tenant-owned (query filters + RLS).</summary>
internal sealed class ContactsDbContext(DbContextOptions<ContactsDbContext> options, ITenantContext tenantContext)
    : DbContext(options), ITenantDbContext
{
    public const string Schema = "contacts";

    public Guid CurrentTenantId => tenantContext.TenantId;

    public DbSet<Contact> Contacts => Set<Contact>();

    public DbSet<ContactIdentity> Identities => Set<ContactIdentity>();

    public DbSet<ProductInterest> ProductInterests => Set<ProductInterest>();

    public DbSet<LeadEvent> LeadEvents => Set<LeadEvent>();

    public DbSet<Tag> Tags => Set<Tag>();

    public DbSet<ContactTag> ContactTags => Set<ContactTag>();

    public DbSet<DuplicateDismissal> DuplicateDismissals => Set<DuplicateDismissal>();

    public DbSet<CustomLeadStatus> CustomStatuses => Set<CustomLeadStatus>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(Schema);

        modelBuilder.Entity<Contact>(contact =>
        {
            contact.ToTable("contacts");
            contact.Property(c => c.Name).HasMaxLength(Contact.NameMaxLength);
            contact.Property(c => c.Phone).HasMaxLength(Contact.PhoneMaxLength);
            contact.Property(c => c.Email).HasMaxLength(Contact.EmailMaxLength);
            contact.Property(c => c.Language).HasMaxLength(Contact.LanguageMaxLength);
            contact.Property(c => c.Notes).HasMaxLength(Contact.NotesMaxLength);
            // Existing rows become "new" when the column is added (ADR 0034 §5).
            contact.Property(c => c.LeadStatus).HasMaxLength(LeadStatuses.MaxLength).HasDefaultValue(LeadStatuses.New);
            contact.Property(c => c.LeadReason).HasMaxLength(LeadReasons.MaxLength);
            contact.Property(c => c.LostReason).HasMaxLength(LostReasons.MaxLength);
            contact.Property(c => c.SourceChannel).HasMaxLength(ContactIdentity.ChannelMaxLength);
            contact.Property(c => c.FollowUpNote).HasMaxLength(Contact.FollowUpNoteMaxLength);
            contact.HasIndex(c => c.TenantId);
            // The lead list (Issue #157 PR 2): recent first per status, my leads, follow-ups due.
            contact.HasIndex(c => new { c.TenantId, c.LastActivityAt, c.Id });
            contact.HasIndex(c => new { c.TenantId, c.LeadStatus });
            contact.HasIndex(c => new { c.TenantId, c.OwnerId });
            contact.HasIndex(c => new { c.TenantId, c.FollowUpAt }).HasFilter("follow_up_at IS NOT NULL");
            // The customer list (Issue #168): order totals kept by Commerce, sorted by last order, spent or orders.
            contact.Property(c => c.SpentCurrency).HasMaxLength(Contact.CurrencyLength);
            contact.Property(c => c.OrdersCount).HasDefaultValue(0);
            contact.Property(c => c.TotalSpent).HasDefaultValue(0L);
            contact.HasIndex(c => new { c.TenantId, c.LastOrderAt, c.Id }).HasFilter("last_order_at IS NOT NULL");
            contact.HasIndex(c => new { c.TenantId, c.TotalSpent, c.Id });
            contact.HasIndex(c => new { c.TenantId, c.OrdersCount, c.Id });
            // Duplicate suggestions (ADR 0035 §2): kept by Contact with the email and phone.
            contact.Property(c => c.EmailKey).HasMaxLength(Contact.EmailMaxLength);
            contact.Property(c => c.PhoneKey).HasMaxLength(Contact.PhoneKeyLength);
            contact.HasIndex(c => new { c.TenantId, c.EmailKey }).HasFilter("email_key IS NOT NULL");
            contact.HasIndex(c => new { c.TenantId, c.PhoneKey }).HasFilter("phone_key IS NOT NULL");
            // ADR 0037: deleting a custom status sends its leads back to their group.
            contact.HasOne<CustomLeadStatus>().WithMany().HasForeignKey(c => c.CustomStatusId).OnDelete(DeleteBehavior.SetNull);
            contact.HasIndex(c => c.CustomStatusId).HasFilter("custom_status_id IS NOT NULL");
        });

        modelBuilder.Entity<CustomLeadStatus>(status =>
        {
            status.ToTable("custom_lead_statuses");
            status.Property(s => s.Name).HasMaxLength(CustomLeadStatus.NameMaxLength);
            status.Property(s => s.NameKey).HasMaxLength(CustomLeadStatus.NameMaxLength);
            status.Property(s => s.Group).HasColumnName("status_group").HasMaxLength(LeadStatuses.MaxLength);
            status.Property(s => s.Color).HasMaxLength(CustomStatusColors.MaxLength);
            // One status per name per workspace, ignoring case; also guards two creates at once.
            status.HasIndex(s => new { s.TenantId, s.NameKey }).IsUnique();
        });

        modelBuilder.Entity<DuplicateDismissal>(dismissal =>
        {
            dismissal.ToTable("duplicate_dismissals");
            dismissal.HasOne<Contact>().WithMany().HasForeignKey(d => d.FirstContactId).OnDelete(DeleteBehavior.Cascade);
            dismissal.HasOne<Contact>().WithMany().HasForeignKey(d => d.SecondContactId).OnDelete(DeleteBehavior.Cascade);
            dismissal.HasIndex(d => new { d.TenantId, d.FirstContactId, d.SecondContactId }).IsUnique();
            dismissal.HasIndex(d => d.SecondContactId);
        });

        modelBuilder.Entity<Tag>(tag =>
        {
            tag.ToTable("tags");
            tag.Property(t => t.Name).HasMaxLength(Tag.NameMaxLength);
            tag.Property(t => t.NameKey).HasMaxLength(Tag.NameMaxLength);
            // One tag per name per workspace, ignoring case; also guards two creates at once.
            tag.HasIndex(t => new { t.TenantId, t.NameKey }).IsUnique();
        });

        modelBuilder.Entity<ContactTag>(contactTag =>
        {
            contactTag.ToTable("contact_tags");
            contactTag.HasOne<Contact>().WithMany().HasForeignKey(t => t.ContactId).OnDelete(DeleteBehavior.Cascade);
            contactTag.HasOne<Tag>().WithMany().HasForeignKey(t => t.TagId).OnDelete(DeleteBehavior.Cascade);
            contactTag.HasIndex(t => new { t.TenantId, t.ContactId, t.TagId }).IsUnique();
            // The tag filter and the usage count.
            contactTag.HasIndex(t => t.TagId);
        });

        modelBuilder.Entity<ContactIdentity>(identity =>
        {
            identity.ToTable("contact_identities");
            identity.Property(i => i.Channel).HasMaxLength(ContactIdentity.ChannelMaxLength);
            identity.Property(i => i.ExternalId).HasMaxLength(ContactIdentity.ExternalIdMaxLength);
            identity.HasOne<Contact>().WithMany().HasForeignKey(i => i.ContactId).OnDelete(DeleteBehavior.Cascade);
            // One contact per channel address per workspace; also guards concurrent first messages.
            identity.HasIndex(i => new { i.TenantId, i.Channel, i.ExternalId }).IsUnique();
            identity.HasIndex(i => i.ContactId);
        });

        modelBuilder.Entity<ProductInterest>(interest =>
        {
            interest.ToTable("product_interests");
            interest.Property(i => i.LastAction).HasMaxLength(ProductInterest.ActionMaxLength);
            interest.HasOne<Contact>().WithMany().HasForeignKey(i => i.ContactId).OnDelete(DeleteBehavior.Cascade);
            // One row per contact and product; also guards two taps at once.
            interest.HasIndex(i => new { i.TenantId, i.ContactId, i.ProductId }).IsUnique();
            // The contact panel: newest first.
            interest.HasIndex(i => new { i.ContactId, i.LastAt });
        });

        modelBuilder.Entity<LeadEvent>(leadEvent =>
        {
            leadEvent.ToTable("lead_events");
            leadEvent.Property(e => e.Kind).HasMaxLength(LeadEventKind.MaxLength);
            leadEvent.Property(e => e.FromValue).HasMaxLength(LeadEvent.ValueMaxLength);
            leadEvent.Property(e => e.ToValue).HasMaxLength(LeadEvent.ValueMaxLength);
            leadEvent.Property(e => e.Reason).HasMaxLength(LeadReasons.MaxLength);
            leadEvent.HasOne<Contact>().WithMany().HasForeignKey(e => e.ContactId).OnDelete(DeleteBehavior.Cascade);
            // The lead's timeline: newest first.
            leadEvent.HasIndex(e => new { e.ContactId, e.At });
        });

        modelBuilder.ApplyTenantQueryFilters(this);
    }
}

/// <summary>Used by <c>dotnet ef</c> with the schema-owner connection (docs/standards/database.md).</summary>
internal sealed class ContactsDbContextFactory : IDesignTimeDbContextFactory<ContactsDbContext>
{
    public ContactsDbContext CreateDbContext(string[] args) =>
        Create(Environment.GetEnvironmentVariable("ConnectionStrings__" + PersistenceServiceCollectionExtensions.MigrationsConnectionName)
            // Placeholder so `migrations add` works offline; `database update` takes --connection.
            ?? "Host=localhost;Database=nihasdesk;Username=nihasdesk");

    public static ContactsDbContext Create(string migrationsConnectionString)
    {
        var options = new DbContextOptionsBuilder<ContactsDbContext>();
        PersistenceServiceCollectionExtensions.ConfigureNpgsql(options, migrationsConnectionString, ContactsDbContext.Schema);
        return new ContactsDbContext(options.Options, new TenantContext());
    }
}
