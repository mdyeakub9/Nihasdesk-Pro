using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Nihasdesk.Infrastructure.Modules;
using Nihasdesk.Infrastructure.Persistence;
using Nihasdesk.Modules.Contacts.Contracts;
using Nihasdesk.Modules.Notifications.Contracts;
using Nihasdesk.Modules.Notifications.Features.Notifications;
using Nihasdesk.Modules.Notifications.Features.Preferences;
using Nihasdesk.Modules.Notifications.Infrastructure;
using Nihasdesk.Modules.Notifications.Infrastructure.Jobs;

namespace Nihasdesk.Modules.Notifications;

/// <summary>The team's notification center (PRD 4.10, ADR 0036).</summary>
public sealed class NotificationsModule : IModule
{
    public string Name => NotificationsDbContext.Schema;

    public void AddServices(IServiceCollection services, IConfiguration configuration)
    {
        services.AddModuleDbContext<NotificationsDbContext>(configuration, NotificationsDbContext.Schema);
        // Replaces the stand-in that Inbox and Commerce register (NoNotificationCenter).
        services.Replace(ServiceDescriptor.Scoped<INotificationCenter, NotificationCenter>());
        services.AddScoped<IContactMergeStep, NotificationsContactMerge>();
        services.AddScoped<NotificationsHandler>();
        services.AddScoped<IValidator<ListNotificationsQuery>, ListNotificationsValidator>();
        services.AddScoped<IValidator<MarkReadRequest>, MarkReadValidator>();
        services.AddScoped<IValidator<ResolveNotificationsRequest>, ResolveNotificationsValidator>();
        services.AddScoped<IValidator<SnoozeRequest>, SnoozeValidator>();
        services.AddScoped<PreferencesHandler>();
        services.AddScoped<IValidator<PreferencesRequest>, PreferencesValidator>();
        services.AddScoped<IValidator<DoNotDisturbRequest>, DoNotDisturbValidator>();
        services.AddScoped<IValidator<WorkspaceSettingsRequest>, WorkspaceSettingsValidator>();

        // In the API, so escalations reach open dashboards (ADR 0036 §6). Tests run the jobs step by step.
        services.AddSingleton<NotificationJobs>();
        if (configuration.GetValue("Notifications:BackgroundProcessing", true))
        {
            services.AddHostedService(sp => sp.GetRequiredService<NotificationJobs>());
        }
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        NotificationEndpoints.Map(endpoints);
        PreferenceEndpoints.Map(endpoints);
    }
}
