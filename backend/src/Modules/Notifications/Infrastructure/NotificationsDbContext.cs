using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Nihasdesk.Infrastructure.Persistence;
using Nihasdesk.Infrastructure.Tenancy;
using Nihasdesk.Modules.Notifications.Domain;
using Nihasdesk.SharedKernel;

namespace Nihasdesk.Modules.Notifications.Infrastructure;

/// <summary>Notification data in schema <c>notifications</c>; every table is tenant-owned (query filters + RLS).</summary>
internal sealed class NotificationsDbContext(DbContextOptions<NotificationsDbContext> options, ITenantContext tenantContext)
    : DbContext(options), ITenantDbContext
{
    public const string Schema = "notifications";

    public Guid CurrentTenantId => tenantContext.TenantId;

    public DbSet<Notification> Notifications => Set<Notification>();

    public DbSet<NotificationState> States => Set<NotificationState>();

    public DbSet<MemberSettings> Members => Set<MemberSettings>();

    public DbSet<EventPreference> EventPreferences => Set<EventPreference>();

    public DbSet<WorkspaceNotificationSettings> Workspace => Set<WorkspaceNotificationSettings>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(Schema);

        modelBuilder.Entity<Notification>(n =>
        {
            n.ToTable("notifications");
            n.Property(x => x.Id).ValueGeneratedNever();
            n.Property(x => x.Type).HasMaxLength(Notification.TypeMaxLength);
            n.Property(x => x.SourceKey).HasMaxLength(Notification.SourceKeyMaxLength);
            n.Property(x => x.Channel).HasMaxLength(Notification.ChannelMaxLength);
            n.Property(x => x.Detail).HasMaxLength(Notification.DetailMaxLength);
            // The list: newest first, per workspace.
            n.HasIndex(x => new { x.TenantId, x.CreatedAt, x.Id });
            // At most one open notification per source (ADR 0036 §3); also how the work resolves it.
            n.HasIndex(x => new { x.TenantId, x.SourceKey })
                .IsUnique()
                .HasFilter("requires_action AND resolved_at IS NULL")
                .HasDatabaseName("ux_notifications_open_source");
            n.HasIndex(x => new { x.TenantId, x.ContactId });
            // The escalation job: open, not yet escalated (ADR 0036 §7).
            n.HasIndex(x => x.CreatedAt)
                .HasFilter("requires_action AND resolved_at IS NULL AND escalated_at IS NULL")
                .HasDatabaseName("ix_notifications_escalation_due");
        });

        modelBuilder.Entity<NotificationState>(s =>
        {
            s.ToTable("notification_states");
            s.Property(x => x.Id).ValueGeneratedNever();
            s.HasIndex(x => new { x.TenantId, x.NotificationId, x.UserId }).IsUnique();
            s.HasIndex(x => new { x.TenantId, x.UserId });
            s.HasOne<Notification>().WithMany().HasForeignKey(x => x.NotificationId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MemberSettings>(m =>
        {
            m.ToTable("member_settings");
            m.Property(x => x.Id).ValueGeneratedNever();
            m.HasIndex(x => new { x.TenantId, x.UserId }).IsUnique();
            m.Property(x => x.QuietDays).HasMaxLength(MemberSettings.QuietDaysMaxLength);
            m.Property(x => x.TimeZone).HasMaxLength(MemberSettings.TimeZoneMaxLength);
        });

        modelBuilder.Entity<EventPreference>(p =>
        {
            p.ToTable("event_preferences");
            p.Property(x => x.Id).ValueGeneratedNever();
            p.Property(x => x.Type).HasMaxLength(Notification.TypeMaxLength);
            p.HasIndex(x => new { x.TenantId, x.UserId, x.Type }).IsUnique();
        });

        modelBuilder.Entity<WorkspaceNotificationSettings>(w =>
        {
            w.ToTable("workspace_settings");
            w.Property(x => x.Id).ValueGeneratedNever();
            w.Property(x => x.EscalateTo).HasMaxLength(WorkspaceNotificationSettings.EscalateToMaxLength);
            w.HasIndex(x => x.TenantId).IsUnique();
        });

        modelBuilder.ApplyTenantQueryFilters(this);
    }
}

/// <summary>Used by <c>dotnet ef</c> with the schema-owner connection (docs/standards/database.md).</summary>
internal sealed class NotificationsDbContextFactory : IDesignTimeDbContextFactory<NotificationsDbContext>
{
    public NotificationsDbContext CreateDbContext(string[] args) =>
        Create(Environment.GetEnvironmentVariable("ConnectionStrings__" + PersistenceServiceCollectionExtensions.MigrationsConnectionName)
            // Placeholder so `migrations add` works offline; `database update` takes --connection.
            ?? "Host=localhost;Database=nihasdesk;Username=nihasdesk");

    public static NotificationsDbContext Create(string migrationsConnectionString)
    {
        var options = new DbContextOptionsBuilder<NotificationsDbContext>();
        PersistenceServiceCollectionExtensions.ConfigureNpgsql(options, migrationsConnectionString, NotificationsDbContext.Schema);
        return new NotificationsDbContext(options.Options, new TenantContext());
    }
}
